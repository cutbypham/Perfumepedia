import type {
  CatalogMeta,
  FacetCounts,
  FacetItem,
  FragranceSearchEngine,
  NoteLayer,
  OmniboxSuggestion,
  Perfume,
  SearchFilters,
  SearchResult,
  SimilarFragranceMatch,
} from '../types/perfume';
import { SqlJsHttpvfsSearchEngine } from './sqliteSearchEngine';

interface IndexedPerfume {
  raw: Perfume;
  nameNorm: string;
  brandNorm: string;
  concentrationNorm: string;
  accordsNorm: string[];
  topNotesNorm: string[];
  middleNotesNorm: string[];
  baseNotesNorm: string[];
  allNotesNorm: string[];
  perfumersNorm: string[];
  searchableBlob: string;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function buildIndexedPerfume(p: Perfume): IndexedPerfume {
  const nameNorm = normalizeText(p.name);
  const brandNorm = normalizeText(p.brand);
  const concentrationNorm = normalizeText(p.concentration);
  const accordsNorm = p.mainAccords.map(normalizeText);
  const topNotesNorm = p.topNotes.map(normalizeText);
  const middleNotesNorm = p.middleNotes.map(normalizeText);
  const baseNotesNorm = p.baseNotes.map(normalizeText);
  const allNotesNorm = Array.from(
    new Set([...topNotesNorm, ...middleNotesNorm, ...baseNotesNorm])
  );
  const perfumersNorm = p.perfumers.map(normalizeText);

  const searchableBlob = [
    nameNorm,
    brandNorm,
    concentrationNorm,
    ...accordsNorm,
    ...allNotesNorm,
    ...perfumersNorm,
    p.releaseYear ? String(p.releaseYear) : '',
  ].join(' ');

  return {
    raw: p,
    nameNorm,
    brandNorm,
    concentrationNorm,
    accordsNorm,
    topNotesNorm,
    middleNotesNorm,
    baseNotesNorm,
    allNotesNorm,
    perfumersNorm,
    searchableBlob,
  };
}

function getNotesForLayer(item: IndexedPerfume, layer: NoteLayer): string[] {
  switch (layer) {
    case 'top':
      return item.topNotesNorm;
    case 'middle':
      return item.middleNotesNorm;
    case 'base':
      return item.baseNotesNorm;
    case 'any':
    default:
      return item.allNotesNorm;
  }
}

function noteMatchesLayer(notesInLayer: string[], targetNoteNorm: string): boolean {
  return notesInLayer.some(
    (note) => note === targetNoteNorm || note.includes(targetNoteNorm)
  );
}

/**
 * Computes relevance score for an omnibox query across name, brand, perfumer,
 * main accords, and olfactory notes. Returns 0 if the item does not match all tokens.
 */
function scoreQueryMatch(item: IndexedPerfume, queryNorm: string): number {
  if (!queryNorm) return 1;
  const tokens = queryNorm.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 1;

  for (const token of tokens) {
    if (!item.searchableBlob.includes(token)) {
      return 0;
    }
  }

  let score = 10;
  if (item.nameNorm === queryNorm) score += 200;
  else if (item.nameNorm.startsWith(queryNorm)) score += 120;
  else if (item.nameNorm.includes(queryNorm)) score += 75;

  if (item.brandNorm === queryNorm) score += 110;
  else if (item.brandNorm.startsWith(queryNorm)) score += 80;
  else if (item.brandNorm.includes(queryNorm)) score += 50;

  for (const token of tokens) {
    if (item.nameNorm.includes(token)) score += 30;
    if (item.brandNorm.includes(token)) score += 22;
    if (item.perfumersNorm.some((pf) => pf.includes(token))) score += 20;
    if (item.accordsNorm.some((ac) => ac.includes(token))) score += 16;
    if (item.allNotesNorm.some((nt) => nt.includes(token))) score += 14;
  }

  return score;
}

function countMapToFacetItems(counts: Map<string, number>, sortByAlpha = false): FacetItem[] {
  const items: FacetItem[] = [];
  counts.forEach((count, value) => {
    items.push({ value, count });
  });
  items.sort((a, b) => {
    if (!sortByAlpha && b.count !== a.count) {
      return b.count - a.count;
    }
    return a.value.localeCompare(b.value);
  });
  return items;
}

/**
 * Static JSON implementation of FragranceSearchEngine.
 * Keeps all dataset loading, indexing, faceted filtering, suggestions, and similarity
 * calculations strictly decoupled from React components.
 */
export class StaticJsonSearchEngine implements FragranceSearchEngine {
  private readonly defaultUrl: string;
  private defaultRecords: Perfume[] = [];
  private indexed: IndexedPerfume[] = [];
  private byIdMap = new Map<string, IndexedPerfume>();
  private sourceLabel = 'Built-in Archive';
  private isCustomDataset = false;
  private initialized = false;
  private cachedMeta: CatalogMeta | null = null;

  constructor(defaultUrl = '/data/perfumes.json', initialRecords?: Perfume[]) {
    this.defaultUrl = defaultUrl;
    if (initialRecords) {
      this.defaultRecords = initialRecords;
      this.setIndex(initialRecords, 'Built-in Archive', false);
      this.initialized = true;
    }
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    const response = await fetch(this.defaultUrl);
    if (!response.ok) {
      throw new Error(`Failed to load fragrance catalog (${response.status}).`);
    }
    const data = (await response.json()) as Perfume[];
    this.defaultRecords = data;
    this.setIndex(data, 'Built-in Archive', false);
    this.initialized = true;
  }

  private setIndex(records: Perfume[], sourceLabel: string, isCustom: boolean): void {
    this.indexed = records.map(buildIndexedPerfume);
    this.byIdMap.clear();
    for (const item of this.indexed) {
      this.byIdMap.set(item.raw.id, item);
    }
    this.sourceLabel = sourceLabel;
    this.isCustomDataset = isCustom;
    this.cachedMeta = this.computeCatalogMeta();
  }

  private computeCatalogMeta(): CatalogMeta {
    const noteCounts = new Map<string, number>();
    const brandsSet = new Set<string>();
    const accordsSet = new Set<string>();
    const concSet = new Set<string>();
    const perfumersSet = new Set<string>();
    let minYear = Number.POSITIVE_INFINITY;
    let maxYear = Number.NEGATIVE_INFINITY;

    for (const { raw } of this.indexed) {
      brandsSet.add(raw.brand);
      concSet.add(raw.concentration);
      for (const accord of raw.mainAccords) accordsSet.add(accord);
      for (const perfumer of raw.perfumers) perfumersSet.add(perfumer);

      const seenPerPerfume = new Set<string>();
      for (const note of [...raw.topNotes, ...raw.middleNotes, ...raw.baseNotes]) {
        const key = note.trim();
        if (!key || seenPerPerfume.has(key.toLowerCase())) continue;
        seenPerPerfume.add(key.toLowerCase());
        noteCounts.set(key, (noteCounts.get(key) ?? 0) + 1);
      }

      if (raw.releaseYear !== null) {
        if (raw.releaseYear < minYear) minYear = raw.releaseYear;
        if (raw.releaseYear > maxYear) maxYear = raw.releaseYear;
      }
    }

    if (!Number.isFinite(minYear)) minYear = 1900;
    if (!Number.isFinite(maxYear)) maxYear = new Date().getFullYear();

    return {
      totalCount: this.indexed.length,
      sourceLabel: this.sourceLabel,
      isCustomDataset: this.isCustomDataset,
      allNotes: countMapToFacetItems(noteCounts),
      allBrands: Array.from(brandsSet).sort((a, b) => a.localeCompare(b)),
      allAccords: Array.from(accordsSet).sort((a, b) => a.localeCompare(b)),
      allConcentrations: Array.from(concSet).sort((a, b) => a.localeCompare(b)),
      allPerfumers: Array.from(perfumersSet).sort((a, b) => a.localeCompare(b)),
      minYear,
      maxYear,
    };
  }

  async loadCustomRecords(records: Perfume[], sourceLabel: string): Promise<CatalogMeta> {
    this.setIndex(records, sourceLabel, true);
    this.initialized = true;
    return this.cachedMeta!;
  }

  async resetToDefaultDataset(): Promise<CatalogMeta> {
    if (this.defaultRecords.length === 0) {
      this.initialized = false;
      await this.init();
    } else {
      this.setIndex(this.defaultRecords, 'Built-in Archive', false);
    }
    return this.cachedMeta!;
  }

  async getCatalogMeta(): Promise<CatalogMeta> {
    await this.init();
    return this.cachedMeta!;
  }

  async search(filters: SearchFilters): Promise<SearchResult> {
    await this.init();

    const queryNorm = normalizeText(filters.query);
    const hasQuery = queryNorm.length > 0;
    const includeNorms = filters.includeNotes.map(normalizeText).filter(Boolean);
    const excludeNorms = filters.excludeNotes.map(normalizeText).filter(Boolean);
    const brandSet = new Set(filters.brands.map(normalizeText).filter(Boolean));
    const accordNorms = filters.accords.map(normalizeText).filter(Boolean);
    const concSet = new Set(
      filters.concentrations.map(normalizeText).filter(Boolean)
    );
    const perfumerNorm = normalizeText(filters.perfumer);

    const matched: Array<{ item: IndexedPerfume; score: number }> = [];
    const brandCounts = new Map<string, number>();
    const accordCounts = new Map<string, number>();
    const concCounts = new Map<string, number>();
    const perfumerCounts = new Map<string, number>();

    // Single-pass filter + cross-filtered facet accumulation for high throughput on large datasets
    for (const item of this.indexed) {
      const score = scoreQueryMatch(item, queryNorm);
      if (score === 0) continue;

      // Base criteria: Notes + Year Range
      if (includeNorms.length > 0 || excludeNorms.length > 0) {
        const layerNotes = getNotesForLayer(item, filters.noteLayer);
        let noteOk = true;
        for (const inc of includeNorms) {
          if (!noteMatchesLayer(layerNotes, inc)) {
            noteOk = false;
            break;
          }
        }
        if (!noteOk) continue;
        for (const exc of excludeNorms) {
          if (noteMatchesLayer(layerNotes, exc)) {
            noteOk = false;
            break;
          }
        }
        if (!noteOk) continue;
      }

      if (filters.yearMin !== null || filters.yearMax !== null) {
        const year = item.raw.releaseYear;
        if (year === null) continue;
        if (filters.yearMin !== null && year < filters.yearMin) continue;
        if (filters.yearMax !== null && year > filters.yearMax) continue;
      }

      // Independent facet checks so cross-filtering requires only 1 pass over the index
      const okBrand = brandSet.size === 0 || brandSet.has(item.brandNorm);
      const okConc = concSet.size === 0 || concSet.has(item.concentrationNorm);
      const okPerfumer =
        !perfumerNorm ||
        item.perfumersNorm.some(
          (p) => p === perfumerNorm || p.includes(perfumerNorm)
        );
      let okAccords = true;
      if (accordNorms.length > 0) {
        for (const accord of accordNorms) {
          if (!item.accordsNorm.includes(accord)) {
            okAccords = false;
            break;
          }
        }
      }

      if (okAccords && okConc && okPerfumer) {
        brandCounts.set(item.raw.brand, (brandCounts.get(item.raw.brand) ?? 0) + 1);
      }
      if (okBrand && okConc && okPerfumer) {
        for (const accord of item.raw.mainAccords) {
          accordCounts.set(accord, (accordCounts.get(accord) ?? 0) + 1);
        }
      }
      if (okBrand && okAccords && okPerfumer) {
        concCounts.set(
          item.raw.concentration,
          (concCounts.get(item.raw.concentration) ?? 0) + 1
        );
      }
      if (okBrand && okAccords && okConc) {
        for (const perfumer of item.raw.perfumers) {
          perfumerCounts.set(perfumer, (perfumerCounts.get(perfumer) ?? 0) + 1);
        }
      }

      if (okBrand && okAccords && okConc && okPerfumer) {
        matched.push({ item, score });
      }
    }

    // Ensure currently selected facet values remain visible even if count is 0
    for (const b of filters.brands) {
      if (!brandCounts.has(b)) brandCounts.set(b, 0);
    }
    for (const a of filters.accords) {
      if (!accordCounts.has(a)) accordCounts.set(a, 0);
    }
    for (const c of filters.concentrations) {
      if (!concCounts.has(c)) concCounts.set(c, 0);
    }
    if (filters.perfumer && !perfumerCounts.has(filters.perfumer)) {
      perfumerCounts.set(filters.perfumer, 0);
    }

    matched.sort((a, b) => {
      switch (filters.sort) {
        case 'name-asc':
          return a.item.raw.name.localeCompare(b.item.raw.name);
        case 'brand-asc': {
          const brandCmp = a.item.raw.brand.localeCompare(b.item.raw.brand);
          return brandCmp !== 0
            ? brandCmp
            : a.item.raw.name.localeCompare(b.item.raw.name);
        }
        case 'newest': {
          const ya = a.item.raw.releaseYear ?? -1;
          const yb = b.item.raw.releaseYear ?? -1;
          if (yb !== ya) return yb - ya;
          return a.item.raw.name.localeCompare(b.item.raw.name);
        }
        case 'oldest': {
          const ya = a.item.raw.releaseYear ?? Number.POSITIVE_INFINITY;
          const yb = b.item.raw.releaseYear ?? Number.POSITIVE_INFINITY;
          if (ya !== yb) return ya - yb;
          return a.item.raw.name.localeCompare(b.item.raw.name);
        }
        case 'relevance':
        default: {
          if (hasQuery && b.score !== a.score) {
            return b.score - a.score;
          }
          if (!hasQuery) {
            const aPhoto = a.item.raw.imageUrl ? 1 : 0;
            const bPhoto = b.item.raw.imageUrl ? 1 : 0;
            if (bPhoto !== aPhoto) return bPhoto - aPhoto;
          }
          const brandCmp = a.item.raw.brand.localeCompare(b.item.raw.brand);
          return brandCmp !== 0
            ? brandCmp
            : a.item.raw.name.localeCompare(b.item.raw.name);
        }
      }
    });

    const total = matched.length;
    const pageSize = Math.max(1, filters.pageSize);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, filters.page), totalPages);
    const start = (safePage - 1) * pageSize;
    const items = matched.slice(start, start + pageSize).map((m) => m.item.raw);

    const facets: FacetCounts = {
      brands: countMapToFacetItems(brandCounts),
      accords: countMapToFacetItems(accordCounts),
      concentrations: countMapToFacetItems(concCounts),
      perfumers: countMapToFacetItems(perfumerCounts),
    };

    return {
      items,
      total,
      page: safePage,
      pageSize,
      totalPages,
      facets,
    };
  }

  async suggest(query: string, limit = 8): Promise<OmniboxSuggestion[]> {
    await this.init();
    const q = normalizeText(query);
    if (!q) return [];

    const suggestions: OmniboxSuggestion[] = [];
    const meta = this.cachedMeta!;

    // 1. Top fragrance matches (up to 4)
    const perfumeMatches = this.indexed
      .map((item) => ({ item, score: scoreQueryMatch(item, q) }))
      .filter((m) => m.score > 0 && (m.item.nameNorm.includes(q) || m.item.brandNorm.includes(q)))
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    for (const { item } of perfumeMatches) {
      suggestions.push({
        type: 'perfume',
        label: item.raw.name,
        sublabel: `${item.raw.brand}${item.raw.releaseYear ? ` · ${item.raw.releaseYear}` : ''}`,
        value: item.raw.name,
        perfumeId: item.raw.id,
      });
    }

    // 2. Matching brands (up to 2)
    const brandMatches = meta.allBrands
      .filter((b) => normalizeText(b).includes(q))
      .slice(0, 2);
    for (const brand of brandMatches) {
      suggestions.push({
        type: 'brand',
        label: brand,
        sublabel: 'House',
        value: brand,
      });
    }

    // 3. Matching notes (up to 3)
    const noteMatches = meta.allNotes
      .filter((n) => normalizeText(n.value).includes(q))
      .slice(0, 3);
    for (const note of noteMatches) {
      suggestions.push({
        type: 'note',
        label: note.value,
        sublabel: `Note · ${note.count} ${note.count === 1 ? 'entry' : 'entries'}`,
        value: note.value,
      });
    }

    // 4. Matching perfumers (up to 2)
    const perfumerMatches = meta.allPerfumers
      .filter((p) => normalizeText(p).includes(q))
      .slice(0, 2);
    for (const perfumer of perfumerMatches) {
      suggestions.push({
        type: 'perfumer',
        label: perfumer,
        sublabel: 'Perfumer',
        value: perfumer,
      });
    }

    // 5. Matching accords (up to 2)
    const accordMatches = meta.allAccords
      .filter((a) => normalizeText(a).includes(q))
      .slice(0, 2);
    for (const accord of accordMatches) {
      suggestions.push({
        type: 'accord',
        label: accord,
        sublabel: 'Main Accord',
        value: accord,
      });
    }

    return suggestions.slice(0, limit);
  }

  async getById(id: string): Promise<Perfume | null> {
    await this.init();
    return this.byIdMap.get(id)?.raw ?? null;
  }

  async getSimilar(id: string, limit = 4): Promise<SimilarFragranceMatch[]> {
    await this.init();
    const target = this.byIdMap.get(id);
    if (!target) return [];

    const targetNotesMap = new Map<string, string>();
    for (const n of [...target.raw.topNotes, ...target.raw.middleNotes, ...target.raw.baseNotes]) {
      targetNotesMap.set(normalizeText(n), n);
    }
    const targetAccordsMap = new Map<string, string>();
    for (const a of target.raw.mainAccords) {
      targetAccordsMap.set(normalizeText(a), a);
    }

    const candidates: SimilarFragranceMatch[] = [];

    for (const candidate of this.indexed) {
      if (candidate.raw.id === id) continue;

      const sharedNotes: string[] = [];
      const seenNotes = new Set<string>();
      for (const note of [
        ...candidate.raw.topNotes,
        ...candidate.raw.middleNotes,
        ...candidate.raw.baseNotes,
      ]) {
        const key = normalizeText(note);
        if (targetNotesMap.has(key) && !seenNotes.has(key)) {
          seenNotes.add(key);
          sharedNotes.push(targetNotesMap.get(key)!);
        }
      }

      const sharedAccords: string[] = [];
      for (const accord of candidate.raw.mainAccords) {
        const key = normalizeText(accord);
        if (targetAccordsMap.has(key)) {
          sharedAccords.push(targetAccordsMap.get(key)!);
        }
      }

      if (sharedNotes.length === 0 && sharedAccords.length === 0) continue;

      const noteUnion = new Set([
        ...target.allNotesNorm,
        ...candidate.allNotesNorm,
      ]).size;
      const accordUnion = new Set([
        ...target.accordsNorm,
        ...candidate.accordsNorm,
      ]).size;

      const noteJaccard = noteUnion > 0 ? sharedNotes.length / noteUnion : 0;
      const accordJaccard = accordUnion > 0 ? sharedAccords.length / accordUnion : 0;

      // Weighted score: shared notes (65%) + shared accords (35%) + small bonus for raw note overlap
      const score =
        noteJaccard * 0.65 +
        accordJaccard * 0.35 +
        Math.min(sharedNotes.length, 6) * 0.025;

      candidates.push({
        perfume: candidate.raw,
        score,
        sharedNotes,
        sharedAccords,
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates.slice(0, limit);
  }
}

export const searchEngine: FragranceSearchEngine = new SqlJsHttpvfsSearchEngine({
  configUrl: '/db/config.json',
  workerUrl: '/sqlite/sqlite.worker.js',
  wasmUrl: '/sqlite/sql-wasm.wasm',
  fallbackEngineFactory: () => new StaticJsonSearchEngine('/data/perfumes.json'),
});
