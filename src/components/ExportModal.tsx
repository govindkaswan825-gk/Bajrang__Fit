import { Download, Loader2, X } from 'lucide-react';
import { useEffect } from 'react';
import type { ExportedVideoResult, ExportProgress } from '../types/studio';

interface ExportModalProps {
  isOpen: boolean;
  progress: ExportProgress | null;
  result: ExportedVideoResult | null;
  error: string | null;
  onClose: () => void;
  onCancel: () => void;
  onRetry: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ExportModal({
  isOpen,
  progress,
  result,
  error,
  onClose,
  onCancel,
  onRetry,
}: ExportModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && progress?.phase !== 'recording' && progress?.phase !== 'preparing') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, progress?.phase]);

  if (!isOpen) return null;

  const isBusy = progress?.phase === 'preparing' || progress?.phase === 'recording' || progress?.phase === 'finalizing';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#11100E] border border-[#24231F] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#1F1E1B]">
          <div>
            <h2 id="export-modal-title" className="text-lg font-semibold text-[#F4F1EA]">
              {result ? 'Export complete' : error ? 'Export interrupted' : 'Exporting 9:16 YouTube Short'}
            </h2>
            <p className="mt-1 text-xs text-[#9C968B]">
              1080 × 1920 vertical video · 30fps · synchronized narration and ambient score
            </p>
          </div>
          {!isBusy && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#9C968B] hover:bg-[#1E1D1A] hover:text-[#F4F1EA] transition-colors cursor-pointer"
              aria-label="Close export window"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="pt-5">
          {isBusy && progress && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="inline-flex items-center gap-2 text-[#F4F1EA]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#E5A93B]" />
                  <span>{progress.message}</span>
                </span>
                <span className="font-mono text-xs text-[#E5A93B] tabular-nums">{progress.progress}%</span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#24231F]">
                <div
                  className="h-full bg-[#E5A93B] transition-all duration-200 ease-out"
                  style={{ width: `${Math.max(2, progress.progress)}%` }}
                />
              </div>

              <p className="text-xs leading-relaxed text-[#8E887E] tabular-nums">
                Keep this tab open while recording in real time ({progress.elapsedSeconds.toFixed(1)}s /{' '}
                {progress.totalSeconds.toFixed(1)}s). No on-screen text or watermarks are added.
              </p>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onCancel}
                  className="rounded-lg border border-[#2F2D28] px-4 py-2 text-xs font-medium text-[#D6D0C5] hover:bg-[#1D1C18] hover:text-[#F4F1EA] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {error && !isBusy && (
            <div className="space-y-4">
              <p className="text-sm text-[#E57373] leading-relaxed">{error}</p>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-[#2F2D28] px-4 py-2 text-xs font-medium text-[#D6D0C5] hover:bg-[#1D1C18] transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={onRetry}
                  className="rounded-lg bg-[#E5A93B] px-4 py-2 text-xs font-semibold text-[#080807] hover:bg-[#F0B851] transition-colors cursor-pointer"
                >
                  Try Again
                </button>
              </div>
            </div>
          )}

          {result && !isBusy && (
            <div className="space-y-5">
              <div className="mx-auto aspect-[9/16] max-h-[340px] overflow-hidden rounded-xl bg-black border border-[#262420]">
                <video
                  src={result.url}
                  controls
                  playsInline
                  className="h-full w-full object-contain"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9C968B] tabular-nums">
                <span>{result.filename}</span>
                <span>
                  {result.duration.toFixed(1)}s · {formatFileSize(result.sizeBytes)} · {result.extension.toUpperCase()}
                </span>
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-[#2F2D28] px-4 py-2.5 text-xs font-medium text-[#D6D0C5] hover:bg-[#1D1C18] transition-colors cursor-pointer"
                >
                  Done
                </button>
                <a
                  href={result.url}
                  download={result.filename}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#E5A93B] px-5 py-2.5 text-xs font-semibold text-[#080807] hover:bg-[#F0B851] transition-colors"
                >
                  <Download className="h-4 w-4" />
                  <span>Download Video</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
