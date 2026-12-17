import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { StaticJsonSearchEngine } from './searchEngine';
import { getNoteVisual } from './noteVisuals';
import { DEFAULT_FILTERS, type Perfume } from '../types/perfume';

const seedPath = path.resolve(process.cwd(), 'public/data/perfumes.json');
const seedPerfumes = JSON.parse(fs.readFileSync(seedPath, 'utf-8')) as Perfume[];

test('seed dataset has 120 valid fragrances with unique URL-safe slugs', () => {
  assert.ok(seedPerfumes.length >= 120, `Expected >= 120 perfumes, got ${seedPerfumes.length}`);
  const ids = new Set<string>();
  for (const p of seedPerfumes) {
    assert.match(p.id, /^[a-z0-9-]+$/);
    assert.ok(!ids.has(p.id), `Duplicate id: ${p.id}`);
    ids.add(p.id);
    assert.ok(p.brand.length > 0);
    assert.ok(p.name.length > 0);
    assert.ok(p.concentration.length > 0);
    assert.ok(Array.isArray(p.mainAccords) && p.mainAccords.length > 0);
    assert.ok(Array.isArray(p.topNotes));
    assert.ok(Array.isArray(p.middleNotes));
    assert.ok(Array.isArray(p.baseNotes));
    assert.ok(Array.isArray(p.perfumers));
  }
});

test('multi-note include (AND) and exclude (NOT) with layer toggle', async () => {
  const engine = new StaticJsonSearchEngine('/data/perfumes.json', seedPerfumes);

  const res = await engine.search({
    ...DEFAULT_FILTERS,
    includeNotes: ['Bergamot', 'Vetiver'],
    excludeNotes: ['Vanilla'],
    noteLayer: 'any',
    pageSize: 150,
  });

  assert.ok(res.total > 0, 'Expected matches with Bergamot + Vetiver without Vanilla');
  for (const p of res.items) {
    const all = [...p.topNotes, ...p.middleNotes, ...p.baseNotes].map((n) => n.toLowerCase());
    assert.ok(all.some((n) => n.includes('bergamot')), `${p.name} missing Bergamot`);
    assert.ok(all.some((n) => n.includes('vetiver')), `${p.name} missing Vetiver`);
    assert.ok(!all.some((n) => n.includes('vanilla')), `${p.name} should not include Vanilla`);
  }

  const topOnly = await engine.search({
    ...DEFAULT_FILTERS,
    includeNotes: ['Bergamot'],
    noteLayer: 'top',
    pageSize: 150,
  });
  assert.ok(topOnly.total > 0);
  for (const p of topOnly.items) {
    assert.ok(
      p.topNotes.some((n) => n.toLowerCase().includes('bergamot')),
      `${p.name} should have Bergamot in topNotes`
    );
  }

  const baseOnly = await engine.search({
    ...DEFAULT_FILTERS,
    includeNotes: ['Vetiver'],
    noteLayer: 'base',
    pageSize: 150,
  });
  assert.ok(baseOnly.total > 0);
  for (const p of baseOnly.items) {
    assert.ok(
      p.baseNotes.some((n) => n.toLowerCase().includes('vetiver')),
      `${p.name} should have Vetiver in baseNotes`
    );
  }
});

test('omnibox query scoring, suggestions, pagination, and sorting', async () => {
  const engine = new StaticJsonSearchEngine('/data/perfumes.json', seedPerfumes);

  const aventus = await engine.search({ ...DEFAULT_FILTERS, query: 'Aventus' });
  assert.equal(aventus.items[0]?.id, 'creed-aventus-edp');

  // Pagination: 24 per page across 120+ items -> at least 5 pages
  const page1 = await engine.search({ ...DEFAULT_FILTERS, page: 1, pageSize: 24 });
  const page2 = await engine.search({ ...DEFAULT_FILTERS, page: 2, pageSize: 24 });
  assert.equal(page1.total, seedPerfumes.length);
  assert.equal(page1.totalPages, Math.ceil(seedPerfumes.length / 24));
  assert.equal(page1.items.length, 24);
  assert.equal(page2.items.length, 24);

  // Featured studio bottle photos appear at the top of default Relevance view
  assert.ok(page1.items[0].imageUrl, 'Expected featured bottle photo at top of default Relevance page');

  // Sorting: newest vs oldest
  const newest = await engine.search({ ...DEFAULT_FILTERS, sort: 'newest', pageSize: 5 });
  const oldest = await engine.search({ ...DEFAULT_FILTERS, sort: 'oldest', pageSize: 5 });
  assert.ok((newest.items[0].releaseYear ?? 0) >= (newest.items[1].releaseYear ?? 0));
  assert.ok((oldest.items[0].releaseYear ?? 9999) <= (oldest.items[1].releaseYear ?? 9999));

  // Suggestions
  const suggestions = await engine.suggest('chanel');
  assert.ok(suggestions.some((s) => s.type === 'brand' && s.label === 'Chanel'));
  assert.ok(suggestions.some((s) => s.type === 'perfume' && s.sublabel?.includes('Chanel')));
});

test('faceted filters (brand, accord, concentration, perfumer, year range) and similar fragrances', async () => {
  const engine = new StaticJsonSearchEngine('/data/perfumes.json', seedPerfumes);

  const byPerfumer = await engine.search({
    ...DEFAULT_FILTERS,
    perfumer: 'Jean-Claude Ellena',
  });
  assert.ok(byPerfumer.total >= 5, `Expected >= 5 Jean-Claude Ellena entries, got ${byPerfumer.total}`);

  const byYearAndConc = await engine.search({
    ...DEFAULT_FILTERS,
    concentrations: ['Extrait de Parfum'],
    yearMin: 2015,
    yearMax: 2022,
  });
  assert.ok(byYearAndConc.total >= 5);
  for (const p of byYearAndConc.items) {
    assert.equal(p.concentration, 'Extrait de Parfum');
    assert.ok(p.releaseYear !== null && p.releaseYear >= 2015 && p.releaseYear <= 2022);
  }

  const similar = await engine.getSimilar('creed-aventus-edp', 4);
  assert.equal(similar.length, 4);
  assert.ok(similar.every((s) => s.perfume.id !== 'creed-aventus-edp'));
  assert.ok(similar.some((s) => s.perfume.id === 'nishane-hacivat-extrait'));
});

test('getNoteVisual maps scent notes to specific real-life botanical ingredient photographs', () => {
  assert.equal(getNoteVisual('Calabrian Bergamot').familyLabel, 'Bergamot');
  assert.equal(getNoteVisual('Damask Rose').familyLabel, 'Rose');
  assert.equal(getNoteVisual('Guatemalan Cardamom').familyLabel, 'Cardamom');
  assert.equal(getNoteVisual('Madagascar Vanilla').familyLabel, 'Vanilla');
  assert.equal(getNoteVisual('French Lavender').familyLabel, 'Lavender');
  assert.equal(getNoteVisual('Haitian Vetiver').familyLabel, 'Vetiver');
  assert.ok(getNoteVisual('Calabrian Bergamot').imageUrl.startsWith('/images/notes/'));
});
