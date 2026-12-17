import { useMemo, useState } from 'react';
import { Minus, Plus, Search, X } from 'lucide-react';
import { getAccordStyle } from '../lib/accordPalette';
import type {
  CatalogMeta,
  FacetCounts,
  NoteLayer,
  SearchFilters,
} from '../types/perfume';

interface FilterSidebarProps {
  filters: SearchFilters;
  facets: FacetCounts;
  meta: CatalogMeta | null;
  onAddIncludeNote: (note: string) => void;
  onRemoveIncludeNote: (note: string) => void;
  onAddExcludeNote: (note: string) => void;
  onRemoveExcludeNote: (note: string) => void;
  onNoteLayerChange: (layer: NoteLayer) => void;
  onToggleBrand: (brand: string) => void;
  onToggleAccord: (accord: string) => void;
  onToggleConcentration: (conc: string) => void;
  onPerfumerChange: (perfumer: string) => void;
  onYearRangeChange: (min: number | null, max: number | null) => void;
  onResetAll: () => void;
  hasActiveFilters: boolean;
  noteInputRef?: React.RefObject<HTMLInputElement | null>;
  accordsSectionRef?: React.RefObject<HTMLElement | null>;
  housesSectionRef?: React.RefObject<HTMLElement | null>;
}

const LAYER_OPTIONS: Array<{ value: NoteLayer; label: string }> = [
  { value: 'any', label: 'Any' },
  { value: 'top', label: 'Top' },
  { value: 'middle', label: 'Middle' },
  { value: 'base', label: 'Base' },
];

export function FilterSidebar({
  filters,
  facets,
  meta,
  onAddIncludeNote,
  onRemoveIncludeNote,
  onAddExcludeNote,
  onRemoveExcludeNote,
  onNoteLayerChange,
  onToggleBrand,
  onToggleAccord,
  onToggleConcentration,
  onPerfumerChange,
  onYearRangeChange,
  onResetAll,
  hasActiveFilters,
  noteInputRef,
  accordsSectionRef,
  housesSectionRef,
}: FilterSidebarProps) {
  const [noteSearch, setNoteSearch] = useState('');
  const [brandSearch, setBrandSearch] = useState('');
  const [showAllBrands, setShowAllBrands] = useState(false);
  const [showAllAccords, setShowAllAccords] = useState(false);
  const [perfumerSearch, setPerfumerSearch] = useState('');
  const [perfumerOpen, setPerfumerOpen] = useState(false);

  const minCatalogYear = meta?.minYear ?? 1900;
  const maxCatalogYear = meta?.maxYear ?? 2025;
  const currentMinYear = filters.yearMin ?? minCatalogYear;
  const currentMaxYear = filters.yearMax ?? maxCatalogYear;

  const matchingNotes = useMemo(() => {
    const all = meta?.allNotes ?? [];
    const q = noteSearch.trim().toLowerCase();
    const list = q
      ? all.filter((n) => n.value.toLowerCase().includes(q))
      : all;
    return list.slice(0, q ? 10 : 8);
  }, [meta, noteSearch]);

  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    const list = q
      ? facets.brands.filter((b) => b.value.toLowerCase().includes(q))
      : facets.brands;
    return q ? list.slice(0, 60) : showAllBrands ? list.slice(0, 120) : list.slice(0, 8);
  }, [facets.brands, brandSearch, showAllBrands]);

  const visibleAccords = useMemo(() => {
    return showAllAccords ? facets.accords : facets.accords.slice(0, 12);
  }, [facets.accords, showAllAccords]);

  const filteredPerfumers = useMemo(() => {
    const q = perfumerSearch.trim().toLowerCase();
    const list = q
      ? facets.perfumers.filter((p) => p.value.toLowerCase().includes(q))
      : facets.perfumers;
    return list.slice(0, 30);
  }, [facets.perfumers, perfumerSearch]);

  const includeSet = useMemo(
    () => new Set(filters.includeNotes.map((n) => n.toLowerCase())),
    [filters.includeNotes]
  );
  const excludeSet = useMemo(
    () => new Set(filters.excludeNotes.map((n) => n.toLowerCase())),
    [filters.excludeNotes]
  );

  function handleYearMinInput(val: string) {
    if (!val.trim()) {
      onYearRangeChange(null, filters.yearMax);
      return;
    }
    const parsed = Number.parseInt(val, 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(parsed, currentMaxYear);
      onYearRangeChange(clamped, filters.yearMax);
    }
  }

  function handleYearMaxInput(val: string) {
    if (!val.trim()) {
      onYearRangeChange(filters.yearMin, null);
      return;
    }
    const parsed = Number.parseInt(val, 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(parsed, currentMinYear);
      onYearRangeChange(filters.yearMin, clamped);
    }
  }

  const sliderSpan = Math.max(1, maxCatalogYear - minCatalogYear);
  const minPercent = Math.max(
    0,
    Math.min(100, ((currentMinYear - minCatalogYear) / sliderSpan) * 100)
  );
  const maxPercent = Math.max(
    0,
    Math.min(100, ((currentMaxYear - minCatalogYear) / sliderSpan) * 100)
  );

  return (
    <div className="space-y-6 text-sm">
      {/* Top sidebar title + Reset */}
      <div className="flex items-center justify-between border-b border-[#E5E0D5] pb-3 dark:border-[#2A2723]">
        <h2 className="font-serif text-xl font-medium text-[#1A1918] dark:text-[#F3F0EA]">
          Refine Archive
        </h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetAll}
            className="text-xs font-medium text-[#8C5A2B] underline underline-offset-4 transition-opacity hover:opacity-75 dark:text-[#D4A373]"
          >
            Reset
          </button>
        )}
      </div>

      {/* 1. Signature Multi-Note Filter (Include & Exclude + Layer Toggle) */}
      <section aria-labelledby="filter-notes-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3
            id="filter-notes-heading"
            className="text-xs font-semibold tracking-wider text-[#57534E] uppercase dark:text-[#B5AFA6]"
          >
            Scent Notes
          </h3>
          <span className="text-[11px] text-[#78716C] dark:text-[#8B857C]">
            Include (AND) / Exclude (NOT)
          </span>
        </div>

        {/* Layer segmented toggle */}
        <div
          role="group"
          aria-label="Note pyramid layer"
          className="grid grid-cols-4 gap-1 rounded-md border border-[#E5E0D5] bg-[#F1EDE5] p-1 dark:border-[#2A2723] dark:bg-[#1A1917]"
        >
          {LAYER_OPTIONS.map((option) => {
            const active = filters.noteLayer === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onNoteLayerChange(option.value)}
                className={`h-7 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#FFFFFF] text-[#1A1918] shadow-xs dark:bg-[#2C2925] dark:text-[#F3F0EA]'
                    : 'text-[#57534E] hover:text-[#1A1918] dark:text-[#9A948B] dark:hover:text-[#F3F0EA]'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {/* Active Include & Exclude summary inside sidebar */}
        {(filters.includeNotes.length > 0 || filters.excludeNotes.length > 0) && (
          <div className="space-y-1.5">
            {filters.includeNotes.map((note) => (
              <div
                key={`side-inc-${note}`}
                className="flex items-center justify-between rounded border border-[#3A5A40]/35 bg-[#3A5A40]/8 px-2.5 py-1.5 text-xs text-[#28422D] dark:border-[#6BB07B]/40 dark:bg-[#6BB07B]/12 dark:text-[#A3D9AF]"
              >
                <span className="truncate font-medium">Include: {note}</span>
                <button
                  type="button"
                  onClick={() => onRemoveIncludeNote(note)}
                  aria-label={`Remove included note ${note}`}
                  className="ml-2 shrink-0 rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
            {filters.excludeNotes.map((note) => (
              <div
                key={`side-exc-${note}`}
                className="flex items-center justify-between rounded border border-[#88363B]/35 bg-[#88363B]/8 px-2.5 py-1.5 text-xs text-[#6E262A] dark:border-[#DF7A80]/40 dark:bg-[#DF7A80]/12 dark:text-[#F2A6AA]"
              >
                <span className="truncate font-medium">Exclude: {note}</span>
                <button
                  type="button"
                  onClick={() => onRemoveExcludeNote(note)}
                  aria-label={`Remove excluded note ${note}`}
                  className="ml-2 shrink-0 rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Searchable note picker with Include (+) and Exclude (−) controls */}
        <div className="relative">
          <label htmlFor="note-filter-search" className="sr-only">
            Filter scent notes to include or exclude
          </label>
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78716C] dark:text-[#8B857C]"
            aria-hidden="true"
          />
          <input
            ref={noteInputRef}
            id="note-filter-search"
            type="text"
            value={noteSearch}
            onChange={(e) => setNoteSearch(e.target.value)}
            placeholder="Find a note (e.g. Bergamot, Vanilla)..."
            className="h-9 w-full rounded-md border border-[#DDD7CA] bg-[#FFFFFF] pl-8 pr-8 text-xs text-[#1A1918] placeholder:text-[#78716C] focus:border-[#8C5A2B] focus:outline-none dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA] dark:placeholder:text-[#8B857C]"
          />
          {noteSearch && (
            <button
              type="button"
              aria-label="Clear note search"
              onClick={() => setNoteSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1A1918] dark:text-[#8B857C] dark:hover:text-[#F3F0EA]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <ul className="max-h-48 divide-y divide-[#EFECE5] overflow-y-auto rounded-md border border-[#E5E0D5] bg-[#FFFFFF] editorial-scroll dark:divide-[#26231F] dark:border-[#2A2723] dark:bg-[#1A1917]">
          {matchingNotes.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-[#78716C] dark:text-[#8B857C]">
              No matching notes
            </li>
          ) : (
            matchingNotes.map((noteItem) => {
              const lower = noteItem.value.toLowerCase();
              const isIncluded = includeSet.has(lower);
              const isExcluded = excludeSet.has(lower);

              return (
                <li
                  key={noteItem.value}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs"
                >
                  <span className="min-w-0 flex-1 truncate text-[#1A1918] dark:text-[#EAE5DC]">
                    {noteItem.value}{' '}
                    <span className="font-mono text-[11px] tabular-nums text-[#78716C] dark:text-[#8B857C]">
                      ({noteItem.count})
                    </span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Include note ${noteItem.value}`}
                      aria-pressed={isIncluded}
                      onClick={() => {
                        if (isIncluded) onRemoveIncludeNote(noteItem.value);
                        else onAddIncludeNote(noteItem.value);
                      }}
                      title={`Include ${noteItem.value}`}
                      className={`inline-flex h-6 w-6 items-center justify-center rounded border transition-colors ${
                        isIncluded
                          ? 'border-[#3A5A40] bg-[#3A5A40] text-white dark:border-[#6BB07B] dark:bg-[#6BB07B] dark:text-[#121110]'
                          : 'border-[#DDD7CA] text-[#57534E] hover:border-[#3A5A40] hover:text-[#3A5A40] dark:border-[#33302B] dark:text-[#B5AFA6] dark:hover:border-[#6BB07B] dark:hover:text-[#6BB07B]'
                      }`}
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Exclude note ${noteItem.value}`}
                      aria-pressed={isExcluded}
                      onClick={() => {
                        if (isExcluded) onRemoveExcludeNote(noteItem.value);
                        else onAddExcludeNote(noteItem.value);
                      }}
                      title={`Exclude ${noteItem.value}`}
                      className={`inline-flex h-6 w-6 items-center justify-center rounded border transition-colors ${
                        isExcluded
                          ? 'border-[#88363B] bg-[#88363B] text-white dark:border-[#DF7A80] dark:bg-[#DF7A80] dark:text-[#121110]'
                          : 'border-[#DDD7CA] text-[#57534E] hover:border-[#88363B] hover:text-[#88363B] dark:border-[#33302B] dark:text-[#B5AFA6] dark:hover:border-[#DF7A80] dark:hover:text-[#DF7A80]'
                      }`}
                    >
                      <Minus className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </section>

      {/* 2. Main Accords (Interactive Filter Controls) */}
      <section
        ref={accordsSectionRef}
        aria-labelledby="filter-accords-heading"
        className="space-y-2.5 border-t border-[#E5E0D5] pt-5 dark:border-[#2A2723]"
      >
        <h3
          id="filter-accords-heading"
          className="text-xs font-semibold tracking-wider text-[#57534E] uppercase dark:text-[#B5AFA6]"
        >
          Main Accords
        </h3>

        <div className="flex flex-wrap gap-1.5">
          {visibleAccords.map((accord) => {
            const active = filters.accords.some(
              (a) => a.toLowerCase() === accord.value.toLowerCase()
            );
            const style = getAccordStyle(accord.value);
            return (
              <button
                key={accord.value}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleAccord(accord.value)}
                className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 text-xs transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#1A1918] bg-[#1A1918] font-medium text-[#F8F6F1] dark:border-[#F3F0EA] dark:bg-[#F3F0EA] dark:text-[#121110]'
                    : 'border-[#DDD7CA] bg-[#FFFFFF] text-[#1A1918] hover:border-[#B5ABA0] hover:bg-[#F5F2EC] dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#EAE5DC] dark:hover:border-[#443F39]'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-[2px] shrink-0"
                  style={{ backgroundColor: style.swatch }}
                  aria-hidden="true"
                />
                <span>{accord.value}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active
                      ? 'text-[#F8F6F1]/75 dark:text-[#121110]/75'
                      : 'text-[#78716C] dark:text-[#8B857C]'
                  }`}
                >
                  {accord.count}
                </span>
              </button>
            );
          })}
        </div>

        {facets.accords.length > 12 && (
          <button
            type="button"
            onClick={() => setShowAllAccords((prev) => !prev)}
            className="text-xs font-medium text-[#78716C] underline underline-offset-4 hover:text-[#1A1918] dark:text-[#9A948B] dark:hover:text-[#F3F0EA]"
          >
            {showAllAccords
              ? 'Show fewer accords'
              : `Show all ${facets.accords.length} accords`}
          </button>
        )}
      </section>

      {/* 3. Houses / Brands (Searchable Multi-Select with Live Counts) */}
      <section
        ref={housesSectionRef}
        aria-labelledby="filter-brands-heading"
        className="space-y-2.5 border-t border-[#E5E0D5] pt-5 dark:border-[#2A2723]"
      >
        <h3
          id="filter-brands-heading"
          className="text-xs font-semibold tracking-wider text-[#57534E] uppercase dark:text-[#B5AFA6]"
        >
          Houses
        </h3>

        <div className="relative">
          <label htmlFor="brand-filter-search" className="sr-only">
            Search fragrance houses
          </label>
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78716C] dark:text-[#8B857C]"
            aria-hidden="true"
          />
          <input
            id="brand-filter-search"
            type="text"
            value={brandSearch}
            onChange={(e) => setBrandSearch(e.target.value)}
            placeholder="Filter houses..."
            className="h-8 w-full rounded-md border border-[#DDD7CA] bg-[#FFFFFF] pl-8 pr-7 text-xs text-[#1A1918] placeholder:text-[#78716C] focus:border-[#8C5A2B] focus:outline-none dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA] dark:placeholder:text-[#8B857C]"
          />
          {brandSearch && (
            <button
              type="button"
              aria-label="Clear house filter"
              onClick={() => setBrandSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1A1918] dark:text-[#8B857C] dark:hover:text-[#F3F0EA]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="max-h-52 space-y-1 overflow-y-auto pr-1 editorial-scroll">
          {filteredBrands.map((brand) => {
            const checked = filters.brands.some(
              (b) => b.toLowerCase() === brand.value.toLowerCase()
            );
            return (
              <label
                key={brand.value}
                className="flex cursor-pointer items-center justify-between gap-2 rounded px-1.5 py-1 text-xs transition-colors hover:bg-[#EFECE5] dark:hover:bg-[#211F1C]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleBrand(brand.value)}
                    className="h-3.5 w-3.5 rounded border-[#C8BFB0] accent-[#1A1918] dark:border-[#443F39] dark:accent-[#F3F0EA]"
                  />
                  <span className="truncate text-[#1A1918] dark:text-[#EAE5DC]">
                    {brand.value}
                  </span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#78716C] dark:text-[#8B857C]">
                  {brand.count}
                </span>
              </label>
            );
          })}
          {filteredBrands.length === 0 && (
            <p className="px-1.5 py-2 text-xs text-[#78716C] dark:text-[#8B857C]">
              No matching houses
            </p>
          )}
        </div>

        {!brandSearch && facets.brands.length > 8 && (
          <button
            type="button"
            onClick={() => setShowAllBrands((prev) => !prev)}
            className="text-xs font-medium text-[#78716C] underline underline-offset-4 hover:text-[#1A1918] dark:text-[#9A948B] dark:hover:text-[#F3F0EA]"
          >
            {showAllBrands
              ? 'Show fewer houses'
              : `Show all ${facets.brands.length} houses`}
          </button>
        )}
      </section>

      {/* 4. Concentration (Checkboxes) */}
      <section
        aria-labelledby="filter-conc-heading"
        className="space-y-2.5 border-t border-[#E5E0D5] pt-5 dark:border-[#2A2723]"
      >
        <h3
          id="filter-conc-heading"
          className="text-xs font-semibold tracking-wider text-[#57534E] uppercase dark:text-[#B5AFA6]"
        >
          Concentration
        </h3>
        <div className="space-y-1">
          {facets.concentrations.map((conc) => {
            const checked = filters.concentrations.some(
              (c) => c.toLowerCase() === conc.value.toLowerCase()
            );
            return (
              <label
                key={conc.value}
                className="flex cursor-pointer items-center justify-between gap-2 rounded px-1.5 py-1 text-xs transition-colors hover:bg-[#EFECE5] dark:hover:bg-[#211F1C]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleConcentration(conc.value)}
                    className="h-3.5 w-3.5 rounded border-[#C8BFB0] accent-[#1A1918] dark:border-[#443F39] dark:accent-[#F3F0EA]"
                  />
                  <span className="truncate text-[#1A1918] dark:text-[#EAE5DC]">
                    {conc.value}
                  </span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#78716C] dark:text-[#8B857C]">
                  {conc.count}
                </span>
              </label>
            );
          })}
        </div>
      </section>

      {/* 5. Perfumer (Searchable Select) */}
      <section
        aria-labelledby="filter-perfumer-heading"
        className="space-y-2.5 border-t border-[#E5E0D5] pt-5 dark:border-[#2A2723]"
      >
        <div className="flex items-center justify-between">
          <h3
            id="filter-perfumer-heading"
            className="text-xs font-semibold tracking-wider text-[#57534E] uppercase dark:text-[#B5AFA6]"
          >
            Perfumer
          </h3>
          {filters.perfumer && (
            <button
              type="button"
              onClick={() => {
                onPerfumerChange('');
                setPerfumerSearch('');
              }}
              className="text-[11px] font-medium text-[#8C5A2B] hover:underline dark:text-[#D4A373]"
            >
              Clear
            </button>
          )}
        </div>

        <div className="relative">
          <label htmlFor="perfumer-filter-input" className="sr-only">
            Select perfumer
          </label>
          <input
            id="perfumer-filter-input"
            type="text"
            value={perfumerOpen ? perfumerSearch : filters.perfumer || perfumerSearch}
            onFocus={() => {
              setPerfumerOpen(true);
              setPerfumerSearch('');
            }}
            onBlur={() => {
              window.setTimeout(() => setPerfumerOpen(false), 150);
            }}
            onChange={(e) => {
              setPerfumerSearch(e.target.value);
              setPerfumerOpen(true);
            }}
            placeholder="All perfumers — type to search..."
            className="h-9 w-full rounded-md border border-[#DDD7CA] bg-[#FFFFFF] px-2.5 pr-8 text-xs text-[#1A1918] placeholder:text-[#78716C] focus:border-[#8C5A2B] focus:outline-none dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA] dark:placeholder:text-[#8B857C]"
          />
          {filters.perfumer && !perfumerOpen && (
            <button
              type="button"
              aria-label="Clear selected perfumer"
              onClick={() => {
                onPerfumerChange('');
                setPerfumerSearch('');
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1A1918] dark:text-[#8B857C] dark:hover:text-[#F3F0EA]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}

          {perfumerOpen && (
            <ul
              role="listbox"
              aria-label="Perfumer options"
              className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-md border border-[#DDD7CA] bg-[#FFFFFF] py-1 shadow-md editorial-scroll dark:border-[#2D2A26] dark:bg-[#1A1917]"
            >
              {filteredPerfumers.length === 0 ? (
                <li className="px-2.5 py-2 text-xs text-[#78716C] dark:text-[#8B857C]">
                  No perfumers found
                </li>
              ) : (
                filteredPerfumers.map((p) => {
                  const selected =
                    filters.perfumer.toLowerCase() === p.value.toLowerCase();
                  return (
                    <li key={p.value} role="option" aria-selected={selected}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onPerfumerChange(p.value);
                          setPerfumerSearch('');
                          setPerfumerOpen(false);
                        }}
                        className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs transition-colors ${
                          selected
                            ? 'bg-[#F1EDE5] font-medium text-[#1A1918] dark:bg-[#26231F] dark:text-[#F3F0EA]'
                            : 'text-[#1A1918] hover:bg-[#F8F6F1] dark:text-[#EAE5DC] dark:hover:bg-[#23211E]'
                        }`}
                      >
                        <span className="truncate">{p.value}</span>
                        <span className="ml-2 font-mono text-[11px] tabular-nums text-[#78716C] dark:text-[#8B857C]">
                          {p.count}
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          )}
        </div>
      </section>

      {/* 6. Release Year (Min/Max Inputs + Dual Range Slider) */}
      <section
        aria-labelledby="filter-year-heading"
        className="space-y-3 border-t border-[#E5E0D5] pt-5 dark:border-[#2A2723]"
      >
        <div className="flex items-center justify-between">
          <h3
            id="filter-year-heading"
            className="text-xs font-semibold tracking-wider text-[#57534E] uppercase dark:text-[#B5AFA6]"
          >
            Release Year
          </h3>
          {(filters.yearMin !== null || filters.yearMax !== null) && (
            <button
              type="button"
              onClick={() => onYearRangeChange(null, null)}
              className="text-[11px] font-medium text-[#8C5A2B] hover:underline dark:text-[#D4A373]"
            >
              Clear
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="year-min-input"
              className="mb-1 block text-[11px] text-[#78716C] dark:text-[#8B857C]"
            >
              From
            </label>
            <input
              id="year-min-input"
              type="number"
              min={minCatalogYear}
              max={maxCatalogYear}
              value={filters.yearMin ?? ''}
              placeholder={String(minCatalogYear)}
              onChange={(e) => handleYearMinInput(e.target.value)}
              className="h-8 w-full rounded-md border border-[#DDD7CA] bg-[#FFFFFF] px-2 font-mono text-xs tabular-nums text-[#1A1918] placeholder:text-[#A8A29E] focus:border-[#8C5A2B] focus:outline-none dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA]"
            />
          </div>
          <div>
            <label
              htmlFor="year-max-input"
              className="mb-1 block text-[11px] text-[#78716C] dark:text-[#8B857C]"
            >
              To
            </label>
            <input
              id="year-max-input"
              type="number"
              min={minCatalogYear}
              max={maxCatalogYear}
              value={filters.yearMax ?? ''}
              placeholder={String(maxCatalogYear)}
              onChange={(e) => handleYearMaxInput(e.target.value)}
              className="h-8 w-full rounded-md border border-[#DDD7CA] bg-[#FFFFFF] px-2 font-mono text-xs tabular-nums text-[#1A1918] placeholder:text-[#A8A29E] focus:border-[#8C5A2B] focus:outline-none dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA]"
            />
          </div>
        </div>

        {/* Dual range slider track */}
        <div className="relative flex h-5 items-center pt-1">
          <div className="h-1 w-full rounded-full bg-[#E5E0D5] dark:bg-[#2D2A26]" />
          <div
            className="absolute h-1 rounded-full bg-[#1A1918] dark:bg-[#D4A373]"
            style={{
              left: `${minPercent}%`,
              width: `${Math.max(0, maxPercent - minPercent)}%`,
            }}
          />
          <input
            type="range"
            aria-label="Minimum release year slider"
            min={minCatalogYear}
            max={maxCatalogYear}
            value={currentMinYear}
            onChange={(e) => {
              const val = Math.min(Number(e.target.value), currentMaxYear);
              onYearRangeChange(
                val <= minCatalogYear ? null : val,
                filters.yearMax
              );
            }}
            className="range-slider-thumb absolute inset-0 h-5 w-full"
          />
          <input
            type="range"
            aria-label="Maximum release year slider"
            min={minCatalogYear}
            max={maxCatalogYear}
            value={currentMaxYear}
            onChange={(e) => {
              const val = Math.max(Number(e.target.value), currentMinYear);
              onYearRangeChange(
                filters.yearMin,
                val >= maxCatalogYear ? null : val
              );
            }}
            className="range-slider-thumb absolute inset-0 h-5 w-full"
          />
        </div>
        <div className="flex justify-between font-mono text-[10px] tabular-nums text-[#78716C] dark:text-[#8B857C]">
          <span>{minCatalogYear}</span>
          <span>{maxCatalogYear}</span>
        </div>
      </section>
    </div>
  );
}
