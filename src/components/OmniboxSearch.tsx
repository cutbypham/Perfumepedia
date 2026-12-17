import { useEffect, useId, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { OmniboxSuggestion } from '../types/perfume';

interface OmniboxSearchProps {
  value: string;
  onQueryChange: (query: string) => void;
  onRequestSuggestions: (query: string) => Promise<OmniboxSuggestion[]>;
  onSelectSuggestion: (suggestion: OmniboxSuggestion) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

const SUGGESTION_TYPE_LABEL: Record<OmniboxSuggestion['type'], string> = {
  perfume: 'Fragrance',
  brand: 'House',
  note: 'Note',
  perfumer: 'Perfumer',
  accord: 'Accord',
};

export function OmniboxSearch({
  value,
  onQueryChange,
  onRequestSuggestions,
  onSelectSuggestion,
  inputRef,
}: OmniboxSearchProps) {
  const [localValue, setLocalValue] = useState(value);
  const [suggestions, setSuggestions] = useState<OmniboxSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const isExternalSyncRef = useRef(false);

  // Sync external filter resets/URL changes into local input
  useEffect(() => {
    if (value !== localValue) {
      isExternalSyncRef.current = true;
      setLocalValue(value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Debounced search update + instant suggestions
  useEffect(() => {
    if (isExternalSyncRef.current) {
      isExternalSyncRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      onQueryChange(localValue);
    }, 180);

    return () => window.clearTimeout(timer);
  }, [localValue, onQueryChange]);

  useEffect(() => {
    let cancelled = false;
    const trimmed = localValue.trim();
    if (!trimmed) {
      setSuggestions([]);
      setActiveIndex(-1);
      return;
    }

    const timer = window.setTimeout(async () => {
      const results = await onRequestSuggestions(trimmed);
      if (!cancelled) {
        setSuggestions(results);
        setActiveIndex(-1);
      }
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [localValue, onRequestSuggestions]);

  // Close suggestions when clicking outside
  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function handleSelect(suggestion: OmniboxSuggestion) {
    setIsOpen(false);
    setActiveIndex(-1);
    onSelectSuggestion(suggestion);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      if (!isOpen && suggestions.length > 0) {
        setIsOpen(true);
        setActiveIndex(0);
        event.preventDefault();
      } else if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
        event.preventDefault();
      }
    } else if (event.key === 'ArrowUp') {
      if (isOpen && suggestions.length > 0) {
        setActiveIndex((prev) =>
          prev <= 0 ? suggestions.length - 1 : prev - 1
        );
        event.preventDefault();
      }
    } else if (event.key === 'Enter') {
      if (isOpen && activeIndex >= 0 && suggestions[activeIndex]) {
        event.preventDefault();
        handleSelect(suggestions[activeIndex]);
      } else {
        onQueryChange(localValue);
        setIsOpen(false);
      }
    } else if (event.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  }

  const showDropdown = isOpen && localValue.trim().length > 0 && suggestions.length > 0;

  return (
    <div ref={containerRef} className="relative w-full">
      <label htmlFor="omnibox-search-input" className="sr-only">
        Search fragrances, houses, perfumers, accords, or scent notes
      </label>
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#78716C] dark:text-[#8B857C]"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id="omnibox-search-input"
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
          }
          value={localValue}
          onChange={(e) => {
            setLocalValue(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (localValue.trim().length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search perfumes, houses, perfumers, or notes..."
          className="h-11 w-full rounded-md border border-[#DDD7CA] bg-[#FFFFFF] pl-10 pr-10 text-sm text-[#1A1918] placeholder:text-[#78716C] transition-colors focus:border-[#8C5A2B] focus:outline-none focus:ring-2 focus:ring-[#8C5A2B]/15 dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA] dark:placeholder:text-[#8B857C] dark:focus:border-[#D4A373] dark:focus:ring-[#D4A373]/20"
        />
        {localValue.length > 0 && (
          <button
            type="button"
            aria-label="Clear search query"
            onClick={() => {
              setLocalValue('');
              onQueryChange('');
              setSuggestions([]);
              setIsOpen(false);
            }}
            className="absolute right-2.5 inline-flex h-7 w-7 items-center justify-center rounded text-[#78716C] transition-colors hover:bg-[#F1EDE5] hover:text-[#1A1918] dark:text-[#8B857C] dark:hover:bg-[#23211E] dark:hover:text-[#F3F0EA]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {showDropdown && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-80 overflow-y-auto rounded-md border border-[#DDD7CA] bg-[#FFFFFF] py-1 shadow-lg editorial-scroll dark:border-[#2D2A26] dark:bg-[#1A1917]"
        >
          {suggestions.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <li
                key={`${item.type}-${item.perfumeId ?? item.value}-${idx}`}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={isActive}
              >
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(item);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`flex w-full items-center justify-between gap-4 px-3.5 py-2.5 text-left text-sm transition-colors ${
                    isActive
                      ? 'bg-[#F1EDE5] text-[#1A1918] dark:bg-[#26231F] dark:text-[#F3F0EA]'
                      : 'text-[#1A1918] hover:bg-[#F8F6F1] dark:text-[#F3F0EA] dark:hover:bg-[#23211E]'
                  }`}
                >
                  <span className="min-w-0 truncate">
                    <span
                      className={
                        item.type === 'perfume'
                          ? 'font-serif text-[17px] font-medium'
                          : 'font-medium'
                      }
                    >
                      {item.label}
                    </span>
                    {item.sublabel && (
                      <>
                        {' '}
                        <span className="ml-1.5 text-xs text-[#78716C] dark:text-[#9A948B]">
                          {item.sublabel}
                        </span>
                      </>
                    )}
                  </span>
                  <span className="text-[11px] font-medium text-[#78716C] whitespace-nowrap shrink-0 dark:text-[#8B857C]">
                    {SUGGESTION_TYPE_LABEL[item.type]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
