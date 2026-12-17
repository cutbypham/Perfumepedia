import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsvDataset, parseJsonDataset } from './csvParser';
import { searchParamsToState, stateToSearchParams } from './urlSync';
import { DEFAULT_FILTERS } from '../types/perfume';

test('parseCsvDataset parses parfumo_data_clean.csv style headers, quoted lists, and safe Image URLs', () => {
  const csv = [
    'Name,Brand,Release Year,Concentration,Main Accords,Top Notes,Middle Notes,Base Notes,Perfumers,Image URL',
    '"Aventus","Creed",2010,"Eau de Parfum","Fruity, Smoky, Woody","Pineapple, Bergamot","Birch, Jasmine","Oakmoss, Musk","Olivier Creed, Erwin Creed","https://example.com/bottles/aventus.jpg"',
    '"N°5","Chanel",1921,"Eau de Parfum","Floral; Aldehydic","Aldehydes; Neroli","Iris; Rose","Sandalwood; Vanilla","Ernest Beaux","javascript:alert(1)"',
  ].join('\n');

  const res = parseCsvDataset(csv);
  assert.equal(res.records.length, 2);
  assert.equal(res.skippedRows, 0);
  assert.equal(res.records[0].brand, 'Creed');
  assert.equal(res.records[0].releaseYear, 2010);
  assert.deepEqual(res.records[0].topNotes, ['Pineapple', 'Bergamot']);
  assert.equal(res.records[0].imageUrl, 'https://example.com/bottles/aventus.jpg');
  assert.deepEqual(res.records[1].mainAccords, ['Floral', 'Aldehydic']);
  assert.equal(res.records[1].imageUrl, null);
  assert.match(res.records[1].id, /^[a-z0-9-]+$/);
});

test('parseCsvDataset rejects CSV missing Brand or Name columns', () => {
  assert.throws(() => parseCsvDataset('Title,Notes\nFoo,Rose'), /missing required/i);
});

test('parseJsonDataset parses valid JSON arrays and rejects invalid syntax', () => {
  const json = JSON.stringify([
    {
      brand: 'Diptyque',
      name: 'Philosykos',
      releaseYear: 1996,
      concentration: 'Eau de Parfum',
      mainAccords: ['Green', 'Woody'],
      topNotes: ['Fig Leaf'],
      middleNotes: ['Coconut'],
      baseNotes: ['Cedar'],
      perfumers: ['Olivia Giacobetti'],
    },
  ]);

  const res = parseJsonDataset(json);
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].id, 'diptyque-philosykos-eau-de-parfum');

  assert.throws(() => parseJsonDataset('{broken'), /Invalid JSON/i);
});

test('urlSync round-trips complex filter state and selected perfume id', () => {
  const original = {
    filters: {
      ...DEFAULT_FILTERS,
      query: 'vetiver',
      includeNotes: ['Bergamot', 'Black Pepper'],
      excludeNotes: ['Vanilla'],
      noteLayer: 'base' as const,
      brands: ['Hermès', 'Guerlain'],
      accords: ['Woody', 'Citrus'],
      concentrations: ['Eau de Toilette'],
      perfumer: 'Jean-Claude Ellena',
      yearMin: 1960,
      yearMax: 2020,
      sort: 'newest' as const,
      page: 2,
    },
    selectedPerfumeId: 'hermes-terre-dhermes-edt',
  };

  const qs = stateToSearchParams(original).toString();
  const restored = searchParamsToState(qs);
  assert.deepEqual(restored, original);
});
