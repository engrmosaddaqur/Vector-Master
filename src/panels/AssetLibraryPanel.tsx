import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { createDefaultFill, createDefaultStroke, createVectorObject } from '../engine/documentFactory';
import { normalizePathToOrigin, svgDToPathData } from '../engine/pathEngine';
import type { Artboard, VectorDocument, VectorObject } from '../engine/types';
import {
  COLOR_PALETTE_PRESETS,
  SHAPE_LIBRARY,
  TYPOGRAPHY_PRESETS,
} from '../presets/presetsData';

export interface AssetLibraryPanelProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedObjects: VectorObject[];
  onAddObjects: (items: VectorObject[], selectNew?: boolean, label?: string) => void;
  onApplyPalette: (colors: string[]) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onCreateSymbol?: () => void;
  onInsertSymbol?: (symbolId: string) => void;
  onSyncSymbol?: (symbolId: string) => void;
  onUnlinkSymbol?: () => void;
  [extra: string]: unknown;
}

export const AssetLibraryPanel: React.FC<AssetLibraryPanelProps> = ({
  doc,
  activeArtboard,
  selectedObjects,
  onAddObjects,
  onApplyPalette,
  onCommitDoc,
  onCreateSymbol,
  onInsertSymbol,
  onSyncSymbol,
  onUnlinkSymbol,
}) => {
  const [tab, setTab] = useState<'shapes' | 'palettes' | 'type' | 'symbols'>('shapes');
  const [catFilter, setCatFilter] = useState<string>('All');
  const categories = ['All', ...Array.from(new Set(SHAPE_LIBRARY.map((s) => s.category)))];
  const symbolsList = Object.values(doc.symbols ?? {});
  const selectedSymId = selectedObjects.find((o) => Boolean(o.symbolId))?.symbolId;

  const insertShape = (item: (typeof SHAPE_LIBRARY)[number]) => {
    const pd = svgDToPathData(item.d);
    const scale = 1.6;
    pd.points = pd.points.map((p) => ({
      ...p,
      x: p.x * scale,
      y: p.y * scale,
      inHandle: p.inHandle ? { dx: p.inHandle.dx * scale, dy: p.inHandle.dy * scale } : undefined,
      outHandle: p.outHandle ? { dx: p.outHandle.dx * scale, dy: p.outHandle.dy * scale } : undefined,
    }));
    const norm = normalizePathToOrigin(pd);
    const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
    const obj = createVectorObject('path', layer.id, {
      name: item.name,
      x: Math.round(activeArtboard.x + activeArtboard.width / 2 - norm.width / 2),
      y: Math.round(activeArtboard.y + activeArtboard.height / 2 - norm.height / 2),
      width: norm.width,
      height: norm.height,
      pathData: norm.normalized,
      fill: item.fill === 'none' ? createDefaultFill({ type: 'none' }) : createDefaultFill({ color: '#38BDF8' }),
      stroke: createDefaultStroke({ color: item.stroke ?? '#0F172A', width: item.fill === 'none' ? 4 : 1.5 }),
    });
    onAddObjects([obj], true, `Insert ${item.name}`);
  };

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="grid grid-cols-4 gap-1 p-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
        {(['shapes', 'palettes', 'type', 'symbols'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`py-1 rounded capitalize text-[10px] font-medium ${tab === t ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)]'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'shapes' && (
        <>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
          >
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-1.5 max-h-72 overflow-y-auto">
            {SHAPE_LIBRARY.filter((s) => catFilter === 'All' || s.category === catFilter).map((sh) => (
              <button
                key={sh.id}
                type="button"
                onClick={() => insertShape(sh)}
                title={`Insert ${sh.name}`}
                className="p-2 rounded bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border)] flex flex-col items-center gap-1"
              >
                <svg viewBox={`0 0 ${sh.viewBoxW} ${sh.viewBoxH}`} className="w-8 h-8">
                  <path
                    d={sh.d}
                    fill={sh.fill === 'none' ? 'none' : '#38BDF8'}
                    stroke={sh.stroke ?? '#94A3B8'}
                    strokeWidth={4}
                  />
                </svg>
                <span className="text-[10px] truncate w-full text-center">{sh.name}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {tab === 'palettes' && (
        <div className="space-y-1.5 max-h-80 overflow-y-auto">
          {COLOR_PALETTE_PRESETS.map((pal) => (
            <button
              key={pal.id}
              type="button"
              onClick={() => onApplyPalette(pal.colors)}
              className="w-full p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium text-[11px]">{pal.name}</span>
                <span className="text-[10px] text-sky-400">Apply</span>
              </div>
              <div className="grid grid-cols-5 h-4 rounded overflow-hidden">
                {pal.colors.map((c) => (
                  <div key={c} style={{ backgroundColor: c }} />
                ))}
              </div>
            </button>
          ))}
        </div>
      )}

      {tab === 'type' && (
        <div className="space-y-1.5 max-h-80 overflow-y-auto">
          {TYPOGRAPHY_PRESETS.map((tp) => (
            <button
              key={tp.id}
              type="button"
              onClick={() => {
                const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
                const obj = createVectorObject('text', layer.id, {
                  name: tp.name,
                  x: Math.round(activeArtboard.x + 80),
                  y: Math.round(activeArtboard.y + 120),
                  width: 420,
                  height: tp.fontSize * 1.6,
                  text: tp.sampleText,
                  fontFamily: tp.fontFamily,
                  fontSize: tp.fontSize,
                  fontWeight: tp.fontWeight,
                  letterSpacing: tp.letterSpacing,
                  lineHeight: tp.lineHeight,
                  fill: createDefaultFill({ color: '#0F172A' }),
                });
                onAddObjects([obj], true, `Insert ${tp.name}`);
              }}
              className="w-full p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left"
            >
              <div className="text-[10px] text-[var(--vm-text-muted)]">{tp.category}</div>
              <div className="text-sm font-semibold truncate" style={{ fontFamily: tp.fontFamily }}>
                {tp.sampleText}
              </div>
            </button>
          ))}
        </div>
      )}

      {tab === 'symbols' && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={selectedObjects.length === 0 || !onCreateSymbol}
              onClick={() => onCreateSymbol?.()}
              className="flex-1 py-1.5 px-2 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-medium text-[11px]"
            >
              + Create Symbol
            </button>
            {selectedSymId && (
              <>
                <button
                  type="button"
                  onClick={() => onSyncSymbol?.(selectedSymId)}
                  className="py-1.5 px-2 rounded bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border)] text-[11px]"
                >
                  Sync
                </button>
                <button
                  type="button"
                  onClick={() => onUnlinkSymbol?.()}
                  className="py-1.5 px-2 rounded bg-[var(--vm-bg-elevated)] hover:border-amber-500 border border-[var(--vm-border)] text-[11px]"
                >
                  Unlink
                </button>
              </>
            )}
          </div>

          {symbolsList.length === 0 ? (
            <div className="p-3 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
              Select an object or group and click Create Symbol to build a linked reusable symbol library.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {symbolsList.map((sym) => (
                <div
                  key={sym.id}
                  className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2"
                >
                  <span className="truncate font-medium text-[11px]">{sym.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onInsertSymbol?.(sym.id)}
                      className="px-1.5 py-0.5 rounded bg-sky-600/25 border border-sky-500/40 text-sky-300 text-[10px]"
                    >
                      Insert
                    </button>
                    <button
                      type="button"
                      onClick={() => onSyncSymbol?.(sym.id)}
                      className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
                    >
                      Sync
                    </button>
                    <button
                      type="button"
                      title="Delete Symbol Definition"
                      onClick={() =>
                        onCommitDoc((d) => {
                          if (d.symbols) delete d.symbols[sym.id];
                        }, `Delete Symbol: ${sym.name}`)
                      }
                      className="p-0.5 text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
