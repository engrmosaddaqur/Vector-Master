import React, { useEffect, useState } from 'react';
import { Layers, Trash2 } from 'lucide-react';
import { VECTOR_BRUSH_PRESETS } from '../engine/brushEngine';
import { normalizeHex } from '../engine/colorEngine';
import { nextId } from '../engine/pathEngine';
import { BUILTIN_PATTERNS, createPatternFromObjects, renderPatternDefToSvg } from '../engine/patternEngine';
import {
  AssetLibraryCollection,
  createCustomBrushFromPreset,
  loadLocalLibraries,
  saveLocalLibraries,
} from '../engine/studioPanelsEngine';
import { BrushCategory, PatternTileMode } from '../engine/types';
import { IllustratorPanelProps } from './IllustratorPanelTypes';

/* -------------------------------------------------------------------------- */
/* 3. Brushes Panel                                                           */
/* -------------------------------------------------------------------------- */
export const BrushesPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  onStatus,
}) => {
  const [name, setName] = useState('');
  const [bType, setBType] = useState<BrushCategory>('calligraphic');
  const [size, setSize] = useState(14);
  const [angle, setAngle] = useState(35);
  const [roundness, setRoundness] = useState(0.4);
  const [spacing, setSpacing] = useState(1.2);
  const [scatter, setScatter] = useState(0.15);

  const customBrushes = doc.customBrushes ?? [];

  const applyBrush = (preset: {
    id: string;
    name: string;
    type: BrushCategory;
    size?: number;
    angle?: number;
    roundness?: number;
    spacing?: number;
    scatter?: number;
  }) => {
    onUpdateSelected(
      (o) => ({
        stroke: {
          ...o.stroke,
          type: o.stroke.type === 'none' ? 'solid' : o.stroke.type,
          width: Math.max(o.stroke.width, 3),
          brush: {
            type: preset.type,
            presetId: preset.id,
            size: preset.size,
            angle: preset.angle,
            roundness: preset.roundness,
            spacing: preset.spacing,
            scatter: preset.scatter,
          },
        },
      }),
      `Brush: ${preset.name}`
    );
    onStatus?.(`Applied brush "${preset.name}"`);
  };

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Vector Brushes</span>
        <button
          type="button"
          disabled={selectedObjects.length === 0}
          onClick={() => onUpdateSelected((o) => ({ stroke: { ...o.stroke, brush: undefined } }), 'Remove Brush')}
          className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] disabled:opacity-40"
        >
          Basic / Clear
        </button>
      </div>

      <div className="space-y-1 max-h-44 overflow-y-auto">
        {VECTOR_BRUSH_PRESETS.map((bp) => (
          <button
            key={bp.id}
            type="button"
            disabled={selectedObjects.length === 0}
            onClick={() => applyBrush({ id: bp.id, name: bp.name, ...bp.brush })}
            className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 flex items-center justify-between disabled:opacity-40"
          >
            <span className="text-[11px] truncate">{bp.name}</span>
            <span className="text-[9px] uppercase font-mono-tabular text-[var(--vm-text-muted)]">{bp.brush.type}</span>
          </button>
        ))}
        {customBrushes.map((cb) => (
          <div
            key={cb.id}
            className="px-2 py-1.5 rounded bg-sky-500/10 border border-sky-500/30 flex items-center justify-between gap-1"
          >
            <button
              type="button"
              disabled={selectedObjects.length === 0}
              onClick={() => applyBrush(cb)}
              className="flex-1 text-left text-[11px] truncate disabled:opacity-40"
            >
              {cb.name}
            </button>
            <button
              type="button"
              onClick={() =>
                onCommitDoc((d) => {
                  d.customBrushes = (d.customBrushes ?? []).filter((b) => b.id !== cb.id);
                }, 'Delete Custom Brush')
              }
              className="text-rose-400 hover:text-rose-300"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-1.5">
        <div className="text-[10px] font-semibold text-[var(--vm-text-secondary)]">New Custom Brush</div>
        <div className="flex gap-1">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Brush name..."
            className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
          />
          <select
            value={bType}
            onChange={(e) => setBType(e.target.value as BrushCategory)}
            className="px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
          >
            <option value="calligraphic">Calligraphic</option>
            <option value="art">Art</option>
            <option value="scatter">Scatter</option>
            <option value="pattern">Pattern</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <label>
            Size {size}px
            <input type="range" min={2} max={48} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-full" />
          </label>
          <label>
            Angle {angle}°
            <input type="range" min={0} max={180} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full" />
          </label>
          <label>
            Round {Math.round(roundness * 100)}%
            <input type="range" min={0.1} max={1} step={0.05} value={roundness} onChange={(e) => setRoundness(Number(e.target.value))} className="w-full" />
          </label>
          <label>
            Scatter {Math.round(scatter * 100)}%
            <input type="range" min={0} max={1} step={0.05} value={scatter} onChange={(e) => setScatter(Number(e.target.value))} className="w-full" />
          </label>
        </div>
        <button
          type="button"
          onClick={() => {
            const brush = createCustomBrushFromPreset(name, { type: bType, size, angle, roundness, spacing, scatter });
            onCommitDoc((d) => {
              d.customBrushes = [brush, ...(d.customBrushes ?? [])];
            }, `Create Brush: ${brush.name}`);
            setName('');
            setSpacing(1.2);
          }}
          className="w-full py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-medium"
        >
          + Save Custom Brush
        </button>
      </div>
    </div>
  );
};



/* -------------------------------------------------------------------------- */
/* 11. Libraries Panel (Local Persistent Asset Collections)                   */
/* -------------------------------------------------------------------------- */
export const LibrariesPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onAddObjects,
  onUpdateSelected,
  onStatus,
}) => {
  const [libs, setLibs] = useState<AssetLibraryCollection[]>(() => loadLocalLibraries());
  const [activeLibId, setActiveLibId] = useState<string>(() => libs[0]?.id ?? '');
  const [newLibName, setNewLibName] = useState('');

  useEffect(() => {
    saveLocalLibraries(libs);
  }, [libs]);

  const activeLib = libs.find((l) => l.id === activeLibId) ?? libs[0];

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex gap-1">
        <select
          value={activeLib?.id ?? ''}
          onChange={(e) => setActiveLibId(e.target.value)}
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
        >
          {libs.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
      </div>

      <div className="flex gap-1">
        <input
          type="text"
          value={newLibName}
          onChange={(e) => setNewLibName(e.target.value)}
          placeholder="New library name..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
        />
        <button
          type="button"
          onClick={() => {
            const nm = newLibName.trim();
            if (!nm) return;
            const created: AssetLibraryCollection = { id: nextId('lib'), name: nm, items: [] };
            setLibs((prev) => [created, ...prev]);
            setActiveLibId(created.id);
            setNewLibName('');
          }}
          className="px-2 py-1 rounded bg-sky-600 text-white text-[10px]"
        >
          + Lib
        </button>
      </div>

      {activeLib && (
        <>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              disabled={selectedObjects.length === 0}
              onClick={() => {
                const obj = selectedObjects[0];
                if (!obj || obj.fill.type !== 'solid') return;
                setLibs((prev) =>
                  prev.map((l) =>
                    l.id === activeLib.id
                      ? {
                          ...l,
                          items: [
                            { id: nextId('li'), name: obj.fill.color, kind: 'color', color: normalizeHex(obj.fill.color), createdAt: new Date().toISOString() },
                            ...l.items,
                          ],
                        }
                      : l
                  )
                );
              }}
              className="py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] disabled:opacity-40"
            >
              + Save Color
            </button>
            <button
              type="button"
              disabled={selectedObjects.length === 0}
              onClick={() => {
                const obj = selectedObjects[0];
                if (!obj) return;
                setLibs((prev) =>
                  prev.map((l) =>
                    l.id === activeLib.id
                      ? {
                          ...l,
                          items: [
                            { id: nextId('li'), name: obj.name, kind: 'object', objectSnapshot: structuredClone(obj), createdAt: new Date().toISOString() },
                            ...l.items,
                          ],
                        }
                      : l
                  )
                );
              }}
              className="py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] disabled:opacity-40"
            >
              + Save Graphic
            </button>
          </div>

          <div className="space-y-1 max-h-56 overflow-y-auto">
            {activeLib.items.map((item) => (
              <div
                key={item.id}
                className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (item.kind === 'color' && item.color) {
                      onUpdateSelected((o) => ({ fill: { ...o.fill, type: 'solid', color: item.color! } }), 'Apply Library Color');
                    } else if (item.kind === 'object' && item.objectSnapshot) {
                      const clone = structuredClone(item.objectSnapshot);
                      clone.id = nextId(clone.type);
                      clone.x += 24;
                      clone.y += 24;
                      onAddObjects([clone], true, `Place ${item.name}`);
                    }
                    onStatus?.(`Applied "${item.name}" from library`);
                  }}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                >
                  {item.kind === 'color' ? (
                    <span className="w-4 h-4 rounded-xs border border-black/25 shrink-0" style={{ backgroundColor: item.color }} />
                  ) : (
                    <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  )}
                  <span className="truncate text-[11px]">{item.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLibs((prev) =>
                      prev.map((l) => (l.id === activeLib.id ? { ...l, items: l.items.filter((x) => x.id !== item.id) } : l))
                    )
                  }
                  className="text-rose-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};



/* -------------------------------------------------------------------------- */
/* 14. Pattern Options Panel                                                  */
/* -------------------------------------------------------------------------- */
export const PatternOptionsPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  onStatus,
}) => {
  const [name, setName] = useState('Custom Pattern');
  const [tileMode, setTileMode] = useState<PatternTileMode>('grid');
  const [tileW, setTileW] = useState(64);
  const [tileH, setTileH] = useState(64);

  const patterns = Object.values(doc.patterns ?? BUILTIN_PATTERNS);

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="space-y-1.5 pb-2 border-b border-[var(--vm-border-subtle)]">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Pattern name..."
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <select
          value={tileMode}
          onChange={(e) => setTileMode(e.target.value as PatternTileMode)}
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
        >
          <option value="grid">Grid</option>
          <option value="brick-row">Brick by Row</option>
          <option value="brick-col">Brick by Column</option>
          <option value="hex">Hex by Column</option>
        </select>
        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <label>
            Width
            <input type="number" min={16} max={512} value={tileW} onChange={(e) => setTileW(Number(e.target.value) || 64)} className="w-full px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular" />
          </label>
          <label>
            Height
            <input type="number" min={16} max={512} value={tileH} onChange={(e) => setTileH(Number(e.target.value) || 64)} className="w-full px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular" />
          </label>
        </div>
        <button
          type="button"
          disabled={selectedObjects.length === 0}
          onClick={() => {
            const pat = createPatternFromObjects(selectedObjects, name || 'Custom Pattern', tileMode);
            if (!pat) return;
            pat.width = Math.max(16, tileW);
            pat.height = Math.max(16, tileH);
            onCommitDoc((d) => {
              d.patterns = { ...(d.patterns ?? BUILTIN_PATTERNS), [pat.id]: pat };
            }, `Create Pattern: ${pat.name}`);
            onStatus?.(`Saved pattern "${pat.name}"`);
          }}
          className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium disabled:opacity-40"
        >
          Save Selection as Pattern
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1.5 max-h-48 overflow-y-auto">
        {patterns.map((pat) => {
          const uri = `data:image/svg+xml;utf8,${encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" width="${pat.width}" height="${pat.height}" viewBox="0 0 ${pat.width} ${pat.height}"><defs>${renderPatternDefToSvg(pat, 'pp')}</defs><rect width="100%" height="100%" fill="url(#pp)" /></svg>`
          )}`;
          return (
            <button
              key={pat.id}
              type="button"
              title={`${pat.name} (${pat.tileMode})`}
              onClick={() =>
                onUpdateSelected(
                  (o) => ({ fill: { ...o.fill, type: 'pattern', patternId: pat.id, patternScale: 1, patternRotation: 0 } }),
                  `Apply Pattern: ${pat.name}`
                )
              }
              className="aspect-square rounded border border-[var(--vm-border)] hover:border-sky-500 bg-white overflow-hidden"
              style={{ backgroundImage: `url("${uri}")`, backgroundSize: '36px 36px' }}
            />
          );
        })}
      </div>
    </div>
  );
};



/* -------------------------------------------------------------------------- */
/* 17. Symbols Panel                                                          */
/* -------------------------------------------------------------------------- */
export const SymbolsPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCreateSymbol,
  onInsertSymbol,
  onSyncSymbol,
  onUnlinkSymbol,
}) => {
  const [symName, setSymName] = useState('');
  const symbols = Object.values(doc.symbols ?? {});
  const selectedSymId = selectedObjects[0]?.symbolId;

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex gap-1">
        <input
          type="text"
          value={symName}
          onChange={(e) => setSymName(e.target.value)}
          placeholder="Symbol name..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <button
          type="button"
          disabled={selectedObjects.length === 0 || !onCreateSymbol}
          onClick={() => {
            onCreateSymbol?.(symName.trim() || undefined);
            setSymName('');
          }}
          className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] disabled:opacity-40"
        >
          + New
        </button>
      </div>

      {selectedSymId && (
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onSyncSymbol?.(selectedSymId)}
            className="py-1 rounded bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[10px]"
          >
            Sync Instances
          </button>
          <button
            type="button"
            onClick={() => onUnlinkSymbol?.()}
            className="py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
          >
            Break Link
          </button>
        </div>
      )}

      {symbols.length === 0 ? (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
          No document symbols yet. Select artwork and click &quot;+ New&quot; to register a reusable symbol.
        </div>
      ) : (
        <div className="space-y-1 max-h-60 overflow-y-auto">
          {symbols.map((sym) => (
            <div key={sym.id} className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-medium truncate">{sym.name}</div>
                <div className="text-[9px] font-mono-tabular text-[var(--vm-text-muted)]">{Math.round(sym.width)}×{Math.round(sym.height)}px</div>
              </div>
              <button
                type="button"
                onClick={() => onInsertSymbol?.(sym.id)}
                className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px]"
              >
                Place
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

