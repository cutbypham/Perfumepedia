import { useEffect, useState } from 'react';
import { getAccordStyle, getConcentrationShortCode } from '../lib/accordPalette';
import type { Perfume } from '../types/perfume';

interface PerfumeCardProps {
  perfume: Perfume;
  isDark: boolean;
  onSelect: (perfume: Perfume) => void;
}

export function PerfumeCard({ perfume, isDark, onSelect }: PerfumeCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [perfume.imageUrl]);

  const primaryAccord = perfume.mainAccords[0] ?? 'Woody';
  const primaryStyle = getAccordStyle(primaryAccord);
  const accordSwatches = perfume.mainAccords.slice(0, 4).map((accord) => ({
    accord,
    style: getAccordStyle(accord),
  }));

  const signatureNotes: string[] = [];
  const seenNoteKeys = new Set<string>();
  for (const layer of [perfume.topNotes, perfume.middleNotes, perfume.baseNotes]) {
    const nextUnique = layer.find((n) => !seenNoteKeys.has(n.toLowerCase()));
    if (nextUnique) {
      seenNoteKeys.add(nextUnique.toLowerCase());
      signatureNotes.push(nextUnique);
    }
  }

  const shortConc = getConcentrationShortCode(perfume.concentration);
  const showPhoto = Boolean(perfume.imageUrl) && !imgFailed;

  return (
    <article className="h-full">
      <button
        type="button"
        onClick={() => onSelect(perfume)}
        aria-label={`View details for ${perfume.name} by ${perfume.brand}`}
        className="group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-md border border-[#E5E0D5] bg-[#FFFFFF] text-left transition-transform duration-150 ease-out hover:-translate-y-0.5 hover:border-[#C8BFB0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A2B] dark:border-[#2A2723] dark:bg-[#1A1917] dark:hover:border-[#443F39]"
      >
        {/* Uniform 4:3 Visual Frame: Real Bottle Photo or Typographic Flacon Fallback */}
        <div
          className="relative aspect-[4/3] w-full overflow-hidden"
          style={{
            backgroundColor: isDark ? primaryStyle.tintDark : primaryStyle.tintLight,
          }}
        >
          {showPhoto ? (
            <div className="flex h-full w-full items-center justify-center bg-[#F6F3EC] p-2.5 dark:bg-[#1E1C19]">
              <img
                src={perfume.imageUrl!}
                alt={`${perfume.brand} ${perfume.name} perfume bottle`}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-contain transition-transform duration-300 ease-out group-hover:scale-[1.03]"
              />
            </div>
          ) : (
            <div
              className="flex h-full w-full flex-col items-center justify-center px-5 py-4"
              aria-hidden="true"
            >
              {/* Minimal architectural flacon cap + collar silhouette */}
              <div className="flex flex-col items-center">
                <div className="h-2.5 w-6 rounded-t-[2px] border border-b-0 border-[#1A1918]/25 bg-[#1A1918]/85 dark:border-[#F3F0EA]/25 dark:bg-[#F3F0EA]/80" />
                <div className="h-1.5 w-3.5 border-x border-[#1A1918]/20 bg-[#1A1918]/15 dark:border-[#F3F0EA]/20 dark:bg-[#F3F0EA]/20" />
              </div>

              {/* Typographic Bottle Body & Inset Archival Label */}
              <div className="flex h-[132px] w-full max-w-[168px] flex-col items-center justify-between rounded-[3px] border border-[#1A1918]/18 bg-[#FDFCFA]/95 px-3.5 py-3 text-center transition-colors group-hover:border-[#1A1918]/35 dark:border-[#F3F0EA]/16 dark:bg-[#151412]/92 dark:group-hover:border-[#F3F0EA]/30">
                <div
                  className="h-[2px] w-8 rounded-full opacity-80"
                  style={{ backgroundColor: primaryStyle.swatch }}
                />
                <div className="my-auto flex w-full flex-col items-center py-1">
                  <span className="max-w-full truncate text-[9px] font-medium tracking-[0.16em] text-[#57534E] uppercase dark:text-[#A8A29E]">
                    {perfume.brand}
                  </span>
                  <span className="mt-1 line-clamp-2 font-serif text-[18px] font-medium leading-[1.15] text-[#1A1918] dark:text-[#F3F0EA]">
                    {perfume.name}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[#78716C] tabular-nums dark:text-[#9A948B]">
                  {shortConc}
                  {perfume.releaseYear ? ` · ${perfume.releaseYear}` : ''}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Thin Parfumo-inspired proportional accord spectrum divider */}
        <div className="flex h-[3px] w-full shrink-0" aria-hidden="true">
          {accordSwatches.map(({ accord, style }, index) => (
            <div
              key={accord}
              style={{
                backgroundColor: style.swatch,
                flex: Math.max(1, 5 - index),
              }}
            />
          ))}
        </div>

        {/* Uniform Editorial Metadata Body across both photo and fallback cards */}
        <div className="flex flex-1 flex-col justify-between gap-2.5 p-4">
          <div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#78716C] tabular-nums dark:text-[#9A948B]">
              <span className="truncate font-medium tracking-[0.06em] uppercase">
                {perfume.brand}
              </span>
              <span className="shrink-0 whitespace-nowrap">
                {shortConc}
                {perfume.releaseYear ? ` · ${perfume.releaseYear}` : ''}
              </span>
            </div>

            <h3 className="mt-1 line-clamp-1 font-serif text-[21px] font-medium leading-snug text-[#1A1918] dark:text-[#F3F0EA]">
              {perfume.name}
            </h3>
          </div>

          <div className="space-y-1 pt-0.5">
            <div className="truncate text-xs font-medium text-[#57534E] dark:text-[#B5AFA6]">
              {perfume.mainAccords.slice(0, 3).join(' · ')}
            </div>
            {signatureNotes.length > 0 && (
              <div className="truncate text-xs text-[#78716C] dark:text-[#8B857C]">
                {signatureNotes.join(', ')}
              </div>
            )}
          </div>
        </div>
      </button>
    </article>
  );
}
