import { Moon, Sun } from 'lucide-react';

interface HeaderProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onResetHome: () => void;
  onJumpToSection: (section: 'archive' | 'notes' | 'accords' | 'houses') => void;
}

export function Header({
  isDark,
  onToggleTheme,
  onResetHome,
  onJumpToSection,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E0D5] bg-[#F8F6F1]/95 backdrop-blur-sm dark:border-[#2A2723] dark:bg-[#121110]/95">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={onResetHome}
          className="font-serif text-[26px] font-semibold tracking-tight text-[#1A1918] transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8C5A2B] whitespace-nowrap shrink-0 dark:text-[#F3F0EA]"
        >
          Perfumepedia
        </button>

        {/* Zone 2: Clean single-line editorial navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E] dark:text-[#B5AFA6]"
        >
          <button
            type="button"
            onClick={() => onJumpToSection('archive')}
            className="cursor-pointer py-1 transition-colors hover:text-[#1A1918] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8C5A2B] whitespace-nowrap shrink-0 dark:hover:text-[#F3F0EA]"
          >
            Archive
          </button>
          <button
            type="button"
            onClick={() => onJumpToSection('notes')}
            className="cursor-pointer py-1 transition-colors hover:text-[#1A1918] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8C5A2B] whitespace-nowrap shrink-0 dark:hover:text-[#F3F0EA]"
          >
            Note Finder
          </button>
          <button
            type="button"
            onClick={() => onJumpToSection('accords')}
            className="cursor-pointer py-1 transition-colors hover:text-[#1A1918] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8C5A2B] whitespace-nowrap shrink-0 dark:hover:text-[#F3F0EA]"
          >
            Accords
          </button>
          <button
            type="button"
            onClick={() => onJumpToSection('houses')}
            className="cursor-pointer py-1 transition-colors hover:text-[#1A1918] hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8C5A2B] whitespace-nowrap shrink-0 dark:hover:text-[#F3F0EA]"
          >
            Houses
          </button>
        </nav>

        {/* Zone 3: Single primary utility action (Theme toggle) */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#DDD7CA] bg-[#FDFCFA] px-3 text-xs font-medium text-[#1A1918] transition-colors hover:bg-[#F1EDE5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A2B] whitespace-nowrap shrink-0 dark:border-[#2D2A26] dark:bg-[#1A1917] dark:text-[#F3F0EA] dark:hover:bg-[#23211E]"
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dark</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
