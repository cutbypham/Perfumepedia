import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseCsvRows, parseListField, slugify } from '../src/lib/csvParser';
import type { Perfume } from '../src/types/perfume';

const SCENTO_CSV_URL =
  'https://huggingface.co/datasets/scento/perfume-database/resolve/main/perfumes.csv';
const DOEVENT_JSONL_URL =
  'https://huggingface.co/datasets/doevent/perfume/resolve/main/perfumes.jsonl';

function normKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function titleCaseWord(word: string): string {
  if (!word) return '';
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function normalizeConcentration(raw: string | undefined, name: string): string {
  const src = `${raw ?? ''} ${name}`.toLowerCase();
  if (/extrait|parfum extrait|pure parfum/i.test(src)) return 'Extrait de Parfum';
  if (/eau de toilette|\bedt\b/i.test(src)) return 'Eau de Toilette';
  if (/eau de cologne|\bedc\b|\bcologne\b/i.test(src)) return 'Eau de Cologne';
  if (/eau fraiche|eau fraîche/i.test(src)) return 'Eau Fraîche';
  if (/eau de parfum|\bedp\b/i.test(src)) return 'Eau de Parfum';
  if (/\bparfum\b|\belixir\b/i.test(src)) return 'Parfum';
  return 'Eau de Parfum';
}

const ACCORD_NORMALIZATION: Array<[RegExp, string]> = [
  [/wood|woody|cedar|sandal/i, 'Woody'],
  [/amber|oriental|ambery|resinous|balsam/i, 'Amber'],
  [/floral|flower|white bloom|petal|rose/i, 'Floral'],
  [/citrus|citrusy|hesperidic/i, 'Citrus'],
  [/spic/i, 'Spicy'],
  [/fresh|fresher|clean|crisp/i, 'Fresh'],
  [/aromatic|herb|lavender/i, 'Aromatic'],
  [/sweet|gourmand|velvet sweet/i, 'Sweet'],
  [/powder/i, 'Powdery'],
  [/fruit|orchard/i, 'Fruity'],
  [/leather|suede/i, 'Leather'],
  [/green|leaf|moss/i, 'Green'],
  [/chypre/i, 'Chypre'],
  [/fougere|fougère/i, 'Fougère'],
  [/aquatic|marine|water|ozonic/i, 'Aquatic'],
  [/musk/i, 'Musky'],
  [/earth|root|vetiver|patchouli/i, 'Earthy'],
  [/smok|incense/i, 'Smoky'],
  [/vanilla/i, 'Vanilla'],
  [/oud|agarwood/i, 'Oud'],
  [/warm/i, 'Warm'],
  [/creamy|lactonic/i, 'Creamy'],
];

function extractAccords(rawTokens: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const token of rawTokens) {
    const clean = token.trim();
    if (!clean) continue;
    for (const [pattern, canonical] of ACCORD_NORMALIZATION) {
      if (pattern.test(clean) && !seen.has(canonical)) {
        seen.add(canonical);
        out.push(canonical);
        if (out.length >= 4) return out;
      }
    }
  }
  return out.length > 0 ? out : ['Aromatic'];
}

const TOP_NOTE_RE =
  /bergamot|lemon|lime|mandarin|orange|grapefruit|yuzu|citron|citrus|petitgrain|neroli|apple|pear|peach|pineapple|mango|cherry|plum|currant|berry|berries|raspberry|melon|lychee|rhubarb|apricot|pomegranate|aldehyde|mint|basil|lavender|rosemary|sage|thyme|verbena|pink pepper|cardamom|ginger|juniper|eucalyptus|sea|marine|salt|ozon|aquatic|green|fig leaf|galbanum|tangerine|clementine|kumquat|pomelo|blood orange/i;

const BASE_NOTE_RE =
  /sandalwood|cedar|vetiver|oud|agarwood|patchouli|vanilla|tonka|amber|ambergris|ambroxan|musk|benzoin|labdanum|incense|olibanum|frankincense|myrrh|opoponax|styrax|balsam|resin|leather|suede|oakmoss|moss|tobacco|birch|guaiac|cashmeran|iso e|wood|bark|smoke|tar|honey|beeswax|praline|caramel|cacao|cocoa|chocolate|coffee|almond|chestnut|hazelnut|coconut|civet|castoreum|ambrette|coumarin|papyrus|cypriol|ebony|mahogany|teak|hinoki|rosewood|palisander/i;

/**
 * Places flat ingredient lists into natural perfumery evaporation tiers
 * (Top = volatile citrus/herbs/fruit, Heart = florals/spices, Base = woods/resins/musk).
 */
function stratifyNotes(ingredients: string[]): {
  topNotes: string[];
  middleNotes: string[];
  baseNotes: string[];
} {
  const top: string[] = [];
  const middle: string[] = [];
  const base: string[] = [];
  const seen = new Set<string>();

  for (const raw of ingredients) {
    const clean = raw
      .trim()
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || clean.length < 2 || /^(n\/a|none|null|-|other)$/i.test(clean)) {
      continue;
    }
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    if (BASE_NOTE_RE.test(clean)) {
      base.push(clean);
    } else if (TOP_NOTE_RE.test(clean)) {
      top.push(clean);
    } else {
      middle.push(clean);
    }
  }

  // Ensure balanced pyramid if a fragrance has ingredients only in one tier
  const all = [...top, ...middle, ...base];
  if (all.length >= 3 && top.length === 0) {
    if (middle.length > 1) top.push(middle.shift()!);
    else if (base.length > 1) top.push(base.shift()!);
  }
  if (all.length >= 3 && base.length === 0) {
    if (middle.length > 1) base.push(middle.pop()!);
    else if (top.length > 1) base.push(top.pop()!);
  }

  return { topNotes: top, middleNotes: middle, baseNotes: base };
}

function parseYear(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const y = Math.trunc(raw);
    return y >= 1700 && y <= 2026 ? y : null;
  }
  if (typeof raw === 'string') {
    const m = raw.match(/\b(1[7-9]\d{2}|20[0-2]\d)\b/);
    if (m) {
      const y = Number.parseInt(m[1], 10);
      if (y >= 1700 && y <= 2026) return y;
    }
  }
  return null;
}

async function fetchScentoRecords(): Promise<Perfume[]> {
  console.log('[import] Downloading scento/perfume-database (CC-BY-4.0)...');
  const res = await fetch(SCENTO_CSV_URL);
  if (!res.ok) throw new Error(`Scento download failed: ${res.status}`);
  const csv = await res.text();
  const rows = parseCsvRows(csv);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name);
  const iName = idx('name');
  const iHouse = idx('house');
  const iYear = idx('year');
  const iPerfumers = idx('perfumers');
  const iConc = idx('concentration');
  const iFamily = idx('family');
  const iSecFamily = idx('secondary_family');
  const iChar = idx('character');
  const iTop = idx('top_notes');
  const iHeart = idx('heart_notes');
  const iBase = idx('base_notes');
  const iAllNotes = idx('notes');

  const out: Perfume[] = [];
  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    const get = (c: number) => (c >= 0 && c < row.length ? row[c].trim() : '');
    const name = get(iName);
    const brand = get(iHouse);
    if (!name || !brand) continue;

    let topNotes = parseListField(get(iTop));
    let middleNotes = parseListField(get(iHeart));
    let baseNotes = parseListField(get(iBase));
    if (topNotes.length === 0 && middleNotes.length === 0 && baseNotes.length === 0) {
      const flat = parseListField(get(iAllNotes));
      const stratified = stratifyNotes(flat);
      topNotes = stratified.topNotes;
      middleNotes = stratified.middleNotes;
      baseNotes = stratified.baseNotes;
    }

    const accords = extractAccords([
      ...parseListField(get(iChar)),
      get(iFamily),
      get(iSecFamily),
    ]);

    out.push({
      id: slugify(`${brand}-${name}`),
      brand,
      name,
      releaseYear: parseYear(get(iYear)),
      concentration: normalizeConcentration(get(iConc), name),
      mainAccords: accords,
      topNotes,
      middleNotes,
      baseNotes,
      perfumers: parseListField(get(iPerfumers)),
      imageUrl: null,
    });
  }
  console.log(`[import] Parsed ${out.length.toLocaleString()} records from scento/perfume-database.`);
  return out;
}

async function fetchDoeventRecords(): Promise<Perfume[]> {
  console.log('[import] Downloading doevent/perfume (MIT License)...');
  const res = await fetch(DOEVENT_JSONL_URL);
  if (!res.ok) throw new Error(`Doevent download failed: ${res.status}`);
  const text = await res.text();
  const lines = text.split('\n');

  const out: Perfume[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      continue;
    }
    const brand = String(obj.brand ?? '').trim();
    const name = String(obj.name_perfume ?? '').trim();
    if (!brand || !name) continue;

    const rawIngredients = Array.isArray(obj.ingredients)
      ? obj.ingredients.map((v) => String(v ?? ''))
      : parseListField(obj.ingredients);

    const { topNotes, middleNotes, baseNotes } = stratifyNotes(rawIngredients);
    const accordSource = [
      String(obj.family ?? ''),
      String(obj.subfamily ?? ''),
      ...String(obj.fragrances ?? '').split(/\s+/),
    ];

    out.push({
      id: slugify(`${brand}-${name}`),
      brand: brand.replace(/\s+/g, ' '),
      name: name.replace(/\s+/g, ' '),
      releaseYear: parseYear(obj.years),
      concentration: normalizeConcentration('', name),
      mainAccords: extractAccords(accordSource),
      topNotes,
      middleNotes,
      baseNotes,
      perfumers: [],
      imageUrl: null,
    });
  }
  console.log(`[import] Parsed ${out.length.toLocaleString()} records from doevent/perfume.`);
  return out;
}

async function main() {
  const curatedPath = path.resolve(process.cwd(), 'public/data/perfumes.json');
  const curated = JSON.parse(fs.readFileSync(curatedPath, 'utf8')) as Perfume[];
  console.log(`[import] Loaded ${curated.length} curated flagship fragrances.`);

  const [scento, doevent] = await Promise.all([
    fetchScentoRecords(),
    fetchDoeventRecords(),
  ]);

  const merged: Perfume[] = [];
  const seenBrandName = new Set<string>();
  const usedIds = new Set<string>();

  const addRecord = (rec: Perfume) => {
    const dedupeKey = `${normKey(rec.brand)}::${normKey(rec.name)}`;
    if (!dedupeKey || seenBrandName.has(dedupeKey)) return;
    seenBrandName.add(dedupeKey);

    const baseId = rec.id || slugify(`${rec.brand}-${rec.name}`) || `perfume-${merged.length + 1}`;
    let id = baseId;
    let n = 2;
    while (usedIds.has(id)) {
      id = `${baseId}-${n}`;
      n += 1;
    }
    usedIds.add(id);

    merged.push({
      ...rec,
      id,
      mainAccords: rec.mainAccords.length > 0 ? rec.mainAccords : ['Aromatic'],
    });
  };

  // Priority order: 1) Curated classics (with real Wikimedia bottle photos), 2) Scento (3-tier notes & perfumers), 3) Doevent (26k+ catalog)
  for (const r of curated) addRecord(r);
  for (const r of scento) addRecord(r);
  for (const r of doevent) addRecord(r);

  console.log(`[import] Merged & deduplicated total: ${merged.length.toLocaleString()} unique fragrances.`);

  const cacheDir = path.resolve(process.cwd(), '.cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const mergedPath = path.join(cacheDir, 'merged-perfumes.json');
  fs.writeFileSync(mergedPath, JSON.stringify(merged));

  console.log('[import] Compiling chunked SQLite database (8 MiB Cloudflare Pages chunks)...');
  execFileSync(
    'npx',
    ['tsx', 'scripts/build-sqlite-db.ts', mergedPath, '--chunk-mb=8'],
    { stdio: 'inherit' }
  );

  // Remove temporary cache JSON after building SQLite chunks so workspace stays clean
  fs.rmSync(cacheDir, { recursive: true, force: true });
}

main().catch((err) => {
  console.error('[import] Failed:', err);
  process.exit(1);
});
