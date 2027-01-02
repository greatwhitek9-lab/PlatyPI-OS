import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Loader2, ShieldAlert, X } from 'lucide-react';
import {
  dismissVerifiedDownload,
  formatDownloadSize,
  getNativeAndroidStorageBridge,
  getVerifiedDownloads,
  saveVerifiedDownloadNow,
  subscribeVerifiedDownloads,
  type VerifiedDownloadItem,
} from '../utils/browserDownload';

export const VerifiedDownloadDock: React.FC = () => {
  const [items, setItems] = useState<VerifiedDownloadItem[]>(() => getVerifiedDownloads());

  useEffect(() => {
    return subscribeVerifiedDownloads(setItems);
  }, []);

  if (items.length === 0) return null;

  const visibleItems = items.slice(0, 4);
  const [primaryItem, ...secondaryItems] = visibleItems;

  return (
    <aside
      aria-label="Verified file downloads"
      data-testid="verified-download-dock"
      className="fixed bottom-16 right-3 sm:right-4 z-[95] w-[min(410px,calc(100vw-1.5rem))] space-y-1.5 pointer-events-auto"
    >
      {secondaryItems.length > 0 && (
        <div className="rounded-xl border border-[#14B8A6]/45 bg-[#081617]/95 backdrop-blur-md px-3 py-2 shadow-xl space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#9FB0C3]">
            <span>Previous Verified Saves ({secondaryItems.length})</span>
            <button
              type="button"
              onClick={() => visibleItems.forEach((entry) => dismissVerifiedDownload(entry.id))}
              className="text-[#5EEAD4] hover:text-white transition-colors"
            >
              Clear All
            </button>
          </div>
          {secondaryItems.map((item) => (
            <div
              key={item.id}
              data-testid={`verified-download-card-${item.filename}`}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#1E3538] bg-[#0B1F21]/90 px-2.5 py-1.5"
            >
              <div className="min-w-0 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" aria-hidden="true" />
                <span className="font-mono text-[11px] font-medium truncate text-white">
                  {item.filename}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {item.status === 'ready' && item.objectUrl && (
                  <a
                    href={item.objectUrl}
                    download={item.filename}
                    data-testid={`save-verified-blob-${item.filename}`}
                    onClick={(e) => {
                      if (getNativeAndroidStorageBridge()) {
                        e.preventDefault();
                        saveVerifiedDownloadNow(item.id, false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold bg-[#14B8A6] hover:bg-[#0D9488] text-[#051412] transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Save</span>
                  </a>
                )}
                <button
                  type="button"
                  aria-label={`Dismiss ${item.filename}`}
                  onClick={() => dismissVerifiedDownload(item.id)}
                  className="p-0.5 rounded text-[#8A9DB2] hover:text-white"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {primaryItem && (() => {
        const sizeLabel = formatDownloadSize(primaryItem.totalBytes || primaryItem.loadedBytes);
        const isAppPrivatePath = Boolean(
          primaryItem.savedPath && /Android\/data\//i.test(primaryItem.savedPath)
        );
        return (
          <div
            key={primaryItem.id}
            data-testid={`verified-download-card-${primaryItem.filename}`}
            className={`rounded-xl border p-3.5 shadow-2xl backdrop-blur-md transition-all ${
              primaryItem.status === 'error' || primaryItem.nativeSaveStatus === 'error'
                ? 'border-rose-500/60 bg-[#1A0D12]/95 text-rose-100'
                : primaryItem.status === 'ready'
                  ? 'border-[#14B8A6]/70 bg-[#081617]/95 text-[#EDF2F7]'
                  : 'border-[#334155] bg-[#0B1017]/95 text-[#EDF2F7]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  {(primaryItem.status === 'downloading' ||
                    primaryItem.nativeSaveStatus === 'saving') && (
                    <Loader2 className="w-4 h-4 text-[#5EEAD4] animate-spin shrink-0" aria-hidden="true" />
                  )}
                  {primaryItem.status === 'ready' &&
                    primaryItem.nativeSaveStatus !== 'saving' &&
                    primaryItem.nativeSaveStatus !== 'error' && (
                      <CheckCircle2 className="w-4 h-4 text-[#14B8A6] shrink-0" aria-hidden="true" />
                    )}
                  {(primaryItem.status === 'error' ||
                    primaryItem.nativeSaveStatus === 'error') && (
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                  )}
                  <span className="font-mono text-xs font-semibold truncate text-white">
                    {primaryItem.filename}
                  </span>
                  {sizeLabel && (
                    <span className="font-mono text-[11px] text-[#9FB0C3] shrink-0">
                      {sizeLabel}
                    </span>
                  )}
                </div>

                {primaryItem.status === 'downloading' && (
                  <div className="space-y-1">
                    <div className="w-full h-1.5 rounded-full bg-[#16202C] overflow-hidden">
                      <div
                        className="h-full bg-[#14B8A6] transition-all duration-150"
                        style={{ width: `${Math.max(4, primaryItem.percent)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[11px] text-[#5EEAD4]">
                        Verified transfer: {primaryItem.percent}%{' '}
                        {primaryItem.totalBytes > 0
                          ? `(${formatDownloadSize(primaryItem.loadedBytes)} / ${formatDownloadSize(primaryItem.totalBytes)})`
                          : 'staging build...'}
                      </p>
                      <button
                        type="button"
                        onClick={() => dismissVerifiedDownload(primaryItem.id)}
                        className="text-[10px] font-mono text-rose-300 hover:text-rose-200 underline shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {primaryItem.status === 'ready' && (
                  <div className="space-y-1">
                    {primaryItem.nativeSaveStatus === 'saving' ? (
                      <p className="text-[11px] text-[#5EEAD4] leading-snug">
                        Saving directly to phone Downloads…
                      </p>
                    ) : primaryItem.nativeSaveStatus === 'saved' && primaryItem.savedPath ? (
                      <>
                        <p className="text-[11px] text-emerald-200 leading-snug font-mono break-all">
                          Saved to: {primaryItem.savedPath}
                        </p>
                        {isAppPrivatePath && (
                          <p className="text-[10px] text-amber-200/90 leading-snug">
                            Saved inside app storage because Android Scoped Storage blocked the public folder. Install the latest PlatyPi APK to save straight to Files → Downloads.
                          </p>
                        )}
                      </>
                    ) : primaryItem.nativeSaveStatus === 'error' && primaryItem.error ? (
                      <p className="text-[11px] text-rose-200 leading-snug">
                        Android save failed: {primaryItem.error}
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#CBD5E1] leading-snug">
                        {primaryItem.zipFallbackObjectUrl
                          ? 'Verified signed APK ready! Tap Save PlatyPi.apk — or use Save as .zip if your browser or preview blocks direct .apk saves:'
                          : primaryItem.savedAutomatically
                            ? 'Binary header verified & saved. Tap below anytime if your browser blocked the auto-save prompt:'
                            : 'Verified & ready! Click Save below to write the file to your Downloads folder immediately:'}
                      </p>
                    )}
                  </div>
                )}

                {primaryItem.status === 'error' && primaryItem.error && (
                  <p className="text-[11px] text-rose-200 leading-snug">{primaryItem.error}</p>
                )}
              </div>

              <button
                type="button"
                aria-label={`${primaryItem.status === 'downloading' ? 'Cancel' : 'Dismiss'} ${primaryItem.filename}`}
                onClick={() => dismissVerifiedDownload(primaryItem.id)}
                className="p-1 rounded-md text-[#8A9DB2] hover:text-white hover:bg-white/10 shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {primaryItem.status === 'ready' && primaryItem.objectUrl && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <a
                  href={primaryItem.objectUrl}
                  download={primaryItem.filename}
                  data-testid={`save-verified-blob-${primaryItem.filename}`}
                  onClick={(e) => {
                    if (getNativeAndroidStorageBridge()) {
                      e.preventDefault();
                      saveVerifiedDownloadNow(primaryItem.id, false);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#14B8A6] hover:bg-[#0D9488] text-[#051412] transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {primaryItem.nativeSaveStatus === 'error'
                      ? `Retry ${primaryItem.filename}`
                      : `Save ${primaryItem.filename}`}
                  </span>
                </a>
                {primaryItem.zipFallbackObjectUrl && primaryItem.zipFallbackFilename && (
                  <a
                    href={primaryItem.zipFallbackObjectUrl}
                    download={primaryItem.zipFallbackFilename}
                    data-testid={`save-verified-zip-${primaryItem.filename}`}
                    onClick={(e) => {
                      if (getNativeAndroidStorageBridge()) {
                        e.preventDefault();
                        saveVerifiedDownloadNow(primaryItem.id, true);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#14B8A6]/50 bg-[#0D2523] hover:bg-[#133532] text-[#5EEAD4] transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Save as .zip</span>
                  </a>
                )}
                <span className="font-mono text-[10px] text-[#5EEAD4]">
                  {primaryItem.mimeType.includes('gzip') || primaryItem.filename.endsWith('.img.gz')
                    ? 'Verified GZIP Disk Image'
                    : primaryItem.mimeType.includes('android')
                      ? 'Verified APK'
                      : primaryItem.mimeType.includes('zip')
                        ? 'Verified PKZIP'
                        : 'Verified Binary'}
                </span>
              </div>
            )}
          </div>
        );
      })()}
    </aside>
  );
};

export interface InlineVerifiedSaveLinksProps {
  filenames: string[];
  className?: string;
}

export const InlineVerifiedSaveLinks: React.FC<InlineVerifiedSaveLinksProps> = ({
  filenames,
  className = '',
}) => {
  const [items, setItems] = useState<VerifiedDownloadItem[]>(() => getVerifiedDownloads());

  useEffect(() => {
    return subscribeVerifiedDownloads(setItems);
  }, []);

  const readyMatches = items.filter(
    (item) =>
      item.status === 'ready' &&
      Boolean(item.objectUrl) &&
      filenames.some((name) => name === item.filename)
  );

  if (readyMatches.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {readyMatches.map((item) => (
        <React.Fragment key={item.id}>
          <a
            href={item.objectUrl!}
            download={item.filename}
            data-testid={`inline-save-verified-${item.filename}`}
            onClick={(e) => {
              if (getNativeAndroidStorageBridge()) {
                e.preventDefault();
                saveVerifiedDownloadNow(item.id, false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#14B8A6] hover:bg-[#0D9488] text-[#042F2E] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Save {item.filename}</span>
          </a>
          {item.zipFallbackObjectUrl && item.zipFallbackFilename && (
            <a
              href={item.zipFallbackObjectUrl}
              download={item.zipFallbackFilename}
              onClick={(e) => {
                if (getNativeAndroidStorageBridge()) {
                  e.preventDefault();
                  saveVerifiedDownloadNow(item.id, true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#14B8A6]/50 bg-[#0D2523] hover:bg-[#133532] text-[#5EEAD4] transition-colors whitespace-nowrap"
            >
              <Download className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Save {item.zipFallbackFilename}</span>
            </a>
          )}
        </React.Fragment>
      ))}
    </div>
  );
};

