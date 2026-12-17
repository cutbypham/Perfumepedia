import type {
  FacetItem,
  Perfume,
  SearchFilters,
  SimilarFragranceMatch,
} from '../types/perfume';

export type SqlParam = string | number | null;

export interface ParameterizedSql {
  sql: string;
  params: SqlParam[];
}

export interface PerfumeDbRow {
  pk: number;
  id: string;
  brand: string;
  name: string;
  release_year: number | null;
  concentration: string;
  main_accords_json: string;
  top_notes_json: string;
  middle_notes_json: string;
  base_notes_json: string;
  perfumers_json: string;
  image_url: string | null;
}

export function normalizeSqlText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Escapes arbitrary user input into a safe SQLite FTS4 prefix MATCH expression.
 * Example: "chanel berg" -> "chanel* berg*"
 */
export function buildFtsMatchExpression(query: string): string | null {
  const norm = normalizeSqlText(query);
  if (!norm) return null;
  const tokens = norm
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return null;
  return tokens.map((token) => `${token}*`).join(' ');
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}

export function rowToPerfume(row: PerfumeDbRow): Perfume {
  return {
    id: row.id,
    brand: row.brand,
    name: row.name,
    releaseYear: row.release_year === null || row.release_year === undefined ? null : Number(row.release_year),
    concentration: row.concentration,
    mainAccords: parseJsonStringArray(row.main_accords_json),
    topNotes: parseJsonStringArray(row.top_notes_json),
    middleNotes: parseJsonStringArray(row.middle_notes_json),
    baseNotes: parseJsonStringArray(row.base_notes_json),
    perfumers: parseJsonStringArray(row.perfumers_json),
    imageUrl: row.image_url ?? null,
  };
}

export type FacetDimension = 'brand' | 'accord' | 'concentration' | 'perfumer';

export function isUnfilteredSearch(filters: SearchFilters): boolean {
  return (
    !normalizeSqlText(filters.query) &&
    filters.includeNotes.length === 0 &&
    filters.excludeNotes.length === 0 &&
    filters.brands.length === 0 &&
    filters.accords.length === 0 &&
    filters.concentrations.length === 0 &&
    !normalizeSqlText(filters.perfumer) &&
    filters.yearMin === null &&
    filters.yearMax === null
  );
}

/**
 * Builds the WHERE clause and bound parameters for the perfumes table (aliased as `p`).
 * Optionally omits one facet dimension so cross-filtered facet counts exclude their own selection.
 */
export function buildWhereClause(
  filters: SearchFilters,
  omitFacet?: FacetDimension
): { whereSql: string; params: SqlParam[] } {
  const clauses: string[] = [];
  const params: SqlParam[] = [];

  const queryNorm = normalizeSqlText(filters.query);
  if (queryNorm) {
    const ftsExpr = buildFtsMatchExpression(queryNorm);
    if (ftsExpr) {
      clauses.push(
        'p.pk IN (SELECT docid FROM perfumes_fts WHERE perfumes_fts MATCH ?)'
      );
      params.push(ftsExpr);
    } else {
      clauses.push("p.search_blob LIKE ? ESCAPE '\\'");
      params.push(`%${escapeLikePattern(queryNorm)}%`);
    }
  }

  const includeNorms = filters.includeNotes
    .map(normalizeSqlText)
    .filter(Boolean);
  const excludeNorms = filters.excludeNotes
    .map(normalizeSqlText)
    .filter(Boolean);

  for (const inc of includeNorms) {
    const escaped = `%${escapeLikePattern(inc)}%`;
    if (filters.noteLayer !== 'any') {
      clauses.push(
        "p.pk IN (SELECT pn.perfume_pk FROM perfume_notes pn WHERE pn.layer = ? AND pn.note_norm IN (SELECT mf.value_norm FROM meta_facets mf WHERE mf.facet_type = 'note' AND (mf.value_norm = ? OR mf.value_norm LIKE ? ESCAPE '\\')))"
      );
      params.push(filters.noteLayer, inc, escaped);
    } else {
      clauses.push(
        "p.pk IN (SELECT pn.perfume_pk FROM perfume_notes pn WHERE pn.note_norm IN (SELECT mf.value_norm FROM meta_facets mf WHERE mf.facet_type = 'note' AND (mf.value_norm = ? OR mf.value_norm LIKE ? ESCAPE '\\')))"
      );
      params.push(inc, escaped);
    }
  }

  for (const exc of excludeNorms) {
    const escaped = `%${escapeLikePattern(exc)}%`;
    if (filters.noteLayer !== 'any') {
      clauses.push(
        "p.pk NOT IN (SELECT pn.perfume_pk FROM perfume_notes pn WHERE pn.layer = ? AND pn.note_norm IN (SELECT mf.value_norm FROM meta_facets mf WHERE mf.facet_type = 'note' AND (mf.value_norm = ? OR mf.value_norm LIKE ? ESCAPE '\\')))"
      );
      params.push(filters.noteLayer, exc, escaped);
    } else {
      clauses.push(
        "p.pk NOT IN (SELECT pn.perfume_pk FROM perfume_notes pn WHERE pn.note_norm IN (SELECT mf.value_norm FROM meta_facets mf WHERE mf.facet_type = 'note' AND (mf.value_norm = ? OR mf.value_norm LIKE ? ESCAPE '\\')))"
      );
      params.push(exc, escaped);
    }
  }

  if (filters.yearMin !== null || filters.yearMax !== null) {
    clauses.push('p.release_year IS NOT NULL');
    if (filters.yearMin !== null) {
      clauses.push('p.release_year >= ?');
      params.push(filters.yearMin);
    }
    if (filters.yearMax !== null) {
      clauses.push('p.release_year <= ?');
      params.push(filters.yearMax);
    }
  }

  if (omitFacet !== 'brand' && filters.brands.length > 0) {
    const brandNorms = filters.brands.map(normalizeSqlText).filter(Boolean);
    if (brandNorms.length > 0) {
      clauses.push(
        `p.brand_norm IN (${brandNorms.map(() => '?').join(', ')})`
      );
      params.push(...brandNorms);
    }
  }

  if (omitFacet !== 'concentration' && filters.concentrations.length > 0) {
    const concNorms = filters.concentrations
      .map(normalizeSqlText)
      .filter(Boolean);
    if (concNorms.length > 0) {
      clauses.push(
        `p.concentration_norm IN (${concNorms.map(() => '?').join(', ')})`
      );
      params.push(...concNorms);
    }
  }

  if (omitFacet !== 'accord' && filters.accords.length > 0) {
    const accordNorms = filters.accords.map(normalizeSqlText).filter(Boolean);
    for (const accord of accordNorms) {
      clauses.push(
        'p.pk IN (SELECT pa.perfume_pk FROM perfume_accords pa WHERE pa.accord_norm = ?)'
      );
      params.push(accord);
    }
  }

  if (omitFacet !== 'perfumer') {
    const perfumerNorm = normalizeSqlText(filters.perfumer);
    if (perfumerNorm) {
      const escaped = `%${escapeLikePattern(perfumerNorm)}%`;
      clauses.push(
        "p.pk IN (SELECT pp.perfume_pk FROM perfume_perfumers pp WHERE pp.perfumer_norm IN (SELECT mf.value_norm FROM meta_facets mf WHERE mf.facet_type = 'perfumer' AND (mf.value_norm = ? OR mf.value_norm LIKE ? ESCAPE '\\')))"
      );
      params.push(perfumerNorm, escaped);
    }
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  return { whereSql, params };
}

export function buildCountQuery(filters: SearchFilters): ParameterizedSql {
  const { whereSql, params } = buildWhereClause(filters);
  return {
    sql: `SELECT COUNT(*) AS total FROM perfumes p ${whereSql}`,
    params,
  };
}

export function buildItemsQuery(
  filters: SearchFilters,
  safePage: number,
  pageSize: number
): ParameterizedSql {
  const { whereSql, params } = buildWhereClause(filters);
  const queryNorm = normalizeSqlText(filters.query);
  const orderParams: SqlParam[] = [];
  let orderBySql: string;

  switch (filters.sort) {
    case 'name-asc':
      orderBySql = 'ORDER BY p.name_norm ASC, p.brand_norm ASC';
      break;
    case 'brand-asc':
      orderBySql = 'ORDER BY p.brand_norm ASC, p.name_norm ASC';
      break;
    case 'newest':
      orderBySql =
        'ORDER BY CASE WHEN p.release_year IS NULL THEN 1 ELSE 0 END ASC, p.release_year DESC, p.name_norm ASC';
      break;
    case 'oldest':
      orderBySql =
        'ORDER BY CASE WHEN p.release_year IS NULL THEN 1 ELSE 0 END ASC, p.release_year ASC, p.name_norm ASC';
      break;
    case 'relevance':
    default: {
      if (queryNorm) {
        const prefix = `${escapeLikePattern(queryNorm)}%`;
        const contains = `%${escapeLikePattern(queryNorm)}%`;
        orderBySql = `ORDER BY (
          CASE WHEN p.name_norm = ? THEN 200
               WHEN p.name_norm LIKE ? ESCAPE '\\' THEN 120
               WHEN p.name_norm LIKE ? ESCAPE '\\' THEN 75
               ELSE 0 END
          + CASE WHEN p.brand_norm = ? THEN 110
                 WHEN p.brand_norm LIKE ? ESCAPE '\\' THEN 80
                 WHEN p.brand_norm LIKE ? ESCAPE '\\' THEN 50
                 ELSE 0 END
        ) DESC, p.has_image DESC, p.brand_norm ASC, p.name_norm ASC`;
        orderParams.push(
          queryNorm,
          prefix,
          contains,
          queryNorm,
          prefix,
          contains
        );
      } else {
        orderBySql =
          'ORDER BY p.has_image DESC, p.brand_norm ASC, p.name_norm ASC';
      }
      break;
    }
  }

  const offset = (safePage - 1) * pageSize;
  const sql = `
    SELECT
      p.pk, p.id, p.brand, p.name, p.release_year, p.concentration,
      p.main_accords_json, p.top_notes_json, p.middle_notes_json,
      p.base_notes_json, p.perfumers_json, p.image_url
    FROM perfumes p
    ${whereSql}
    ${orderBySql}
    LIMIT ? OFFSET ?
  `;

  return {
    sql,
    params: [...params, ...orderParams, pageSize, offset],
  };
}

export function buildFacetQueries(filters: SearchFilters): Record<FacetDimension, ParameterizedSql> {
  if (isUnfilteredSearch(filters)) {
    return {
      brand: {
        sql: "SELECT value, count FROM meta_facets WHERE facet_type = 'brand' ORDER BY count DESC, value ASC LIMIT 400",
        params: [],
      },
      accord: {
        sql: "SELECT value, count FROM meta_facets WHERE facet_type = 'accord' ORDER BY count DESC, value ASC LIMIT 120",
        params: [],
      },
      concentration: {
        sql: "SELECT value, count FROM meta_facets WHERE facet_type = 'concentration' ORDER BY count DESC, value ASC LIMIT 80",
        params: [],
      },
      perfumer: {
        sql: "SELECT value, count FROM meta_facets WHERE facet_type = 'perfumer' ORDER BY count DESC, value ASC LIMIT 300",
        params: [],
      },
    };
  }

  const brandWhere = buildWhereClause(filters, 'brand');
  const accordWhere = buildWhereClause(filters, 'accord');
  const concWhere = buildWhereClause(filters, 'concentration');
  const perfumerWhere = buildWhereClause(filters, 'perfumer');

  return {
    brand: {
      sql: `
        SELECT p.brand AS value, COUNT(*) AS count
        FROM perfumes p
        ${brandWhere.whereSql}
        GROUP BY p.brand_norm
        ORDER BY count DESC, value ASC
        LIMIT 400
      `,
      params: brandWhere.params,
    },
    accord: {
      sql: `
        SELECT pa.accord AS value, COUNT(*) AS count
        FROM perfume_accords pa
        INNER JOIN perfumes p ON p.pk = pa.perfume_pk
        ${accordWhere.whereSql}
        GROUP BY pa.accord_norm
        ORDER BY count DESC, value ASC
        LIMIT 120
      `,
      params: accordWhere.params,
    },
    concentration: {
      sql: `
        SELECT p.concentration AS value, COUNT(*) AS count
        FROM perfumes p
        ${concWhere.whereSql}
        GROUP BY p.concentration_norm
        ORDER BY count DESC, value ASC
        LIMIT 80
      `,
      params: concWhere.params,
    },
    perfumer: {
      sql: `
        SELECT pp.perfumer AS value, COUNT(*) AS count
        FROM perfume_perfumers pp
        INNER JOIN perfumes p ON p.pk = pp.perfume_pk
        ${perfumerWhere.whereSql}
        GROUP BY pp.perfumer_norm
        ORDER BY count DESC, value ASC
        LIMIT 300
      `,
      params: perfumerWhere.params,
    },
  };
}

export function mergeSelectedFacets(
  rows: Array<{ value: string; count: number }>,
  selectedValues: string[]
): FacetItem[] {
  const out: FacetItem[] = rows.map((r) => ({
    value: String(r.value),
    count: Number(r.count),
  }));
  const seen = new Set(out.map((item) => normalizeSqlText(item.value)));
  for (const selected of selectedValues) {
    const clean = selected.trim();
    if (!clean) continue;
    const norm = normalizeSqlText(clean);
    if (!seen.has(norm)) {
      seen.add(norm);
      out.push({ value: clean, count: 0 });
    }
  }
  return out;
}

export function buildPerfumeSuggestionQuery(
  query: string,
  limit = 4
): ParameterizedSql | null {
  const norm = normalizeSqlText(query);
  if (!norm) return null;
  const ftsExpr = buildFtsMatchExpression(norm);
  const prefix = `${escapeLikePattern(norm)}%`;
  const contains = `%${escapeLikePattern(norm)}%`;

  if (ftsExpr) {
    return {
      sql: `
        SELECT p.id, p.name, p.brand, p.release_year
        FROM perfumes p
        WHERE p.pk IN (SELECT docid FROM perfumes_fts WHERE perfumes_fts MATCH ?)
          AND (p.name_norm LIKE ? ESCAPE '\\' OR p.brand_norm LIKE ? ESCAPE '\\')
        ORDER BY (
          CASE WHEN p.name_norm = ? THEN 200
               WHEN p.name_norm LIKE ? ESCAPE '\\' THEN 120
               WHEN p.name_norm LIKE ? ESCAPE '\\' THEN 75
               ELSE 0 END
          + CASE WHEN p.brand_norm = ? THEN 110
                 WHEN p.brand_norm LIKE ? ESCAPE '\\' THEN 80
                 ELSE 0 END
        ) DESC, p.has_image DESC, p.name_norm ASC
        LIMIT ?
      `,
      params: [
        ftsExpr,
        contains,
        contains,
        norm,
        prefix,
        contains,
        norm,
        prefix,
        limit,
      ],
    };
  }

  return {
    sql: `
      SELECT p.id, p.name, p.brand, p.release_year
      FROM perfumes p
      WHERE p.name_norm LIKE ? ESCAPE '\\' OR p.brand_norm LIKE ? ESCAPE '\\'
      ORDER BY p.has_image DESC, p.name_norm ASC
      LIMIT ?
    `,
    params: [contains, contains, limit],
  };
}

export function buildMetaFacetSuggestionQuery(
  facetType: 'brand' | 'note' | 'perfumer' | 'accord',
  query: string,
  limit: number
): ParameterizedSql | null {
  const norm = normalizeSqlText(query);
  if (!norm) return null;
  const prefix = `${escapeLikePattern(norm)}%`;
  const contains = `%${escapeLikePattern(norm)}%`;

  return {
    sql: `
      SELECT value, count
      FROM meta_facets
      WHERE facet_type = ? AND value_norm LIKE ? ESCAPE '\\'
      ORDER BY CASE WHEN value_norm LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END ASC, count DESC, value ASC
      LIMIT ?
    `,
    params: [facetType, contains, prefix, limit],
  };
}

/**
 * Builds an indexed candidate query for similar fragrances using the normalized
 * perfume_notes and perfume_accords junction tables (avoids full-table scans on 231k+ rows).
 */
export function buildSimilarCandidatesQuery(
  target: Perfume,
  candidatePoolLimit = 28
): ParameterizedSql | null {
  const uniqueNotes = Array.from(
    new Set(
      [...target.topNotes, ...target.middleNotes, ...target.baseNotes]
        .map(normalizeSqlText)
        .filter(Boolean)
    )
  );
  const uniqueAccords = Array.from(
    new Set(target.mainAccords.map(normalizeSqlText).filter(Boolean))
  );

  if (uniqueNotes.length === 0 && uniqueAccords.length === 0) {
    return null;
  }

  const parts: string[] = [];
  const params: SqlParam[] = [];

  if (uniqueNotes.length > 0) {
    parts.push(`
      SELECT pn.perfume_pk AS perfume_pk, COUNT(DISTINCT pn.note_norm) * 3 AS overlap_score
      FROM perfume_notes pn
      WHERE pn.note_norm IN (${uniqueNotes.map(() => '?').join(', ')})
      GROUP BY pn.perfume_pk
    `);
    params.push(...uniqueNotes);
  }

  if (uniqueAccords.length > 0) {
    parts.push(`
      SELECT pa.perfume_pk AS perfume_pk, COUNT(DISTINCT pa.accord_norm) * 2 AS overlap_score
      FROM perfume_accords pa
      WHERE pa.accord_norm IN (${uniqueAccords.map(() => '?').join(', ')})
      GROUP BY pa.perfume_pk
    `);
    params.push(...uniqueAccords);
  }

  params.push(target.id, candidatePoolLimit);

  return {
    sql: `
      WITH overlap AS (
        SELECT perfume_pk, SUM(overlap_score) AS total_overlap
        FROM (
          ${parts.join('\n UNION ALL \n')}
        )
        GROUP BY perfume_pk
      )
      SELECT
        p.pk, p.id, p.brand, p.name, p.release_year, p.concentration,
        p.main_accords_json, p.top_notes_json, p.middle_notes_json,
        p.base_notes_json, p.perfumers_json, p.image_url
      FROM overlap o
      INNER JOIN perfumes p ON p.pk = o.perfume_pk
      WHERE p.id != ?
      ORDER BY o.total_overlap DESC, p.has_image DESC, p.name_norm ASC
      LIMIT ?
    `,
    params,
  };
}

/**
 * Ranks SQLite candidate rows using exact Jaccard + weighted note/accord overlap
 * so similarity scoring matches StaticJsonSearchEngine identically.
 */
export function rankSimilarCandidates(
  target: Perfume,
  candidates: Perfume[],
  limit = 4
): SimilarFragranceMatch[] {
  const targetNotesMap = new Map<string, string>();
  for (const n of [...target.topNotes, ...target.middleNotes, ...target.baseNotes]) {
    const key = normalizeSqlText(n);
    if (key && !targetNotesMap.has(key)) targetNotesMap.set(key, n);
  }
  const targetAccordsMap = new Map<string, string>();
  for (const a of target.mainAccords) {
    const key = normalizeSqlText(a);
    if (key && !targetAccordsMap.has(key)) targetAccordsMap.set(key, a);
  }

  const matches: SimilarFragranceMatch[] = [];

  for (const candidate of candidates) {
    if (candidate.id === target.id) continue;

    const candidateNotesSet = new Set<string>();
    const sharedNotes: string[] = [];
    const seenSharedNotes = new Set<string>();

    for (const note of [
      ...candidate.topNotes,
      ...candidate.middleNotes,
      ...candidate.baseNotes,
    ]) {
      const key = normalizeSqlText(note);
      if (!key) continue;
      candidateNotesSet.add(key);
      if (targetNotesMap.has(key) && !seenSharedNotes.has(key)) {
        seenSharedNotes.add(key);
        sharedNotes.push(targetNotesMap.get(key)!);
      }
    }

    const candidateAccordsSet = new Set<string>();
    const sharedAccords: string[] = [];
    for (const accord of candidate.mainAccords) {
      const key = normalizeSqlText(accord);
      if (!key) continue;
      candidateAccordsSet.add(key);
      if (targetAccordsMap.has(key)) {
        sharedAccords.push(targetAccordsMap.get(key)!);
      }
    }

    if (sharedNotes.length === 0 && sharedAccords.length === 0) continue;

    const noteUnion = new Set([
      ...targetNotesMap.keys(),
      ...candidateNotesSet.values(),
    ]).size;
    const accordUnion = new Set([
      ...targetAccordsMap.keys(),
      ...candidateAccordsSet.values(),
    ]).size;

    const noteJaccard = noteUnion > 0 ? sharedNotes.length / noteUnion : 0;
    const accordJaccard = accordUnion > 0 ? sharedAccords.length / accordUnion : 0;
    const score =
      noteJaccard * 0.65 +
      accordJaccard * 0.35 +
      Math.min(sharedNotes.length, 6) * 0.025;

    matches.push({
      perfume: candidate,
      score,
      sharedNotes,
      sharedAccords,
    });
  }

  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, limit);
}
