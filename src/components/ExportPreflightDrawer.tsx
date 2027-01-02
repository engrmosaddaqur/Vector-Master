import React from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type {
  ExportPreflightReport,
  PreflightIssueItem,
  PrintReadinessScore,
} from '../engine/exportPreflightSummary';
import type { SoftProofReport } from '../engine/softProofEngine';

export interface CmykGamutIssuesDrawerProps {
  gamutReport: SoftProofReport;
  onSelectFlaggedObjects?: (ids: string[]) => void;
  onClampOutOfGamut?: (profile: 'swop-v2') => number;
  onNotify?: (message: string) => void;
  onClose: () => void;
}

export const CmykGamutIssuesDrawer: React.FC<CmykGamutIssuesDrawerProps> = ({
  gamutReport,
  onSelectFlaggedObjects,
  onClampOutOfGamut,
  onNotify,
  onClose,
}) => (
  <div
    aria-label="CMYK Gamut Issues"
    className="border-t border-amber-500/30 bg-amber-500/10 px-4 py-2.5 space-y-2 text-[10.5px]"
  >
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-semibold text-amber-200">
        SWOP v2 Gamut &amp; Ink Warnings ({gamutReport.issues.length})
      </span>
      <div className="flex items-center gap-1.5">
        {onSelectFlaggedObjects && (
          <button
            type="button"
            onClick={() => {
              const uniqueIds = Array.from(new Set(gamutReport.issues.map((i) => i.objectId)));
              onSelectFlaggedObjects(uniqueIds);
            }}
            className="h-6 px-2 rounded border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-[10px] font-medium text-sky-200"
          >
            Select Gamut Flagged
          </button>
        )}
        {onClampOutOfGamut && (
          <button
            type="button"
            onClick={() => {
              const clamped = onClampOutOfGamut('swop-v2');
              onNotify?.(
                clamped > 0
                  ? `Clamped ${clamped} out-of-gamut color${clamped === 1 ? '' : 's'} to safe SWOP v2 CMYK.`
                  : 'All visible object colors are already within safe SWOP v2 CMYK gamut.'
              );
              onClose();
            }}
            className="h-6 px-2 rounded border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/30 text-[10px] font-semibold text-amber-100"
          >
            Clamp to Safe CMYK
          </button>
        )}
      </div>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
      {gamutReport.issues.slice(0, 4).map((issue, idx) => (
        <button
          key={`${issue.objectId}_${issue.channel}_${idx}`}
          type="button"
          onClick={() => onSelectFlaggedObjects?.([issue.objectId])}
          className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/55 border border-amber-500/25 hover:border-amber-400/60 text-left text-[10px]"
        >
          <span className="truncate text-amber-100">
            {issue.objectName} ({issue.channel})
          </span>
          <span className="inline-flex items-center gap-1 shrink-0 font-mono-tabular text-amber-300">
            <span
              className="w-2.5 h-2.5 rounded-sm border border-white/20"
              style={{ backgroundColor: issue.originalHex }}
              title={issue.originalHex}
            />
            <span>→</span>
            <span
              className="w-2.5 h-2.5 rounded-sm border border-white/20"
              style={{ backgroundColor: issue.safeCmykHex }}
              title={issue.safeCmykHex}
            />
            <span>ΔE {issue.deltaE}</span>
          </span>
        </button>
      ))}
    </div>
  </div>
);

export interface ExportPreflightIssuesDrawerProps {
  preflightReport: ExportPreflightReport;
  visiblePreflightIssues: PreflightIssueItem[];
  preflightWarningsOnly: boolean;
  onToggleWarningsOnly: (next: boolean) => void;
  includeBleed: boolean;
  onEnableBleed: () => void;
  onFixAllSafe: () => void;
  onFixMissingFonts?: (objectIds: string[], fallbackFont?: string) => number;
  onSelectFlaggedObjects?: (ids: string[]) => void;
  preflightJsonCopied: boolean;
  onCopyPreflightJson: () => void;
  onDownloadPreflightJson: () => void;
  onNotify?: (message: string) => void;
}

export const ExportPreflightIssuesDrawer: React.FC<ExportPreflightIssuesDrawerProps> = ({
  preflightReport,
  visiblePreflightIssues,
  preflightWarningsOnly,
  onToggleWarningsOnly,
  includeBleed,
  onEnableBleed,
  onFixAllSafe,
  onFixMissingFonts,
  onSelectFlaggedObjects,
  preflightJsonCopied,
  onCopyPreflightJson,
  onDownloadPreflightJson,
  onNotify,
}) => (
  <div
    aria-label="Export Preflight Issues"
    className="border-t border-sky-500/30 bg-sky-500/10 px-4 py-2.5 space-y-2 text-[10.5px]"
  >
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="font-semibold text-sky-200">
          Preflight Checklist ({visiblePreflightIssues.length}
          {preflightWarningsOnly && preflightReport.issues.length !== visiblePreflightIssues.length
            ? `/${preflightReport.issues.length}`
            : ''}
          )
        </span>
        <label className="inline-flex items-center gap-1 text-[10px] text-sky-100/90 cursor-pointer">
          <input
            type="checkbox"
            aria-label="Warnings Only"
            checked={preflightWarningsOnly}
            onChange={(e) => onToggleWarningsOnly(e.target.checked)}
            className="accent-amber-500"
          />
          <span>Warnings Only</span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {((preflightReport.bleedCount > 0 && !includeBleed) ||
          (preflightReport.missingFontCount > 0 && Boolean(onFixMissingFonts))) && (
          <button
            type="button"
            onClick={onFixAllSafe}
            className="h-6 px-2 rounded border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/30 text-[10px] font-semibold text-emerald-100"
          >
            Fix All Safe Issues
          </button>
        )}
        {preflightReport.bleedCount > 0 && !includeBleed && (
          <button
            type="button"
            onClick={() => {
              onEnableBleed();
              onNotify?.('Enabled bleed for export.');
            }}
            className="h-6 px-2 rounded border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/30 text-[10px] font-semibold text-amber-100"
          >
            Enable Bleed
          </button>
        )}
        {preflightReport.missingFontCount > 0 && onFixMissingFonts && (
          <button
            type="button"
            onClick={() => {
              const fontIds = Array.from(
                new Set(
                  preflightReport.issues
                    .filter((i) => i.kind === 'missing-font')
                    .map((i) => i.objectId)
                )
              );
              const updated = onFixMissingFonts(fontIds, 'Inter');
              onNotify?.(
                updated > 0
                  ? `Replaced missing fonts on ${updated} text object${updated === 1 ? '' : 's'} with Inter.`
                  : 'No missing fonts needed replacement.'
              );
            }}
            className="h-6 px-2 rounded border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/30 text-[10px] font-semibold text-amber-100"
          >
            Replace Missing Fonts
          </button>
        )}
        {onSelectFlaggedObjects && (
          <button
            type="button"
            onClick={() => {
              const uniqueIds = Array.from(new Set(visiblePreflightIssues.map((i) => i.objectId)));
              onSelectFlaggedObjects(uniqueIds);
            }}
            className="h-6 px-2 rounded border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-[10px] font-medium text-sky-200"
          >
            Select All Flagged
          </button>
        )}
        <button
          type="button"
          onClick={onCopyPreflightJson}
          className="inline-flex items-center gap-1 h-6 px-2 rounded border border-white/15 bg-neutral-900 hover:bg-neutral-800 text-[10px] font-medium text-neutral-200"
        >
          {preflightJsonCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{preflightJsonCopied ? 'Copied JSON' : 'Copy Preflight JSON'}</span>
        </button>
        <button
          type="button"
          onClick={onDownloadPreflightJson}
          className="inline-flex items-center gap-1 h-6 px-2 rounded border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-[10px] font-medium text-sky-200"
        >
          <Download className="w-3 h-3" />
          <span>Download Preflight JSON</span>
        </button>
      </div>
    </div>
    <div className="flex flex-wrap gap-1.5 text-[10px] font-mono-tabular">
      {preflightReport.bleedCount > 0 && (
        <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-amber-200">
          {preflightReport.bleedCount} bleed/trim
        </span>
      )}
      {preflightReport.lowResImageCount > 0 && (
        <span className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-rose-200">
          {preflightReport.lowResImageCount} low-res
        </span>
      )}
      {preflightReport.missingFontCount > 0 && (
        <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-amber-200">
          {preflightReport.missingFontCount} font
        </span>
      )}
      {!preflightWarningsOnly && preflightReport.transparencyCount > 0 && (
        <span className="rounded border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 text-sky-200">
          {preflightReport.transparencyCount} transparency
        </span>
      )}
      {!preflightWarningsOnly && preflightReport.overprintCount > 0 && (
        <span className="rounded border border-violet-400/35 bg-violet-500/15 px-1.5 py-0.5 text-violet-200">
          {preflightReport.overprintCount} overprint
        </span>
      )}
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-28 overflow-y-auto">
      {visiblePreflightIssues.length === 0 ? (
        <div className="col-span-full px-2 py-1.5 rounded bg-slate-950/45 border border-emerald-500/25 text-[10px] text-emerald-300">
          No warnings — only info notices remain.
        </div>
      ) : (
        visiblePreflightIssues.slice(0, 6).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectFlaggedObjects?.([item.objectId])}
            className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/55 border border-sky-500/25 hover:border-sky-400/60 text-left text-[10px]"
          >
            <span className="truncate text-sky-100">{item.objectName}</span>
            <span className={`shrink-0 ${item.severity === 'warn' ? 'text-amber-300' : 'text-sky-300'}`}>
              {item.detail}
            </span>
          </button>
        ))
      )}
    </div>
  </div>
);

export interface PrintPreflightSummaryBarProps {
  format: string;
  readinessScore: PrintReadinessScore | null;
  preflightReport: ExportPreflightReport | null;
  gamutReport: SoftProofReport | null;
  banglaQaAudit: { total: number; ready: number; flagged: Array<{ id: string }> };
  pdfDpi: number;
  includeBleed: boolean;
  scaleKey: string;
  rasterPreviewDims: { width: number; height: number } | null;
  showPreflightIssues: boolean;
  showGamutIssues: boolean;
  onTogglePreflightIssues: () => void;
  onToggleGamutIssues: () => void;
}

export const PrintPreflightSummaryBar: React.FC<PrintPreflightSummaryBarProps> = ({
  format,
  readinessScore,
  preflightReport,
  gamutReport,
  banglaQaAudit,
  pdfDpi,
  includeBleed,
  scaleKey,
  rasterPreviewDims,
  showPreflightIssues,
  showGamutIssues,
  onTogglePreflightIssues,
  onToggleGamutIssues,
}) => (
  <div
    aria-label="Print Preflight Summary"
    className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-neutral-950/60 px-4 py-2 text-[10.5px]"
  >
    <div className="flex items-center gap-2">
      <span className="font-semibold uppercase tracking-wide text-neutral-400">
        Print Preflight
      </span>
      {format !== 'vmpack' && readinessScore && (
        <span
          aria-label="Print Readiness Score"
          className={`rounded border px-1.5 py-0.5 text-[10px] font-mono-tabular ${
            readinessScore.score >= 90
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : readinessScore.score >= 70
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
          }`}
        >
          {readinessScore.score}/100 {readinessScore.label}
        </span>
      )}
    </div>
    <div className="flex flex-wrap items-center gap-1.5 font-mono-tabular">
      {format !== 'vmpack' && preflightReport && (
        preflightReport.issues.length === 0 ? (
          <span className="rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">
            Checks OK
          </span>
        ) : (
          <button
            type="button"
            aria-expanded={showPreflightIssues}
            onClick={onTogglePreflightIssues}
            className={`rounded border px-1.5 py-0.5 cursor-pointer ${
              preflightReport.totalWarnings > 0
                ? 'border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300'
                : 'border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200'
            }`}
          >
            {preflightReport.totalWarnings > 0
              ? `${preflightReport.totalWarnings} preflight`
              : `${preflightReport.issues.length} notice${preflightReport.issues.length === 1 ? '' : 's'}`}
          </button>
        )
      )}
      {format !== 'vmpack' && gamutReport && (
        gamutReport.outOfGamutCount === 0 ? (
          <span className="rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">
            CMYK OK
          </span>
        ) : (
          <button
            type="button"
            aria-expanded={showGamutIssues}
            onClick={onToggleGamutIssues}
            className="rounded border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-1.5 py-0.5 text-amber-300 cursor-pointer"
          >
            {gamutReport.outOfGamutCount} out-of-gamut
          </button>
        )
      )}
      <span
        className={`rounded border px-1.5 py-0.5 ${
          banglaQaAudit.total === 0
            ? 'border-white/10 bg-neutral-800/70 text-neutral-300'
            : banglaQaAudit.flagged.length === 0
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
        }`}
      >
        {banglaQaAudit.total === 0
          ? 'No BN text'
          : `${banglaQaAudit.ready}/${banglaQaAudit.total} BN ready`}
      </span>
      <span className="rounded border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 text-sky-200">
        {format === 'pdf'
          ? `${pdfDpi} DPI${includeBleed ? ' · Bleed' : ''}`
          : format === 'svg'
            ? `Vector SVG${includeBleed ? ' · Bleed' : ''}`
            : format === 'vmpack'
              ? 'ZIP archive'
              : rasterPreviewDims
                ? `${rasterPreviewDims.width}×${rasterPreviewDims.height}px`
                : scaleKey}
      </span>
    </div>
  </div>
);
