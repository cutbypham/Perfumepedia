import {
  DEFAULT_FILTERS,
  DEFAULT_PAGE_SIZE,
  type NoteLayer,
  type SearchFilters,
  type SortOption,
} from '../types/perfume';

const VALID_LAYERS = new Set<NoteLayer>(['any', 'top', 'middle', 'base']);
const VALID_SORTS = new Set<SortOption>([
  'relevance',
  'name-asc',
  'brand-asc',
  'newest',
  'oldest',
]);

export interface UrlAppState {
  filters: SearchFilters;
  selectedPerfumeId: string | null;
}

function parseListParam(params: URLSearchParams, key: string): string[] {
  const all = params.getAll(key);
  if (all.length === 0) return [];
  const items: string[] = [];
  const seen = new Set<string>();
  for (const raw of all) {
    // Support pipe-separated values so notes with spaces/commas survive cleanly
    for (const part of raw.split('|')) {
      const clean = part.trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        items.push(clean);
      }
    }
  }
  return items;
}

function parseOptionalInt(value: string | null): number | null {
  if (!value) return null;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : null;
}

export function searchParamsToState(search: string): UrlAppState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  const layerRaw = params.get('layer') as NoteLayer | null;
  const noteLayer: NoteLayer =
    layerRaw && VALID_LAYERS.has(layerRaw) ? layerRaw : 'any';

  const sortRaw = params.get('sort') as SortOption | null;
  const sort: SortOption =
    sortRaw && VALID_SORTS.has(sortRaw) ? sortRaw : 'relevance';

  const pageRaw = parseOptionalInt(params.get('page'));
  const page = pageRaw && pageRaw > 0 ? pageRaw : 1;

  const yearMin = parseOptionalInt(params.get('ymin'));
  const yearMax = parseOptionalInt(params.get('ymax'));

  return {
    filters: {
      query: params.get('q') ?? '',
      includeNotes: parseListParam(params, 'inc'),
      excludeNotes: parseListParam(params, 'exc'),
      noteLayer,
      brands: parseListParam(params, 'brand'),
      accords: parseListParam(params, 'accord'),
      concentrations: parseListParam(params, 'conc'),
      perfumer: params.get('perfumer') ?? '',
      yearMin,
      yearMax,
      sort,
      page,
      pageSize: DEFAULT_PAGE_SIZE,
    },
    selectedPerfumeId: params.get('p') || null,
  };
}

export function stateToSearchParams(state: UrlAppState): URLSearchParams {
  const params = new URLSearchParams();
  const { filters, selectedPerfumeId } = state;

  if (filters.query.trim()) params.set('q', filters.query.trim());
  if (filters.includeNotes.length > 0) params.set('inc', filters.includeNotes.join('|'));
  if (filters.excludeNotes.length > 0) params.set('exc', filters.excludeNotes.join('|'));
  if (filters.noteLayer !== 'any') params.set('layer', filters.noteLayer);
  if (filters.brands.length > 0) params.set('brand', filters.brands.join('|'));
  if (filters.accords.length > 0) params.set('accord', filters.accords.join('|'));
  if (filters.concentrations.length > 0) params.set('conc', filters.concentrations.join('|'));
  if (filters.perfumer.trim()) params.set('perfumer', filters.perfumer.trim());
  if (filters.yearMin !== null) params.set('ymin', String(filters.yearMin));
  if (filters.yearMax !== null) params.set('ymax', String(filters.yearMax));
  if (filters.sort !== DEFAULT_FILTERS.sort) params.set('sort', filters.sort);
  if (filters.page > 1) params.set('page', String(filters.page));
  if (selectedPerfumeId) params.set('p', selectedPerfumeId);

  return params;
}

export function hasActiveFilters(filters: SearchFilters): boolean {
  return (
    filters.query.trim().length > 0 ||
    filters.includeNotes.length > 0 ||
    filters.excludeNotes.length > 0 ||
    filters.noteLayer !== 'any' ||
    filters.brands.length > 0 ||
    filters.accords.length > 0 ||
    filters.concentrations.length > 0 ||
    filters.perfumer.trim().length > 0 ||
    filters.yearMin !== null ||
    filters.yearMax !== null
  );
}
