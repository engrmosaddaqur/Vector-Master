import React, { useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { analyzeDocumentSoftProof } from '../engine/softProofEngine';
import {
  analyzeExportPreflight,
  computePrintReadinessScore,
  formatPreflightReportJson,
} from '../engine/exportPreflightSummary';
import {
  DEFAULT_EXPORT_SETTINGS,
  type SavedExportPreset,
  deleteCustomExportPreset,
  exportCustomPresetsToJson,
  getModifiedExportSettingKeys,
  importCustomPresetsFromJson,
  loadCustomExportPresets,
  loadLastExportSettings,
  resetLastExportSettings,
  saveCustomExportPreset,
  saveLastExportSettings,
} from '../storage/exportPresetsStore';
import { ExportPresetsBar } from './ExportPresetsBar';
import { BanglaOutlineQaSection } from './BanglaOutlineQaSection';
import {
  CmykGamutIssuesDrawer,
  ExportPreflightIssuesDrawer,
  PrintPreflightSummaryBar,
} from './ExportPreflightDrawer';
import { AlertTriangle, Download, FileCode2, FileImage, FileText, X } from 'lucide-react';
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
  const initialExportSettings = useMemo(() => loadLastExportSettings(), []);
  const [format, setFormat] = useState<UnifiedExportFormat>(initialExportSettings.format);
  const [artboardId, setArtboardId] = useState<string>(
    activeArtboardId || doc.artboards[0]?.id || ''
  );
  const [pdfScope, setPdfScope] = useState<PdfScope>('allArtboards');
  const [scaleKey, setScaleKey] = useState<string>(initialExportSettings.scaleKey);
  const [quality, setQuality] = useState<number>(initialExportSettings.quality);
  const [includeBleed, setIncludeBleed] = useState<boolean>(initialExportSettings.includeBleed);
  const [clipToArtboard, setClipToArtboard] = useState<boolean>(initialExportSettings.clipToArtboard);
  const [cropMarks, setCropMarks] = useState<boolean>(initialExportSettings.cropMarks);
  const [transparentBg, setTransparentBg] = useState<boolean>(initialExportSettings.transparentBg);
  const [pdfDpi, setPdfDpi] = useState<number>(initialExportSettings.pdfDpi);
  const [useRasterFallback, setUseRasterFallback] = useState<boolean>(initialExportSettings.useRasterFallback);
  const [outlineBengaliWithHarfBuzz, setOutlineBengaliWithHarfBuzz] = useState<boolean>(
    initialExportSettings.outlineBengaliWithHarfBuzz
  );

  React.useEffect(() => {
    saveLastExportSettings({
      format,
      scaleKey,
      quality,
      includeBleed,
      clipToArtboard,
      cropMarks,
      transparentBg,
      pdfDpi,
      useRasterFallback,
      outlineBengaliWithHarfBuzz,
    });
  }, [
    format,
    scaleKey,
    quality,
    includeBleed,
    clipToArtboard,
    cropMarks,
    transparentBg,
    pdfDpi,
    useRasterFallback,
    outlineBengaliWithHarfBuzz,
  ]);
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
  const [preflightWarningsOnly, setPreflightWarningsOnly] = useState<boolean>(false);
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

  const readinessScore = useMemo(
    () =>
      preflightReport
        ? computePrintReadinessScore(preflightReport, gamutReport?.outOfGamutCount ?? 0)
        : null,
    [preflightReport, gamutReport]
  );

  const visiblePreflightIssues = useMemo(() => {
    if (!preflightReport) return [];
    return preflightWarningsOnly
      ? preflightReport.issues.filter((i) => i.severity === 'warn')
      : preflightReport.issues;
  }, [preflightReport, preflightWarningsOnly]);

  const modifiedSettingKeys = useMemo(
    () =>
      getModifiedExportSettingKeys({
        format,
        scaleKey,
        quality,
        includeBleed,
        clipToArtboard,
        cropMarks,
        transparentBg,
        pdfDpi,
        useRasterFallback,
        outlineBengaliWithHarfBuzz,
      }),
    [
      format,
      scaleKey,
      quality,
      includeBleed,
      clipToArtboard,
      cropMarks,
      transparentBg,
      pdfDpi,
      useRasterFallback,
      outlineBengaliWithHarfBuzz,
    ]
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

  const handleExportPresetsJson = () => {
    const json = exportCustomPresetsToJson(customPresets);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vector-master-export-presets.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify?.(`Exported ${customPresets.length} custom export preset${customPresets.length === 1 ? '' : 's'}.`);
  };

  const handleImportPresetsJson = (rawJson: string) => {
    const res = importCustomPresetsFromJson(rawJson);
    if (res.error) {
      setError(res.error);
      onNotify?.(`Preset import failed: ${res.error}`);
      return;
    }
    setError(null);
    setCustomPresets(res.presets);
    onNotify?.(`Imported ${res.importedCount} export preset${res.importedCount === 1 ? '' : 's'}.`);
  };

  const handleFixAllSafePreflight = () => {
    if (!preflightReport) return;
    const fixes: string[] = [];
    if (preflightReport.bleedCount > 0 && !includeBleed) {
      setIncludeBleed(true);
      fixes.push('enabled bleed');
    }
    if (preflightReport.missingFontCount > 0 && onFixMissingFonts) {
      const fontIds = Array.from(
        new Set(
          preflightReport.issues
            .filter((i) => i.kind === 'missing-font')
            .map((i) => i.objectId)
        )
      );
      const count = onFixMissingFonts(fontIds, 'Inter');
      if (count > 0) fixes.push(`replaced ${count} missing font${count === 1 ? '' : 's'}`);
    }
    onNotify?.(
      fixes.length > 0
        ? `Fixed safe preflight issues: ${fixes.join(' and ')}.`
        : 'No automatic safe preflight fixes remaining.'
    );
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

        <ExportPresetsBar
          customPresets={customPresets}
          activePresetId={activePresetId}
          presetNameInput={presetNameInput}
          onPresetNameChange={setPresetNameInput}
          onApplyPreset={applyExportPreset}
          onSavePreset={handleSaveExportPreset}
          onDeletePreset={handleDeleteExportPreset}
          onExportPresetsJson={handleExportPresetsJson}
          onImportPresetsJson={handleImportPresetsJson}
        />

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
                <BanglaOutlineQaSection
                  banglaQaAudit={banglaQaAudit}
                  banglaFallbackWarnings={banglaFallbackWarnings}
                  showOutlinePreview={showOutlinePreview}
                  onToggleOutlinePreview={() => setShowOutlinePreview((v) => !v)}
                  outlinePreviewText={outlinePreviewText}
                  onOutlinePreviewTextChange={setOutlinePreviewText}
                  outlinePreviewFont={outlinePreviewFont}
                  onOutlinePreviewFontChange={setOutlinePreviewFont}
                  qaFontOptions={qaFontOptions}
                  outlinePreviewWeight={outlinePreviewWeight}
                  onOutlinePreviewWeightChange={setOutlinePreviewWeight}
                  outlinePreviewSize={outlinePreviewSize}
                  onOutlinePreviewSizeChange={setOutlinePreviewSize}
                  outlineCompareSideBySide={outlineCompareSideBySide}
                  onOutlineCompareSideBySideChange={setOutlineCompareSideBySide}
                  outlineInvertPreview={outlineInvertPreview}
                  onToggleInvertPreview={() => {
                    setOutlineCheckerPreview(false);
                    setOutlineInvertPreview((v) => !v);
                  }}
                  outlineCheckerPreview={outlineCheckerPreview}
                  onToggleCheckerPreview={() => {
                    setOutlineCheckerPreview((prev) => {
                      const next = !prev;
                      if (next) setOutlineInvertPreview(false);
                      return next;
                    });
                  }}
                  outlinePreview={outlinePreview}
                  qaSvgCopied={qaSvgCopied}
                  onCopyQaSvg={handleCopyQaSvg}
                  onDownloadQaSvg={handleDownloadQaSvg}
                  onSelectFlaggedObjects={onSelectFlaggedObjects}
                  onFixBanglaFontsToNoto={onFixBanglaFontsToNoto}
                  onNotify={onNotify}
                />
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
          <CmykGamutIssuesDrawer
            gamutReport={gamutReport}
            onSelectFlaggedObjects={onSelectFlaggedObjects}
            onClampOutOfGamut={onClampOutOfGamut}
            onNotify={onNotify}
            onClose={() => setShowGamutIssues(false)}
          />
        )}

        {showPreflightIssues && format !== 'vmpack' && preflightReport && preflightReport.issues.length > 0 && (
          <ExportPreflightIssuesDrawer
            preflightReport={preflightReport}
            visiblePreflightIssues={visiblePreflightIssues}
            preflightWarningsOnly={preflightWarningsOnly}
            onToggleWarningsOnly={setPreflightWarningsOnly}
            includeBleed={includeBleed}
            onEnableBleed={() => setIncludeBleed(true)}
            onFixAllSafe={handleFixAllSafePreflight}
            onFixMissingFonts={onFixMissingFonts}
            onSelectFlaggedObjects={onSelectFlaggedObjects}
            preflightJsonCopied={preflightJsonCopied}
            onCopyPreflightJson={handleCopyPreflightJson}
            onDownloadPreflightJson={handleDownloadPreflightJson}
            onNotify={onNotify}
          />
        )}

        <PrintPreflightSummaryBar
          format={format}
          readinessScore={readinessScore}
          preflightReport={preflightReport}
          gamutReport={gamutReport}
          banglaQaAudit={banglaQaAudit}
          pdfDpi={pdfDpi}
          includeBleed={includeBleed}
          scaleKey={scaleKey}
          rasterPreviewDims={rasterPreviewDims}
          showPreflightIssues={showPreflightIssues}
          showGamutIssues={showGamutIssues}
          onTogglePreflightIssues={() => {
            setShowPreflightIssues((v) => !v);
            setShowGamutIssues(false);
          }}
          onToggleGamutIssues={() => {
            setShowGamutIssues((v) => !v);
            setShowPreflightIssues(false);
          }}
        />

        <div className="flex items-center justify-between gap-2 border-t border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={modifiedSettingKeys.length === 0 && activePresetId === null}
              onClick={() => {
                const d = resetLastExportSettings() ?? DEFAULT_EXPORT_SETTINGS;
                setFormat(d.format);
                setScaleKey(d.scaleKey);
                setQuality(d.quality);
                setIncludeBleed(d.includeBleed);
                setClipToArtboard(d.clipToArtboard);
                setCropMarks(d.cropMarks);
                setTransparentBg(d.transparentBg);
                setPdfDpi(d.pdfDpi);
                setUseRasterFallback(d.useRasterFallback);
                setOutlineBengaliWithHarfBuzz(d.outlineBengaliWithHarfBuzz);
                setActivePresetId(null);
                onNotify?.('Reset export settings to defaults.');
              }}
              className="rounded-md border border-white/10 px-2.5 py-1.5 text-[11px] text-neutral-300 hover:bg-white/10 hover:text-neutral-100 disabled:opacity-45 disabled:hover:bg-transparent"
            >
              Reset to Defaults
            </button>
            <span
              aria-label="Export settings status"
              className={`text-[10.5px] font-mono-tabular ${
                modifiedSettingKeys.length > 0 ? 'text-sky-300' : 'text-neutral-500'
              }`}
            >
              {modifiedSettingKeys.length > 0
                ? `${modifiedSettingKeys.length} modified`
                : 'Default settings'}
            </span>
          </div>
          <div className="flex items-center gap-2">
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
    </div>
  );
};
