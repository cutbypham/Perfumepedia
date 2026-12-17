import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

function getVisiblePages(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export function Pagination({ page, totalPages, onPageChange }: PaginationProps) {
  if (totalPages <= 1) return null;

  const visiblePages = getVisiblePages(page, totalPages);

  return (
    <nav
      aria-label="Pagination"
      className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#E5E0D5] pt-6 dark:border-[#2A2723]"
    >
      <span className="text-xs text-[#78716C] tabular-nums dark:text-[#8B857C]">
        Page {page} of {totalPages}
      </span>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className="inline-flex h-9 items-center gap-1 rounded-md border border-[#DDD7CA] bg-[#FFFFFF] px-3 text-xs font-medium text-[#1A1918] transition-colors hover:bg-[#F1EDE5] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA] dark:hover:bg-[#23211E]"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Previous</span>
        </button>

        {visiblePages.map((entry, idx) =>
          entry === 'ellipsis' ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-2 text-xs text-[#78716C] dark:text-[#8B857C]"
              aria-hidden="true"
            >
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              aria-current={entry === page ? 'page' : undefined}
              aria-label={`Page ${entry}`}
              className={`inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-2.5 text-xs font-medium tabular-nums transition-colors ${
                entry === page
                  ? 'border-[#1A1918] bg-[#1A1918] text-[#F8F6F1] dark:border-[#F3F0EA] dark:bg-[#F3F0EA] dark:text-[#121110]'
                  : 'border-[#DDD7CA] bg-[#FFFFFF] text-[#1A1918] hover:bg-[#F1EDE5] dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA] dark:hover:bg-[#23211E]'
              }`}
            >
              {entry}
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Next page"
          className="inline-flex h-9 items-center gap-1 rounded-md border border-[#DDD7CA] bg-[#FFFFFF] px-3 text-xs font-medium text-[#1A1918] transition-colors hover:bg-[#F1EDE5] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA] dark:hover:bg-[#23211E]"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
