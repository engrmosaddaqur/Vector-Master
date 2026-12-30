import React, { useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { analyzeDocumentSoftProof } from '../engine/softProofEngine';
import { analyzeExportPreflight, formatPreflightReportJson } from '../engine/exportPreflightSummary';
import {
  BUILTIN_EXPORT_PRESETS,
  type SavedExportPreset,
  deleteCustomExportPreset,
  loadCustomExportPresets,
  saveCustomExportPreset,
} from '../storage/exportPresetsStore';
import { AlertTriangle, Check, Copy, Download, FileCode2, FileImage, FileText, Trash2, X } from 'lucide-react';
import type { VectorDocument } from '../engine/types';
import { vectorDocToVmPackBundle } from '../engine/vmpackValidator';
import {
  extractEmbeddedAssetsFromVectorDoc,
  packVectorDocToVmPackZip,
} from '../engine/vmpackZipBridge';
import {
  RASTER_SCALE_PRESETS,
  computeClampedRasterDimensions,
} from '../export/rasterExporter';
import { runExportJob } from '../export/exportWorkerClient';
import type { PdfScope } from '../export/pdfExporter';
import {
  type OutlinePreviewResult,
  buildBanglaOutlinePreviewSvg,
  containsBengaliScript,
  formatOutlinePreviewAsStandaloneSvg,
} from '../export/pdfBanglaOutliner';
import { getRegisteredCustomFonts } from '../engine/fontOutlineEngine';

const BUNDLED_QA_FONTS = [
  'Noto Sans Bengali',
  'Noto Sans',
  'Plus Jakarta Sans',
  'DM Sans',
  'JetBrains Mono',
] as const;

const BANGLA_QA_PRESETS = [
  { id: 'mixed', label: 'Mixed BN+EN', text: 'বাংলা প্রিন্ট — Vector QA 2026' },
  { id: 'conjuncts', label: 'Conjuncts', text: 'বিজ্ঞান ও প্রযুক্তি, ক্ষত্রিয়, স্বাস্থ্য, প্রজ্ঞা' },
  { id: 'multiline', label: 'Multi-line', text: 'প্রথম লাইন: বাংলা গ্রাফিক্স\nSecond line: Print Ready' },
] as const;

export type UnifiedExportFormat = 'svg' | 'png' | 'webp' | 'pdf' | 'vmpack';

export interface UnifiedExportDialogProps {
  open: boolean;
  doc: VectorDocument;
  activeArtboardId?: string;
  onClose: () => void;
  onSaveExportBytes: (fileName: string, bytes: Uint8Array, mimeType: string) => Promise<void> | void;
  onNotify?: (message: string) => void;
  onFixBanglaFontsToNoto?: () => number;
  onFixMissingFonts?: (objectIds: string[], fallbackFont?: string) => number;
  onSelectFlaggedObjects?: (ids: string[]) => void;
  onClampOutOfGamut?: (profile: 'swop-v2') => number;
}

export const UnifiedExportDialog: React.FC<UnifiedExportDialogProps> = ({
  open,
  doc,
  activeArtboardId,
  onClose,
  onSaveExportBytes,
  onNotify,
  onFixBanglaFontsToNoto,
  onFixMissingFonts,
  onSelectFlaggedObjects,
  onClampOutOfGamut,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open, onClose);
  const [format, setFormat] = useState<UnifiedExportFormat>('pdf');
  const [artboardId, setArtboardId] = useState<string>(
    activeArtboardId || doc.artboards[0]?.id || ''
  );
  const [pdfScope, setPdfScope] = useState<PdfScope>('allArtboards');
  const [scaleKey, setScaleKey] = useState<string>('2x');
  const [quality, setQuality] = useState<number>(0.92);
  const [includeBleed, setIncludeBleed] = useState<boolean>(true);
  const [clipToArtboard, setClipToArtboard] = useState<boolean>(true);
  const [cropMarks, setCropMarks] = useState<boolean>(true);
  const [transparentBg, setTransparentBg] = useState<boolean>(true);
  const [pdfDpi, setPdfDpi] = useState<number>(300);
  const [useRasterFallback, setUseRasterFallback] = useState<boolean>(true);
  const [outlineBengaliWithHarfBuzz, setOutlineBengaliWithHarfBuzz] = useState<boolean>(true);
  const [showOutlinePreview, setShowOutlinePreview] = useState<boolean>(false);
  const [outlinePreviewText, setOutlinePreviewText] = useState<string>('বাংলা প্রিন্ট — Vector QA');
  const [outlinePreviewFont, setOutlinePreviewFont] = useState<string>('Noto Sans Bengali');
  const [outlinePreviewWeight, setOutlinePreviewWeight] = useState<400 | 700>(400);
  const [outlinePreviewSize, setOutlinePreviewSize] = useState<number>(24);
  const [outlineCompareSideBySide, setOutlineCompareSideBySide] = useState<boolean>(true);
  const [outlineInvertPreview, setOutlineInvertPreview] = useState<boolean>(false);
  const [outlineCheckerPreview, setOutlineCheckerPreview] = useState<boolean>(false);
  const [qaSvgCopied, setQaSvgCopied] = useState<boolean>(false);
  const [outlinePreview, setOutlinePreview] = useState<OutlinePreviewResult | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [showGamutIssues, setShowGamutIssues] = useState<boolean>(false);
  const [showPreflightIssues, setShowPreflightIssues] = useState<boolean>(false);
  const [preflightJsonCopied, setPreflightJsonCopied] = useState<boolean>(false);
  const [customPresets, setCustomPresets] = useState<SavedExportPreset[]>(() =>
    loadCustomExportPresets()
  );
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setArtboardId(activeArtboardId || doc.artboards[0]?.id || '');
      setWarnings([]);
      setError(null);
    }
  }, [open, activeArtboardId, doc.artboards]);

  const selectedArtboard = useMemo(
    () => doc.artboards.find((a) => a.id === artboardId) ?? doc.artboards[0],
    [doc.artboards, artboardId]
  );

  const scaleVal = RASTER_SCALE_PRESETS[scaleKey]?.scale ?? 2;

  const rasterPreviewDims = useMemo(() => {
    if (!selectedArtboard) return null;
    const bleedPad = includeBleed ? (doc.bleed ?? 0) * 2 : 0;
    return computeClampedRasterDimensions(
      selectedArtboard.width + bleedPad,
      selectedArtboard.height + bleedPad,
      scaleVal,
      36_000_000
    );
  }, [selectedArtboard, includeBleed, doc.bleed, scaleVal]);

  const gamutReport = useMemo(
    () => (open && format !== 'vmpack' ? analyzeDocumentSoftProof(doc, 'swop-v2') : null),
    [open, format, doc]
  );

  const preflightReport = useMemo(
    () =>
      open && format !== 'vmpack'
        ? analyzeExportPreflight(doc, {
            artboard: selectedArtboard,
            targetDpi: pdfDpi,
            includeBleed,
            knownFontFamilies: getRegisteredCustomFonts().map((f) => f.family),
          })
        : null,
    [open, format, doc, selectedArtboard, pdfDpi, includeBleed]
  );

  const sampleBanglaNode = useMemo(() => {
    const objs = Object.values(doc.objects);
    return (
      objs.find((o) => o.type === 'text' && o.text && containsBengaliScript(o.text)) ??
      objs.find((o) => o.type === 'text' && o.text?.trim()) ??
      null
    );
  }, [doc.objects]);

  const banglaQaAudit = useMemo(() => {
    const customSet = new Set(getRegisteredCustomFonts().map((f) => f.family.trim().toLowerCase()));
    const flagged: Array<{
      id: string;
      name: string;
      fontFamily: string;
      textPreview: string;
      hasConjuncts: boolean;
    }> = [];
    let total = 0;
    let ready = 0;
    for (const o of Object.values(doc.objects)) {
      if (o.type !== 'text' || !o.text || !containsBengaliScript(o.text)) continue;
      total += 1;
      const fam = (o.fontFamily || '').trim();
      const lower = fam.toLowerCase();
      const hasBengaliMetrics =
        !fam || /bengali|siliguri/i.test(fam) || customSet.has(lower);
      if (hasBengaliMetrics) {
        ready += 1;
      } else {
        flagged.push({
          id: o.id,
          name: o.name || o.id,
          fontFamily: fam,
          textPreview: o.text.replace(/\s+/g, ' ').trim().slice(0, 26),
          hasConjuncts: /\u09CD/.test(o.text),
        });
      }
    }
    return { total, ready, flagged };
  }, [doc.objects]);

  const banglaFallbackWarnings = useMemo(
    () => banglaQaAudit.flagged.map((item) => `${item.name} (${item.fontFamily})`),
    [banglaQaAudit]
  );

  const qaFontOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const f of BUNDLED_QA_FONTS) {
      seen.add(f.toLowerCase());
      list.push(f);
    }
    if (sampleBanglaNode?.fontFamily) {
      const k = sampleBanglaNode.fontFamily.trim().toLowerCase();
      if (k && !seen.has(k)) {
        seen.add(k);
        list.push(sampleBanglaNode.fontFamily.trim());
      }
    }
    for (const cf of getRegisteredCustomFonts()) {
      const k = cf.family.trim().toLowerCase();
      if (k && !seen.has(k)) {
        seen.add(k);
        list.push(cf.family.trim());
      }
    }
    return list;
  }, [sampleBanglaNode]);

  React.useEffect(() => {
    if (!open) return;
    if (sampleBanglaNode?.text?.trim()) {
      setOutlinePreviewText(sampleBanglaNode.text.trim());
    }
    if (sampleBanglaNode?.fontFamily?.trim()) {
      setOutlinePreviewFont(sampleBanglaNode.fontFamily.trim());
    }
  }, [open, sampleBanglaNode]);

  React.useEffect(() => {
    if (!open || format !== 'pdf' || !showOutlinePreview || !outlineBengaliWithHarfBuzz) {
      return;
    }
    let cancelled = false;
    const sampleText = outlinePreviewText.trim() || 'বাংলা প্রিন্ট — Vector QA';
    const sampleFont = outlinePreviewFont || 'Noto Sans Bengali';
    void buildBanglaOutlinePreviewSvg(sampleText, sampleFont, outlinePreviewSize, outlinePreviewWeight)
      .then((res) => {
        if (!cancelled) setOutlinePreview(res);
      })
      .catch(() => {
        if (!cancelled) setOutlinePreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, format, showOutlinePreview, outlineBengaliWithHarfBuzz, outlinePreviewText, outlinePreviewFont, outlinePreviewSize, outlinePreviewWeight]);

  const handleDownloadQaSvg = () => {
    if (!outlinePreview || outlinePreview.paths.length === 0) return;
    const svg = formatOutlinePreviewAsStandaloneSvg(
      outlinePreview,
      outlineInvertPreview ? '#f8fafc' : '#0f172a'
    );
    const bytes = new TextEncoder().encode(svg);
    const slug = (outlinePreviewFont || 'bangla').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    void onSaveExportBytes(`bangla-qa-${slug}-${outlinePreviewWeight}.svg`, bytes, 'image/svg+xml');
    onNotify?.('Downloaded Bangla QA vector outline SVG.');
  };

  const handleCopyQaSvg = () => {
    if (!outlinePreview || outlinePreview.paths.length === 0) return;
    const svg = formatOutlinePreviewAsStandaloneSvg(
      outlinePreview,
      outlineInvertPreview ? '#f8fafc' : '#0f172a'
    );
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(svg)
        .then(() => {
          setQaSvgCopied(true);
          window.setTimeout(() => setQaSvgCopied(false), 1800);
          onNotify?.('Copied Bangla QA SVG markup to clipboard.');
        })
        .catch(() => {
          onNotify?.('Clipboard permission denied — use Download QA SVG instead.');
        });
    } else {
      onNotify?.('Clipboard unavailable — use Download QA SVG instead.');
    }
  };

  const applyExportPreset = (preset: SavedExportPreset) => {
    setFormat(preset.format);
    setScaleKey(preset.scaleKey);
    setPdfDpi(preset.pdfDpi);
    setIncludeBleed(preset.includeBleed);
    setClipToArtboard(preset.clipToArtboard);
    setCropMarks(preset.cropMarks);
    setTransparentBg(preset.transparentBg);
    setOutlineBengaliWithHarfBuzz(preset.outlineBengaliWithHarfBuzz);
    setActivePresetId(preset.id);
    setError(null);
    setWarnings([]);
    onNotify?.(`Applied export preset "${preset.name}".`);
  };

  const handleSaveExportPreset = () => {
    const trimmed = presetNameInput.trim();
    if (!trimmed) return;
    const next = saveCustomExportPreset({
      name: trimmed,
      format,
      scaleKey,
      pdfDpi,
      includeBleed,
      clipToArtboard,
      cropMarks,
      transparentBg,
      outlineBengaliWithHarfBuzz,
    });
    setCustomPresets(next);
    setPresetNameInput('');
    const saved = next.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
    setActivePresetId(saved?.id ?? null);
    onNotify?.(`Saved export preset "${trimmed}".`);
  };

  const handleDeleteExportPreset = (preset: SavedExportPreset) => {
    const next = deleteCustomExportPreset(preset.id);
    setCustomPresets(next);
    if (activePresetId === preset.id) setActivePresetId(null);
    onNotify?.(`Deleted export preset "${preset.name}".`);
  };

  const buildPreflightReportJsonString = () => {
    if (!preflightReport) return '';
    return formatPreflightReportJson(doc.name || 'Untitled', preflightReport, {
      artboardName: selectedArtboard?.name,
      artboardWidth: selectedArtboard?.width,
      artboardHeight: selectedArtboard?.height,
      format,
      targetDpi: pdfDpi,
      includeBleed,
      gamutOutOfGamutCount: gamutReport?.outOfGamutCount ?? 0,
    });
  };

  const handleCopyPreflightJson = () => {
    const json = buildPreflightReportJsonString();
    if (!json) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(json)
        .then(() => {
          setPreflightJsonCopied(true);
          window.setTimeout(() => setPreflightJsonCopied(false), 1800);
          onNotify?.('Copied preflight handoff JSON report to clipboard.');
        })
        .catch(() => {
          onNotify?.('Clipboard permission denied — use Download Preflight JSON instead.');
        });
    } else {
      onNotify?.('Clipboard unavailable — use Download Preflight JSON instead.');
    }
  };

  const handleDownloadPreflightJson = () => {
    const json = buildPreflightReportJsonString();
    if (!json) return;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeBaseName}-preflight.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify?.(`Downloaded ${safeBaseName}-preflight.json`);
  };

  if (!open) return null;

  const safeBaseName =
    (doc.name || 'vector-master-design')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'vector-master-design';

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    setWarnings([]);

    try {
      if (format === 'vmpack') {
        const packed = packVectorDocToVmPackZip(doc);
        await onSaveExportBytes(`${safeBaseName}.vmpack`, packed.zipBytes, 'application/zip');
        onNotify?.(`Exported ${safeBaseName}.vmpack (${packed.manifest.assets.length} embedded assets)`);
        onClose();
        return;
      }

      const bundle = vectorDocToVmPackBundle(doc);
      const assets = extractEmbeddedAssetsFromVectorDoc(doc);

      if (format === 'svg') {
        const res = await runExportJob({
          kind: 'svg',
          doc: bundle.document,
          swatches: bundle.swatches,
          manifest: bundle.manifest,
          assets,
          artboardId: selectedArtboard?.id,
          includeBleed,
          clipToArtboard,
        });
        if (!res.ok || res.kind !== 'svg') {
          throw new Error(res.ok ? 'Unexpected export response' : res.error);
        }
        setWarnings(res.warnings);
        const bytes = new TextEncoder().encode(res.svg);
        await onSaveExportBytes(`${safeBaseName}.svg`, bytes, 'image/svg+xml');
        onNotify?.(`Exported ${safeBaseName}.svg`);
        if (res.warnings.length === 0) onClose();
        return;
      }

      if (format === 'png' || format === 'webp') {
        const res = await runExportJob({
          kind: 'raster',
          doc: bundle.document,
          swatches: bundle.swatches,
          assets,
          artboardId: selectedArtboard?.id,
          format,
          scale: scaleVal,
          quality,
          includeBleed,
          clipToArtboard,
          transparentBg,
          backgroundHex: '#FFFFFF',
          maxPixels: 36_000_000,
        });
        if (!res.ok || res.kind !== 'raster') {
          throw new Error(res.ok ? 'Unexpected export response' : res.error);
        }
        setWarnings(res.warnings);
        const mime = format === 'webp' ? 'image/webp' : 'image/png';
        await onSaveExportBytes(`${safeBaseName}-${scaleKey}.${format}`, res.bytes, mime);
        onNotify?.(`Exported ${safeBaseName}-${scaleKey}.${format} (${res.width}×${res.height}px)`);
        if (res.warnings.length === 0) onClose();
        return;
      }

      const res = await runExportJob({
        kind: 'pdf',
        doc: bundle.document,
        swatches: bundle.swatches,
        assets,
        options: {
          scope: pdfScope,
          activeArtboardId: selectedArtboard?.id,
          artboardIds: selectedArtboard ? [selectedArtboard.id] : [],
          dpi: pdfDpi,
          includeBleed,
          cropMarks,
          colorSpaceHint: doc.colorMode === 'CMYK' ? 'CMYK' : 'sRGB',
        },
        useRasterFallback,
        outlineBengaliWithHarfBuzz,
      });
      if (!res.ok || res.kind !== 'pdf') {
        throw new Error(res.ok ? 'Unexpected export response' : res.error);
      }
      await onSaveExportBytes(`${safeBaseName}.pdf`, res.bytes, 'application/pdf');
      onNotify?.(`Exported print-ready ${safeBaseName}.pdf`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const tabs: Array<{ id: UnifiedExportFormat; label: string; icon: React.ReactNode }> = [
    { id: 'pdf', label: 'PDF', icon: <FileText className="h-3.5 w-3.5" /> },
    { id: 'svg', label: 'SVG', icon: <FileCode2 className="h-3.5 w-3.5" /> },
    { id: 'png', label: 'PNG', icon: <FileImage className="h-3.5 w-3.5" /> },
    { id: 'webp', label: 'WebP', icon: <FileImage className="h-3.5 w-3.5" /> },
    {
      id: 'vmpack',
      label: '.vmpack',
      icon: <img src="./icons/icon-64.png" alt="" className="h-3.5 w-3.5 object-contain" draggable={false} />,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Unified Export Pipeline"
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <div ref={dialogRef} className="vm-cad-dialog w-full max-w-lg overflow-hidden rounded-xl border border-white/10 bg-neutral-900 text-neutral-100 shadow-2xl">
        <div className="vm-cad-dialog-header flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <img src="./icons/icon-64.png" alt="" className="h-5 w-5 object-contain shrink-0" draggable={false} />
            <h2 className="text-sm font-semibold">Export Pipeline</h2>
            {gamutReport && gamutReport.issues.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-medium text-amber-300">
                {gamutReport.outOfGamutCount} out-of-gamut
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-neutral-400 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-white/10 bg-neutral-950/50 px-3 py-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setFormat(t.id);
                setError(null);
                setWarnings([]);
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                format === t.id
                  ? 'bg-sky-500 text-white'
                  : 'text-neutral-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <div
          aria-label="Export Presets"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-neutral-950/30 px-3 py-2 text-[10.5px]"
        >
          <div className="flex flex-wrap items-center gap-1 min-w-0">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400 mr-1">
              Presets
            </span>
            {[...BUILTIN_EXPORT_PRESETS, ...customPresets].map((preset) => (
              <div
                key={preset.id}
                className={`inline-flex items-center rounded border text-[10px] transition-colors ${
                  activePresetId === preset.id
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-white/10 bg-neutral-900 text-neutral-300 hover:bg-neutral-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => applyExportPreset(preset)}
                  className="px-1.5 py-0.5 font-medium"
                  title={`Apply ${preset.name} (${preset.format.toUpperCase()})`}
                >
                  {preset.name}
                </button>
                {!preset.builtin && (
                  <button
                    type="button"
                    aria-label={`Delete preset ${preset.name}`}
                    onClick={() => handleDeleteExportPreset(preset)}
                    className="pr-1 pl-0.5 py-0.5 text-neutral-400 hover:text-rose-300"
                    title={`Delete ${preset.name}`}
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <input
              type="text"
              aria-label="Export preset name"
              value={presetNameInput}
              onChange={(e) => setPresetNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveExportPreset();
                }
              }}
              placeholder="Preset name…"
              className="h-6 w-28 rounded border border-white/10 bg-neutral-900 px-1.5 text-[10px] text-neutral-100 outline-none focus:border-sky-400"
            />
            <button
              type="button"
              disabled={!presetNameInput.trim()}
              onClick={handleSaveExportPreset}
              className="h-6 rounded border border-sky-500/40 bg-sky-500/15 px-2 text-[10px] font-medium text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
            >
              Save Preset
            </button>
          </div>
        </div>

        <div className="space-y-3 p-4 text-xs">
          {format !== 'vmpack' && (
            <div className="flex items-center justify-between gap-3">
              <label className="text-neutral-300">
                {format === 'pdf' ? 'Page Scope' : 'Artboard'}
              </label>
              {format === 'pdf' ? (
                <select
                  value={pdfScope}
                  onChange={(e) => setPdfScope(e.target.value as PdfScope)}
                  className="rounded border border-white/10 bg-neutral-800 px-2 py-1 text-xs text-neutral-100"
                >
                  <option value="allArtboards">All Artboards ({doc.artboards.length})</option>
                  <option value="activeArtboard">Active Artboard Only</option>
                </select>
              ) : (
                <select
                  value={artboardId}
                  onChange={(e) => setArtboardId(e.target.value)}
                  className="rounded border border-white/10 bg-neutral-800 px-2 py-1 text-xs text-neutral-100"
                >
                  {doc.artboards.map((ab) => (
                    <option key={ab.id} value={ab.id}>
                      {ab.name} ({Math.round(ab.width)}×{Math.round(ab.height)})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {(format === 'png' || format === 'webp') && (
            <>
              <div className="flex items-center justify-between gap-3">
                <label className="text-neutral-300">Scale Preset</label>
                <div className="flex gap-1">
                  {Object.keys(RASTER_SCALE_PRESETS).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setScaleKey(k)}
                      className={`rounded px-2 py-1 text-xs font-medium ${
                        scaleKey === k
                          ? 'bg-sky-500 text-white'
                          : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </div>
              {format === 'webp' && (
                <div className="flex items-center justify-between gap-3">
                  <label className="text-neutral-300">Quality ({Math.round(quality * 100)}%)</label>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.02}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="w-40"
                  />
                </div>
              )}
              <label className="flex items-center gap-2 text-neutral-200">
                <input
                  type="checkbox"
                  checked={transparentBg}
                  onChange={(e) => setTransparentBg(e.target.checked)}
                />
                Transparent Background
              </label>
              {rasterPreviewDims && (
                <div
                  className={`rounded-md border px-2.5 py-1.5 text-[11px] ${
                    rasterPreviewDims.clamped
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                      : 'border-white/10 bg-neutral-800/60 text-neutral-300'
                  }`}
                >
                  Output: {rasterPreviewDims.width} × {rasterPreviewDims.height} px
                  {rasterPreviewDims.warning ? ` — ${rasterPreviewDims.warning}` : ''}
                </div>
              )}
            </>
          )}

          {format !== 'vmpack' && (
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2 text-neutral-200">
                <input
                  type="checkbox"
                  checked={includeBleed}
                  onChange={(e) => setIncludeBleed(e.target.checked)}
                />
                Include Bleed
              </label>
              {format !== 'pdf' && (
                <label className="flex items-center gap-2 text-neutral-200">
                  <input
                    type="checkbox"
                    checked={clipToArtboard}
                    onChange={(e) => setClipToArtboard(e.target.checked)}
                  />
                  Clip to Artboard
                </label>
              )}
              {format === 'pdf' && (
                <>
                  <label className="flex items-center gap-2 text-neutral-200">
                    <input
                      type="checkbox"
                      checked={cropMarks}
                      onChange={(e) => setCropMarks(e.target.checked)}
                    />
                    Crop Marks
                  </label>
                  <label className="flex items-center gap-2 text-neutral-200">
                    <input
                      type="checkbox"
                      checked={useRasterFallback}
                      onChange={(e) => setUseRasterFallback(e.target.checked)}
                    />
                    Rasterize FX Fallback
                  </label>
                  <label className="flex items-center gap-2 text-neutral-200" title="Converts Bengali conjuncts (juktakkhor) to HarfBuzz vector outlines for identical rendering in every PDF viewer">
                    <input
                      type="checkbox"
                      checked={outlineBengaliWithHarfBuzz}
                      onChange={(e) => setOutlineBengaliWithHarfBuzz(e.target.checked)}
                    />
                    Outline Bangla text for print
                  </label>
                </>
              )}
            </div>
          )}

          {format === 'pdf' && (
            <>
              <div className="flex items-center justify-between gap-3">
                <label className="text-neutral-300">Raster Effects DPI</label>
                <select
                  value={pdfDpi}
                  onChange={(e) => setPdfDpi(Number(e.target.value))}
                  className="rounded border border-white/10 bg-neutral-800 px-2 py-1 text-xs text-neutral-100"
                >
                  <option value={72}>72 DPI (Screen)</option>
                  <option value={150}>150 DPI (Medium)</option>
                  <option value={300}>300 DPI (Print)</option>
                </select>
              </div>
              {outlineBengaliWithHarfBuzz && (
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
                      onClick={() => setShowOutlinePreview((v) => !v)}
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
                                setOutlinePreviewFont('Noto Sans Bengali');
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
                            onClick={() => setOutlinePreviewText(preset.text)}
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
                          onChange={(e) => setOutlinePreviewText(e.target.value)}
                          placeholder="Type Bangla / English text to test…"
                          className="rounded border border-white/10 bg-neutral-900 px-2 py-1 text-[11px] text-neutral-100 outline-none focus:border-sky-400 resize-y"
                        />
                        <select
                          aria-label="Bangla QA font family"
                          value={outlinePreviewFont}
                          onChange={(e) => setOutlinePreviewFont(e.target.value)}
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
                            onChange={(e) => setOutlinePreviewWeight(Number(e.target.value) === 700 ? 700 : 400)}
                            className="h-6 rounded border border-white/10 bg-neutral-900 px-1.5 text-[10.5px] text-neutral-100 outline-none focus:border-sky-400"
                          >
                            <option value={400}>Regular (400)</option>
                            <option value={700}>Bold (700)</option>
                          </select>
                          <select
                            aria-label="Bangla QA font size"
                            value={outlinePreviewSize}
                            onChange={(e) => setOutlinePreviewSize(Number(e.target.value) || 24)}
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
                              onChange={(e) => setOutlineCompareSideBySide(e.target.checked)}
                              className="accent-sky-500"
                            />
                            <span>Side-by-side</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setOutlineCheckerPreview(false);
                              setOutlineInvertPreview((v) => !v);
                            }}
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
                            onClick={() => {
                              setOutlineCheckerPreview((prev) => {
                                const next = !prev;
                                if (next) setOutlineInvertPreview(false);
                                return next;
                              });
                            }}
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
                            onClick={handleCopyQaSvg}
                            className="inline-flex items-center gap-1 h-6 rounded border border-white/15 bg-neutral-900 px-2 text-[10.5px] font-medium text-neutral-200 hover:bg-neutral-800 disabled:opacity-40"
                          >
                            {qaSvgCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{qaSvgCopied ? 'Copied SVG' : 'Copy QA SVG'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={!outlinePreview || outlinePreview.paths.length === 0}
                            onClick={handleDownloadQaSvg}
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
              )}
            </>
          )}

          {format === 'vmpack' && (
            <div className="rounded-lg border border-white/10 bg-neutral-800/60 p-3 text-[11px] text-neutral-300">
              Bundles manifest, document, swatches, and deduplicated embedded raster assets into a portable ZIP archive (<span className="font-mono text-white">.vmpack</span>).
            </div>
          )}

          {warnings.length > 0 && (
            <div className="space-y-1 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" />
                Export Warnings
              </div>
              {warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-[11px] text-red-200">
              {error}
            </div>
          )}
        </div>

        {showGamutIssues && format !== 'vmpack' && gamutReport && gamutReport.issues.length > 0 && (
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
                      setShowGamutIssues(false);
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
        )}

        {showPreflightIssues && format !== 'vmpack' && preflightReport && preflightReport.issues.length > 0 && (
          <div
            aria-label="Export Preflight Issues"
            className="border-t border-sky-500/30 bg-sky-500/10 px-4 py-2.5 space-y-2 text-[10.5px]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-sky-200">
                Preflight Checklist ({preflightReport.issues.length})
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {preflightReport.bleedCount > 0 && !includeBleed && (
                  <button
                    type="button"
                    onClick={() => {
                      setIncludeBleed(true);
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
                      const uniqueIds = Array.from(new Set(preflightReport.issues.map((i) => i.objectId)));
                      onSelectFlaggedObjects(uniqueIds);
                    }}
                    className="h-6 px-2 rounded border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-[10px] font-medium text-sky-200"
                  >
                    Select All Flagged
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyPreflightJson}
                  className="inline-flex items-center gap-1 h-6 px-2 rounded border border-white/15 bg-neutral-900 hover:bg-neutral-800 text-[10px] font-medium text-neutral-200"
                >
                  {preflightJsonCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{preflightJsonCopied ? 'Copied JSON' : 'Copy Preflight JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPreflightJson}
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
              {preflightReport.transparencyCount > 0 && (
                <span className="rounded border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 text-sky-200">
                  {preflightReport.transparencyCount} transparency
                </span>
              )}
              {preflightReport.overprintCount > 0 && (
                <span className="rounded border border-violet-400/35 bg-violet-500/15 px-1.5 py-0.5 text-violet-200">
                  {preflightReport.overprintCount} overprint
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-28 overflow-y-auto">
              {preflightReport.issues.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectFlaggedObjects?.([item.objectId])}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/55 border border-sky-500/25 hover:border-sky-400/60 text-left text-[10px]"
                >
                  <span className="truncate text-sky-100">{item.objectName}</span>
                  <span
                    className={`shrink-0 ${
                      item.severity === 'warn' ? 'text-amber-300' : 'text-sky-300'
                    }`}
                  >
                    {item.detail}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div
          aria-label="Print Preflight Summary"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-neutral-950/60 px-4 py-2 text-[10.5px]"
        >
          <span className="font-semibold uppercase tracking-wide text-neutral-400">
            Print Preflight
          </span>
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
                  onClick={() => {
                    setShowPreflightIssues((v) => !v);
                    setShowGamutIssues(false);
                  }}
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
                  onClick={() => {
                    setShowGamutIssues((v) => !v);
                    setShowPreflightIssues(false);
                  }}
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

        <div className="flex items-center justify-end gap-2 border-t border-white/10 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-neutral-300 hover:bg-white/10 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="flex items-center gap-1.5 rounded-md bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-400 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting...' : `Export ${format.toUpperCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
};
