import { SlidersHorizontal, X } from 'lucide-react';
import { hasActiveFilters } from '../lib/urlSync';
import type { NoteLayer, SearchFilters, SortOption } from '../types/perfume';

interface ActiveFilterBarProps {
  filters: SearchFilters;
  total: number;
  pageStart: number;
  pageEnd: number;
  activeFilterCount: number;
  isLoading: boolean;
  onSortChange: (sort: SortOption) => void;
  onRemoveQuery: () => void;
  onRemoveIncludeNote: (note: string) => void;
  onRemoveExcludeNote: (note: string) => void;
  onResetNoteLayer: () => void;
  onToggleBrand: (brand: string) => void;
  onToggleAccord: (accord: string) => void;
  onToggleConcentration: (conc: string) => void;
  onClearPerfumer: () => void;
  onClearYears: () => void;
  onResetAll: () => void;
  onOpenMobileFilters: () => void;
}

const LAYER_LABELS: Record<NoteLayer, string> = {
  any: 'Any Layer',
  top: 'Top Notes',
  middle: 'Middle Notes',
  base: 'Base Notes',
};

export function ActiveFilterBar({
  filters,
  total,
  pageStart,
  pageEnd,
  activeFilterCount,
  isLoading,
  onSortChange,
  onRemoveQuery,
  onRemoveIncludeNote,
  onRemoveExcludeNote,
  onResetNoteLayer,
  onToggleBrand,
  onToggleAccord,
  onToggleConcentration,
  onClearPerfumer,
  onClearYears,
  onResetAll,
  onOpenMobileFilters,
}: ActiveFilterBarProps) {
  const showChips = hasActiveFilters(filters);

  return (
    <div className="mb-5 space-y-3 border-b border-[#E5E0D5] pb-4 dark:border-[#2A2723]">
      {/* Primary Toolbar Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileFilters}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#DDD7CA] bg-[#FFFFFF] px-3 text-xs font-medium text-[#1A1918] transition-colors hover:bg-[#F1EDE5] lg:hidden whitespace-nowrap shrink-0 dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA] dark:hover:bg-[#23211E]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="font-mono text-[11px] tabular-nums text-[#8C5A2B] dark:text-[#D4A373]">
                ({activeFilterCount})
              </span>
            )}
          </button>

          <p className="text-sm text-[#57534E] tabular-nums dark:text-[#B5AFA6]">
            {isLoading ? (
              <span>Loading archive…</span>
            ) : total === 0 ? (
              <span>No fragrances match your filters</span>
            ) : (
              <span>
                Showing <strong className="font-semibold text-[#1A1918] dark:text-[#F3F0EA]">{pageStart}–{pageEnd}</strong> of{' '}
                <strong className="font-semibold text-[#1A1918] dark:text-[#F3F0EA]">{total.toLocaleString()}</strong>{' '}
                {total === 1 ? 'fragrance' : 'fragrances'}
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="catalog-sort-select"
            className="text-xs font-medium text-[#78716C] whitespace-nowrap dark:text-[#8B857C]"
          >
            Sort by
          </label>
          <select
            id="catalog-sort-select"
            value={filters.sort}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
            className="h-9 rounded-md border border-[#DDD7CA] bg-[#FFFFFF] px-2.5 pr-7 text-xs font-medium text-[#1A1918] focus:border-[#8C5A2B] focus:outline-none focus:ring-2 focus:ring-[#8C5A2B]/15 dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA]"
          >
            <option value="relevance">Relevance</option>
            <option value="name-asc">Name (A–Z)</option>
            <option value="brand-asc">Brand (A–Z)</option>
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
        </div>
      </div>

      {/* Removable Active Filter Chips */}
      {showChips && (
        <div
          className="flex flex-wrap items-center gap-2 pt-0.5"
          aria-label="Active filters"
        >
          {filters.query.trim() && (
            <FilterChip
              label={`Search: "${filters.query.trim()}"`}
              onRemove={onRemoveQuery}
            />
          )}

          {filters.includeNotes.map((note) => (
            <FilterChip
              key={`inc-${note}`}
              label={`Include: ${note}`}
              variant="include"
              onRemove={() => onRemoveIncludeNote(note)}
            />
          ))}

          {filters.excludeNotes.map((note) => (
            <FilterChip
              key={`exc-${note}`}
              label={`Exclude: ${note}`}
              variant="exclude"
              onRemove={() => onRemoveExcludeNote(note)}
            />
          ))}

          {filters.noteLayer !== 'any' && (
            <FilterChip
              label={`Layer: ${LAYER_LABELS[filters.noteLayer]}`}
              onRemove={onResetNoteLayer}
            />
          )}

          {filters.brands.map((brand) => (
            <FilterChip
              key={`brand-${brand}`}
              label={`House: ${brand}`}
              onRemove={() => onToggleBrand(brand)}
            />
          ))}

          {filters.accords.map((accord) => (
            <FilterChip
              key={`accord-${accord}`}
              label={`Accord: ${accord}`}
              onRemove={() => onToggleAccord(accord)}
            />
          ))}

          {filters.concentrations.map((conc) => (
            <FilterChip
              key={`conc-${conc}`}
              label={conc}
              onRemove={() => onToggleConcentration(conc)}
            />
          ))}

          {filters.perfumer && (
            <FilterChip
              label={`Perfumer: ${filters.perfumer}`}
              onRemove={onClearPerfumer}
            />
          )}

          {(filters.yearMin !== null || filters.yearMax !== null) && (
            <FilterChip
              label={`Year: ${filters.yearMin ?? '…'}–${filters.yearMax ?? '…'}`}
              onRemove={onClearYears}
            />
          )}

          <button
            type="button"
            onClick={onResetAll}
            className="ml-1 text-xs font-medium text-[#8C5A2B] underline underline-offset-4 transition-opacity hover:opacity-75 whitespace-nowrap dark:text-[#D4A373]"
          >
            Reset All
          </button>
        </div>
      )}
    </div>
  );
}

interface FilterChipProps {
  label: string;
  variant?: 'default' | 'include' | 'exclude';
  onRemove: () => void;
}

function FilterChip({ label, variant = 'default', onRemove }: FilterChipProps) {
  const toneClasses =
    variant === 'include'
      ? 'border-[#3A5A40]/35 bg-[#3A5A40]/8 text-[#28422D] dark:border-[#6BB07B]/40 dark:bg-[#6BB07B]/12 dark:text-[#A3D9AF]'
      : variant === 'exclude'
        ? 'border-[#88363B]/35 bg-[#88363B]/8 text-[#6E262A] dark:border-[#DF7A80]/40 dark:bg-[#DF7A80]/12 dark:text-[#F2A6AA]'
        : 'border-[#DDD7CA] bg-[#FFFFFF] text-[#1A1918] dark:border-[#33302B] dark:bg-[#1E1C19] dark:text-[#EAE5DC]';

  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove filter ${label}`}
      className={`inline-flex h-7 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-opacity hover:opacity-80 whitespace-nowrap ${toneClasses}`}
    >
      <span>{label}</span>
      <X className="h-3 w-3 shrink-0" aria-hidden="true" />
    </button>
  );
}
