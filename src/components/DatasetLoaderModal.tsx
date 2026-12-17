import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, RotateCcw, Upload, X } from 'lucide-react';
import { parseCsvDataset, parseJsonDataset } from '../lib/csvParser';
import type { Perfume } from '../types/perfume';

interface DatasetLoaderModalProps {
  isOpen: boolean;
  isCustomDataset: boolean;
  currentSourceLabel: string;
  currentCount: number;
  onClose: () => void;
  onLoadRecords: (records: Perfume[], sourceLabel: string) => Promise<void>;
  onResetDefault: () => Promise<void>;
}

export function DatasetLoaderModal({
  isOpen,
  isCustomDataset,
  currentSourceLabel,
  currentCount,
  onClose,
  onLoadRecords,
  onResetDefault,
}: DatasetLoaderModalProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setStatusMessage(null);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function processFile(file: File) {
    setError(null);
    setStatusMessage(null);
    setIsBusy(true);

    try {
      const text = await file.text();
      const lowerName = file.name.toLowerCase();
      const isJson =
        lowerName.endsWith('.json') ||
        text.trimStart().startsWith('[') ||
        text.trimStart().startsWith('{');

      const parsed = isJson ? parseJsonDataset(text) : parseCsvDataset(text);
      await onLoadRecords(parsed.records, file.name);
      const warnSuffix =
        parsed.warnings.length > 0 ? ` (${parsed.warnings.join(' ')})` : '';
      setStatusMessage(
        `Loaded ${parsed.records.length.toLocaleString()} fragrances from ${file.name}${warnSuffix}.`
      );
      window.setTimeout(() => {
        onClose();
      }, 650);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not parse the selected file.'
      );
    } finally {
      setIsBusy(false);
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    event.target.value = '';
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dataset-loader-title"
    >
      <div
        className="fixed inset-0 bg-[#121110]/50 backdrop-blur-[1px] dark:bg-black/70"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg rounded-md border border-[#DDD7CA] bg-[#FDFCFA] p-6 shadow-2xl dark:border-[#2D2A26] dark:bg-[#181715]">
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E0D5] pb-4 dark:border-[#2A2723]">
          <div>
            <h2
              id="dataset-loader-title"
              className="font-serif text-2xl font-medium text-[#1A1918] dark:text-[#F3F0EA]"
            >
              Load Local CSV / JSON
            </h2>
            <p className="mt-1 text-xs text-[#78716C] dark:text-[#9A948B]">
              Test a local <span className="font-mono">parfumo_data_clean.csv</span> or JSON catalog directly in your browser. Data stays 100% client-side.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dataset loader"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#DDD7CA] text-[#57534E] hover:bg-[#F1EDE5] hover:text-[#1A1918] dark:border-[#2D2A26] dark:text-[#B5AFA6] dark:hover:bg-[#23211E] dark:hover:text-[#F3F0EA]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-5 flex flex-col items-center justify-center rounded-md border border-dashed px-6 py-8 text-center transition-colors ${
            isDragging
              ? 'border-[#8C5A2B] bg-[#8C5A2B]/8 dark:border-[#D4A373] dark:bg-[#D4A373]/10'
              : 'border-[#CFC7B9] bg-[#F8F6F1] dark:border-[#3A3631] dark:bg-[#1E1C19]'
          }`}
        >
          <Upload
            className="h-6 w-6 text-[#78716C] dark:text-[#9A948B]"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm font-medium text-[#1A1918] dark:text-[#F3F0EA]">
            Drop your CSV or JSON file here
          </p>
          <p className="mt-1 text-xs text-[#78716C] dark:text-[#8B857C]">
            Supports comma, semicolon, or pipe-delimited notes &amp; accords
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={handleFileChange}
            className="hidden"
            id="local-dataset-file-input"
          />
          <button
            type="button"
            disabled={isBusy}
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 inline-flex h-9 items-center gap-2 rounded-md bg-[#1A1918] px-4 text-xs font-medium text-[#F8F6F1] transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-[#F3F0EA] dark:text-[#121110]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isBusy ? 'Parsing catalog...' : 'Choose File'}</span>
          </button>
        </div>

        {/* Validation Error / Success */}
        {error && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-[#88363B]/40 bg-[#88363B]/8 px-3.5 py-2.5 text-xs text-[#6E262A] dark:border-[#DF7A80]/40 dark:bg-[#DF7A80]/12 dark:text-[#F2A6AA]"
          >
            {error}
          </div>
        )}
        {statusMessage && (
          <div
            role="status"
            className="mt-4 rounded-md border border-[#3A5A40]/40 bg-[#3A5A40]/8 px-3.5 py-2.5 text-xs text-[#233B27] dark:border-[#6BB07B]/40 dark:bg-[#6BB07B]/12 dark:text-[#A3D9AF]"
          >
            {statusMessage}
          </div>
        )}

        {/* Expected Schema Reference */}
        <div className="mt-5 rounded-md border border-[#E5E0D5] bg-[#FFFFFF] p-3.5 text-xs dark:border-[#2A2723] dark:bg-[#141311]">
          <p className="font-semibold text-[#1A1918] dark:text-[#F3F0EA]">
            Recognized CSV / JSON Columns
          </p>
          <p className="mt-1 font-mono text-[11px] leading-relaxed text-[#57534E] dark:text-[#9A948B]">
            Brand, Name, Release Year, Concentration, Main Accords, Top Notes, Middle Notes, Base Notes, Perfumers, Image URL (optional)
          </p>
          <p className="mt-2 border-t border-[#ECE7DD] pt-2 text-[11px] leading-relaxed text-[#78716C] dark:border-[#24221E] dark:text-[#8B857C]">
            For 50k–250k+ datasets on Cloudflare Pages, compile into chunked SQLite (<span className="font-mono">sql.js-httpvfs</span>) with{' '}
            <span className="font-mono text-[#1A1918] dark:text-[#F3F0EA]">npm run build:db path/to/parfumo_data_clean.csv</span>.
          </p>
        </div>

        {/* Footer Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E0D5] pt-4 text-xs dark:border-[#2A2723]">
          <span className="text-[#78716C] tabular-nums dark:text-[#8B857C]">
            Active: {currentSourceLabel} ({currentCount.toLocaleString()})
          </span>

          {isCustomDataset && (
            <button
              type="button"
              onClick={async () => {
                setIsBusy(true);
                await onResetDefault();
                setIsBusy(false);
                onClose();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#DDD7CA] px-3 font-medium text-[#1A1918] hover:bg-[#F1EDE5] dark:border-[#2D2A26] dark:text-[#F3F0EA] dark:hover:bg-[#23211E]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restore Built-in Archive</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
