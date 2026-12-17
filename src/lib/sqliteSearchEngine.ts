import type { WorkerHttpvfs } from 'sql.js-httpvfs';
import type {
  CatalogMeta,
  FacetCounts,
  FragranceSearchEngine,
  OmniboxSuggestion,
  Perfume,
  SearchFilters,
  SearchResult,
  SimilarFragranceMatch,
} from '../types/perfume';
import {
  buildCountQuery,
  buildFacetQueries,
  buildItemsQuery,
  buildMetaFacetSuggestionQuery,
  buildPerfumeSuggestionQuery,
  buildSimilarCandidatesQuery,
  mergeSelectedFacets,
  normalizeSqlText,
  rankSimilarCandidates,
  rowToPerfume,
  type PerfumeDbRow,
  type SqlParam,
} from './sqlQueryBuilder';

interface MetaRow {
  key: string;
  value: string;
}

interface FacetRow {
  value: string;
  count: number;
}

interface CountRow {
  total: number;
}

interface PerfumeSuggestionRow {
  id: string;
  name: string;
  brand: string;
  release_year: number | null;
}

export interface SqlJsHttpvfsOptions {
  configUrl?: string;
  workerUrl?: string;
  wasmUrl?: string;
  fallbackEngineFactory?: () => FragranceSearchEngine;
}

function resolveAbsoluteUrl(pathOrUrl: string): string {
  if (typeof window === 'undefined') return pathOrUrl;
  return new URL(pathOrUrl, window.location.origin).toString();
}

/**
 * Static, zero-backend SQLite search engine powered by sql.js-httpvfs.
 * Reads chunked SQLite pages on-demand over HTTP from public/db/ inside a Web Worker,
 * making it scalable to 231,000+ fragrances on Cloudflare Pages free tier.
 *
 * Also supports temporary in-browser CSV/JSON overrides via a lightweight fallback
 * engine delegate when users drop a local file into the Dataset Loader modal.
 */
export class SqlJsHttpvfsSearchEngine implements FragranceSearchEngine {
  private readonly configUrl: string;
  private readonly workerUrl: string;
  private readonly wasmUrl: string;
  private readonly fallbackEngineFactory?: () => FragranceSearchEngine;

  private worker: WorkerHttpvfs | null = null;
  private initPromise: Promise<void> | null = null;
  private cachedMeta: CatalogMeta | null = null;
  private customOverrideEngine: FragranceSearchEngine | null = null;
  private fallbackEngine: FragranceSearchEngine | null = null;

  constructor(options: SqlJsHttpvfsOptions = {}) {
    this.configUrl = options.configUrl ?? '/db/config.json';
    this.workerUrl = options.workerUrl ?? '/sqlite/sqlite.worker.js';
    this.wasmUrl = options.wasmUrl ?? '/sqlite/sql-wasm.wasm';
    this.fallbackEngineFactory = options.fallbackEngineFactory;
  }

  private async runQuery<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    if (!this.worker) {
      throw new Error('SQLite worker is not initialized.');
    }
    if (params.length > 0) {
      return (await this.worker.db.query(sql, params)) as T[];
    }
    return (await this.worker.db.query(sql)) as T[];
  }

  async init(): Promise<void> {
    if (this.worker || this.fallbackEngine) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        if (typeof Worker === 'undefined') {
          throw new Error('Web Workers are unavailable in this runtime.');
        }

        const httpvfsModule = await import('sql.js-httpvfs');
        const createDbWorker =
          httpvfsModule.createDbWorker ??
          (
            httpvfsModule as unknown as {
              default?: { createDbWorker?: typeof httpvfsModule.createDbWorker };
            }
          ).default?.createDbWorker;

        if (!createDbWorker) {
          throw new Error('createDbWorker export not found in sql.js-httpvfs.');
        }

        this.worker = await createDbWorker(
          [
            {
              from: 'jsonconfig',
              configUrl: resolveAbsoluteUrl(this.configUrl),
            },
          ],
          resolveAbsoluteUrl(this.workerUrl),
          resolveAbsoluteUrl(this.wasmUrl)
        );

        this.cachedMeta = await this.loadSqliteCatalogMeta();
      } catch (err) {
        if (this.fallbackEngineFactory) {
          console.warn(
            '[SqlJsHttpvfsSearchEngine] Falling back to static JSON engine:',
            err
          );
          this.fallbackEngine = this.fallbackEngineFactory();
          await this.fallbackEngine.init();
          return;
        }
        this.initPromise = null;
        throw err;
      }
    })();

    return this.initPromise;
  }

  private async loadSqliteCatalogMeta(): Promise<CatalogMeta> {
    const [metaRows, noteRows, brandRows, accordRows, concRows, perfumerRows] =
      await Promise.all([
        this.runQuery<MetaRow>('SELECT key, value FROM catalog_meta'),
        this.runQuery<FacetRow>(
          "SELECT value, count FROM meta_facets WHERE facet_type = 'note' ORDER BY count DESC, value ASC LIMIT 1000"
        ),
        this.runQuery<FacetRow>(
          "SELECT value, count FROM meta_facets WHERE facet_type = 'brand' ORDER BY value ASC"
        ),
        this.runQuery<FacetRow>(
          "SELECT value, count FROM meta_facets WHERE facet_type = 'accord' ORDER BY value ASC"
        ),
        this.runQuery<FacetRow>(
          "SELECT value, count FROM meta_facets WHERE facet_type = 'concentration' ORDER BY value ASC"
        ),
        this.runQuery<FacetRow>(
          "SELECT value, count FROM meta_facets WHERE facet_type = 'perfumer' ORDER BY value ASC"
        ),
      ]);

    const metaMap = new Map<string, string>();
    for (const row of metaRows) {
      metaMap.set(row.key, row.value);
    }

    const totalCount = Number(metaMap.get('totalCount') ?? '0');
    const minYear = Number(metaMap.get('minYear') ?? '1900');
    const maxYear = Number(
      metaMap.get('maxYear') ?? String(new Date().getFullYear())
    );
    const sourceLabel =
      metaMap.get('sourceLabel') ?? 'SQLite Archive (sql.js-httpvfs)';

    return {
      totalCount,
      sourceLabel,
      isCustomDataset: false,
      allNotes: noteRows.map((r) => ({
        value: String(r.value),
        count: Number(r.count),
      })),
      allBrands: brandRows.map((r) => String(r.value)),
      allAccords: accordRows.map((r) => String(r.value)),
      allConcentrations: concRows.map((r) => String(r.value)),
      allPerfumers: perfumerRows.map((r) => String(r.value)),
      minYear: Number.isFinite(minYear) ? minYear : 1900,
      maxYear: Number.isFinite(maxYear) ? maxYear : new Date().getFullYear(),
    };
  }

  private getActiveDelegate(): FragranceSearchEngine | null {
    return this.customOverrideEngine ?? this.fallbackEngine;
  }

  async loadCustomRecords(
    records: Perfume[],
    sourceLabel: string
  ): Promise<CatalogMeta> {
    if (!this.fallbackEngineFactory) {
      throw new Error('In-browser custom dataset loader is not configured.');
    }
    const override = this.fallbackEngineFactory();
    const meta = await override.loadCustomRecords(records, sourceLabel);
    this.customOverrideEngine = override;
    return meta;
  }

  async resetToDefaultDataset(): Promise<CatalogMeta> {
    this.customOverrideEngine = null;
    await this.init();
    if (this.fallbackEngine) {
      return this.fallbackEngine.resetToDefaultDataset();
    }
    return this.cachedMeta!;
  }

  async getCatalogMeta(): Promise<CatalogMeta> {
    if (this.customOverrideEngine) {
      return this.customOverrideEngine.getCatalogMeta();
    }
    await this.init();
    const delegate = this.getActiveDelegate();
    if (delegate) return delegate.getCatalogMeta();
    return this.cachedMeta!;
  }

  async search(filters: SearchFilters): Promise<SearchResult> {
    if (this.customOverrideEngine) {
      return this.customOverrideEngine.search(filters);
    }
    await this.init();
    const delegate = this.getActiveDelegate();
    if (delegate) return delegate.search(filters);

    const countQuery = buildCountQuery(filters);
    const facetQueries = buildFacetQueries(filters);

    const [
      countRows,
      brandRows,
      accordRows,
      concRows,
      perfumerRows,
    ] = await Promise.all([
      this.runQuery<CountRow>(countQuery.sql, countQuery.params),
      this.runQuery<FacetRow>(
        facetQueries.brand.sql,
        facetQueries.brand.params
      ),
      this.runQuery<FacetRow>(
        facetQueries.accord.sql,
        facetQueries.accord.params
      ),
      this.runQuery<FacetRow>(
        facetQueries.concentration.sql,
        facetQueries.concentration.params
      ),
      this.runQuery<FacetRow>(
        facetQueries.perfumer.sql,
        facetQueries.perfumer.params
      ),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    const pageSize = Math.max(1, filters.pageSize);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, filters.page), totalPages);

    const itemsQuery = buildItemsQuery(filters, safePage, pageSize);
    const itemRows = await this.runQuery<PerfumeDbRow>(
      itemsQuery.sql,
      itemsQuery.params
    );

    const facets: FacetCounts = {
      brands: mergeSelectedFacets(brandRows, filters.brands),
      accords: mergeSelectedFacets(accordRows, filters.accords),
      concentrations: mergeSelectedFacets(concRows, filters.concentrations),
      perfumers: mergeSelectedFacets(
        perfumerRows,
        filters.perfumer ? [filters.perfumer] : []
      ),
    };

    return {
      items: itemRows.map(rowToPerfume),
      total,
      page: safePage,
      pageSize,
      totalPages,
      facets,
    };
  }

  async suggest(query: string, limit = 8): Promise<OmniboxSuggestion[]> {
    if (this.customOverrideEngine) {
      return this.customOverrideEngine.suggest(query, limit);
    }
    await this.init();
    const delegate = this.getActiveDelegate();
    if (delegate) return delegate.suggest(query, limit);

    if (!normalizeSqlText(query)) return [];

    const perfumeQ = buildPerfumeSuggestionQuery(query, 4);
    const brandQ = buildMetaFacetSuggestionQuery('brand', query, 2);
    const noteQ = buildMetaFacetSuggestionQuery('note', query, 3);
    const perfumerQ = buildMetaFacetSuggestionQuery('perfumer', query, 2);
    const accordQ = buildMetaFacetSuggestionQuery('accord', query, 2);

    const [perfumes, brands, notes, perfumers, accords] = await Promise.all([
      perfumeQ
        ? this.runQuery<PerfumeSuggestionRow>(perfumeQ.sql, perfumeQ.params)
        : Promise.resolve([]),
      brandQ
        ? this.runQuery<FacetRow>(brandQ.sql, brandQ.params)
        : Promise.resolve([]),
      noteQ
        ? this.runQuery<FacetRow>(noteQ.sql, noteQ.params)
        : Promise.resolve([]),
      perfumerQ
        ? this.runQuery<FacetRow>(perfumerQ.sql, perfumerQ.params)
        : Promise.resolve([]),
      accordQ
        ? this.runQuery<FacetRow>(accordQ.sql, accordQ.params)
        : Promise.resolve([]),
    ]);

    const suggestions: OmniboxSuggestion[] = [];

    for (const p of perfumes) {
      suggestions.push({
        type: 'perfume',
        label: p.name,
        sublabel: `${p.brand}${p.release_year ? ` · ${p.release_year}` : ''}`,
        value: p.name,
        perfumeId: p.id,
      });
    }

    for (const b of brands) {
      suggestions.push({
        type: 'brand',
        label: b.value,
        sublabel: 'House',
        value: b.value,
      });
    }

    for (const n of notes) {
      const count = Number(n.count);
      suggestions.push({
        type: 'note',
        label: n.value,
        sublabel: `Note · ${count} ${count === 1 ? 'entry' : 'entries'}`,
        value: n.value,
      });
    }

    for (const pf of perfumers) {
      suggestions.push({
        type: 'perfumer',
        label: pf.value,
        sublabel: 'Perfumer',
        value: pf.value,
      });
    }

    for (const ac of accords) {
      suggestions.push({
        type: 'accord',
        label: ac.value,
        sublabel: 'Main Accord',
        value: ac.value,
      });
    }

    return suggestions.slice(0, limit);
  }

  async getById(id: string): Promise<Perfume | null> {
    if (this.customOverrideEngine) {
      return this.customOverrideEngine.getById(id);
    }
    await this.init();
    const delegate = this.getActiveDelegate();
    if (delegate) return delegate.getById(id);

    const rows = await this.runQuery<PerfumeDbRow>(
      `
        SELECT
          pk, id, brand, name, release_year, concentration,
          main_accords_json, top_notes_json, middle_notes_json,
          base_notes_json, perfumers_json, image_url
        FROM perfumes
        WHERE id = ?
        LIMIT 1
      `,
      [id]
    );
    return rows.length > 0 ? rowToPerfume(rows[0]) : null;
  }

  async getSimilar(id: string, limit = 4): Promise<SimilarFragranceMatch[]> {
    if (this.customOverrideEngine) {
      return this.customOverrideEngine.getSimilar(id, limit);
    }
    await this.init();
    const delegate = this.getActiveDelegate();
    if (delegate) return delegate.getSimilar(id, limit);

    const target = await this.getById(id);
    if (!target) return [];

    const candidateQuery = buildSimilarCandidatesQuery(target, 28);
    if (!candidateQuery) return [];

    const candidateRows = await this.runQuery<PerfumeDbRow>(
      candidateQuery.sql,
      candidateQuery.params
    );

    return rankSimilarCandidates(
      target,
      candidateRows.map(rowToPerfume),
      limit
    );
  }
}
