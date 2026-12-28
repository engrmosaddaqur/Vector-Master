import React, { useMemo, useRef } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Info,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { analyzeDocumentHealth, DocumentHealthIssue } from '../engine/documentHealthEngine';
import { VectorDocument } from '../engine/types';
import { useFocusTrap } from '../hooks/useFocusTrap';

export interface DocumentHealthModalProps {
  open: boolean;
  onClose: () => void;
  doc: VectorDocument;
  onSelectAndZoomObject: (objectId: string) => void;
  onRemoveObject: (objectId: string) => void;
  onAssignFallbackFont: (objectId: string) => void;
  onSimplifyPath: (objectId: string) => void;
}

export const DocumentHealthModal: React.FC<DocumentHealthModalProps> = ({
  open,
  onClose,
  doc,
  onSelectAndZoomObject,
  onRemoveObject,
  onAssignFallbackFont,
  onSimplifyPath,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open, onClose);

  const report = useMemo(() => (open ? analyzeDocumentHealth(doc) : null), [open, doc]);

  if (!open || !report) return null;

  const scoreBadgeClass =
    report.score >= 90
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : report.score >= 70
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
        : 'bg-rose-500/15 text-rose-300 border-rose-500/40';

  const errorCount = report.issues.filter((i) => i.severity === 'error').length;
  const warningCount = report.issues.filter((i) => i.severity === 'warning').length;
  const infoCount = report.issues.filter((i) => i.severity === 'info').length;
  const assetMb = (report.embeddedAssetBytes / (1024 * 1024)).toFixed(2);

  const renderSeverityIcon = (issue: DocumentHealthIssue) => {
    if (issue.severity === 'error') return <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />;
    if (issue.severity === 'warning') return <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />;
    return <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Document Health Inspector"
      className="fixed inset-0 z-[155] flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-[680px] max-h-[82vh] rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">Document Health Inspector</h2>
              <p className="text-[11px] text-[var(--vm-text-muted)] truncate">
                {doc.name} · Audit geometry, fonts, paths, and embedded assets
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`px-2 py-0.5 rounded border text-xs font-semibold font-mono ${scoreBadgeClass}`}>
              {report.score}/100
            </span>
            <button
              type="button"
              aria-label="Close Document Health Inspector"
              onClick={onClose}
              className="p-1 rounded text-[var(--vm-text-muted)] hover:bg-[var(--vm-bg-elevated)] hover:text-[var(--vm-text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 py-3 border-b border-[var(--vm-border)]/70 grid grid-cols-2 sm:grid-cols-5 gap-2 bg-[var(--vm-bg-app)]/40 text-center">
          <div className="rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] px-2 py-1.5">
            <div className="text-[10px] text-[var(--vm-text-muted)]">Objects</div>
            <div className="text-sm font-semibold font-mono">{report.objectCount}</div>
          </div>
          <div className="rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] px-2 py-1.5">
            <div className="text-[10px] text-[var(--vm-text-muted)]">Layers</div>
            <div className="text-sm font-semibold font-mono">{report.layerCount}</div>
          </div>
          <div className="rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] px-2 py-1.5">
            <div className="text-[10px] text-[var(--vm-text-muted)]">Artboards</div>
            <div className="text-sm font-semibold font-mono">{report.artboardCount}</div>
          </div>
          <div className="rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] px-2 py-1.5">
            <div className="text-[10px] text-[var(--vm-text-muted)]">Anchors</div>
            <div className="text-sm font-semibold font-mono">{report.totalAnchorPoints}</div>
          </div>
          <div className="rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] px-2 py-1.5 col-span-2 sm:col-span-1">
            <div className="text-[10px] text-[var(--vm-text-muted)]">Assets</div>
            <div className="text-sm font-semibold font-mono">{assetMb} MB</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {report.issues.length === 0 ? (
            <div className="py-12 px-4 text-center flex flex-col items-center gap-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              <div className="text-sm font-semibold">Everything looks healthy</div>
              <p className="text-xs text-[var(--vm-text-muted)] max-w-sm">
                No broken images, missing fonts, oversized embedded assets, heavy paths, or zero-area shapes were found.
              </p>
            </div>
          ) : (
            report.issues.map((issue) => {
              const targetId = issue.objectId;
              const isBrokenImage = issue.category === 'image' && issue.severity === 'error' && Boolean(targetId);
              const isMissingFont = issue.category === 'font' && Boolean(targetId);
              const isHeavyPath = issue.category === 'path' && Boolean(targetId);
              return (
                <div
                  key={issue.id}
                  className="rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-app)]/70 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <button
                    type="button"
                    disabled={!targetId}
                    onClick={() => {
                      if (!targetId) return;
                      onSelectAndZoomObject(targetId);
                      onClose();
                    }}
                    className={`flex items-start gap-2.5 text-left min-w-0 flex-1 ${
                      targetId ? 'hover:opacity-90 cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    {renderSeverityIcon(issue)}
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--vm-text-primary)] leading-snug">
                        {issue.message}
                      </div>
                      <div className="text-[10px] text-[var(--vm-text-muted)] mt-0.5 uppercase tracking-wide">
                        {issue.severity} · {issue.category}
                        {targetId ? ' · Click to select & zoom' : ''}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                    {targetId && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectAndZoomObject(targetId);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)]"
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>Inspect</span>
                      </button>
                    )}
                    {isBrokenImage && targetId && (
                      <button
                        type="button"
                        onClick={() => onRemoveObject(targetId)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-rose-600 hover:bg-rose-500 text-white"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove Broken Image</span>
                      </button>
                    )}
                    {isMissingFont && targetId && (
                      <button
                        type="button"
                        onClick={() => onAssignFallbackFont(targetId)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-sky-600 hover:bg-sky-500 text-white"
                      >
                        <Type className="w-3 h-3" />
                        <span>Assign Noto Sans</span>
                      </button>
                    )}
                    {isHeavyPath && targetId && (
                      <button
                        type="button"
                        onClick={() => onSimplifyPath(targetId)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-amber-600 hover:bg-amber-500 text-white"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Simplify Heavy Path</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between text-[11px] text-[var(--vm-text-muted)]">
          <span>
            {errorCount} error{errorCount === 1 ? '' : 's'} · {warningCount} warning{warningCount === 1 ? '' : 's'} ·{' '}
            {infoCount} info
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)] font-medium"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
