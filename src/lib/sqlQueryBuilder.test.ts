import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database } from 'sql.js';
import { DEFAULT_FILTERS, type SearchFilters } from '../types/perfume';
import { getNoteVisual } from './noteVisuals';
import {
  buildCountQuery,
  buildFacetQueries,
  buildFtsMatchExpression,
  buildItemsQuery,
  buildMetaFacetSuggestionQuery,
  buildPerfumeSuggestionQuery,
  buildSimilarCandidatesQuery,
  rankSimilarCandidates,
  rowToPerfume,
  type PerfumeDbRow,
  type SqlParam,
} from './sqlQueryBuilder';

function execObjects<T>(db: Database, sql: string, params: SqlParam[] = []): T[] {
  const res = params.length > 0 ? db.exec(sql, params) : db.exec(sql);
  if (res.length === 0) return [];
  const { columns, values } = res[0];
  return values.map((row) => {
    const obj: Record<string, unknown> = {};
    for (let i = 0; i < columns.length; i += 1) {
      obj[columns[i]] = row[i];
    }
    return obj as T;
  });
}

async function openGeneratedDb(): Promise<Database> {
  const configPath = path.resolve(process.cwd(), 'public/db/config.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
    urlPrefix: string;
    suffixLength: number;
    databaseLengthBytes: number;
    serverChunkSize: number;
  };
  const numChunks = Math.max(
    1,
    Math.ceil(config.databaseLengthBytes / config.serverChunkSize)
  );
  const buffers: Buffer[] = [];
  for (let i = 0; i < numChunks; i += 1) {
    const suffix = String(i).padStart(config.suffixLength, '0');
    buffers.push(
      fs.readFileSync(
        path.resolve(process.cwd(), 'public/db', `${config.urlPrefix}${suffix}`)
      )
    );
  }
  const merged = Buffer.concat(buffers);
  const SQL = await initSqlJs();
  return new SQL.Database(new Uint8Array(merged));
}

test('buildFtsMatchExpression normalizes diacritics and escapes special chars', () => {
  assert.equal(buildFtsMatchExpression("Terre d'Hermès"), 'terre* d* hermes*');
  assert.equal(buildFtsMatchExpression('Chanel N°5'), 'chanel* n* 5*');
  assert.equal(buildFtsMatchExpression('   !!!   '), null);
});

test('generated SQLite database serves catalog metadata, real bottle images, and FTS4 search', async () => {
  const db = await openGeneratedDb();
  try {
    const meta = execObjects<{ key: string; value: string }>(
      db,
      'SELECT key, value FROM catalog_meta'
    );
    const totalCount = Number(meta.find((m) => m.key === 'totalCount')?.value);
    assert.ok(totalCount >= 27000, `Expected 27,000+ embedded fragrances, got ${totalCount}`);

    // Default relevance sort surfaces the 10 real Wikimedia Commons bottle photos first
    const itemsQ = buildItemsQuery(DEFAULT_FILTERS, 1, 24);
    const items = execObjects<PerfumeDbRow>(db, itemsQ.sql, itemsQ.params).map(
      rowToPerfume
    );
    assert.equal(items.length, 24);
    const realPhotoItems = items.filter((p) =>
      p.imageUrl?.startsWith('/images/bottles/')
    );
    assert.equal(realPhotoItems.length, 10);
    for (const item of realPhotoItems) {
      const diskPath = path.resolve(process.cwd(), 'public', item.imageUrl!.slice(1));
      assert.ok(fs.existsSync(diskPath), `Missing real bottle image: ${diskPath}`);
    }

    // FTS4 omnibox search
    const filters: SearchFilters = { ...DEFAULT_FILTERS, query: 'terre hermes' };
    const countQ = buildCountQuery(filters);
    const countRows = execObjects<{ total: number }>(db, countQ.sql, countQ.params);
    assert.ok(countRows[0].total >= 1);

    const searchItemsQ = buildItemsQuery(filters, 1, 24);
    const searchItems = execObjects<PerfumeDbRow>(
      db,
      searchItemsQ.sql,
      searchItemsQ.params
    ).map(rowToPerfume);
    assert.equal(searchItems[0].id, 'hermes-terre-dhermes-edt');
  } finally {
    db.close();
  }
});

test('SQLite multi-note include/exclude, layer toggle, and cross-filtered facets work accurately', async () => {
  const db = await openGeneratedDb();
  try {
    const filters: SearchFilters = {
      ...DEFAULT_FILTERS,
      includeNotes: ['Bergamot', 'Vetiver'],
      excludeNotes: ['Vanilla'],
      noteLayer: 'any',
      brands: ['Guerlain'],
    };

    const itemsQ = buildItemsQuery(filters, 1, 24);
    const items = execObjects<PerfumeDbRow>(db, itemsQ.sql, itemsQ.params).map(
      rowToPerfume
    );
    assert.ok(items.length >= 1, 'Expected Guerlain Vetiver to match');
    assert.ok(items.some((p) => p.id === 'guerlain-vetiver-edt'));
    for (const p of items) {
      assert.equal(p.brand, 'Guerlain');
      const allNotes = [...p.topNotes, ...p.middleNotes, ...p.baseNotes]
        .join(' ')
        .toLowerCase();
      assert.ok(allNotes.includes('bergamot'));
      assert.ok(allNotes.includes('vetiver'));
      assert.ok(!allNotes.includes('vanilla'));
    }

    // Brand facet should be cross-filtered (ignoring active brands filter so other matching houses remain selectable)
    const facets = buildFacetQueries(filters);
    const brandFacetRows = execObjects<{ value: string; count: number }>(
      db,
      facets.brand.sql,
      facets.brand.params
    );
    assert.ok(
      brandFacetRows.length > 1,
      'Cross-filtered brand facet should include other houses with Bergamot + Vetiver - Vanilla'
    );

    // Layer-specific check: Bergamot in top notes only
    const topOnly: SearchFilters = {
      ...DEFAULT_FILTERS,
      includeNotes: ['Bergamot'],
      noteLayer: 'top',
    };
    const topItemsQ = buildItemsQuery(topOnly, 1, 24);
    const topItems = execObjects<PerfumeDbRow>(
      db,
      topItemsQ.sql,
      topItemsQ.params
    ).map(rowToPerfume);
    assert.ok(topItems.length > 0);
    for (const p of topItems) {
      assert.ok(
        p.topNotes.some((n) => n.toLowerCase().includes('bergamot')),
        `Expected ${p.name} to have Bergamot in topNotes`
      );
    }
  } finally {
    db.close();
  }
});

test('SQLite autocomplete suggestions and indexed similar fragrance matching work cleanly', async () => {
  const db = await openGeneratedDb();
  try {
    const perfumeSugQ = buildPerfumeSuggestionQuery('shalimar', 4)!;
    const perfumeSugs = execObjects<{ id: string; name: string }>(
      db,
      perfumeSugQ.sql,
      perfumeSugQ.params
    );
    assert.ok(perfumeSugs.some((s) => s.id === 'guerlain-shalimar-edp'));

    const noteSugQ = buildMetaFacetSuggestionQuery('note', 'berg', 3)!;
    const noteSugs = execObjects<{ value: string; count: number }>(
      db,
      noteSugQ.sql,
      noteSugQ.params
    );
    assert.ok(noteSugs.some((n) => n.value.toLowerCase().includes('bergamot')));

    // Similar fragrances for Chanel No 5
    const targetRows = execObjects<PerfumeDbRow>(
      db,
      'SELECT * FROM perfumes WHERE id = ?',
      ['chanel-no-5-edp']
    );
    assert.equal(targetRows.length, 1);
    const target = rowToPerfume(targetRows[0]);
    const simQ = buildSimilarCandidatesQuery(target, 28)!;
    const simCandidates = execObjects<PerfumeDbRow>(db, simQ.sql, simQ.params).map(
      rowToPerfume
    );
    const top4 = rankSimilarCandidates(target, simCandidates, 4);
    assert.equal(top4.length, 4);
    assert.ok(top4.every((m) => m.perfume.id !== target.id));
    assert.ok(top4[0].score >= top4[1].score);
  } finally {
    db.close();
  }
});

test('all Olfactory Pyramid note visuals resolve to real local photos (zero AI assets)', () => {
  const sampleNotes = [
    'Calabrian Bergamot',
    'Damask Rose',
    'Jasmine Sambac',
    'Mysore Sandalwood',
    'Haitian Vetiver',
    'Madagascar Vanilla',
    'Guatemalan Cardamom',
    'Oakmoss',
    'Oud',
    'Saffron',
    'Leather',
    'Tobacco Leaf',
    'Sea Salt',
  ];
  for (const note of sampleNotes) {
    const visual = getNoteVisual(note);
    assert.ok(
      visual.imageUrl.startsWith('/images/notes/'),
      `Expected real photo path for ${note}, got ${visual.imageUrl}`
    );
    const diskPath = path.resolve(process.cwd(), 'public', visual.imageUrl.slice(1));
    assert.ok(fs.existsSync(diskPath), `Missing real note photo on disk: ${diskPath}`);
  }
});
