import React, { useMemo, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Eye, Palette, ShieldCheck, X } from 'lucide-react';
import {
  SOFT_PROOF_PROFILES,
  SoftProofProfile,
  analyzeDocumentSoftProof,
} from '../engine/softProofEngine';
import { VectorDocument } from '../engine/types';
import { useFocusTrap } from '../hooks/useFocusTrap';

export interface SoftProofPanelModalProps {
  open: boolean;
  onClose: () => void;
  doc: VectorDocument;
  enabled: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  profile: SoftProofProfile;
  onChangeProfile: (profile: SoftProofProfile) => void;
  onClampSafeCmyk: (fixes: Array<{ objectId: string; channel: 'fill' | 'stroke'; safeHex: string }>) => void;
}

export const SoftProofPanelModal: React.FC<SoftProofPanelModalProps> = ({
  open,
  onClose,
  doc,
  enabled,
  onToggleEnabled,
  profile,
  onChangeProfile,
  onClampSafeCmyk,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open, onClose);

  const report = useMemo(() => analyzeDocumentSoftProof(doc, profile), [doc, profile]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vm-softproof-title"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-2xl max-h-[84vh] flex flex-col rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vm-border)]">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-sky-400" />
            <h2 id="vm-softproof-title" className="text-sm font-semibold">
              CMYK Soft-Proofing &amp; Gamut Check
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Soft-Proofing"
            className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto flex-1">
          {/* Preview Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)]">
            <div>
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-sky-400" />
                Live Canvas Soft-Proof Preview
              </div>
              <p className="text-[11px] text-[var(--vm-text-muted)] mt-0.5">
                Simulates press gamut compression and paper tone directly over your artwork.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleEnabled(!enabled)}
              className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                enabled
                  ? 'bg-sky-500 border-sky-400 text-white'
                  : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
              }`}
            >
              {enabled ? 'Proofing ON' : 'Enable Proofing'}
            </button>
          </div>

          {/* Profile selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(Object.keys(SOFT_PROOF_PROFILES) as SoftProofProfile[]).map((pid) => {
              const p = SOFT_PROOF_PROFILES[pid];
              const active = profile === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => onChangeProfile(pid)}
                  className={`text-left p-2.5 rounded-lg border transition-colors ${
                    active
                      ? 'bg-sky-500/15 border-sky-500/50'
                      : 'bg-[var(--vm-bg-app)] border-[var(--vm-border-subtle)] hover:border-[var(--vm-border)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{p.label}</span>
                    <span className="text-[10px] font-mono text-[var(--vm-text-muted)]">
                      TAC {p.inkLimit}%
                    </span>
                  </div>
                  <p className="text-[10px] text-[var(--vm-text-muted)] mt-1">{p.description}</p>
                </button>
              );
            })}
          </div>

          {/* Report Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-xs">
              {report.issues.length === 0 ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  All colors are within safe CMYK gamut ({report.inkLimit}% ink limit).
                </span>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {report.outOfGamutCount} out-of-gamut
                  </span>
                  <span className="text-[var(--vm-text-muted)]">•</span>
                  <span className="text-rose-300 font-medium">
                    {report.inkLimitWarningCount} over {report.inkLimit}% ink limit
                  </span>
                </>
              )}
            </div>
            {report.issues.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onClampSafeCmyk(
                    report.issues.map((i) => ({
                      objectId: i.objectId,
                      channel: i.channel,
                      safeHex: i.safeCmykHex,
                    }))
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Auto-Clamp All to Safe CMYK
              </button>
            )}
          </div>

          {/* Issue Rows */}
          {report.issues.length > 0 && (
            <div className="border border-[var(--vm-border-subtle)] rounded-lg divide-y divide-[var(--vm-border-subtle)] max-h-56 overflow-y-auto">
              {report.issues.map((issue) => (
                <div
                  key={`${issue.objectId}-${issue.channel}`}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs bg-[var(--vm-bg-app)]/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">
                      {issue.objectName}{' '}
                      <span className="text-[10px] uppercase text-[var(--vm-text-muted)]">
                        ({issue.channel})
                      </span>
                    </div>
                    <div className="text-[10px] text-[var(--vm-text-muted)]">
                      ΔE {issue.deltaE.toFixed(1)} · RGB Δ{issue.delta} · TAC {issue.tacPercent}%
                      {issue.exceedsInkLimit ? ` (limit ${report.inkLimit}%)` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                    <span
                      className="w-4 h-4 rounded border border-white/20"
                      style={{ backgroundColor: issue.originalHex }}
                      title={`Original ${issue.originalHex}`}
                    />
                    <span>{issue.originalHex}</span>
                    <span className="text-[var(--vm-text-muted)]">→</span>
                    <span
                      className="w-4 h-4 rounded border border-white/20"
                      style={{ backgroundColor: issue.safeCmykHex }}
                      title={`Safe CMYK ${issue.safeCmykHex}`}
                    />
                    <span>{issue.safeCmykHex}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end px-4 py-2.5 border-t border-[var(--vm-border)]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-white text-xs font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
