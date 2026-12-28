import React, { useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { analyzeDocumentSoftProof } from '../engine/softProofEngine';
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

export type UnifiedExportFormat = 'svg' | 'png' | 'webp' | 'pdf' | 'vmpack';

export interface UnifiedExportDialogProps {
  open: boolean;
  doc: VectorDocument;
  activeArtboardId?: string;
  onClose: () => void;
  onSaveExportBytes: (fileName: string, bytes: Uint8Array, mimeType: string) => Promise<void> | void;
  onNotify?: (message: string) => void;
}

export const UnifiedExportDialog: React.FC<UnifiedExportDialogProps> = ({
  open,
  doc,
  activeArtboardId,
  onClose,
  onSaveExportBytes,
  onNotify,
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
  const [exporting, setExporting] = useState<boolean>(false);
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

  const gamutReport = useMemo(() => (open && format === 'pdf' ? analyzeDocumentSoftProof(doc, 'swop-v2') : null), [open, format, doc]);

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
      <div ref={dialogRef} className="w-full max-w-lg overflow-hidden rounded-xl border border-white/10 bg-neutral-900 text-neutral-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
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
                </>
              )}
            </div>
          )}

          {format === 'pdf' && (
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
