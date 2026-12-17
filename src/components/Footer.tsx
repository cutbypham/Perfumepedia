import { Database, RotateCcw } from 'lucide-react';

interface FooterProps {
  totalCount: number;
  sourceLabel: string;
  isCustomDataset: boolean;
  onOpenDatasetLoader: () => void;
  onResetDefaultDataset: () => void;
}

export function Footer({
  totalCount,
  sourceLabel,
  isCustomDataset,
  onOpenDatasetLoader,
  onResetDefaultDataset,
}: FooterProps) {
  return (
    <footer className="mt-16 border-t border-[#E5E0D5] bg-[#F4F1EA] dark:border-[#2A2723] dark:bg-[#151412]">
      <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-4 px-4 py-7 text-xs text-[#78716C] sm:flex-row sm:items-center sm:px-6 lg:px-8 dark:text-[#8B857C]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-serif text-base font-medium text-[#1A1918] dark:text-[#F3F0EA]">
            Perfumepedia
          </span>
          <span aria-hidden="true">·</span>
          <span>Static Olfactory Encyclopedia</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {totalCount.toLocaleString()} fragrances ({sourceLabel})
          </span>
        </div>

        <div className="flex items-center gap-3">
          {isCustomDataset && (
            <button
              type="button"
              onClick={onResetDefaultDataset}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8C5A2B] underline underline-offset-4 hover:opacity-80 whitespace-nowrap dark:text-[#D4A373]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restore Built-in Archive</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenDatasetLoader}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#DDD7CA] bg-[#FFFFFF] px-3 text-xs font-medium text-[#57534E] transition-colors hover:border-[#B5ABA0] hover:text-[#1A1918] whitespace-nowrap dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#B5AFA6] dark:hover:border-[#443F39] dark:hover:text-[#F3F0EA]"
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Load Local CSV/JSON</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
