import React, { useMemo } from 'react';
import { Link2 } from 'lucide-react';
import type { VectorDocument } from '../engine/types';

export interface LinksPanelProps {
  doc: VectorDocument;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  setSelectedIds?: (ids: string[]) => void;
  onStatus?: (msg: string) => void;
  [extra: string]: unknown;
}

export const LinksPanel: React.FC<LinksPanelProps> = ({
  doc,
  onCommitDoc,
  setSelectedIds,
  onStatus,
}) => {
  const linkedImages = useMemo(
    () => Object.values(doc.objects).filter((o) => o.type === 'image' || Boolean(o.linkInfo)),
    [doc.objects]
  );

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <div className="flex items-center justify-between text-[11px] text-[var(--vm-text-secondary)]">
        <span className="font-semibold">Placed &amp; Linked Assets</span>
        <span className="font-mono-tabular text-[var(--vm-text-muted)]">{linkedImages.length}</span>
      </div>

      {linkedImages.length === 0 ? (
        <div className="p-3 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
          No raster or linked external assets in this document. Import PNG/JPG/WebP images to inspect links and embedding status.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-80 overflow-y-auto">
          {linkedImages.map((img) => {
            const info = img.linkInfo;
            const status = info?.status ?? 'embedded';
            return (
              <div
                key={img.id}
                onClick={() => setSelectedIds?.([img.id])}
                className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium truncate">
                    <Link2 className="w-3 h-3 text-sky-400 shrink-0" />
                    <span className="truncate">{info?.filename ?? img.name}</span>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono-tabular uppercase shrink-0 ${
                      status === 'embedded'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : status === 'linked'
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {status}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-[var(--vm-text-muted)] font-mono-tabular">
                  <span>
                    {info?.dimensions?.width ?? Math.round(img.width)}×
                    {info?.dimensions?.height ?? Math.round(img.height)}px
                  </span>
                  {status !== 'embedded' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCommitDoc((d) => {
                          const target = d.objects[img.id];
                          if (target?.linkInfo) {
                            target.linkInfo.status = 'embedded';
                            target.linkInfo.updatedAt = new Date().toISOString();
                          } else if (target) {
                            target.linkInfo = {
                              filename: target.name,
                              status: 'embedded',
                              updatedAt: new Date().toISOString(),
                              dimensions: { width: Math.round(target.width), height: Math.round(target.height) },
                            };
                          }
                        }, 'Embed Asset');
                        onStatus?.(`Embedded ${info?.filename ?? img.name}`);
                      }}
                      className="text-sky-400 hover:underline"
                    >
                      Embed Asset
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
