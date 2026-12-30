import React, { useState } from 'react';
import { Download, FolderPlus, Grid, LayoutGrid, List, Plus, Trash2, Upload } from 'lucide-react';
import { normalizeHex, parseCssColorToHex } from '../engine/colorEngine';
import { nextId } from '../engine/pathEngine';
import { BUILTIN_PATTERNS, renderPatternDefToSvg } from '../engine/patternEngine';
import type { GradientDef, VectorDocument, VectorObject } from '../engine/types';
import { parseVmaseOrPaletteJson, serializeVmase } from '../engine/vmPackage';
import { GRADIENT_PRESETS } from '../presets/presetsData';
import { saveLocalFileWithDialog } from '../storage/localFileSaver';

export interface SwatchesPanelProps {
  doc: VectorDocument;
  selectedObjects: VectorObject[];
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onUpdateSelected: (patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>), label?: string) => void;
  onApplyGradient: (g: GradientDef) => void;
  defaultFillColor?: string;
  defaultStrokeColor?: string;
  activeSwatchTarget?: 'fill' | 'stroke';
  onChangeSwatchTarget?: (t: 'fill' | 'stroke') => void;
  onChangeDefaultFill?: (hex: string | null) => void;
  onChangeDefaultStroke?: (hex: string | null) => void;
  onOpenRecolor?: () => void;
  onCreatePattern?: () => void;
  onUpdateGlobalSwatch?: (swatchId: string, nextHex: string) => void;
  onStatus?: (msg: string) => void;
  [extra: string]: unknown;
}

export const SwatchesPanel: React.FC<SwatchesPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  onApplyGradient,
  defaultFillColor = '#38BDF8',
  defaultStrokeColor = '#0F172A',
  activeSwatchTarget,
  onChangeSwatchTarget,
  onChangeDefaultFill,
  onChangeDefaultStroke,
  onOpenRecolor,
  onCreatePattern,
  onUpdateGlobalSwatch,
  onStatus,
}) => {
  const [importError, setImportError] = useState<string | null>(null);
  const [localTarget, setLocalTarget] = useState<'fill' | 'stroke'>('fill');
  const [editingGlobalId, setEditingGlobalId] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<'all' | 'colors' | 'gradients' | 'patterns'>('all');
  const [viewMode, setViewMode] = useState<'small' | 'large' | 'list'>('small');
  const target = activeSwatchTarget ?? localTarget;
  const setTarget = (t: 'fill' | 'stroke') => {
    setLocalTarget(t);
    onChangeSwatchTarget?.(t);
  };

  const handleSaveCurrent = () => {
    const obj = selectedObjects[0];
    const sourceColor =
      target === 'stroke' ? obj?.stroke.color ?? defaultStrokeColor : obj?.fill.color ?? defaultFillColor;
    const color = normalizeHex(sourceColor);
    onCommitDoc((d) => {
      d.swatches.push({ id: nextId('sw'), name: color, color, custom: true, isGlobal: true });
    }, 'Save Global Swatch');
  };

  const handleAddColorGroup = () => {
    const baseColors = selectedObjects.length > 0
      ? Array.from(new Set(selectedObjects.map((o) => normalizeHex(o.fill.color))))
      : ['#1A73E8', '#38BDF8', '#0EA5E9'];
    onCommitDoc((d) => {
      baseColors.forEach((hex, idx) => {
        if (!d.swatches.some((s) => normalizeHex(s.color) === hex)) {
          d.swatches.push({ id: nextId('sw'), name: `Group ${idx + 1} ${hex}`, color: hex, custom: true, isGlobal: true });
        }
      });
    }, 'Add Swatch Group');
    onStatus?.(`Added ${baseColors.length} swatch(es) to document palette.`);
  };

  const handleDeleteUnused = () => {
    const usedHexes = new Set<string>();
    const usedGlobalIds = new Set<string>();
    for (const o of Object.values(doc.objects)) {
      if (o.fill?.type === 'solid') {
        usedHexes.add(normalizeHex(o.fill.color));
        if (o.fill.globalSwatchId) usedGlobalIds.add(o.fill.globalSwatchId);
      }
      if (o.stroke?.type === 'solid') {
        usedHexes.add(normalizeHex(o.stroke.color));
        if (o.stroke.globalSwatchId) usedGlobalIds.add(o.stroke.globalSwatchId);
      }
    }
    const before = doc.swatches.length;
    onCommitDoc((d) => {
      d.swatches = d.swatches.filter(
        (s) => !s.custom || usedGlobalIds.has(s.id) || usedHexes.has(normalizeHex(s.color))
      );
    }, 'Delete Unused Swatches');
    const removed = before - doc.swatches.filter((s) => !s.custom || usedGlobalIds.has(s.id) || usedHexes.has(normalizeHex(s.color))).length;
    onStatus?.(`Removed ${removed} unused custom swatch(es).`);
  };

  const applySwatch = (sw: { id: string; name: string; color: string; isGlobal?: boolean }) => {
    if (selectedObjects.length > 0) {
      if (target === 'stroke') {
        onUpdateSelected(
          (o) => ({
            stroke: {
              ...o.stroke,
              type: 'solid',
              color: sw.color,
              width: Math.max(1, o.stroke.width),
              globalSwatchId: sw.isGlobal ? sw.id : undefined,
            },
          }),
          `Apply Stroke Swatch ${sw.name}`
        );
      } else {
        onUpdateSelected(
          { fill: { type: 'solid', color: sw.color, globalSwatchId: sw.isGlobal ? sw.id : undefined } },
          `Apply Swatch ${sw.name}`
        );
      }
    } else {
      if (target === 'stroke') onChangeDefaultStroke?.(sw.color);
      else onChangeDefaultFill?.(sw.color);
    }
  };

  const handleExportVmase = () => {
    const content = serializeVmase(doc.swatches, `${doc.name} Swatches`);
    const filename = `${doc.name}-palette.vmase`;
    void saveLocalFileWithDialog({
      suggestedName: filename,
      mimeType: 'application/json',
      extension: 'vmase',
      description: 'VECTOR MASTER Swatch Palette (*.vmase)',
      title: 'Save Swatch Palette',
      content,
      forceDialog: true,
      preserveLastPath: false,
      allowDirectDownloadFallback: true,
    }).then((res) => {
      if (res.canceled) onStatus?.('Save cancelled');
      else if (res.ok) onStatus?.(`Saved ${res.location || filename}`);
      else if (res.error) onStatus?.(res.error);
    });
  };

  const editingSwatch = editingGlobalId ? doc.swatches.find((s) => s.id === editingGlobalId) : undefined;
  const docGradList = Object.values(doc.gradients ?? {});
  const gradients = docGradList.length > 0 ? docGradList : GRADIENT_PRESETS;
  const patterns = Object.values(doc.patterns ?? BUILTIN_PATTERNS);

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      {importError && (
        <div className="p-2 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px]">
          {importError}
        </div>
      )}

      <div className="flex items-center justify-between gap-1 flex-wrap">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleSaveCurrent}
            title="Add Selected Fill/Stroke as Global Swatch"
            className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-medium flex items-center gap-1"
          >
            <Plus className="w-3 h-3" /> Swatch
          </button>
          <button
            type="button"
            onClick={handleAddColorGroup}
            title="Add Color Group from Selection"
            className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
          >
            <FolderPlus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={handleDeleteUnused}
            title="Delete Unused Custom Swatches"
            className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-rose-500 text-rose-400"
          >
            <Trash2 className="w-3 h-3" />
          </button>
          <div className="flex rounded bg-[var(--vm-bg-elevated)] p-0.5 border border-[var(--vm-border)]">
            <button
              type="button"
              onClick={() => setTarget('fill')}
              className={`px-1.5 py-0.5 rounded text-[10px] ${target === 'fill' ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)]'}`}
            >
              Fill
            </button>
            <button
              type="button"
              onClick={() => setTarget('stroke')}
              className={`px-1.5 py-0.5 rounded text-[10px] ${target === 'stroke' ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)]'}`}
            >
              Stroke
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {onOpenRecolor && (
            <button
              type="button"
              onClick={onOpenRecolor}
              title="Recolor Artwork"
              className="px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] font-medium"
            >
              Recolor
            </button>
          )}
          <label className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] cursor-pointer hover:border-sky-500" title="Import .vmase / JSON Palette">
            <Upload className="w-3 h-3" />
            <input
              type="file"
              accept=".vmase,.json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  setImportError(null);
                  const imported = parseVmaseOrPaletteJson(await file.text());
                  if (imported.length === 0) {
                    setImportError('No valid colors found in palette file.');
                    return;
                  }
                  onCommitDoc((d) => {
                    imported.forEach((sw) => {
                      const hex = parseCssColorToHex(sw.color);
                      d.swatches.push({
                        id: nextId('sw'),
                        name: sw.name || hex,
                        color: hex,
                        custom: true,
                        isGlobal: sw.isGlobal,
                        isSpot: sw.isSpot,
                      });
                    });
                  }, 'Import .vmase Palette');
                  onStatus?.(`Imported ${imported.length} swatches from ${file.name}`);
                } catch {
                  setImportError('Invalid .vmase / JSON palette file.');
                }
              }}
            />
          </label>
          <button
            type="button"
            onClick={handleExportVmase}
            title="Export .vmase Swatch Palette"
            className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
          >
            <Download className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-1 border-b border-[var(--vm-border-subtle)] pb-1.5">
        <div className="flex items-center gap-0.5">
          {(
            [
              ['all', 'All'],
              ['colors', 'Colors'],
              ['gradients', 'Grads'],
              ['patterns', 'Pats'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterKind(id)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                filterKind === id
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="Small Thumbnails"
            onClick={() => setViewMode('small')}
            className={`p-1 rounded ${viewMode === 'small' ? 'bg-sky-500/20 text-sky-300' : 'text-[var(--vm-text-muted)]'}`}
          >
            <Grid className="w-3 h-3" />
          </button>
          <button
            type="button"
            title="Large Thumbnails"
            onClick={() => setViewMode('large')}
            className={`p-1 rounded ${viewMode === 'large' ? 'bg-sky-500/20 text-sky-300' : 'text-[var(--vm-text-muted)]'}`}
          >
            <LayoutGrid className="w-3 h-3" />
          </button>
          <button
            type="button"
            title="List View"
            onClick={() => setViewMode('list')}
            className={`p-1 rounded ${viewMode === 'list' ? 'bg-sky-500/20 text-sky-300' : 'text-[var(--vm-text-muted)]'}`}
          >
            <List className="w-3 h-3" />
          </button>
        </div>
      </div>

      {(filterKind === 'all' || filterKind === 'colors') && (
        <div
          className={
            viewMode === 'list'
              ? 'space-y-1 max-h-48 overflow-y-auto'
              : viewMode === 'large'
                ? 'grid grid-cols-4 gap-1.5'
                : 'grid grid-cols-6 gap-1.5'
          }
        >
          {doc.swatches.map((sw) =>
            viewMode === 'list' ? (
              <div
                key={sw.id}
                onClick={() => applySwatch(sw)}
                onDoubleClick={() => setEditingGlobalId(sw.id)}
                className="flex items-center justify-between gap-2 px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-4 h-4 rounded-xs border border-white/20 shrink-0" style={{ backgroundColor: sw.color }} />
                  <span className="truncate text-[11px]">{sw.name}</span>
                </span>
                <span className="flex items-center gap-1 shrink-0 font-mono-tabular text-[9px] text-[var(--vm-text-muted)]">
                  {sw.isGlobal && <span className="text-emerald-400">G</span>}
                  {sw.isSpot && <span className="text-sky-400">S</span>}
                  <span>{doc.colorMode}</span>
                </span>
              </div>
            ) : (
              <div key={sw.id} className="group relative">
                <button
                  type="button"
                  title={`${sw.name}${sw.isGlobal ? ' (Global)' : ''}${sw.isSpot ? ' (Spot Ink)' : ''} — Double-click to live-edit`}
                  onClick={() => applySwatch(sw)}
                  onDoubleClick={() => setEditingGlobalId(sw.id)}
                  className="w-full aspect-square rounded border border-white/20 hover:scale-105 transition-transform relative overflow-hidden"
                  style={{ backgroundColor: sw.color }}
                >
                  {sw.isGlobal && (
                    <span
                      aria-label="Global Swatch"
                      className="absolute bottom-0 left-0 w-0 h-0 border-b-[9px] border-r-[9px] border-b-white border-r-transparent"
                    />
                  )}
                  {sw.isSpot && (
                    <span
                      aria-label="Spot Color"
                      className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-white text-[7px] font-bold text-slate-900 flex items-center justify-center leading-none rounded-tl-xs"
                    >
                      S
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  title={sw.isGlobal ? 'Unmark Global Swatch' : 'Make Global Swatch'}
                  onClick={() =>
                    onCommitDoc((d) => {
                      const found = d.swatches.find((x) => x.id === sw.id);
                      if (found) found.isGlobal = !found.isGlobal;
                    }, 'Toggle Global Swatch')
                  }
                  className={`hidden group-hover:flex absolute -bottom-1 -left-1 w-4 h-4 rounded-full items-center justify-center text-[8px] font-bold border ${
                    sw.isGlobal
                      ? 'bg-emerald-500 text-white border-white/40'
                      : 'bg-[var(--vm-bg-panel)] text-[var(--vm-text-secondary)] border-[var(--vm-border)]'
                  }`}
                >
                  G
                </button>
                <button
                  type="button"
                  title={sw.isSpot ? 'Unmark Spot Ink' : 'Mark as Spot Ink'}
                  onClick={() =>
                    onCommitDoc((d) => {
                      const found = d.swatches.find((x) => x.id === sw.id);
                      if (found) found.isSpot = !found.isSpot;
                    }, 'Toggle Spot Swatch')
                  }
                  className={`hidden group-hover:flex absolute -top-1 -left-1 w-4 h-4 rounded-full items-center justify-center text-[8px] font-bold border ${
                    sw.isSpot
                      ? 'bg-sky-500 text-white border-white/40'
                      : 'bg-[var(--vm-bg-panel)] text-[var(--vm-text-secondary)] border-[var(--vm-border)]'
                  }`}
                >
                  S
                </button>
                {sw.custom && (
                  <button
                    type="button"
                    title="Delete Swatch"
                    onClick={() =>
                      onCommitDoc((d) => {
                        d.swatches = d.swatches.filter((x) => x.id !== sw.id);
                      }, 'Delete Swatch')
                    }
                    className="hidden group-hover:flex absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white items-center justify-center text-[9px]"
                  >
                    ×
                  </button>
                )}
              </div>
            )
          )}
        </div>
      )}

      {editingSwatch && (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-sky-500/50 flex items-center justify-between gap-2">
          <span className="text-[11px] truncate text-[var(--vm-text-secondary)]">
            Live Edit: <strong className="text-[var(--vm-text-primary)]">{editingSwatch.name}</strong>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <input
              type="color"
              value={normalizeHex(editingSwatch.color)}
              onChange={(e) => onUpdateGlobalSwatch?.(editingSwatch.id, e.target.value)}
              className="w-7 h-6 rounded border border-[var(--vm-border)] bg-transparent cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setEditingGlobalId(null)}
              className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-[10px]"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {(filterKind === 'all' || filterKind === 'gradients') && (
        <div className="pt-1.5 border-t border-[var(--vm-border-subtle)] space-y-1.5">
          <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Gradient Swatches</span>
          <div className={viewMode === 'list' ? 'space-y-1' : 'grid grid-cols-4 gap-1.5'}>
            {gradients.slice(0, 8).map((g) => {
              const cssStops = g.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(', ');
              const bg =
                g.type === 'radial'
                  ? `radial-gradient(circle, ${cssStops})`
                  : `linear-gradient(${g.angle ?? 45}deg, ${cssStops})`;
              return (
                <button
                  key={g.id}
                  type="button"
                  disabled={selectedObjects.length === 0}
                  onClick={() => onApplyGradient(g)}
                  title={`Apply Gradient: ${g.name}`}
                  className={
                    viewMode === 'list'
                      ? 'w-full px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 flex items-center gap-2 disabled:opacity-45'
                      : 'h-6 rounded border border-white/15 hover:border-sky-400 disabled:opacity-45'
                  }
                  style={viewMode === 'list' ? undefined : { background: bg }}
                >
                  {viewMode === 'list' && (
                    <>
                      <span className="w-6 h-3.5 rounded-xs shrink-0 border border-white/15" style={{ background: bg }} />
                      <span className="text-[11px] truncate">{g.name}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {(filterKind === 'all' || filterKind === 'patterns') && (
        <div className="pt-1.5 border-t border-[var(--vm-border-subtle)] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Pattern Swatches</span>
            {onCreatePattern && (
              <button
                type="button"
                disabled={selectedObjects.length === 0}
                onClick={onCreatePattern}
                className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] disabled:opacity-40"
              >
                + Pattern
              </button>
            )}
          </div>
          <div className={viewMode === 'list' ? 'space-y-1' : 'grid grid-cols-4 gap-1.5'}>
            {patterns.map((pat) => {
              const tilePreview = `data:image/svg+xml;utf8,${encodeURIComponent(
                `<svg xmlns="http://www.w3.org/2000/svg" width="${pat.width}" height="${pat.height}" viewBox="0 0 ${pat.width} ${pat.height}"><defs>${renderPatternDefToSvg(pat, 'sw_pat')}</defs><rect width="100%" height="100%" fill="url(#sw_pat)" /></svg>`
              )}`;
              return (
                <button
                  key={pat.id}
                  type="button"
                  title={`Apply Pattern: ${pat.name} (${pat.tileMode})`}
                  disabled={selectedObjects.length === 0}
                  onClick={() =>
                    onUpdateSelected(
                      { fill: { type: 'pattern', color: '#38BDF8', patternId: pat.id } },
                      `Pattern: ${pat.name}`
                    )
                  }
                  className={
                    viewMode === 'list'
                      ? 'w-full px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 flex items-center gap-2 disabled:opacity-45'
                      : 'p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-center space-y-0.5 disabled:opacity-45'
                  }
                >
                  <div
                    className={viewMode === 'list' ? 'h-4 w-6 rounded-xs border border-white/10 shrink-0' : 'h-6 w-full rounded-xs border border-white/10'}
                    style={{ backgroundImage: `url("${tilePreview}")`, backgroundSize: '14px 14px' }}
                  />
                  <div className={viewMode === 'list' ? 'text-[11px] truncate' : 'text-[9px] truncate'}>{pat.name}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="text-[10px] text-[var(--vm-text-muted)]">
        <span className="font-mono-tabular font-semibold text-emerald-400">G</span> Global live-link ·{' '}
        <span className="font-mono-tabular font-semibold text-sky-400">S</span> Spot ink · <span className="font-mono-tabular">.vmase</span> palette ready.
      </div>
    </div>
  );
};
