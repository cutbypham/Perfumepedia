import type { Perfume } from '../types/perfume';

export interface ParseDatasetResult {
  records: Perfume[];
  skippedRows: number;
  warnings: string[];
}

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

/**
 * Splits a multi-value CSV cell (e.g. "Bergamot, Lemon, Cedar" or "['Bergamot', 'Lemon']" or "Bergamot; Lemon")
 * into clean deduplicated strings.
 */
export function parseListField(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return dedupeTrimmed(raw.map((v) => String(v ?? '')));
  }
  if (typeof raw !== 'string') {
    return [];
  }
  const trimmed = raw.trim();
  if (!trimmed || /^(n\/a|none|null|-|unknown)$/i.test(trimmed)) {
    return [];
  }

  // Handle JSON-like array strings e.g. ["Woody", "Citrus"] or ['Woody', 'Citrus']
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1);
    const items = inner
      .split(',')
      .map((item) => item.trim().replace(/^['"]|['"]$/g, ''));
    return dedupeTrimmed(items);
  }

  // Prefer pipe or semicolon delimiter if present, otherwise comma
  const delimiter = trimmed.includes('|')
    ? '|'
    : trimmed.includes(';')
      ? ';'
      : ',';

  return dedupeTrimmed(trimmed.split(delimiter));
}

function dedupeTrimmed(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    const clean = val.trim().replace(/\s+/g, ' ');
    if (!clean || /^(n\/a|none|null|-)$/i.test(clean)) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

function parseReleaseYear(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const rounded = Math.trunc(raw);
    return rounded >= 1700 && rounded <= 2100 ? rounded : null;
  }
  if (typeof raw === 'string') {
    const match = raw.trim().match(/\b(1[7-9]\d{2}|20\d{2}|2100)\b/);
    if (match) {
      return Number.parseInt(match[1], 10);
    }
  }
  return null;
}

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, escaped quotes, and multiline cells.
 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  // Strip UTF-8 BOM if present
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (next === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (char === '\n' || char === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

function normalizeHeaderKey(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const COLUMN_ALIASES = {
  id: ['id', 'slug', 'urlslug'],
  brand: ['brand', 'house', 'designer', 'maison'],
  name: ['name', 'perfume', 'title', 'fragrance'],
  releaseYear: ['releaseyear', 'year', 'launchyear', 'released'],
  concentration: ['concentration', 'type', 'strength', 'flankerconcentration'],
  mainAccords: ['mainaccords', 'accords', 'mainaccord', 'olfactivefamilies'],
  topNotes: ['topnotes', 'top', 'headnotes', 'head'],
  middleNotes: ['middlenotes', 'middle', 'heartnotes', 'heart'],
  baseNotes: ['basenotes', 'base', 'drydownnotes'],
  perfumers: ['perfumers', 'perfumer', 'nose', 'noses', 'creators'],
  imageUrl: [
    'imageurl',
    'image',
    'img',
    'imgurl',
    'photo',
    'photourl',
    'picture',
    'bottleimage',
    'bottleurl',
    'thumbnail',
  ],
} as const;

export function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /^(n\/a|none|null|-)$/i.test(trimmed)) return null;
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? null : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function buildColumnMap(headers: string[]): Record<keyof typeof COLUMN_ALIASES, number> {
  const normalized = headers.map(normalizeHeaderKey);
  const map = {} as Record<keyof typeof COLUMN_ALIASES, number>;
  (Object.keys(COLUMN_ALIASES) as Array<keyof typeof COLUMN_ALIASES>).forEach((field) => {
    const aliases = COLUMN_ALIASES[field] as readonly string[];
    map[field] = normalized.findIndex((h) => aliases.includes(h));
  });
  return map;
}

export function normalizePerfumeRecord(
  raw: Record<string, unknown>,
  usedIds: Set<string>,
  fallbackIndex: number
): Perfume | null {
  const name = String(raw.name ?? '').trim();
  const brand = String(raw.brand ?? '').trim();
  if (!name || !brand) {
    return null;
  }

  const concentration =
    String(raw.concentration ?? '').trim() || 'Eau de Parfum';
  const releaseYear = parseReleaseYear(raw.releaseYear);

  const rawId = String(raw.id ?? '').trim();
  const baseSlug =
    slugify(rawId || `${brand}-${name}-${concentration}`) ||
    `fragrance-${fallbackIndex + 1}`;
  let id = baseSlug;
  let suffix = 2;
  while (usedIds.has(id)) {
    id = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
  usedIds.add(id);

  return {
    id,
    brand,
    name,
    releaseYear,
    concentration,
    mainAccords: parseListField(raw.mainAccords),
    topNotes: parseListField(raw.topNotes),
    middleNotes: parseListField(raw.middleNotes),
    baseNotes: parseListField(raw.baseNotes),
    perfumers: parseListField(raw.perfumers),
    imageUrl: sanitizeImageUrl(raw.imageUrl),
  };
}

export function parseCsvDataset(csvText: string): ParseDatasetResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('CSV must include a header row and at least one fragrance record.');
  }

  const headers = rows[0];
  const col = buildColumnMap(headers);
  if (col.name === -1 || col.brand === -1) {
    throw new Error(
      'CSV is missing required "Brand" and "Name" columns. Check your header names.'
    );
  }

  const records: Perfume[] = [];
  const usedIds = new Set<string>();
  let skippedRows = 0;

  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    const read = (idx: number) => (idx >= 0 && idx < r.length ? r[idx] : '');

    const record = normalizePerfumeRecord(
      {
        id: read(col.id),
        brand: read(col.brand),
        name: read(col.name),
        releaseYear: read(col.releaseYear),
        concentration: read(col.concentration),
        mainAccords: read(col.mainAccords),
        topNotes: read(col.topNotes),
        middleNotes: read(col.middleNotes),
        baseNotes: read(col.baseNotes),
        perfumers: read(col.perfumers),
        imageUrl: read(col.imageUrl),
      },
      usedIds,
      i - 1
    );

    if (record) {
      records.push(record);
    } else {
      skippedRows += 1;
    }
  }

  if (records.length === 0) {
    throw new Error('No valid fragrance rows with both Brand and Name were found.');
  }

  const warnings: string[] = [];
  if (skippedRows > 0) {
    warnings.push(`Skipped ${skippedRows} incomplete row${skippedRows === 1 ? '' : 's'}.`);
  }

  return { records, skippedRows, warnings };
}

export function parseJsonDataset(jsonText: string): ParseDatasetResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON syntax. Please check the file formatting.');
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { perfumes?: unknown }).perfumes)
      ? (parsed as { perfumes: unknown[] }).perfumes
      : null;

  if (!rawList) {
    throw new Error('JSON must be an array of perfume objects (or { "perfumes": [...] }).');
  }

  const records: Perfume[] = [];
  const usedIds = new Set<string>();
  let skippedRows = 0;

  rawList.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      skippedRows += 1;
      return;
    }
    const obj = entry as Record<string, unknown>;
    const record = normalizePerfumeRecord(
      {
        id: obj.id ?? obj.slug,
        brand: obj.brand ?? obj.Brand ?? obj.house,
        name: obj.name ?? obj.Name ?? obj.perfume,
        releaseYear: obj.releaseYear ?? obj['Release Year'] ?? obj.year,
        concentration: obj.concentration ?? obj.Concentration,
        mainAccords: obj.mainAccords ?? obj['Main Accords'] ?? obj.accords,
        topNotes: obj.topNotes ?? obj['Top Notes'] ?? obj.top,
        middleNotes: obj.middleNotes ?? obj['Middle Notes'] ?? obj['Heart Notes'] ?? obj.middle,
        baseNotes: obj.baseNotes ?? obj['Base Notes'] ?? obj.base,
        perfumers: obj.perfumers ?? obj.Perfumers ?? obj.perfumer,
        imageUrl:
          obj.imageUrl ??
          obj.image_url ??
          obj['Image URL'] ??
          obj.Image ??
          obj.image,
      },
      usedIds,
      idx
    );
    if (record) {
      records.push(record);
    } else {
      skippedRows += 1;
    }
  });

  if (records.length === 0) {
    throw new Error('No valid perfume entries with brand and name found in JSON.');
  }

  const warnings: string[] = [];
  if (skippedRows > 0) {
    warnings.push(`Skipped ${skippedRows} invalid entr${skippedRows === 1 ? 'y' : 'ies'}.`);
  }

  return { records, skippedRows, warnings };
}
