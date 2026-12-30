import React, { useEffect, useMemo, useState } from 'react';
import { Check, Code, Copy, Download, Layers, Printer, Trash2 } from 'lucide-react';
import { analyzeDocumentInkSeparations, ICC_PROFILES, normalizeHex } from '../engine/colorEngine';
import { nextId } from '../engine/pathEngine';
import type { AssetExportItem, IccProfileId, VectorDocument } from '../engine/types';
import { generateDeveloperHandoffCode } from '../engine/universalStudioEngine';
import {
  BatchExportFormat,
  BatchExportProgress,
  ExportOptions,
  PrintMarksOptions,
  batchExportAllArtboards,
  buildBatchExportPlan,
  dispatchExportFile,
  exportDocument,
  isAndroidNativeBridgeAvailable,
  runPrintPreflight,
} from '../export/exportEngine';
import { EXPORT_PRESETS } from '../presets/presetsData';

export interface ExportPanelProps {
  doc: VectorDocument;
  selectedIds: string[];
  onCommitDoc?: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onStatus?: (msg: string) => void;
  onOpenPrint?: () => void;
  [extra: string]: unknown;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({
  doc,
  selectedIds,
  onCommitDoc,
  onStatus,
  onOpenPrint,
}) => {
  const toSlug = (name: string) => name.toLowerCase().replace(/\s+/g, '-') || 'vector-master-design';
  const [opts, setOpts] = useState<ExportOptions>({
    format: 'svg',
    scope: 'artboard',
    scale: 2,
    transparentBg: false,
    backgroundColor: '#FFFFFF',
    quality: 0.92,
    filename: toSlug(doc.name),
    printMarks: {
      cropMarks: false,
      bleedBox: false,
      registrationMarks: false,
      colorBars: false,
      outlineTextForPrint: false,
    },
  });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccessMsg, setExportSuccessMsg] = useState<string | null>(null);
  const [batchFormats, setBatchFormats] = useState<BatchExportFormat[]>(['svg', 'png', 'pdf', 'vmp']);
  const [bundleZip, setBundleZip] = useState(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchExportProgress | null>(null);
  const [batchResultMsg, setBatchResultMsg] = useState<string | null>(null);
  const [handoffMode, setHandoffMode] = useState<'react-tsx' | 'css-tokens' | 'svg'>('react-tsx');
  const [copiedCode, setCopiedCode] = useState(false);
  const [exportingQueue, setExportingQueue] = useState(false);

  const isAndroidRuntime = useMemo(() => {
    if (isAndroidNativeBridgeAvailable()) return true;
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return Boolean(cap?.isNativePlatform?.());
  }, []);

  const handoffCode = useMemo(
    () => generateDeveloperHandoffCode(doc, selectedIds, handoffMode),
    [doc, selectedIds, handoffMode]
  );

  useEffect(() => {
    const nextName = toSlug(doc.name);
    setOpts((prev) => (prev.filename === nextName ? prev : { ...prev, filename: nextName }));
  }, [doc.id, doc.name]);

  const updatePrintMark = (key: keyof PrintMarksOptions, val: boolean) => {
    setOpts((o) => ({
      ...o,
      printMarks: { ...(o.printMarks ?? {}), [key]: val },
    }));
  };

  const preflightIssues = useMemo(
    () => runPrintPreflight(doc, selectedIds, opts.scope === 'selection'),
    [doc, selectedIds, opts.scope]
  );

  const batchPlan = useMemo(
    () => buildBatchExportPlan(doc, opts.filename, batchFormats),
    [doc, opts.filename, batchFormats]
  );

  const allBatchFormats: BatchExportFormat[] = ['svg', 'png', 'jpg', 'webp', 'pdf', 'eps', 'ai', 'dxf', 'vmp'];

  const toggleBatchFormat = (fmt: BatchExportFormat) => {
    setBatchFormats((prev) => (prev.includes(fmt) ? prev.filter((f) => f !== fmt) : [...prev, fmt]));
  };

  const runExport = async () => {
    setExporting(true);
    setExportError(null);
    setExportSuccessMsg(null);
    try {
      const res = await exportDocument(doc, selectedIds, opts);
      if (res.canceled) {
        onStatus?.('Export cancelled');
        return;
      }
      const msg =
        res.method === 'android'
          ? `Saved to Android ${res.location || `Downloads/VECTOR MASTER/${opts.filename || doc.name}.${opts.format}`}`
          : res.method === 'electron' && res.location
            ? `Saved ${res.location}`
            : `Exported ${opts.filename || doc.name}.${opts.format}`;
      setExportSuccessMsg(msg);
      onStatus?.(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed.';
      setExportError(msg);
      onStatus?.(msg);
    } finally {
      setExporting(false);
    }
  };

  const runBatchExport = async () => {
    if (batchFormats.length === 0) {
      setExportError('Select at least one format for batch export.');
      return;
    }
    setBatchRunning(true);
    setExportError(null);
    setExportSuccessMsg(null);
    setBatchResultMsg(null);
    setBatchProgress({ completed: 0, total: batchPlan.length, currentFile: batchPlan[0]?.filename ?? '' });
    try {
      const result = await batchExportAllArtboards(
        doc,
        selectedIds,
        {
          formats: batchFormats,
          scale: opts.scale,
          transparentBg: opts.transparentBg,
          backgroundColor: opts.backgroundColor,
          quality: opts.quality,
          filename: opts.filename,
          printMarks: opts.printMarks,
          bundleZip,
          shareAfterSave: opts.shareAfterSave,
        },
        (prog) => setBatchProgress(prog)
      );
      if (result.count === 0) {
        onStatus?.('Batch export cancelled');
        return;
      }
      const msg = result.zipFilename
        ? `Bundled ${result.count} file(s) into ${result.location || result.zipFilename}`
        : result.location && isAndroidRuntime
          ? `Saved ${result.count} file(s) to Android Downloads/VECTOR MASTER`
          : `Batch exported ${result.count} file(s) across ${batchFormats.map((f) => f.toUpperCase()).join(', ')}`;
      setBatchResultMsg(msg);
      onStatus?.(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Batch export failed.';
      setExportError(msg);
      onStatus?.(msg);
    } finally {
      setBatchRunning(false);
    }
  };

  const saveHandoffCodeFile = async () => {
    const ext = handoffMode === 'react-tsx' ? 'tsx' : handoffMode === 'css-tokens' ? 'css' : 'svg';
    const mime =
      handoffMode === 'svg'
        ? 'image/svg+xml;charset=utf-8'
        : handoffMode === 'css-tokens'
          ? 'text/css;charset=utf-8'
          : 'text/plain;charset=utf-8';
    const fname = `${opts.filename || toSlug(doc.name)}.${ext}`;
    const res = await dispatchExportFile(new Blob([handoffCode], { type: mime }), fname, {
      shareAfterSave: opts.shareAfterSave,
      mimeType: mime,
    });
    if (!res.canceled) {
      const msg = `Saved ${res.location || fname}`;
      setExportSuccessMsg(msg);
      onStatus?.(msg);
    }
  };

  return (
    <div className="p-3 space-y-3 text-xs">
      {exportError && (
        <div className="p-2 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px]">
          {exportError}
        </div>
      )}

      <div className="space-y-1">
        <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Quick Export Presets</span>
        <div className="flex flex-wrap gap-1">
          {EXPORT_PRESETS.map((ep) => (
            <button
              key={ep.id}
              type="button"
              onClick={() =>
                setOpts((o) => ({
                  ...o,
                  format: ep.format,
                  scope: ep.scope,
                  scale: ep.scale,
                  transparentBg: ep.transparentBg,
                }))
              }
              className={`px-2 py-0.5 rounded border text-[10px] whitespace-nowrap ${
                opts.format === ep.format && opts.scale === ep.scale && opts.transparentBg === ep.transparentBg
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                  : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
              }`}
            >
              {ep.name}
            </button>
          ))}
        </div>
      </div>
      <label className="block space-y-1">
        <span className="text-[11px] text-[var(--vm-text-muted)]">File Name</span>
        <input
          type="text"
          value={opts.filename}
          onChange={(e) => setOpts((o) => ({ ...o, filename: e.target.value }))}
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Format</span>
          <select
            value={opts.format}
            onChange={(e) => setOpts((o) => ({ ...o, format: e.target.value as ExportOptions['format'] }))}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] uppercase"
          >
            <option value="svg">SVG (Vector)</option>
            <option value="pdf">PDF (Print)</option>
            <option value="eps">EPS (PostScript)</option>
            <option value="ai">AI (Illustrator EPS)</option>
            <option value="png">PNG</option>
            <option value="jpg">JPG</option>
            <option value="webp">WebP</option>
            <option value="dxf">DXF (CAD)</option>
            <option value="vmp">VMP (Native)</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Scope</span>
          <select
            value={opts.scope}
            onChange={(e) => setOpts((o) => ({ ...o, scope: e.target.value as ExportOptions['scope'] }))}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="artboard">Active Artboard</option>
            <option value="all-artboards">All Artboards</option>
            <option value="selection" disabled={selectedIds.length === 0}>Selected Objects</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Scale</span>
          <select
            value={opts.scale}
            onChange={(e) => setOpts((o) => ({ ...o, scale: Number(e.target.value) }))}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          >
            <option value={1}>1x</option>
            <option value={2}>2x</option>
            <option value={3}>3x</option>
            <option value={4}>4x</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pt-5">
          <input
            type="checkbox"
            checked={opts.transparentBg}
            onChange={(e) => setOpts((o) => ({ ...o, transparentBg: e.target.checked }))}
          />
          <span>Transparent BG</span>
        </label>
      </div>

      {(opts.format === 'jpg' || opts.format === 'webp' || batchFormats.includes('jpg') || batchFormats.includes('webp')) && (
        <label className="block space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--vm-text-muted)]">
            <span>JPG / WebP Quality</span>
            <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{Math.round(opts.quality * 100)}%</span>
          </div>
          <input
            type="range"
            min={10}
            max={100}
            step={2}
            value={Math.round(opts.quality * 100)}
            onChange={(e) => setOpts((o) => ({ ...o, quality: Number(e.target.value) / 100 }))}
            className="w-full accent-sky-500"
          />
        </label>
      )}

      {isAndroidRuntime && (
        <label className="flex items-center gap-2 p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-secondary)]">
          <input
            type="checkbox"
            checked={Boolean(opts.shareAfterSave)}
            onChange={(e) => setOpts((o) => ({ ...o, shareAfterSave: e.target.checked }))}
          />
          <span>Open Android Share Sheet after saving to Downloads</span>
        </label>
      )}

      {(opts.format === 'pdf' || opts.format === 'svg') && (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1.5">
          <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Print Production Marks</div>
          <div className="grid grid-cols-2 gap-1 text-[11px]">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(opts.printMarks?.cropMarks)}
                onChange={(e) => updatePrintMark('cropMarks', e.target.checked)}
              />
              <span>Crop Marks</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(opts.printMarks?.bleedBox)}
                onChange={(e) => updatePrintMark('bleedBox', e.target.checked)}
              />
              <span>Bleed Box</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(opts.printMarks?.registrationMarks)}
                onChange={(e) => updatePrintMark('registrationMarks', e.target.checked)}
              />
              <span>Reg Targets</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(opts.printMarks?.colorBars)}
                onChange={(e) => updatePrintMark('colorBars', e.target.checked)}
              />
              <span>CMYK Bars</span>
            </label>
          </div>
          <label className="flex items-center gap-1.5 pt-1 border-t border-[var(--vm-border-subtle)] text-[11px]">
            <input
              type="checkbox"
              checked={Boolean(opts.printMarks?.outlineTextForPrint)}
              onChange={(e) => updatePrintMark('outlineTextForPrint', e.target.checked)}
            />
            <span>Outline Text for Print (Press-Safe)</span>
          </label>
        </div>
      )}

      {/* ICC Color Profile & Ink Separations */}
      {(() => {
        const activeIcc = (doc.iccProfile ?? 'swop-v2') as IccProfileId;
        const spotLookup = new Map(doc.swatches.filter((s) => s.isSpot).map((s) => [normalizeHex(s.color), s.name]));
        const inkList: Array<{ hex: string; isSpot?: boolean; spotName?: string }> = [];
        for (const o of Object.values(doc.objects)) {
          if (o.fill.type === 'solid' && o.fill.color) {
            const hex = normalizeHex(o.fill.color);
            const sn = spotLookup.get(hex);
            inkList.push({ hex, isSpot: Boolean(sn), spotName: sn });
          }
          if (o.stroke.type === 'solid' && o.stroke.width > 0 && o.stroke.color) {
            const hex = normalizeHex(o.stroke.color);
            const sn = spotLookup.get(hex);
            inkList.push({ hex, isSpot: Boolean(sn), spotName: sn });
          }
        }
        const sep = analyzeDocumentInkSeparations(inkList, activeIcc);
        return (
          <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
                ICC &amp; Ink Plates
              </span>
              <span className={`text-[10px] font-mono-tabular ${sep.tacWarning ? 'text-amber-400 font-semibold' : 'text-[var(--vm-text-muted)]'}`}>
                Max TAC {sep.maxTacPct}%
              </span>
            </div>
            {onCommitDoc && (
              <select
                value={activeIcc}
                onChange={(e) =>
                  onCommitDoc((d) => {
                    d.iccProfile = e.target.value as IccProfileId;
                  }, 'Change ICC Profile')
                }
                className="w-full px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
              >
                {ICC_PROFILES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (TAC ≤ {p.tacLimit}%)
                  </option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-2 gap-1 text-[10px]">
              {sep.plates.map((pl) => (
                <div key={pl.plateName} className="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)]">
                  <span className="flex items-center gap-1 truncate">
                    <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: pl.color }} />
                    <span className="truncate">{pl.isSpot ? pl.plateName : pl.plateName.replace('Process ', '')}</span>
                  </span>
                  <span className="font-mono-tabular text-[var(--vm-text-secondary)] shrink-0">{pl.maxCoveragePct}%</span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {preflightIssues.length > 0 && (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
            Print Preflight ({preflightIssues.length})
          </div>
          {preflightIssues.map((issue) => (
            <div
              key={issue.id}
              className={`text-[10px] leading-snug ${
                issue.severity === 'warning' ? 'text-amber-300' : 'text-[var(--vm-text-secondary)]'
              }`}
            >
              • {issue.message}
            </div>
          ))}
        </div>
      )}

      {exportSuccessMsg && !exportError && (
        <div className="p-2 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] break-all">
          {exportSuccessMsg}
        </div>
      )}

      <button
        type="button"
        disabled={exporting || batchRunning}
        onClick={runExport}
        className="w-full py-2 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-medium flex items-center justify-center gap-1.5"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{exporting ? 'Exporting...' : `Export ${opts.format.toUpperCase()}`}</span>
      </button>

      {onOpenPrint && (
        <button
          type="button"
          onClick={onOpenPrint}
          aria-label="Open Universal Print Studio"
          className="w-full py-1.5 rounded bg-[var(--vm-bg-elevated)] hover:bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-500 text-[var(--vm-text-primary)] font-medium flex items-center justify-center gap-1.5 transition-colors"
        >
          <Printer className="w-3.5 h-3.5 text-sky-400" />
          <span>Universal Print Setup... (Ctrl+P)</span>
        </button>
      )}

      {/* Multi-Format Batch Export All Artboards */}
      <div className="pt-3 border-t border-[var(--vm-border)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--vm-text-primary)]">
            <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>Batch Export All Artboards</span>
          </div>
          <span className="text-[10px] text-[var(--vm-text-muted)] font-mono-tabular whitespace-nowrap">
            {doc.artboards.length} artboard{doc.artboards.length === 1 ? '' : 's'} · {batchPlan.length} file
            {batchPlan.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1" role="group" aria-label="Batch Export Formats">
          {allBatchFormats.map((fmt) => {
            const active = batchFormats.includes(fmt);
            return (
              <button
                key={fmt}
                type="button"
                aria-pressed={active}
                onClick={() => toggleBatchFormat(fmt)}
                className={`px-1.5 py-1.5 rounded border text-[11px] font-medium uppercase flex items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] text-[var(--vm-text-secondary)] hover:border-sky-500'
                }`}
              >
                {active && <Check className="w-3 h-3 shrink-0" />}
                <span>{fmt}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--vm-text-muted)]">
          <span>Uses current filename, {opts.scale}x scale, and print marks</span>
          {batchFormats.length < allBatchFormats.length ? (
            <button
              type="button"
              onClick={() => setBatchFormats(allBatchFormats)}
              className="text-sky-400 hover:underline whitespace-nowrap"
            >
              Select All
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setBatchFormats(['svg', 'png', 'pdf', 'vmp'])}
              className="text-[var(--vm-text-secondary)] hover:underline whitespace-nowrap"
            >
              Core 4
            </button>
          )}
        </div>

        {batchProgress && batchRunning && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[var(--vm-text-secondary)] font-mono-tabular">
              <span className="truncate">{batchProgress.currentFile}</span>
              <span className="shrink-0 ml-2">
                {batchProgress.completed}/{batchProgress.total}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-xs bg-[var(--vm-bg-elevated)] overflow-hidden">
              <div
                className="h-full bg-sky-500 transition-[width] duration-150"
                style={{
                  width: `${batchProgress.total > 0 ? Math.round((batchProgress.completed / batchProgress.total) * 100) : 0}%`,
                }}
              />
            </div>
          </div>
        )}

        {batchResultMsg && !batchRunning && (
          <div className="text-[11px] text-emerald-400 leading-snug">{batchResultMsg}</div>
        )}

        <label className="flex items-center gap-1.5 text-[11px] text-[var(--vm-text-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={bundleZip}
            onChange={(e) => setBundleZip(e.target.checked)}
          />
          <span>Bundle all files into single ZIP (.zip)</span>
        </label>

        <button
          type="button"
          disabled={exporting || batchRunning || batchFormats.length === 0}
          onClick={runBatchExport}
          aria-label="Batch Export All Artboards"
          className="w-full py-2 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-600 border border-sky-500/60 hover:border-sky-500 hover:text-white disabled:opacity-45 font-medium flex items-center justify-center gap-1.5 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>
            {batchRunning
              ? `Batch Exporting (${batchProgress?.completed ?? 0}/${batchPlan.length})...`
              : bundleZip
                ? `Export ZIP (${batchPlan.length} File${batchPlan.length === 1 ? '' : 's'})`
                : `Batch Export (${batchPlan.length} File${batchPlan.length === 1 ? '' : 's'})`}
          </span>
        </button>
      </div>

      {/* Multi-Scale Asset Export Queue */}
      <div className="pt-3 border-t border-[var(--vm-border)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[var(--vm-text-primary)]">Asset Export Queue</span>
          <button
            type="button"
            disabled={selectedIds.length === 0 || !onCommitDoc}
            onClick={() => {
              const targetId = selectedIds[0];
              const targetObj = targetId ? doc.objects[targetId] : null;
              if (!targetObj || !onCommitDoc) return;
              const newItem: AssetExportItem = {
                id: nextId('asset'),
                objectId: targetObj.id,
                name: toSlug(targetObj.name || 'asset'),
                format: 'png',
                scales: [1, 2],
              };
              onCommitDoc((d) => {
                if (!d.exportAssets) d.exportAssets = [];
                d.exportAssets.push(newItem);
              }, 'Queue Export Asset');
            }}
            className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-[10px]"
          >
            + Add Selection
          </button>
        </div>

        {(doc.exportAssets?.length ?? 0) === 0 ? (
          <div className="text-[10px] text-[var(--vm-text-muted)]">
            Select any layer/art object and queue it for multi-scale 1×/2×/3× asset slicing.
          </div>
        ) : (
          <div className="space-y-1.5">
            {doc.exportAssets!.map((asset) => (
              <div
                key={asset.id}
                className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate font-medium text-[11px]">{asset.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <select
                      value={asset.format}
                      onChange={(e) =>
                        onCommitDoc?.((d) => {
                          const target = d.exportAssets?.find((a) => a.id === asset.id);
                          if (target) target.format = e.target.value as AssetExportItem['format'];
                        }, 'Asset Format')
                      }
                      className="px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px] uppercase"
                    >
                      <option value="svg">SVG</option>
                      <option value="png">PNG</option>
                      <option value="webp">WEBP</option>
                      <option value="pdf">PDF</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onCommitDoc?.((d) => {
                          d.exportAssets = (d.exportAssets ?? []).filter((a) => a.id !== asset.id);
                        }, 'Remove Asset')
                      }
                      className="text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-[10px]">
                  {[1, 2, 3].map((sc) => {
                    const active = asset.scales.includes(sc);
                    return (
                      <button
                        key={sc}
                        type="button"
                        onClick={() =>
                          onCommitDoc?.((d) => {
                            const target = d.exportAssets?.find((a) => a.id === asset.id);
                            if (!target) return;
                            target.scales = active
                              ? target.scales.filter((x) => x !== sc)
                              : [...target.scales, sc].sort();
                            if (target.scales.length === 0) target.scales = [1];
                          }, 'Asset Scale')
                        }
                        className={`px-1.5 py-0.5 rounded border font-mono-tabular ${
                          active
                            ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                            : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-muted)]'
                        }`}
                      >
                        {sc}x
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <button
              type="button"
              disabled={exportingQueue}
              onClick={async () => {
                setExportingQueue(true);
                try {
                  let count = 0;
                  for (const asset of doc.exportAssets ?? []) {
                    if (!doc.objects[asset.objectId]) continue;
                    const scales = asset.format === 'svg' || asset.format === 'pdf' ? [1] : asset.scales;
                    for (const sc of scales) {
                      await exportDocument(doc, [asset.objectId], {
                        ...opts,
                        scope: 'selection',
                        format: asset.format,
                        scale: sc,
                        filename: sc > 1 ? `${asset.name}@${sc}x` : asset.name,
                      });
                      count++;
                    }
                  }
                  onStatus?.(`Exported ${count} queued asset file(s)`);
                } finally {
                  setExportingQueue(false);
                }
              }}
              className="w-full py-1.5 rounded bg-sky-600/20 hover:bg-sky-600 border border-sky-500/50 text-sky-200 hover:text-white text-[11px] font-medium"
            >
              {exportingQueue ? 'Exporting Assets...' : 'Export Queued Assets'}
            </button>
          </div>
        )}
      </div>

      {/* Developer Code Handoff */}
      <div className="pt-3 border-t border-[var(--vm-border)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--vm-text-primary)]">
            <Code className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>Developer Handoff</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                void saveHandoffCodeFile();
              }}
              className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] flex items-center gap-1"
            >
              <Download className="w-3 h-3" />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(handoffCode);
                setCopiedCode(true);
                onStatus?.(`Copied ${handoffMode.toUpperCase()} code to clipboard`);
                setTimeout(() => setCopiedCode(false), 1600);
              }}
              className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] flex items-center gap-1"
            >
              {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedCode ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {([
            ['react-tsx', 'React TSX'],
            ['css-tokens', 'CSS Tokens'],
            ['svg', 'Clean SVG'],
          ] as const).map(([m, lbl]) => (
            <button
              key={m}
              type="button"
              onClick={() => setHandoffMode(m)}
              className={`py-1 rounded border text-[10px] ${
                handoffMode === m
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                  : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <textarea
          readOnly
          rows={5}
          value={handoffCode}
          className="w-full p-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[10px] text-[var(--vm-text-secondary)] focus:outline-none"
        />
      </div>
    </div>
  );
};
