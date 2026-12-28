import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { analyzeDocumentSoftProof } from '../engine/softProofEngine';
import { ChevronLeft, ChevronRight, FileDown, Printer, X } from 'lucide-react';
import { analyzeDocumentInkSeparations, ICC_PROFILES, normalizeHex } from '../engine/colorEngine';
import {
  buildPrintableSheetSvg,
  computePrintSheetLayouts,
  createDefaultPrintSettings,
  detectPrintRuntime,
  executeUniversalPrint,
  listSystemPrinters,
  PRINT_PAPER_PRESETS,
  PrintColorProfile,
  PrintJobSettings,
  PrintMarginPreset,
  PrintOrientation,
  PrintPaperSizeId,
  PrintScalingMode,
  PrintScope,
  saveUniversalPrintPdf,
  SystemPrinterInfo,
} from '../engine/printEngine';
import { IccProfileId, VectorDocument } from '../engine/types';
import { PrintMarksOptions, runPrintPreflight } from '../export/exportEngine';
import { analyzeDocumentHealth } from '../engine/documentHealthEngine';

interface PrintStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  doc: VectorDocument;
  selectedIds: string[];
  onStatus: (msg: string) => void;
}

export const PrintStudioModal: React.FC<PrintStudioModalProps> = ({
  isOpen,
  onClose,
  doc,
  selectedIds,
  onStatus,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, isOpen, onClose);
  const [settings, setSettings] = useState<PrintJobSettings>(() => createDefaultPrintSettings(doc));
  const [printers, setPrinters] = useState<SystemPrinterInfo[]>([]);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [printing, setPrinting] = useState(false);
  const [savingPdf, setSavingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runtime = useMemo(() => detectPrintRuntime(), []);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setPreviewIdx(0);
    setSettings((prev) => ({
      ...prev,
      pageRange:
        prev.scope === 'range'
          ? prev.pageRange
          : doc.artboards.length > 1
            ? `1-${doc.artboards.length}`
            : '1',
      printMarks: {
        ...prev.printMarks,
        bleedBox: prev.printMarks.bleedBox || (doc.bleed ?? 0) > 0,
      },
    }));

    if (runtime.supportsPrinterList) {
      void listSystemPrinters().then((found) => {
        setPrinters(found);
        if (found.length > 0) {
          const def = found.find((p) => p.isDefault) ?? found[0];
          setSettings((prev) => (prev.printerName ? prev : { ...prev, printerName: def.name }));
        }
      });
    }
  }, [isOpen, doc.artboards.length, doc.bleed, runtime.supportsPrinterList]);

  const sheets = useMemo(() => computePrintSheetLayouts(doc, settings), [doc, settings]);

  useEffect(() => {
    if (previewIdx >= sheets.length && sheets.length > 0) {
      setPreviewIdx(0);
    }
  }, [previewIdx, sheets.length]);

  const activeSheet = sheets[previewIdx] ?? sheets[0] ?? null;

  const previewSvgUrl = useMemo(() => {
    if (!isOpen || !activeSheet) return '';
    try {
      const svg = buildPrintableSheetSvg(doc, activeSheet, selectedIds, settings, { forPreview: true });
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    } catch {
      return '';
    }
  }, [isOpen, activeSheet, doc, selectedIds, settings]);

  const preflightIssues = useMemo(
    () => runPrintPreflight(doc, selectedIds, settings.scope === 'selection'),
    [doc, selectedIds, settings.scope]
  );
  const healthReport = useMemo(
    () => (isOpen ? analyzeDocumentHealth(doc) : null),
    [doc, isOpen]
  );
  const gamutReport = useMemo(() => analyzeDocumentSoftProof(doc, 'swop-v2'), [doc]);

  if (!isOpen) return null;

  const updateMark = (key: keyof PrintMarksOptions, val: boolean) => {
    setSettings((prev) => ({
      ...prev,
      printMarks: { ...prev.printMarks, [key]: val },
    }));
  };

  const handlePrint = async () => {
    setPrinting(true);
    setErrorMsg(null);
    try {
      const res = await executeUniversalPrint(doc, selectedIds, settings);
      const totalSheets = sheets.length * Math.max(1, settings.copies);
      if (res.mode === 'electron') {
        onStatus(`Sent ${totalSheets} sheet(s) to system printer`);
      } else if (res.mode === 'mobile-pdf') {
        onStatus(`Shared print-ready PDF (${totalSheets} page(s)) to system print/share sheet`);
      } else {
        onStatus(`Opened OS print spooler for ${totalSheets} sheet(s)`);
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete print job.';
      setErrorMsg(msg);
      onStatus(msg);
    } finally {
      setPrinting(false);
    }
  };

  const handleSavePdf = async () => {
    setSavingPdf(true);
    setErrorMsg(null);
    try {
      await saveUniversalPrintPdf(doc, selectedIds, settings);
      onStatus(`Saved print-ready PDF (${sheets.length} page(s))`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate print PDF.';
      setErrorMsg(msg);
      onStatus(msg);
    } finally {
      setSavingPdf(false);
    }
  };

  const totalPhysicalPages = sheets.length * Math.max(1, Math.min(99, settings.copies || 1));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-label="Universal Print Studio"
        className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl overflow-hidden text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Printer className="w-4 h-4 text-[var(--vm-accent)] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-bold text-[var(--vm-text-primary)] truncate">
                  Print Setup &amp; System Output
                </h3>
                {gamutReport.issues.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-[10px] font-medium text-amber-300 whitespace-nowrap">
                    CMYK Check: {gamutReport.outOfGamutCount} out-of-gamut · {gamutReport.inkLimitWarningCount} TAC &gt;300%
                  </span>
                )}
                {healthReport && (
                  <span
                    title={
                      healthReport.issues.length > 0
                        ? healthReport.issues.slice(0, 3).map((i) => i.message).join('\n')
                        : 'No document health issues detected'
                    }
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-mono-tabular whitespace-nowrap ${
                      healthReport.score >= 90
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : healthReport.score >= 70
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    Health {healthReport.score}/100
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--vm-text-muted)] truncate">
                {runtime.label} · {doc.name} · {doc.colorMode}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Print Studio"
            className="p-1.5 rounded-lg text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main 2-Column Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[370px_1fr] overflow-hidden">
          {/* Left Configuration Column */}
          <div className="overflow-y-auto p-4 space-y-4 border-b lg:border-b-0 lg:border-r border-[var(--vm-border)]">
            {/* System Printer (if desktop enumeration available) */}
            {printers.length > 0 && (
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--vm-text-secondary)]">System Printer</span>
                <select
                  aria-label="System Printer"
                  value={settings.printerName}
                  onChange={(e) => setSettings((s) => ({ ...s, printerName: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[var(--vm-text-primary)]"
                >
                  <option value="">System Default Dialog</option>
                  {printers.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.displayName || p.name} {p.isDefault ? '(Default)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Artboard Scope & Copies */}
            <div className="space-y-2 pb-3 border-b border-[var(--vm-border-subtle)]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[var(--vm-text-secondary)]">Artboard Scope</span>
                <span className="text-[11px] font-mono-tabular text-[var(--vm-text-muted)]">
                  {doc.artboards.length} total
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
                {(
                  [
                    { id: 'active', label: 'Active' },
                    { id: 'all', label: 'All' },
                    { id: 'range', label: 'Range' },
                    { id: 'selection', label: 'Selected', disabled: selectedIds.length === 0 },
                  ] as Array<{ id: PrintScope; label: string; disabled?: boolean }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.disabled}
                    onClick={() => setSettings((s) => ({ ...s, scope: item.id }))}
                    className={`py-1.5 px-1.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors disabled:opacity-35 ${
                      settings.scope === item.id
                        ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
                        : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] border border-transparent'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {settings.scope === 'range' ? (
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Pages (e.g. 1-2, 4)</span>
                    <input
                      type="text"
                      value={settings.pageRange}
                      onChange={(e) => setSettings((s) => ({ ...s, pageRange: e.target.value }))}
                      placeholder="1-2"
                      className="w-full px-2.5 py-1.5 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                    />
                  </label>
                ) : (
                  <div className="flex items-end pb-1.5 text-[11px] text-[var(--vm-text-muted)] font-mono-tabular">
                    {sheets.length} sheet{sheets.length === 1 ? '' : 's'} per copy
                  </div>
                )}

                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Copies</span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={settings.copies}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        copies: Math.max(1, Math.min(99, Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
              </div>
            </div>

            {/* Paper Size, Orientation & Margins */}
            <div className="space-y-2.5 pb-3 border-b border-[var(--vm-border-subtle)]">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--vm-text-secondary)]">Paper Size</span>
                <select
                  aria-label="Paper Size"
                  value={settings.paperSize}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, paperSize: e.target.value as PrintPaperSizeId }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[var(--vm-text-primary)]"
                >
                  {PRINT_PAPER_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              {settings.paperSize === 'custom' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Width (mm)</span>
                    <input
                      type="number"
                      min={20}
                      max={2000}
                      value={settings.customWidthMm}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, customWidthMm: Math.max(20, Number(e.target.value) || 210) }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Height (mm)</span>
                    <input
                      type="number"
                      min={20}
                      max={2000}
                      value={settings.customHeightMm}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, customHeightMm: Math.max(20, Number(e.target.value) || 297) }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                    />
                  </label>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Orientation</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(['auto', 'portrait', 'landscape'] as PrintOrientation[]).map((ori) => (
                      <button
                        key={ori}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, orientation: ori }))}
                        className={`py-1.5 rounded border text-[11px] capitalize whitespace-nowrap ${
                          settings.orientation === ori
                            ? 'bg-sky-500/20 border-sky-500/40 text-sky-400 font-medium'
                            : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                        }`}
                      >
                        {ori === 'portrait' ? 'Port' : ori === 'landscape' ? 'Land' : 'Auto'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Margins</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'none', label: '0 mm' },
                        { id: 'minimal', label: '5 mm' },
                        { id: 'standard', label: '12.7' },
                      ] as Array<{ id: PrintMarginPreset; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, marginPreset: m.id }))}
                        className={`py-1.5 rounded border text-[11px] font-mono-tabular whitespace-nowrap ${
                          settings.marginPreset === m.id
                            ? 'bg-sky-500/20 border-sky-500/40 text-sky-400 font-medium'
                            : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Scaling & Poster Tiling */}
            <div className="space-y-2 pb-3 border-b border-[var(--vm-border-subtle)]">
              <span className="text-[11px] font-medium text-[var(--vm-text-secondary)] block">Scaling &amp; Layout</span>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'fit', label: 'Fit' },
                    { id: 'actual', label: '100%' },
                    { id: 'fill', label: 'Fill' },
                    { id: 'custom', label: 'Custom' },
                  ] as Array<{ id: PrintScalingMode; label: string }>
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, scalingMode: mode.id }))}
                    className={`py-1.5 rounded border text-[11px] whitespace-nowrap ${
                      settings.scalingMode === mode.id
                        ? 'bg-sky-500/20 border-sky-500/40 text-sky-400 font-medium'
                        : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {settings.scalingMode === 'custom' && (
                <label className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Custom Scale (%)</span>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    value={settings.customScalePct}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        customScalePct: Math.max(5, Math.min(500, Number(e.target.value) || 100)),
                      }))
                    }
                    className="w-24 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-right"
                  />
                </label>
              )}

              <div className="flex flex-col gap-1.5 pt-1 text-[11px]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.tileOversized}
                    onChange={(e) => setSettings((s) => ({ ...s, tileOversized: e.target.checked }))}
                  />
                  <span>Tile oversized artwork across multiple sheets</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.includeBackground}
                    onChange={(e) => setSettings((s) => ({ ...s, includeBackground: e.target.checked }))}
                  />
                  <span>Include artboard background fill</span>
                </label>
              </div>
            </div>

            {/* Color Profile & Prepress Production Marks */}
            <div className="space-y-2.5">
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--vm-text-secondary)]">Color Output</span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'color', label: 'Full Color' },
                      { id: 'grayscale', label: 'Grayscale' },
                      { id: 'cmyk-proof', label: 'CMYK Proof' },
                    ] as Array<{ id: PrintColorProfile; label: string }>
                  ).map((cp) => (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, colorProfile: cp.id }))}
                      className={`py-1.5 rounded border text-[11px] whitespace-nowrap ${
                        settings.colorProfile === cp.id
                          ? 'bg-sky-500/20 border-sky-500/40 text-sky-400 font-medium'
                          : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                      }`}
                    >
                      {cp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-medium text-[var(--vm-text-secondary)] block">
                  Prepress &amp; Printer Marks
                </span>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.printMarks.cropMarks)}
                      onChange={(e) => updateMark('cropMarks', e.target.checked)}
                    />
                    <span>Crop Marks</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.printMarks.bleedBox)}
                      onChange={(e) => updateMark('bleedBox', e.target.checked)}
                    />
                    <span>Bleed Box</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.printMarks.registrationMarks)}
                      onChange={(e) => updateMark('registrationMarks', e.target.checked)}
                    />
                    <span>Reg Targets</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.printMarks.colorBars)}
                      onChange={(e) => updateMark('colorBars', e.target.checked)}
                    />
                    <span>CMYK Bars</span>
                  </label>
                </div>
              </div>

              {preflightIssues.length > 0 && (
                <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-1">
                  <div className="text-[11px] font-medium text-[var(--vm-text-secondary)]">
                    Print Preflight ({preflightIssues.length})
                  </div>
                  {preflightIssues.map((issue) => (
                    <div
                      key={issue.id}
                      className={`text-[11px] leading-snug ${
                        issue.severity === 'warning' ? 'text-amber-400' : 'text-[var(--vm-text-muted)]'
                      }`}
                    >
                      · {issue.message}
                    </div>
                  ))}
                </div>
              )}

              {/* ICC Color Profile & Ink Separations Preview */}
              {(() => {
                const activeIcc = (doc.iccProfile ?? 'swop-v2') as IccProfileId;
                const iccSpec = ICC_PROFILES.find((p) => p.id === activeIcc) ?? ICC_PROFILES[1];
                const spotLookup = new Map(
                  doc.swatches.filter((s) => s.isSpot).map((s) => [normalizeHex(s.color), s.name])
                );
                const inks: Array<{ hex: string; isSpot?: boolean; spotName?: string }> = [];
                for (const o of Object.values(doc.objects)) {
                  if (o.fill.type === 'solid' && o.fill.color) {
                    const hex = normalizeHex(o.fill.color);
                    const sn = spotLookup.get(hex);
                    inks.push({ hex, isSpot: Boolean(sn), spotName: sn });
                  }
                  if (o.stroke.type === 'solid' && o.stroke.width > 0 && o.stroke.color) {
                    const hex = normalizeHex(o.stroke.color);
                    const sn = spotLookup.get(hex);
                    inks.push({ hex, isSpot: Boolean(sn), spotName: sn });
                  }
                }
                const sep = analyzeDocumentInkSeparations(inks, activeIcc);
                return (
                  <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[var(--vm-text-secondary)]">ICC &amp; Ink Separations</span>
                      <span
                        className={`font-mono-tabular ${
                          sep.tacWarning ? 'text-amber-400 font-semibold' : 'text-[var(--vm-text-muted)]'
                        }`}
                      >
                        TAC {sep.maxTacPct}% / {iccSpec.tacLimit}%
                      </span>
                    </div>
                    <div className="text-[10px] text-[var(--vm-text-muted)] truncate">{iccSpec.name}</div>
                    <div className="grid grid-cols-2 gap-1 text-[10px]">
                      {sep.plates.map((pl) => (
                        <div
                          key={pl.plateName}
                          className="flex items-center justify-between px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)]"
                        >
                          <span className="flex items-center gap-1 truncate">
                            <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: pl.color }} />
                            <span className="truncate">{pl.isSpot ? pl.plateName : pl.plateName.replace('Process ', '')}</span>
                          </span>
                          <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{pl.maxCoveragePct}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Right Live Sheet Preview Pane */}
          <div className="flex flex-col justify-between bg-[var(--vm-bg-canvas-void)] p-5 overflow-hidden">
            <div className="flex items-center justify-between text-[11px] text-[var(--vm-text-secondary)] mb-3">
              <span className="font-medium">
                Sheet Preview {activeSheet ? `— ${activeSheet.artboard.name}` : ''}
              </span>
              {sheets.length > 1 && (
                <div className="flex items-center gap-1.5 font-mono-tabular">
                  <button
                    type="button"
                    disabled={previewIdx <= 0}
                    onClick={() => setPreviewIdx((i) => Math.max(0, i - 1))}
                    className="p-1 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] disabled:opacity-35"
                    aria-label="Previous Print Sheet"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span>
                    {previewIdx + 1} / {sheets.length}
                  </span>
                  <button
                    type="button"
                    disabled={previewIdx >= sheets.length - 1}
                    onClick={() => setPreviewIdx((i) => Math.min(sheets.length - 1, i + 1))}
                    className="p-1 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] disabled:opacity-35"
                    aria-label="Next Print Sheet"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 min-h-0 flex items-center justify-center p-2">
              {activeSheet && previewSvgUrl ? (
                <div
                  className="max-h-full max-w-full bg-white shadow-2xl border border-black/15 overflow-hidden"
                  style={{
                    aspectRatio: `${activeSheet.paperWidthMm} / ${activeSheet.paperHeightMm}`,
                    height: activeSheet.paperHeightMm >= activeSheet.paperWidthMm ? '100%' : 'auto',
                    width: activeSheet.paperWidthMm > activeSheet.paperHeightMm ? '100%' : 'auto',
                  }}
                >
                  <img
                    src={previewSvgUrl}
                    alt={`Print sheet preview for ${activeSheet.artboard.name}`}
                    className="w-full h-full object-contain block"
                  />
                </div>
              ) : (
                <div className="text-xs text-[var(--vm-text-muted)]">No printable sheet available</div>
              )}
            </div>

            {activeSheet && (
              <div className="mt-3 pt-2.5 border-t border-[var(--vm-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[var(--vm-text-secondary)]">
                <span>
                  {activeSheet.paperWidthMm} × {activeSheet.paperHeightMm} mm ·{' '}
                  {activeSheet.orientation === 'landscape' ? 'Landscape' : 'Portrait'} ·{' '}
                  {Math.round(activeSheet.scaleRatio * 100)}% Scale
                </span>
                <span>
                  {totalPhysicalPages} total page{totalPhysicalPages === 1 ? '' : 's'}
                  {activeSheet.totalTiles > 1 ? ` · ${activeSheet.tileCols}×${activeSheet.tileRows} tile grid` : ''}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-[var(--vm-border)] bg-[var(--vm-bg-app)] shrink-0">
          <div className="text-[11px] text-rose-400 truncate max-w-[420px]">
            {errorMsg ? errorMsg : <span className="text-[var(--vm-text-muted)]">Outputs clean artwork without app UI chrome</span>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={printing || savingPdf || sheets.length === 0}
              onClick={handleSavePdf}
              className="px-3.5 py-1.5 rounded-lg border border-[var(--vm-border)] hover:border-sky-400 bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] font-medium flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{savingPdf ? 'Building PDF...' : 'Save Print PDF'}</span>
            </button>
            <button
              type="button"
              disabled={printing || savingPdf || sheets.length === 0}
              onClick={handlePrint}
              className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{printing ? 'Sending to Printer...' : 'Print...'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
