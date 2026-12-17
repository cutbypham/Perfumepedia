export interface Perfume {
  id: string;
  brand: string;
  name: string;
  releaseYear: number | null;
  concentration: string;
  mainAccords: string[];
  topNotes: string[];
  middleNotes: string[];
  baseNotes: string[];
  perfumers: string[];
  imageUrl?: string | null;
}

export type NoteLayer = 'any' | 'top' | 'middle' | 'base';

export type SortOption =
  | 'relevance'
  | 'name-asc'
  | 'brand-asc'
  | 'newest'
  | 'oldest';

export interface SearchFilters {
  query: string;
  includeNotes: string[];
  excludeNotes: string[];
  noteLayer: NoteLayer;
  brands: string[];
  accords: string[];
  concentrations: string[];
  perfumer: string;
  yearMin: number | null;
  yearMax: number | null;
  sort: SortOption;
  page: number;
  pageSize: number;
}

export interface FacetItem {
  value: string;
  count: number;
}

export interface FacetCounts {
  brands: FacetItem[];
  accords: FacetItem[];
  concentrations: FacetItem[];
  perfumers: FacetItem[];
}

export interface SearchResult {
  items: Perfume[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  facets: FacetCounts;
}

export type SuggestionType = 'perfume' | 'brand' | 'note' | 'perfumer' | 'accord';

export interface OmniboxSuggestion {
  type: SuggestionType;
  label: string;
  sublabel?: string;
  value: string;
  perfumeId?: string;
}

export interface SimilarFragranceMatch {
  perfume: Perfume;
  score: number;
  sharedNotes: string[];
  sharedAccords: string[];
}

export interface CatalogMeta {
  totalCount: number;
  sourceLabel: string;
  isCustomDataset: boolean;
  allNotes: FacetItem[];
  allBrands: string[];
  allAccords: string[];
  allConcentrations: string[];
  allPerfumers: string[];
  minYear: number;
  maxYear: number;
}

/**
 * Swappable async search engine contract.
 * UI components depend strictly on this interface so the underlying static JSON
 * implementation can be swapped for Pagefind or sql.js-httpvfs without UI changes.
 */
export interface FragranceSearchEngine {
  init(): Promise<void>;
  loadCustomRecords(records: Perfume[], sourceLabel: string): Promise<CatalogMeta>;
  resetToDefaultDataset(): Promise<CatalogMeta>;
  getCatalogMeta(): Promise<CatalogMeta>;
  search(filters: SearchFilters): Promise<SearchResult>;
  suggest(query: string, limit?: number): Promise<OmniboxSuggestion[]>;
  getById(id: string): Promise<Perfume | null>;
  getSimilar(id: string, limit?: number): Promise<SimilarFragranceMatch[]>;
}

export const DEFAULT_PAGE_SIZE = 24;

export const DEFAULT_FILTERS: SearchFilters = {
  query: '',
  includeNotes: [],
  excludeNotes: [],
  noteLayer: 'any',
  brands: [],
  accords: [],
  concentrations: [],
  perfumer: '',
  yearMin: null,
  yearMax: null,
  sort: 'relevance',
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
};
