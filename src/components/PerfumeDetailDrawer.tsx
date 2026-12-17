import { useEffect, useState } from 'react';
import { Check, Link2, Minus, Plus, X } from 'lucide-react';
import { getAccordStyle, getConcentrationShortCode } from '../lib/accordPalette';
import { getNoteVisual } from '../lib/noteVisuals';
import type { Perfume, SimilarFragranceMatch } from '../types/perfume';

interface PerfumeDetailDrawerProps {
  perfume: Perfume | null;
  similar: SimilarFragranceMatch[];
  isDark: boolean;
  includedNotes: string[];
  excludedNotes: string[];
  activeAccords: string[];
  onClose: () => void;
  onSelectSimilar: (perfume: Perfume) => void;
  onFilterByBrand: (brand: string) => void;
  onFilterByPerfumer: (perfumer: string) => void;
  onToggleIncludeNote: (note: string) => void;
  onToggleExcludeNote: (note: string) => void;
  onToggleAccord: (accord: string) => void;
}

export function PerfumeDetailDrawer({
  perfume,
  similar,
  isDark,
  includedNotes,
  excludedNotes,
  activeAccords,
  onClose,
  onSelectSimilar,
  onFilterByBrand,
  onFilterByPerfumer,
  onToggleIncludeNote,
  onToggleExcludeNote,
  onToggleAccord,
}: PerfumeDetailDrawerProps) {
  const [copied, setCopied] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (!perfume) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [perfume, onClose]);

  useEffect(() => {
    setCopied(false);
    setImgFailed(false);
  }, [perfume?.id, perfume?.imageUrl]);

  if (!perfume) return null;

  const primaryAccord = perfume.mainAccords[0] ?? 'Woody';
  const primaryStyle = getAccordStyle(primaryAccord);
  const shortConc = getConcentrationShortCode(perfume.concentration);

  const incSet = new Set(includedNotes.map((n) => n.toLowerCase()));
  const excSet = new Set(excludedNotes.map((n) => n.toLowerCase()));
  const accordSet = new Set(activeAccords.map((a) => a.toLowerCase()));

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const pyramidLayers = [
    {
      title: 'Top Notes',
      subtitle: 'Opening impression',
      notes: perfume.topNotes,
      widthClass: 'sm:max-w-[78%]',
    },
    {
      title: 'Heart Notes',
      subtitle: 'Core character',
      notes: perfume.middleNotes,
      widthClass: 'sm:max-w-[90%]',
    },
    {
      title: 'Base Notes',
      subtitle: 'Lasting dry-down',
      notes: perfume.baseNotes,
      widthClass: 'w-full',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-perfume-title"
    >
      {/* Backdrop scrim */}
      <div
        className="fixed inset-0 bg-[#121110]/45 backdrop-blur-[1px] transition-opacity dark:bg-black/65"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#E5E0D5] bg-[#FDFCFA] shadow-2xl dark:border-[#2A2723] dark:bg-[#161513]">
        {/* Sticky Drawer Top Bar */}
        <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#E5E0D5] px-5 sm:px-7 dark:border-[#2A2723]">
          <div className="flex min-w-0 items-center gap-2 text-xs text-[#78716C] dark:text-[#9A948B]">
            <span className="truncate font-medium text-[#57534E] dark:text-[#B5AFA6]">
              {perfume.brand}
            </span>
            <span aria-hidden="true">/</span>
            <span className="truncate">{perfume.name}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#DDD7CA] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#1A1918] transition-colors hover:bg-[#F1EDE5] whitespace-nowrap dark:border-[#2D2A26] dark:bg-[#1E1C19] dark:text-[#F3F0EA] dark:hover:bg-[#282521]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#3A5A40] dark:text-[#6BB07B]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Share</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close fragrance details"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#DDD7CA] bg-[#FFFFFF] text-[#1A1918] transition-colors hover:bg-[#F1EDE5] dark:border-[#2D2A26] dark:bg-[#1E1C19] dark:text-[#F3F0EA] dark:hover:bg-[#282521]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-7 editorial-scroll">
          {/* Editorial Specimen Header */}
          <div className="flex flex-col gap-5 border-b border-[#E5E0D5] pb-6 sm:flex-row sm:items-center dark:border-[#2A2723]">
            {/* Real Bottle Photo or Compact Typographic Flacon Specimen */}
            {perfume.imageUrl && !imgFailed ? (
              <div className="flex aspect-[4/3] w-full shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#E5E0D5] bg-[#F6F3EC] p-2.5 sm:w-52 dark:border-[#2A2723] dark:bg-[#1E1C19]">
                <img
                  src={perfume.imageUrl}
                  alt={`${perfume.brand} ${perfume.name} perfume bottle`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div
                className="flex shrink-0 flex-col items-center justify-center rounded-md border border-[#E5E0D5] px-6 py-5 sm:w-44 dark:border-[#2A2723]"
                style={{
                  backgroundColor: isDark
                    ? primaryStyle.tintDark
                    : primaryStyle.tintLight,
                }}
                aria-hidden="true"
              >
                <div className="h-2.5 w-6 rounded-t-[2px] bg-[#1A1918]/85 dark:bg-[#F3F0EA]/80" />
                <div className="h-1 w-3.5 bg-[#1A1918]/20 dark:bg-[#F3F0EA]/20" />
                <div className="flex w-full flex-col items-center rounded-[2px] border border-[#1A1918]/18 bg-[#FDFCFA]/95 px-3 py-4 text-center dark:border-[#F3F0EA]/16 dark:bg-[#151412]/92">
                  <span className="max-w-full truncate text-[9px] font-medium tracking-[0.16em] text-[#57534E] uppercase dark:text-[#A8A29E]">
                    {perfume.brand}
                  </span>
                  <span className="mt-1 line-clamp-2 font-serif text-lg font-medium leading-tight text-[#1A1918] dark:text-[#F3F0EA]">
                    {perfume.name}
                  </span>
                  <span className="mt-2 font-mono text-[10px] text-[#78716C] tabular-nums dark:text-[#9A948B]">
                    {shortConc}
                    {perfume.releaseYear ? ` · ${perfume.releaseYear}` : ''}
                  </span>
                </div>
              </div>
            )}

            {/* Factual Header Metadata */}
            <div className="min-w-0 flex-1 space-y-3">
              <div>
                <button
                  type="button"
                  onClick={() => onFilterByBrand(perfume.brand)}
                  className="text-xs font-semibold tracking-[0.14em] text-[#8C5A2B] uppercase underline-offset-4 hover:underline dark:text-[#D4A373]"
                >
                  {perfume.brand}
                </button>
                <h2
                  id="drawer-perfume-title"
                  className="mt-1 font-serif text-3xl font-medium leading-tight text-[#1A1918] sm:text-4xl dark:text-[#F3F0EA]"
                >
                  {perfume.name}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#57534E] tabular-nums dark:text-[#B5AFA6]">
                <span>{perfume.concentration}</span>
                {perfume.releaseYear && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Released {perfume.releaseYear}</span>
                  </>
                )}
              </div>

              {perfume.perfumers.length > 0 && (
                <div className="pt-1">
                  <span className="mr-2 text-xs text-[#78716C] dark:text-[#8B857C]">
                    Perfumer{perfume.perfumers.length > 1 ? 's' : ''}:
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {perfume.perfumers.map((perfumer) => (
                      <button
                        key={perfumer}
                        type="button"
                        onClick={() => onFilterByPerfumer(perfumer)}
                        className="inline-flex h-7 items-center rounded border border-[#DDD7CA] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#1A1918] transition-colors hover:border-[#8C5A2B] hover:text-[#8C5A2B] dark:border-[#2D2A26] dark:bg-[#1E1C19] dark:text-[#EAE5DC] dark:hover:border-[#D4A373] dark:hover:text-[#D4A373]"
                      >
                        {perfumer}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Main Accords Proportional Bars */}
          {perfume.mainAccords.length > 0 && (
            <section aria-labelledby="drawer-accords-heading" className="border-b border-[#E5E0D5] py-6 dark:border-[#2A2723]">
              <div className="mb-3.5 flex items-baseline justify-between gap-4">
                <h3
                  id="drawer-accords-heading"
                  className="font-serif text-xl font-medium text-[#1A1918] dark:text-[#F3F0EA]"
                >
                  Main Accords
                </h3>
                <span className="text-xs text-[#78716C] dark:text-[#8B857C]">
                  Click an accord to filter
                </span>
              </div>

              <div className="space-y-2">
                {perfume.mainAccords.map((accord, index) => {
                  const style = getAccordStyle(accord);
                  const widthPct = Math.max(46, 100 - index * 12);
                  const isActive = accordSet.has(accord.toLowerCase());

                  return (
                    <button
                      key={accord}
                      type="button"
                      onClick={() => onToggleAccord(accord)}
                      aria-pressed={isActive}
                      className="group block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A2B]"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex-1 overflow-hidden rounded-[3px] bg-[#EFECE5] dark:bg-[#23211E]">
                          <div
                            className="flex h-7 items-center justify-between px-3 text-xs font-medium text-white transition-opacity group-hover:opacity-90"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: style.swatch,
                            }}
                          >
                            <span className="truncate">{accord}</span>
                            {isActive && (
                              <span className="ml-2 text-[10px] tracking-wide uppercase opacity-90">
                                Active
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Visual Olfactory Pyramid */}
          <section aria-labelledby="drawer-pyramid-heading" className="border-b border-[#E5E0D5] py-6 dark:border-[#2A2723]">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h3
                id="drawer-pyramid-heading"
                className="font-serif text-xl font-medium text-[#1A1918] dark:text-[#F3F0EA]"
              >
                Olfactory Pyramid
              </h3>
              <span className="text-xs text-[#78716C] dark:text-[#8B857C]">
                Click any note to include in search · use − to exclude
              </span>
            </div>

            <div className="flex flex-col items-center space-y-4">
              {pyramidLayers.map((layer) => (
                <div
                  key={layer.title}
                  className={`w-full rounded-md border border-[#E5E0D5] bg-[#FFFFFF] px-4 py-4 text-center dark:border-[#2A2723] dark:bg-[#1B1A17] ${layer.widthClass}`}
                >
                  <div className="mb-3 flex items-center justify-center gap-2 text-xs">
                    <span className="font-semibold tracking-wider text-[#1A1918] uppercase dark:text-[#F3F0EA]">
                      {layer.title}
                    </span>
                    <span aria-hidden="true" className="text-[#C8BFB0] dark:text-[#443F39]">
                      ·
                    </span>
                    <span className="text-[#78716C] dark:text-[#8B857C]">
                      {layer.subtitle}
                    </span>
                  </div>

                  {layer.notes.length === 0 ? (
                    <p className="text-xs italic text-[#78716C] dark:text-[#8B857C]">
                      Not disclosed
                    </p>
                  ) : (
                    <div className="flex flex-wrap justify-center gap-2.5">
                      {layer.notes.map((note) => {
                        const lower = note.toLowerCase();
                        const isIncluded = incSet.has(lower);
                        const isExcluded = excSet.has(lower);
                        const visual = getNoteVisual(note);

                        return (
                          <div
                            key={`${layer.title}-${note}`}
                            className={`group/note relative flex w-[92px] flex-col overflow-hidden rounded-md border transition-colors ${
                              isIncluded
                                ? 'border-[#3A5A40] bg-[#3A5A40]/10 text-[#233B27] dark:border-[#6BB07B] dark:bg-[#6BB07B]/15 dark:text-[#A3D9AF]'
                                : isExcluded
                                  ? 'border-[#88363B] bg-[#88363B]/8 text-[#6E262A] dark:border-[#DF7A80] dark:bg-[#DF7A80]/15 dark:text-[#F2A6AA]'
                                  : 'border-[#E5E0D5] bg-[#F8F6F1] text-[#1A1918] hover:border-[#B5ABA0] dark:border-[#2F2C27] dark:bg-[#22201D] dark:text-[#EAE5DC] dark:hover:border-[#4A453E]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onToggleIncludeNote(note)}
                              aria-pressed={isIncluded}
                              aria-label={
                                isIncluded
                                  ? `Remove ${note} from included notes`
                                  : `Filter by note ${note}`
                              }
                              className="flex w-full cursor-pointer flex-col items-center p-1.5 text-center focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#8C5A2B]"
                            >
                              <div className="relative h-14 w-full overflow-hidden rounded-[4px] bg-[#EFECE5] dark:bg-[#191816]">
                                <img
                                  src={visual.imageUrl}
                                  alt={`${note} (${visual.familyLabel})`}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  className={`h-full w-full object-cover transition-transform duration-200 group-hover/note:scale-105 ${
                                    isExcluded ? 'opacity-45 grayscale' : ''
                                  }`}
                                />
                                {isIncluded && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute left-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#3A5A40] text-white shadow-xs dark:bg-[#6BB07B] dark:text-[#121110]"
                                  >
                                    <Plus className="h-2.5 w-2.5" />
                                  </span>
                                )}
                              </div>
                              <span
                                className={`mt-1.5 line-clamp-2 text-[11px] font-medium leading-tight ${
                                  isExcluded ? 'line-through opacity-75' : ''
                                }`}
                              >
                                {note}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onToggleExcludeNote(note)}
                              aria-pressed={isExcluded}
                              aria-label={
                                isExcluded
                                  ? `Remove ${note} from excluded notes`
                                  : `Exclude note ${note}`
                              }
                              title={isExcluded ? `Un-exclude ${note}` : `Exclude ${note}`}
                              className={`absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-sm border text-[10px] shadow-xs transition-colors ${
                                isExcluded
                                  ? 'border-[#88363B] bg-[#88363B] text-white dark:border-[#DF7A80] dark:bg-[#DF7A80] dark:text-[#121110]'
                                  : 'border-[#E5E0D5]/80 bg-[#FFFFFF]/90 text-[#57534E] opacity-85 hover:border-[#88363B] hover:bg-[#88363B] hover:text-white hover:opacity-100 dark:border-[#2D2A26] dark:bg-[#1A1917]/90 dark:text-[#B5AFA6] dark:hover:border-[#DF7A80] dark:hover:bg-[#DF7A80] dark:hover:text-[#121110]'
                              }`}
                            >
                              <Minus className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Similar Fragrances (Top 4 Matches) */}
          <section aria-labelledby="drawer-similar-heading" className="pt-6">
            <div className="mb-3.5 flex items-baseline justify-between gap-2">
              <h3
                id="drawer-similar-heading"
                className="font-serif text-xl font-medium text-[#1A1918] dark:text-[#F3F0EA]"
              >
                Similar Fragrances
              </h3>
              <span className="text-xs text-[#78716C] dark:text-[#8B857C]">
                Matched by shared notes &amp; accords
              </span>
            </div>

            {similar.length === 0 ? (
              <p className="text-sm text-[#78716C] dark:text-[#8B857C]">
                No closely matching fragrances in the current catalog.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {similar.map(({ perfume: match, sharedNotes, sharedAccords }) => {
                  const matchStyle = getAccordStyle(match.mainAccords[0] ?? 'Woody');
                  const overlapPreview =
                    sharedNotes.length > 0
                      ? `Shared notes: ${sharedNotes.slice(0, 3).join(', ')}`
                      : `Shared accords: ${sharedAccords.slice(0, 3).join(', ')}`;

                  return (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() => onSelectSimilar(match)}
                      className="group flex flex-col justify-between rounded-md border border-[#E5E0D5] bg-[#FFFFFF] p-3.5 text-left transition-colors hover:border-[#B5ABA0] hover:bg-[#F8F6F1] dark:border-[#2A2723] dark:bg-[#1B1A17] dark:hover:border-[#443F39] dark:hover:bg-[#22201C]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[10px] font-semibold tracking-[0.14em] text-[#78716C] uppercase dark:text-[#9A948B]">
                            {match.brand}
                          </span>
                          <span
                            className="h-2 w-2 rounded-[2px] shrink-0"
                            style={{ backgroundColor: matchStyle.swatch }}
                            aria-hidden="true"
                          />
                        </div>
                        <div className="mt-1 font-serif text-lg font-medium leading-snug text-[#1A1918] group-hover:underline group-hover:underline-offset-4 dark:text-[#F3F0EA]">
                          {match.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#78716C] tabular-nums dark:text-[#8B857C]">
                          {getConcentrationShortCode(match.concentration)}
                          {match.releaseYear ? ` · ${match.releaseYear}` : ''}
                        </div>
                      </div>
                      <p className="mt-2.5 truncate text-[11px] text-[#57534E] dark:text-[#B5AFA6]">
                        {overlapPreview}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
