import React from 'react';
import { AlertTriangle, Check, Copy, Download } from 'lucide-react';
import type { OutlinePreviewResult } from '../export/pdfBanglaOutliner';

export const BANGLA_QA_PRESETS = [
  { id: 'mixed', label: 'Mixed BN+EN', text: 'বাংলা প্রিন্ট — Vector QA 2026' },
  { id: 'conjuncts', label: 'Conjuncts', text: 'বিজ্ঞান ও প্রযুক্তি, ক্ষত্রিয়, স্বাস্থ্য, প্রজ্ঞা' },
  { id: 'multiline', label: 'Multi-line', text: 'প্রথম লাইন: বাংলা গ্রাফিক্স\nSecond line: Print Ready' },
] as const;

export interface BanglaQaFlaggedItem {
  id: string;
  name: string;
  fontFamily: string;
  textPreview: string;
  hasConjuncts: boolean;
}

export interface BanglaOutlineQaSectionProps {
  banglaQaAudit: {
    total: number;
    ready: number;
    flagged: BanglaQaFlaggedItem[];
  };
  banglaFallbackWarnings: string[];
  showOutlinePreview: boolean;
  onToggleOutlinePreview: () => void;
  outlinePreviewText: string;
  onOutlinePreviewTextChange: (text: string) => void;
  outlinePreviewFont: string;
  onOutlinePreviewFontChange: (font: string) => void;
  qaFontOptions: string[];
  outlinePreviewWeight: 400 | 700;
  onOutlinePreviewWeightChange: (weight: 400 | 700) => void;
  outlinePreviewSize: number;
  onOutlinePreviewSizeChange: (size: number) => void;
  outlineCompareSideBySide: boolean;
  onOutlineCompareSideBySideChange: (checked: boolean) => void;
  outlineInvertPreview: boolean;
  onToggleInvertPreview: () => void;
  outlineCheckerPreview: boolean;
  onToggleCheckerPreview: () => void;
  outlinePreview: OutlinePreviewResult | null;
  qaSvgCopied: boolean;
  onCopyQaSvg: () => void;
  onDownloadQaSvg: () => void;
  onSelectFlaggedObjects?: (ids: string[]) => void;
  onFixBanglaFontsToNoto?: () => number;
  onNotify?: (message: string) => void;
}

export const BanglaOutlineQaSection: React.FC<BanglaOutlineQaSectionProps> = ({
  banglaQaAudit,
  banglaFallbackWarnings,
  showOutlinePreview,
  onToggleOutlinePreview,
  outlinePreviewText,
  onOutlinePreviewTextChange,
  outlinePreviewFont,
  onOutlinePreviewFontChange,
  qaFontOptions,
  outlinePreviewWeight,
  onOutlinePreviewWeightChange,
  outlinePreviewSize,
  onOutlinePreviewSizeChange,
  outlineCompareSideBySide,
  onOutlineCompareSideBySideChange,
  outlineInvertPreview,
  onToggleInvertPreview,
  outlineCheckerPreview,
  onToggleCheckerPreview,
  outlinePreview,
  qaSvgCopied,
  onCopyQaSvg,
  onDownloadQaSvg,
  onSelectFlaggedObjects,
  onFixBanglaFontsToNoto,
  onNotify,
}) => (
  <div className="rounded-lg border border-white/10 bg-neutral-950/60 p-2.5 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-medium text-neutral-200">
          Bangla Outline Print QA
        </span>
        {banglaQaAudit.total > 0 && (
          <span
            className={`text-[10px] font-mono-tabular px-1.5 py-0.5 rounded border ${
              banglaQaAudit.flagged.length === 0
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
          >
            {banglaQaAudit.ready}/{banglaQaAudit.total} BN ready
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={onToggleOutlinePreview}
        className="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-medium text-sky-300 hover:bg-sky-500/25"
      >
        {showOutlinePreview ? 'Hide Preview' : 'Preview Bangla outlines'}
      </button>
    </div>
    {banglaFallbackWarnings.length > 0 && (
      <div
        role="status"
        className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[10.5px] text-amber-200 space-y-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-1.5 min-w-0 flex-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-300" />
            <span>
              Bengali text using non-Bengali font will fall back to <strong className="font-semibold">Noto Sans Bengali</strong>:{' '}
              {banglaFallbackWarnings.slice(0, 3).join(', ')}
              {banglaFallbackWarnings.length > 3 ? ` (+${banglaFallbackWarnings.length - 3} more)` : ''}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onSelectFlaggedObjects && (
              <button
                type="button"
                onClick={() => onSelectFlaggedObjects(banglaQaAudit.flagged.map((f) => f.id))}
                className="h-6 px-2 rounded border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-[10px] font-medium text-sky-200 whitespace-nowrap"
              >
                Select Flagged ({banglaQaAudit.flagged.length})
              </button>
            )}
            {onFixBanglaFontsToNoto && (
              <button
                type="button"
                onClick={() => {
                  const fixed = onFixBanglaFontsToNoto();
                  onOutlinePreviewFontChange('Noto Sans Bengali');
                  onNotify?.(
                    fixed > 0
                      ? `Updated ${fixed} Bengali text object${fixed === 1 ? '' : 's'} to Noto Sans Bengali.`
                      : 'All Bengali text objects already use a Bengali-capable font.'
                  );
                }}
                className="h-6 px-2 rounded border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/30 text-[10px] font-semibold text-amber-100 whitespace-nowrap"
              >
                Fix All to Noto Sans Bengali
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-0.5">
          {banglaQaAudit.flagged.slice(0, 4).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectFlaggedObjects?.([item.id])}
              className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/50 border border-amber-500/25 hover:border-amber-400/60 text-left text-[10px]"
            >
              <span className="truncate text-amber-100">
                {item.name}: &ldquo;{item.textPreview}&rdquo;
              </span>
              <span className="shrink-0 font-mono-tabular text-amber-300/90">
                {item.hasConjuncts ? 'Conjunct' : item.fontFamily}
              </span>
            </button>
          ))}
        </div>
      </div>
    )}
    {showOutlinePreview && (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1">
          {BANGLA_QA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onOutlinePreviewTextChange(preset.text)}
              className={`h-5 px-1.5 rounded border text-[10px] transition-colors ${
                outlinePreviewText === preset.text
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-white/10 bg-neutral-900 text-neutral-300 hover:bg-neutral-800'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_150px] gap-1.5">
          <textarea
            rows={outlinePreviewText.includes('\n') ? 2 : 1}
            aria-label="Bangla QA test phrase"
            value={outlinePreviewText}
            onChange={(e) => onOutlinePreviewTextChange(e.target.value)}
            placeholder="Type Bangla / English text to test…"
            className="rounded border border-white/10 bg-neutral-900 px-2 py-1 text-[11px] text-neutral-100 outline-none focus:border-sky-400 resize-y"
          />
          <select
            aria-label="Bangla QA font family"
            value={outlinePreviewFont}
            onChange={(e) => onOutlinePreviewFontChange(e.target.value)}
            className="h-7 rounded border border-white/10 bg-neutral-900 px-2 text-[11px] text-neutral-100 outline-none focus:border-sky-400"
          >
            {qaFontOptions.map((fontName) => (
              <option key={fontName} value={fontName}>
                {fontName}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Bangla QA font weight"
              value={outlinePreviewWeight}
              onChange={(e) => onOutlinePreviewWeightChange(Number(e.target.value) === 700 ? 700 : 400)}
              className="h-6 rounded border border-white/10 bg-neutral-900 px-1.5 text-[10.5px] text-neutral-100 outline-none focus:border-sky-400"
            >
              <option value={400}>Regular (400)</option>
              <option value={700}>Bold (700)</option>
            </select>
            <select
              aria-label="Bangla QA font size"
              value={outlinePreviewSize}
              onChange={(e) => onOutlinePreviewSizeChange(Number(e.target.value) || 24)}
              className="h-6 rounded border border-white/10 bg-neutral-900 px-1.5 text-[10.5px] text-neutral-100 outline-none focus:border-sky-400"
            >
              <option value={18}>18 px</option>
              <option value={24}>24 px</option>
              <option value={32}>32 px</option>
              <option value={44}>44 px</option>
            </select>
            <label className="inline-flex items-center gap-1 text-neutral-300 cursor-pointer ml-1">
              <input
                type="checkbox"
                checked={outlineCompareSideBySide}
                onChange={(e) => onOutlineCompareSideBySideChange(e.target.checked)}
                className="accent-sky-500"
              />
              <span>Side-by-side</span>
            </label>
            <button
              type="button"
              onClick={onToggleInvertPreview}
              aria-pressed={outlineInvertPreview && !outlineCheckerPreview}
              title="Toggle dark-on-light vs. white-on-dark knockout preview"
              className={`h-6 rounded border px-1.5 text-[10px] font-medium transition-colors ${
                outlineInvertPreview && !outlineCheckerPreview
                  ? 'border-sky-400 bg-slate-900 text-slate-100'
                  : 'border-white/10 bg-neutral-900 text-neutral-300 hover:bg-neutral-800'
              }`}
            >
              {outlineInvertPreview ? 'White on Dark' : 'Dark on Light'}
            </button>
            <button
              type="button"
              onClick={onToggleCheckerPreview}
              aria-pressed={outlineCheckerPreview}
              title="Preview glyph outlines on a transparency checkerboard"
              className={`h-6 rounded border px-1.5 text-[10px] font-medium transition-colors ${
                outlineCheckerPreview
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-white/10 bg-neutral-900 text-neutral-300 hover:bg-neutral-800'
              }`}
            >
              Checkerboard
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!outlinePreview || outlinePreview.paths.length === 0}
              onClick={onCopyQaSvg}
              className="inline-flex items-center gap-1 h-6 rounded border border-white/15 bg-neutral-900 px-2 text-[10.5px] font-medium text-neutral-200 hover:bg-neutral-800 disabled:opacity-40"
            >
              {qaSvgCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{qaSvgCopied ? 'Copied SVG' : 'Copy QA SVG'}</span>
            </button>
            <button
              type="button"
              disabled={!outlinePreview || outlinePreview.paths.length === 0}
              onClick={onDownloadQaSvg}
              className="inline-flex items-center gap-1 h-6 rounded border border-sky-500/40 bg-sky-500/15 px-2 text-[10.5px] font-medium text-sky-300 hover:bg-sky-500/25 disabled:opacity-40"
            >
              <Download className="w-3 h-3" />
              <span>Download QA SVG</span>
            </button>
          </div>
        </div>
        <div className={outlineCompareSideBySide ? 'grid grid-cols-1 sm:grid-cols-2 gap-2' : ''}>
          <div
            aria-label="Bangla outline vector preview"
            className={`rounded border border-white/10 p-2 overflow-x-auto space-y-1 ${
              outlineCheckerPreview
                ? 'bg-[length:12px_12px] bg-[linear-gradient(45deg,#cbd5e1_25%,transparent_25%),linear-gradient(-45deg,#cbd5e1_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#cbd5e1_75%),linear-gradient(-45deg,transparent_75%,#cbd5e1_75%)] bg-[position:0_0,0_6px,6px_-6px,-6px_0] bg-white'
                : outlineInvertPreview
                  ? 'bg-slate-950'
                  : 'bg-white'
            }`}
          >
            <div
              className={`text-[9px] font-mono uppercase tracking-wide ${
                outlineInvertPreview && !outlineCheckerPreview ? 'text-slate-400' : 'text-slate-700'
              }`}
            >
              HarfBuzz Outlines
            </div>
            {outlinePreview && outlinePreview.paths.length > 0 ? (
              <svg
                viewBox={outlinePreview.viewBox}
                className={outlinePreviewText.includes('\n') ? 'h-20 max-w-full' : 'h-12 max-w-full'}
                role="img"
                aria-label="Shaped Bangla glyph outlines preview"
              >
                {outlinePreview.paths.map((d, idx) => (
                  <path
                    key={idx}
                    d={d}
                    fill={outlineInvertPreview && !outlineCheckerPreview ? '#f8fafc' : '#0f172a'}
                  />
                ))}
              </svg>
            ) : (
              <span
                className={`text-[11px] ${
                  outlineInvertPreview && !outlineCheckerPreview ? 'text-slate-400' : 'text-slate-600'
                }`}
              >
                Shaping glyph outlines…
              </span>
            )}
          </div>
          {outlineCompareSideBySide && (
            <div
              aria-label="Live browser font comparison"
              className={`rounded border border-white/10 p-2 overflow-x-auto space-y-1 ${
                outlineCheckerPreview
                  ? 'bg-[length:12px_12px] bg-[linear-gradient(45deg,#cbd5e1_25%,transparent_25%),linear-gradient(-45deg,#cbd5e1_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#cbd5e1_75%),linear-gradient(-45deg,transparent_75%,#cbd5e1_75%)] bg-[position:0_0,0_6px,6px_-6px,-6px_0] bg-white'
                  : outlineInvertPreview
                    ? 'bg-slate-950'
                    : 'bg-white'
              }`}
            >
              <div
                className={`text-[9px] font-mono uppercase tracking-wide ${
                  outlineInvertPreview && !outlineCheckerPreview ? 'text-slate-400' : 'text-slate-700'
                }`}
              >
                Live Browser Text
              </div>
              <div
                style={{
                  fontFamily: `"${outlinePreviewFont}", "Noto Sans Bengali", sans-serif`,
                  fontWeight: outlinePreviewWeight,
                  fontSize: `${Math.min(outlinePreviewSize, 32)}px`,
                  lineHeight: 1.3,
                  color: outlineInvertPreview ? '#f8fafc' : '#0f172a',
                }}
                className="whitespace-pre min-h-[3rem] flex items-center"
              >
                {outlinePreviewText.trim() || 'বাংলা প্রিন্ট — Vector QA'}
              </div>
            </div>
          )}
        </div>
      </div>
    )}
  </div>
);
