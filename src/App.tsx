import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ActiveFilterBar } from './components/ActiveFilterBar';
import { DatasetLoaderModal } from './components/DatasetLoaderModal';
import { FilterSidebar } from './components/FilterSidebar';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { OmniboxSearch } from './components/OmniboxSearch';
import { Pagination } from './components/Pagination';
import { PerfumeCard } from './components/PerfumeCard';
import { PerfumeDetailDrawer } from './components/PerfumeDetailDrawer';
import { searchEngine } from './lib/searchEngine';
import {
  hasActiveFilters,
  searchParamsToState,
  stateToSearchParams,
} from './lib/urlSync';
import {
  DEFAULT_FILTERS,
  type CatalogMeta,
  type NoteLayer,
  type OmniboxSuggestion,
  type Perfume,
  type SearchFilters,
  type SearchResult,
  type SimilarFragranceMatch,
  type SortOption,
} from './types/perfume';

function getInitialDarkTheme(): boolean {
  if (typeof window === 'undefined') return false;
  const saved = window.localStorage.getItem('perfumepedia-theme');
  if (saved === 'dark') return true;
  if (saved === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export default function App() {
  const initialUrlState = useMemo(
    () =>
      typeof window !== 'undefined'
        ? searchParamsToState(window.location.search)
        : { filters: DEFAULT_FILTERS, selectedPerfumeId: null },
    []
  );

  const [isDark, setIsDark] = useState<boolean>(getInitialDarkTheme);
  const [filters, setFilters] = useState<SearchFilters>(initialUrlState.filters);
  const [selectedPerfumeId, setSelectedPerfumeId] = useState<string | null>(
    initialUrlState.selectedPerfumeId
  );

  const [meta, setMeta] = useState<CatalogMeta | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [selectedPerfume, setSelectedPerfume] = useState<Perfume | null>(null);
  const [similarMatches, setSimilarMatches] = useState<SimilarFragranceMatch[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [datasetVersion, setDatasetVersion] = useState(0);

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [datasetModalOpen, setDatasetModalOpen] = useState(false);

  const omniboxInputRef = useRef<HTMLInputElement | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const accordsSectionRef = useRef<HTMLElement | null>(null);
  const housesSectionRef = useRef<HTMLElement | null>(null);
  const catalogTopRef = useRef<HTMLDivElement | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      window.localStorage.setItem('perfumepedia-theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('perfumepedia-theme', 'light');
    }
  }, [isDark]);

  // Sync URL query params whenever filters or selectedPerfumeId change
  useEffect(() => {
    const params = stateToSearchParams({ filters, selectedPerfumeId });
    const nextSearch = params.toString();
    const currentSearch = window.location.search.replace(/^\?/, '');
    if (nextSearch !== currentSearch) {
      const nextUrl = nextSearch
        ? `${window.location.pathname}?${nextSearch}`
        : window.location.pathname;
      window.history.replaceState(null, '', nextUrl);
    }
  }, [filters, selectedPerfumeId]);

  // Handle browser back/forward navigation
  useEffect(() => {
    function handlePopState() {
      const next = searchParamsToState(window.location.search);
      setFilters(next.filters);
      setSelectedPerfumeId(next.selectedPerfumeId);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Load initial catalog metadata
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const catalogMeta = await searchEngine.getCatalogMeta();
        if (!cancelled) {
          setMeta(catalogMeta);
          setLoadError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Unable to load fragrance archive.'
          );
          setIsLoading(false);
        }
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [datasetVersion]);

  // Execute search whenever filters or dataset change
  useEffect(() => {
    let cancelled = false;
    async function runSearch() {
      try {
        const nextResult = await searchEngine.search(filters);
        if (!cancelled) {
          setResult(nextResult);
          setIsLoading(false);
          setLoadError(null);
          if (nextResult.page !== filters.page) {
            setFilters((prev) => ({ ...prev, page: nextResult.page }));
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Search failed.'
          );
          setIsLoading(false);
        }
      }
    }
    void runSearch();
    return () => {
      cancelled = true;
    };
  }, [filters, datasetVersion]);

  // Load selected perfume & top 4 similar fragrances when drawer is open
  useEffect(() => {
    let cancelled = false;
    async function loadDetail() {
      if (!selectedPerfumeId) {
        setSelectedPerfume(null);
        setSimilarMatches([]);
        return;
      }
      const [perfume, similar] = await Promise.all([
        searchEngine.getById(selectedPerfumeId),
        searchEngine.getSimilar(selectedPerfumeId, 4),
      ]);
      if (!cancelled) {
        setSelectedPerfume(perfume);
        setSimilarMatches(similar);
        if (!perfume) {
          setSelectedPerfumeId(null);
        }
      }
    }
    void loadDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedPerfumeId, datasetVersion]);

  // Filter update helpers
  const updateFilters = useCallback(
    (updater: (prev: SearchFilters) => SearchFilters) => {
      setFilters((prev) => {
        const updated = updater(prev);
        return { ...updated, page: 1 };
      });
    },
    []
  );

  const handleQueryChange = useCallback(
    (query: string) => {
      setFilters((prev) => {
        if (prev.query === query) return prev;
        return { ...prev, query, page: 1 };
      });
    },
    []
  );

  const handleRequestSuggestions = useCallback(async (query: string) => {
    return searchEngine.suggest(query, 8);
  }, []);

  const handleAddIncludeNote = useCallback(
    (note: string) => {
      const lower = note.toLowerCase();
      updateFilters((prev) => {
        if (prev.includeNotes.some((n) => n.toLowerCase() === lower)) {
          return prev;
        }
        return {
          ...prev,
          includeNotes: [...prev.includeNotes, note],
          excludeNotes: prev.excludeNotes.filter((n) => n.toLowerCase() !== lower),
        };
      });
    },
    [updateFilters]
  );

  const handleRemoveIncludeNote = useCallback(
    (note: string) => {
      const lower = note.toLowerCase();
      updateFilters((prev) => ({
        ...prev,
        includeNotes: prev.includeNotes.filter((n) => n.toLowerCase() !== lower),
      }));
    },
    [updateFilters]
  );

  const handleAddExcludeNote = useCallback(
    (note: string) => {
      const lower = note.toLowerCase();
      updateFilters((prev) => {
        if (prev.excludeNotes.some((n) => n.toLowerCase() === lower)) {
          return prev;
        }
        return {
          ...prev,
          excludeNotes: [...prev.excludeNotes, note],
          includeNotes: prev.includeNotes.filter((n) => n.toLowerCase() !== lower),
        };
      });
    },
    [updateFilters]
  );

  const handleRemoveExcludeNote = useCallback(
    (note: string) => {
      const lower = note.toLowerCase();
      updateFilters((prev) => ({
        ...prev,
        excludeNotes: prev.excludeNotes.filter((n) => n.toLowerCase() !== lower),
      }));
    },
    [updateFilters]
  );

  const handleToggleIncludeNote = useCallback(
    (note: string) => {
      const lower = note.toLowerCase();
      updateFilters((prev) => {
        const exists = prev.includeNotes.some((n) => n.toLowerCase() === lower);
        if (exists) {
          return {
            ...prev,
            includeNotes: prev.includeNotes.filter((n) => n.toLowerCase() !== lower),
          };
        }
        return {
          ...prev,
          includeNotes: [...prev.includeNotes, note],
          excludeNotes: prev.excludeNotes.filter((n) => n.toLowerCase() !== lower),
        };
      });
    },
    [updateFilters]
  );

  const handleToggleExcludeNote = useCallback(
    (note: string) => {
      const lower = note.toLowerCase();
      updateFilters((prev) => {
        const exists = prev.excludeNotes.some((n) => n.toLowerCase() === lower);
        if (exists) {
          return {
            ...prev,
            excludeNotes: prev.excludeNotes.filter((n) => n.toLowerCase() !== lower),
          };
        }
        return {
          ...prev,
          excludeNotes: [...prev.excludeNotes, note],
          includeNotes: prev.includeNotes.filter((n) => n.toLowerCase() !== lower),
        };
      });
    },
    [updateFilters]
  );

  const handleNoteLayerChange = useCallback(
    (noteLayer: NoteLayer) => {
      updateFilters((prev) => ({ ...prev, noteLayer }));
    },
    [updateFilters]
  );

  const handleToggleBrand = useCallback(
    (brand: string) => {
      const lower = brand.toLowerCase();
      updateFilters((prev) => {
        const exists = prev.brands.some((b) => b.toLowerCase() === lower);
        return {
          ...prev,
          brands: exists
            ? prev.brands.filter((b) => b.toLowerCase() !== lower)
            : [...prev.brands, brand],
        };
      });
    },
    [updateFilters]
  );

  const handleToggleAccord = useCallback(
    (accord: string) => {
      const lower = accord.toLowerCase();
      updateFilters((prev) => {
        const exists = prev.accords.some((a) => a.toLowerCase() === lower);
        return {
          ...prev,
          accords: exists
            ? prev.accords.filter((a) => a.toLowerCase() !== lower)
            : [...prev.accords, accord],
        };
      });
    },
    [updateFilters]
  );

  const handleToggleConcentration = useCallback(
    (conc: string) => {
      const lower = conc.toLowerCase();
      updateFilters((prev) => {
        const exists = prev.concentrations.some((c) => c.toLowerCase() === lower);
        return {
          ...prev,
          concentrations: exists
            ? prev.concentrations.filter((c) => c.toLowerCase() !== lower)
            : [...prev.concentrations, conc],
        };
      });
    },
    [updateFilters]
  );

  const handlePerfumerChange = useCallback(
    (perfumer: string) => {
      updateFilters((prev) => ({ ...prev, perfumer }));
    },
    [updateFilters]
  );

  const handleYearRangeChange = useCallback(
    (yearMin: number | null, yearMax: number | null) => {
      updateFilters((prev) => ({ ...prev, yearMin, yearMax }));
    },
    [updateFilters]
  );

  const handleSortChange = useCallback((sort: SortOption) => {
    setFilters((prev) => ({ ...prev, sort, page: 1 }));
  }, []);

  const handlePageChange = useCallback((page: number) => {
    setFilters((prev) => ({ ...prev, page }));
    catalogTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleResetAll = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  const handleSelectSuggestion = useCallback(
    (suggestion: OmniboxSuggestion) => {
      if (suggestion.type === 'perfume' && suggestion.perfumeId) {
        setSelectedPerfumeId(suggestion.perfumeId);
        return;
      }
      if (suggestion.type === 'brand') {
        handleQueryChange('');
        updateFilters((prev) => ({
          ...prev,
          query: '',
          brands: prev.brands.some(
            (b) => b.toLowerCase() === suggestion.value.toLowerCase()
          )
            ? prev.brands
            : [...prev.brands, suggestion.value],
        }));
        return;
      }
      if (suggestion.type === 'note') {
        updateFilters((prev) => ({
          ...prev,
          query: '',
          includeNotes: prev.includeNotes.some(
            (n) => n.toLowerCase() === suggestion.value.toLowerCase()
          )
            ? prev.includeNotes
            : [...prev.includeNotes, suggestion.value],
        }));
        return;
      }
      if (suggestion.type === 'perfumer') {
        updateFilters((prev) => ({
          ...prev,
          query: '',
          perfumer: suggestion.value,
        }));
        return;
      }
      if (suggestion.type === 'accord') {
        updateFilters((prev) => ({
          ...prev,
          query: '',
          accords: prev.accords.some(
            (a) => a.toLowerCase() === suggestion.value.toLowerCase()
          )
            ? prev.accords
            : [...prev.accords, suggestion.value],
        }));
      }
    },
    [handleQueryChange, updateFilters]
  );

  const handleJumpToSection = useCallback(
    (section: 'archive' | 'notes' | 'accords' | 'houses') => {
      if (section === 'archive') {
        catalogTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        omniboxInputRef.current?.focus();
        return;
      }
      const isMobile = window.innerWidth < 1024;
      if (isMobile) {
        setMobileFiltersOpen(true);
        return;
      }
      if (section === 'notes') {
        noteInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        noteInputRef.current?.focus();
      } else if (section === 'accords') {
        accordsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (section === 'houses') {
        housesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    },
    []
  );

  const handleLoadCustomRecords = useCallback(
    async (records: Perfume[], sourceLabel: string) => {
      const nextMeta = await searchEngine.loadCustomRecords(records, sourceLabel);
      setMeta(nextMeta);
      setFilters(DEFAULT_FILTERS);
      setSelectedPerfumeId(null);
      setDatasetVersion((v) => v + 1);
    },
    []
  );

  const handleResetDefaultDataset = useCallback(async () => {
    const nextMeta = await searchEngine.resetToDefaultDataset();
    setMeta(nextMeta);
    setFilters(DEFAULT_FILTERS);
    setSelectedPerfumeId(null);
    setDatasetVersion((v) => v + 1);
  }, []);

  const activeFilterCount =
    (filters.query.trim() ? 1 : 0) +
    filters.includeNotes.length +
    filters.excludeNotes.length +
    (filters.noteLayer !== 'any' ? 1 : 0) +
    filters.brands.length +
    filters.accords.length +
    filters.concentrations.length +
    (filters.perfumer ? 1 : 0) +
    (filters.yearMin !== null || filters.yearMax !== null ? 1 : 0);

  const total = result?.total ?? 0;
  const pageStart =
    total === 0 ? 0 : (filters.page - 1) * filters.pageSize + 1;
  const pageEnd = Math.min(total, filters.page * filters.pageSize);
  const filtersActive = hasActiveFilters(filters);

  const sidebarContent = (
    <FilterSidebar
      filters={filters}
      facets={
        result?.facets ?? {
          brands: [],
          accords: [],
          concentrations: [],
          perfumers: [],
        }
      }
      meta={meta}
      onAddIncludeNote={handleAddIncludeNote}
      onRemoveIncludeNote={handleRemoveIncludeNote}
      onAddExcludeNote={handleAddExcludeNote}
      onRemoveExcludeNote={handleRemoveExcludeNote}
      onNoteLayerChange={handleNoteLayerChange}
      onToggleBrand={handleToggleBrand}
      onToggleAccord={handleToggleAccord}
      onToggleConcentration={handleToggleConcentration}
      onPerfumerChange={handlePerfumerChange}
      onYearRangeChange={handleYearRangeChange}
      onResetAll={handleResetAll}
      hasActiveFilters={filtersActive}
      noteInputRef={noteInputRef}
      accordsSectionRef={accordsSectionRef}
      housesSectionRef={housesSectionRef}
    />
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F6F1] text-[#1A1918] dark:bg-[#121110] dark:text-[#F3F0EA]">
      <Header
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onResetHome={() => {
          handleResetAll();
          setSelectedPerfumeId(null);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onJumpToSection={handleJumpToSection}
      />

      {/* Editorial Index Masthead + Focal Omnibox Search */}
      <section className="border-b border-[#E5E0D5] bg-[#F4F1EA]/70 dark:border-[#2A2723] dark:bg-[#161513]">
        <div className="mx-auto max-w-[1440px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-xl">
              <h1 className="font-serif text-3xl font-medium tracking-tight text-[#1A1918] [text-wrap:balance] sm:text-4xl dark:text-[#F3F0EA]">
                The Olfactory Index
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#78716C] tabular-nums dark:text-[#9A948B]">
                <span>{meta ? `${meta.totalCount.toLocaleString()} Fragrances` : 'Loading archive'}</span>
                {meta && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{meta.allBrands.length} Houses</span>
                    <span aria-hidden="true">·</span>
                    <span>{meta.allNotes.length} Indexed Notes</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {meta.minYear}–{meta.maxYear}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="w-full lg:max-w-xl">
              <OmniboxSearch
                value={filters.query}
                onQueryChange={handleQueryChange}
                onRequestSuggestions={handleRequestSuggestions}
                onSelectSuggestion={handleSelectSuggestion}
                inputRef={omniboxInputRef}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Encyclopedia Workspace */}
      <main
        ref={catalogTopRef}
        className="mx-auto flex w-full max-w-[1440px] flex-1 gap-8 px-4 py-7 sm:px-6 lg:px-8"
      >
        {/* Sticky Desktop Filter Sidebar */}
        <aside
          aria-label="Catalog filters"
          className="hidden w-[290px] shrink-0 lg:block"
        >
          <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pr-3 editorial-scroll">
            {sidebarContent}
          </div>
        </aside>

        {/* Catalog Results Column */}
        <div className="min-w-0 flex-1">
          <ActiveFilterBar
            filters={filters}
            total={total}
            pageStart={pageStart}
            pageEnd={pageEnd}
            activeFilterCount={activeFilterCount}
            isLoading={isLoading}
            onSortChange={handleSortChange}
            onRemoveQuery={() => handleQueryChange('')}
            onRemoveIncludeNote={handleRemoveIncludeNote}
            onRemoveExcludeNote={handleRemoveExcludeNote}
            onResetNoteLayer={() => handleNoteLayerChange('any')}
            onToggleBrand={handleToggleBrand}
            onToggleAccord={handleToggleAccord}
            onToggleConcentration={handleToggleConcentration}
            onClearPerfumer={() => handlePerfumerChange('')}
            onClearYears={() => handleYearRangeChange(null, null)}
            onResetAll={handleResetAll}
            onOpenMobileFilters={() => setMobileFiltersOpen(true)}
          />

          {loadError ? (
            <div
              role="alert"
              className="rounded-md border border-[#88363B]/35 bg-[#FFFFFF] p-8 text-center dark:border-[#DF7A80]/35 dark:bg-[#1A1917]"
            >
              <h2 className="font-serif text-2xl font-medium text-[#1A1918] dark:text-[#F3F0EA]">
                Unable to load catalog
              </h2>
              <p className="mt-2 text-sm text-[#57534E] dark:text-[#B5AFA6]">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => setDatasetVersion((v) => v + 1)}
                className="mt-5 inline-flex h-9 items-center rounded-md bg-[#1A1918] px-4 text-xs font-medium text-[#F8F6F1] dark:bg-[#F3F0EA] dark:text-[#121110]"
              >
                Retry
              </button>
            </div>
          ) : isLoading ? (
            <div
              aria-label="Loading fragrances"
              className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
            >
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-72 animate-pulse rounded-md border border-[#E5E0D5] bg-[#EFECE5]/60 dark:border-[#2A2723] dark:bg-[#1A1917]"
                />
              ))}
            </div>
          ) : result && result.items.length === 0 ? (
            <div className="rounded-md border border-[#E5E0D5] bg-[#FFFFFF] px-6 py-14 text-center dark:border-[#2A2723] dark:bg-[#1A1917]">
              <h2 className="font-serif text-2xl font-medium text-[#1A1918] dark:text-[#F3F0EA]">
                No matching fragrances
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#57534E] dark:text-[#B5AFA6]">
                Try broadening your note layer, removing an excluded note, or resetting your active filters to explore the full archive.
              </p>
              <button
                type="button"
                onClick={handleResetAll}
                className="mt-5 inline-flex h-9 items-center rounded-md bg-[#1A1918] px-4 text-xs font-medium text-[#F8F6F1] transition-opacity hover:opacity-90 dark:bg-[#F3F0EA] dark:text-[#121110]"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <>
              <div
                data-testid="catalog-grid"
                className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
              >
                {result?.items.map((perfume) => (
                  <PerfumeCard
                    key={perfume.id}
                    perfume={perfume}
                    isDark={isDark}
                    onSelect={(item) => setSelectedPerfumeId(item.id)}
                  />
                ))}
              </div>

              {result && (
                <Pagination
                  page={result.page}
                  totalPages={result.totalPages}
                  onPageChange={handlePageChange}
                />
              )}
            </>
          )}
        </div>
      </main>

      <Footer
        totalCount={meta?.totalCount ?? 0}
        sourceLabel={meta?.sourceLabel ?? 'Built-in Archive'}
        isCustomDataset={meta?.isCustomDataset ?? false}
        onOpenDatasetLoader={() => setDatasetModalOpen(true)}
        onResetDefaultDataset={() => void handleResetDefaultDataset()}
      />

      {/* Mobile Slide-Over Filter Drawer */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filter fragrances"
        >
          <div
            className="fixed inset-0 bg-[#121110]/45 backdrop-blur-[1px] dark:bg-black/65"
            onClick={() => setMobileFiltersOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-full max-w-xs flex-col border-r border-[#E5E0D5] bg-[#F8F6F1] shadow-2xl dark:border-[#2A2723] dark:bg-[#121110]">
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E5E0D5] px-4 dark:border-[#2A2723]">
              <span className="font-serif text-lg font-medium text-[#1A1918] dark:text-[#F3F0EA]">
                Filters
              </span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filters"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#DDD7CA] text-[#1A1918] dark:border-[#2D2A26] dark:text-[#F3F0EA]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-5 editorial-scroll">
              {sidebarContent}
            </div>
            <div className="shrink-0 border-t border-[#E5E0D5] p-4 dark:border-[#2A2723]">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="h-10 w-full rounded-md bg-[#1A1918] text-xs font-medium text-[#F8F6F1] tabular-nums dark:bg-[#F3F0EA] dark:text-[#121110]"
              >
                Show {total.toLocaleString()} {total === 1 ? 'Fragrance' : 'Fragrances'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fragrance Detail Slide-Over Drawer */}
      <PerfumeDetailDrawer
        perfume={selectedPerfume}
        similar={similarMatches}
        isDark={isDark}
        includedNotes={filters.includeNotes}
        excludedNotes={filters.excludeNotes}
        activeAccords={filters.accords}
        onClose={() => setSelectedPerfumeId(null)}
        onSelectSimilar={(match) => setSelectedPerfumeId(match.id)}
        onFilterByBrand={(brand) => {
          updateFilters((prev) => ({
            ...prev,
            brands: [brand],
          }));
          setSelectedPerfumeId(null);
        }}
        onFilterByPerfumer={(perfumer) => {
          handlePerfumerChange(perfumer);
          setSelectedPerfumeId(null);
        }}
        onToggleIncludeNote={handleToggleIncludeNote}
        onToggleExcludeNote={handleToggleExcludeNote}
        onToggleAccord={handleToggleAccord}
      />

      {/* Local CSV/JSON Dev Loader Modal */}
      <DatasetLoaderModal
        isOpen={datasetModalOpen}
        isCustomDataset={meta?.isCustomDataset ?? false}
        currentSourceLabel={meta?.sourceLabel ?? 'Built-in Archive'}
        currentCount={meta?.totalCount ?? 0}
        onClose={() => setDatasetModalOpen(false)}
        onLoadRecords={handleLoadCustomRecords}
        onResetDefault={handleResetDefaultDataset}
      />
    </div>
  );
}
