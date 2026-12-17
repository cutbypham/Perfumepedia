import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { parseCsvDataset, parseJsonDataset } from '../src/lib/csvParser';
import type { Perfume } from '../src/types/perfume';

const DEFAULT_INPUT = 'public/data/perfumes.json';
const DEFAULT_OUT_DIR = 'public/db';
const DEFAULT_SQLITE_ASSETS_DIR = 'public/sqlite';
const DEFAULT_CHUNK_SIZE_BYTES = 10 * 1024 * 1024; // 10 MiB (well below Cloudflare Pages 25 MiB limit)

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function parseCliArgs(argv: string[]) {
  let inputPath = DEFAULT_INPUT;
  let outDir = DEFAULT_OUT_DIR;
  let chunkSizeBytes = DEFAULT_CHUNK_SIZE_BYTES;

  for (const arg of argv) {
    if (arg.startsWith('--out=')) {
      outDir = arg.slice('--out='.length);
    } else if (arg.startsWith('--chunk-mb=')) {
      const mb = Number(arg.slice('--chunk-mb='.length));
      if (Number.isFinite(mb) && mb >= 1 && mb <= 24) {
        chunkSizeBytes = Math.floor(mb * 1024 * 1024);
      }
    } else if (!arg.startsWith('--')) {
      inputPath = arg;
    }
  }

  return { inputPath, outDir, chunkSizeBytes };
}

function loadInputRecords(inputPath: string): Perfume[] {
  const absPath = path.resolve(process.cwd(), inputPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Input file not found: ${absPath}`);
  }
  const rawText = fs.readFileSync(absPath, 'utf8');
  const isJson =
    absPath.toLowerCase().endsWith('.json') ||
    rawText.trimStart().startsWith('[') ||
    rawText.trimStart().startsWith('{');
  const parsed = isJson ? parseJsonDataset(rawText) : parseCsvDataset(rawText);
  if (parsed.warnings.length > 0) {
    console.warn(`[build-sqlite-db] Warnings: ${parsed.warnings.join(' ')}`);
  }
  return parsed.records;
}

function syncHttpvfsWorkerAssets(targetDir: string) {
  const srcDir = path.resolve(process.cwd(), 'node_modules/sql.js-httpvfs/dist');
  const destDir = path.resolve(process.cwd(), targetDir);
  fs.mkdirSync(destDir, { recursive: true });

  for (const file of ['sqlite.worker.js', 'sql-wasm.wasm']) {
    const src = path.join(srcDir, file);
    const dest = path.join(destDir, file);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing sql.js-httpvfs asset: ${src}`);
    }
    fs.copyFileSync(src, dest);
  }
}

async function main() {
  const { inputPath, outDir, chunkSizeBytes } = parseCliArgs(process.argv.slice(2));
  const startedAt = Date.now();

  console.log(`[build-sqlite-db] Reading records from ${inputPath}...`);
  const records = loadInputRecords(inputPath);
  console.log(`[build-sqlite-db] Parsed ${records.length.toLocaleString()} fragrance records.`);

  const SQL = await initSqlJs();
  const db = new SQL.Database();

  // Page size 4096 bytes optimizes HTTP Range / chunked B-tree reads in sql.js-httpvfs
  db.run(`
    PRAGMA page_size = 4096;
    PRAGMA journal_mode = DELETE;
    PRAGMA synchronous = OFF;
  `);

  db.run(`
    CREATE TABLE perfumes (
      pk INTEGER PRIMARY KEY,
      id TEXT NOT NULL UNIQUE,
      brand TEXT NOT NULL,
      brand_norm TEXT NOT NULL,
      name TEXT NOT NULL,
      name_norm TEXT NOT NULL,
      release_year INTEGER,
      concentration TEXT NOT NULL,
      concentration_norm TEXT NOT NULL,
      main_accords_json TEXT NOT NULL,
      top_notes_json TEXT NOT NULL,
      middle_notes_json TEXT NOT NULL,
      base_notes_json TEXT NOT NULL,
      perfumers_json TEXT NOT NULL,
      image_url TEXT,
      has_image INTEGER NOT NULL DEFAULT 0,
      search_blob TEXT NOT NULL
    );

    CREATE VIRTUAL TABLE perfumes_fts USING fts4(
      content="perfumes",
      name_norm,
      brand_norm,
      search_blob
    );

    CREATE TABLE perfume_notes (
      perfume_pk INTEGER NOT NULL,
      note TEXT NOT NULL,
      note_norm TEXT NOT NULL,
      layer TEXT NOT NULL
    );

    CREATE TABLE perfume_accords (
      perfume_pk INTEGER NOT NULL,
      accord TEXT NOT NULL,
      accord_norm TEXT NOT NULL
    );

    CREATE TABLE perfume_perfumers (
      perfume_pk INTEGER NOT NULL,
      perfumer TEXT NOT NULL,
      perfumer_norm TEXT NOT NULL
    );

    CREATE TABLE catalog_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE meta_facets (
      facet_type TEXT NOT NULL,
      value TEXT NOT NULL,
      value_norm TEXT NOT NULL,
      count INTEGER NOT NULL
    );
  `);

  const insertPerfume = db.prepare(`
    INSERT INTO perfumes (
      pk, id, brand, brand_norm, name, name_norm, release_year,
      concentration, concentration_norm,
      main_accords_json, top_notes_json, middle_notes_json, base_notes_json,
      perfumers_json, image_url, has_image, search_blob
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertFts = db.prepare(`
    INSERT INTO perfumes_fts (docid, name_norm, brand_norm, search_blob)
    VALUES (?, ?, ?, ?)
  `);
  const insertNote = db.prepare(`
    INSERT INTO perfume_notes (perfume_pk, note, note_norm, layer)
    VALUES (?, ?, ?, ?)
  `);
  const insertAccord = db.prepare(`
    INSERT INTO perfume_accords (perfume_pk, accord, accord_norm)
    VALUES (?, ?, ?)
  `);
  const insertPerfumer = db.prepare(`
    INSERT INTO perfume_perfumers (perfume_pk, perfumer, perfumer_norm)
    VALUES (?, ?, ?)
  `);

  const noteCounts = new Map<string, { display: string; count: number }>();
  const brandCounts = new Map<string, { display: string; count: number }>();
  const accordCounts = new Map<string, { display: string; count: number }>();
  const concCounts = new Map<string, { display: string; count: number }>();
  const perfumerCounts = new Map<string, { display: string; count: number }>();

  let minYear = Number.POSITIVE_INFINITY;
  let maxYear = Number.NEGATIVE_INFINITY;

  const bump = (
    map: Map<string, { display: string; count: number }>,
    rawValue: string
  ) => {
    const clean = rawValue.trim();
    if (!clean) return;
    const norm = normalizeText(clean);
    const existing = map.get(norm);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(norm, { display: clean, count: 1 });
    }
  };

  db.run('BEGIN TRANSACTION;');
  try {
    for (let i = 0; i < records.length; i += 1) {
      const p = records[i];
      const pk = i + 1;
      const brandNorm = normalizeText(p.brand);
      const nameNorm = normalizeText(p.name);
      const concNorm = normalizeText(p.concentration);

      const uniqueAllNotes: string[] = [];
      const seenNotes = new Set<string>();

      const addLayerNotes = (notes: string[], layer: 'top' | 'middle' | 'base') => {
        const seenInLayer = new Set<string>();
        for (const note of notes) {
          const clean = note.trim();
          if (!clean) continue;
          const norm = normalizeText(clean);
          if (!seenInLayer.has(norm)) {
            seenInLayer.add(norm);
            insertNote.run([pk, clean, norm, layer]);
          }
          if (!seenNotes.has(norm)) {
            seenNotes.add(norm);
            uniqueAllNotes.push(norm);
            bump(noteCounts, clean);
          }
        }
      };

      addLayerNotes(p.topNotes, 'top');
      addLayerNotes(p.middleNotes, 'middle');
      addLayerNotes(p.baseNotes, 'base');

      const seenAccords = new Set<string>();
      const accordsNorm: string[] = [];
      for (const accord of p.mainAccords) {
        const clean = accord.trim();
        if (!clean) continue;
        const norm = normalizeText(clean);
        if (!seenAccords.has(norm)) {
          seenAccords.add(norm);
          accordsNorm.push(norm);
          insertAccord.run([pk, clean, norm]);
          bump(accordCounts, clean);
        }
      }

      const seenPerfumers = new Set<string>();
      const perfumersNorm: string[] = [];
      for (const perfumer of p.perfumers) {
        const clean = perfumer.trim();
        if (!clean) continue;
        const norm = normalizeText(clean);
        if (!seenPerfumers.has(norm)) {
          seenPerfumers.add(norm);
          perfumersNorm.push(norm);
          insertPerfumer.run([pk, clean, norm]);
          bump(perfumerCounts, clean);
        }
      }

      bump(brandCounts, p.brand);
      bump(concCounts, p.concentration);

      if (p.releaseYear !== null) {
        if (p.releaseYear < minYear) minYear = p.releaseYear;
        if (p.releaseYear > maxYear) maxYear = p.releaseYear;
      }

      const searchBlob = [
        nameNorm,
        brandNorm,
        concNorm,
        ...accordsNorm,
        ...uniqueAllNotes,
        ...perfumersNorm,
        p.releaseYear !== null ? String(p.releaseYear) : '',
      ]
        .filter(Boolean)
        .join(' ');

      insertPerfume.run([
        pk,
        p.id,
        p.brand,
        brandNorm,
        p.name,
        nameNorm,
        p.releaseYear,
        p.concentration,
        concNorm,
        JSON.stringify(p.mainAccords),
        JSON.stringify(p.topNotes),
        JSON.stringify(p.middleNotes),
        JSON.stringify(p.baseNotes),
        JSON.stringify(p.perfumers),
        p.imageUrl ?? null,
        p.imageUrl ? 1 : 0,
        searchBlob,
      ]);

      insertFts.run([pk, nameNorm, brandNorm, searchBlob]);
    }

    if (!Number.isFinite(minYear)) minYear = 1900;
    if (!Number.isFinite(maxYear)) maxYear = new Date().getFullYear();

    const insertMeta = db.prepare(
      'INSERT INTO catalog_meta (key, value) VALUES (?, ?)'
    );
    insertMeta.run(['totalCount', String(records.length)]);
    insertMeta.run(['minYear', String(minYear)]);
    insertMeta.run(['maxYear', String(maxYear)]);
    insertMeta.run(['sourceLabel', 'SQLite Archive (sql.js-httpvfs)']);
    insertMeta.free();

    const insertFacet = db.prepare(
      'INSERT INTO meta_facets (facet_type, value, value_norm, count) VALUES (?, ?, ?, ?)'
    );
    const writeFacetMap = (
      facetType: string,
      map: Map<string, { display: string; count: number }>
    ) => {
      for (const [norm, entry] of map.entries()) {
        insertFacet.run([facetType, entry.display, norm, entry.count]);
      }
    };
    writeFacetMap('note', noteCounts);
    writeFacetMap('brand', brandCounts);
    writeFacetMap('accord', accordCounts);
    writeFacetMap('concentration', concCounts);
    writeFacetMap('perfumer', perfumerCounts);
    insertFacet.free();

    db.run('COMMIT;');
  } catch (err) {
    db.run('ROLLBACK;');
    throw err;
  } finally {
    insertPerfume.free();
    insertFts.free();
    insertNote.free();
    insertAccord.free();
    insertPerfumer.free();
  }

  console.log('[build-sqlite-db] Creating covering indexes & optimizing FTS4...');
  db.run(`
    CREATE INDEX idx_perfumes_brand ON perfumes(brand_norm, pk);
    CREATE INDEX idx_perfumes_conc ON perfumes(concentration_norm, pk);
    CREATE INDEX idx_perfumes_year ON perfumes(release_year, pk);
    CREATE INDEX idx_perfumes_name ON perfumes(name_norm, pk);
    CREATE INDEX idx_perfumes_default ON perfumes(has_image DESC, brand_norm ASC, name_norm ASC);
    CREATE INDEX idx_pn_note_layer ON perfume_notes(note_norm, layer, perfume_pk);
    CREATE INDEX idx_pn_pk ON perfume_notes(perfume_pk, note_norm);
    CREATE INDEX idx_pa_accord ON perfume_accords(accord_norm, perfume_pk);
    CREATE INDEX idx_pa_pk ON perfume_accords(perfume_pk, accord_norm);
    CREATE INDEX idx_pp_perfumer ON perfume_perfumers(perfumer_norm, perfume_pk);
    CREATE INDEX idx_pp_pk ON perfume_perfumers(perfume_pk, perfumer_norm);
    CREATE INDEX idx_mf_type ON meta_facets(facet_type, count DESC, value ASC);
    CREATE INDEX idx_mf_norm ON meta_facets(facet_type, value_norm);
    INSERT INTO perfumes_fts(perfumes_fts) VALUES('optimize');
    ANALYZE;
    VACUUM;
  `);

  const binary = db.export();
  db.close();

  const absOutDir = path.resolve(process.cwd(), outDir);
  fs.mkdirSync(absOutDir, { recursive: true });

  // Clean up any stale chunk files before writing fresh ones
  for (const existing of fs.readdirSync(absOutDir)) {
    if (existing.startsWith('perfumes.sqlite3.') || existing === 'config.json') {
      fs.unlinkSync(path.join(absOutDir, existing));
    }
  }

  const suffixLength = 3;
  const totalBytes = binary.byteLength;
  const numChunks = Math.max(1, Math.ceil(totalBytes / chunkSizeBytes));

  for (let idx = 0; idx < numChunks; idx += 1) {
    const start = idx * chunkSizeBytes;
    const end = Math.min(totalBytes, start + chunkSizeBytes);
    const suffix = String(idx).padStart(suffixLength, '0');
    const chunkPath = path.join(absOutDir, `perfumes.sqlite3.${suffix}`);
    fs.writeFileSync(chunkPath, binary.subarray(start, end));
  }

  const config = {
    serverMode: 'chunked',
    requestChunkSize: 4096,
    databaseLengthBytes: totalBytes,
    serverChunkSize: chunkSizeBytes,
    urlPrefix: 'perfumes.sqlite3.',
    suffixLength,
    cacheBust: String(Date.now()),
  };
  fs.writeFileSync(
    path.join(absOutDir, 'config.json'),
    `${JSON.stringify(config, null, 2)}\n`
  );

  syncHttpvfsWorkerAssets(DEFAULT_SQLITE_ASSETS_DIR);

  const elapsedMs = Date.now() - startedAt;
  console.log(
    `[build-sqlite-db] Wrote ${(totalBytes / 1024).toFixed(1)} KB across ${numChunks} chunk(s) in ${outDir} + synced worker assets in ${DEFAULT_SQLITE_ASSETS_DIR} (${elapsedMs}ms).`
  );
}

main().catch((err) => {
  console.error('[build-sqlite-db] Failed:', err);
  process.exit(1);
});
