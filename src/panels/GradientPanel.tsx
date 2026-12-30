import React, { useState } from 'react';
import { createMeshGridNodes, subdivideMeshGrid } from '../engine/advancedToolsEngine';
import { normalizeHex } from '../engine/colorEngine';
import { nextId } from '../engine/pathEngine';
import type { GradientDef, VectorDocument, VectorObject } from '../engine/types';
import { GRADIENT_PRESETS } from '../presets/presetsData';

export interface GradientPanelProps {
  doc: VectorDocument;
  selectedObjects: VectorObject[];
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onUpdateSelected: (patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>), label?: string) => void;
  onApplyGradient: (g: GradientDef) => void;
  [extra: string]: unknown;
}

export const GradientPanel: React.FC<GradientPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  onApplyGradient,
}) => {
  const [activeMeshNodeIdx, setActiveMeshNodeIdx] = useState(0);
  const obj = selectedObjects[0];
  const activeGrad =
    obj?.fill.type === 'gradient' && obj.fill.gradientId ? doc.gradients[obj.fill.gradientId] : undefined;

  const applyMeshPreset = (gridSize: 2 | 3 | 4) => {
    if (!obj) return;
    const mesh = createMeshGridNodes(gridSize, gridSize, ['#38BDF8', '#A855F7', '#10B981', '#F59E0B']);
    onUpdateSelected(
      {
        fill: {
          type: 'mesh',
          color: '#38BDF8',
          mesh,
        },
      },
      `Apply ${gridSize}×${gridSize} Mesh Gradient`
    );
  };

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Gradient Presets</span>
        <div className="grid grid-cols-2 gap-1.5">
          {GRADIENT_PRESETS.map((gp) => {
            const cssGrad =
              gp.type === 'radial'
                ? `radial-gradient(circle, ${gp.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(', ')})`
                : `linear-gradient(${gp.angle}deg, ${gp.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(', ')})`;
            return (
              <button
                key={gp.id}
                type="button"
                onClick={() => onApplyGradient(gp)}
                className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left space-y-1"
              >
                <div className="h-5 rounded" style={{ background: cssGrad }} />
                <div className="text-[10px] truncate">{gp.name}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mesh & Freeform Gradients */}
      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-2">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Mesh &amp; Freeform</span>
          <div className="flex items-center gap-1">
            {([2, 3, 4] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                disabled={!obj}
                onClick={() => applyMeshPreset(sz)}
                className="px-1.5 py-0.5 rounded bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[10px] font-mono-tabular disabled:opacity-40"
              >
                {sz}×{sz}
              </button>
            ))}
            <button
              type="button"
              disabled={!obj}
              onClick={() => {
                if (!obj) return;
                const gid = nextId('grad');
                const grad: GradientDef = {
                  id: gid,
                  name: 'Freeform Blend',
                  type: 'freeform',
                  angle: 0,
                  stops: [
                    { id: nextId('st'), offset: 0, color: '#38BDF8', opacity: 1 },
                    { id: nextId('st'), offset: 1, color: '#A855F7', opacity: 1 },
                  ],
                  freeformPoints: [
                    { id: nextId('fp'), xRatio: 0.22, yRatio: 0.25, color: '#38BDF8', opacity: 0.95, radius: 0.65 },
                    { id: nextId('fp'), xRatio: 0.78, yRatio: 0.25, color: '#F43F5E', opacity: 0.9, radius: 0.6 },
                    { id: nextId('fp'), xRatio: 0.28, yRatio: 0.78, color: '#10B981', opacity: 0.9, radius: 0.6 },
                    { id: nextId('fp'), xRatio: 0.75, yRatio: 0.78, color: '#F59E0B', opacity: 0.95, radius: 0.65 },
                  ],
                };
                onApplyGradient(grad);
              }}
              className="px-1.5 py-0.5 rounded bg-violet-600/20 border border-violet-500/40 text-violet-300 text-[10px] disabled:opacity-40"
            >
              Freeform
            </button>
            {obj?.fill.type === 'mesh' && obj.fill.mesh && obj.fill.mesh.rows < 5 && (
              <button
                type="button"
                onClick={() => {
                  const next = subdivideMeshGrid(obj.fill.mesh!, obj.fill.mesh!.rows + 1, obj.fill.mesh!.cols + 1);
                  onUpdateSelected({ fill: { ...obj.fill, mesh: next } }, 'Subdivide Mesh');
                }}
                className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
              >
                +Subdiv
              </button>
            )}
          </div>
        </div>
        {obj?.fill.type === 'mesh' && obj.fill.mesh && (() => {
          const safeIdx = Math.min(activeMeshNodeIdx, obj.fill.mesh.nodes.length - 1);
          const activeNode = obj.fill.mesh.nodes[safeIdx];
          const activeOpacityPct = Math.round((activeNode?.opacity ?? 0.9) * 100);
          return (
            <div className="space-y-2">
              {activeNode && (
                <div className="p-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-medium text-sky-400">Active Node #{safeIdx + 1} Opacity</span>
                    <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{activeOpacityPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={activeOpacityPct}
                    onChange={(e) => {
                      const nextOp = Math.max(0, Math.min(1, Number(e.target.value) / 100));
                      onUpdateSelected((o) => {
                        if (!o.fill.mesh) return {};
                        const nodes = o.fill.mesh.nodes.map((n, nIdx) =>
                          nIdx === safeIdx ? { ...n, opacity: nextOp } : n
                        );
                        return { fill: { ...o.fill, mesh: { ...o.fill.mesh, nodes } } };
                      }, 'Mesh Node Opacity');
                    }}
                    className="w-full accent-sky-500"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                {obj.fill.mesh.nodes.map((node, idx) => {
                  const isFocused = idx === safeIdx;
                  return (
                    <div
                      key={node.id}
                      onClick={() => setActiveMeshNodeIdx(idx)}
                      className={`flex items-center justify-between px-2 py-1 rounded border cursor-pointer ${
                        isFocused
                          ? 'bg-sky-500/10 border-sky-500/60'
                          : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
                      }`}
                    >
                      <span className="text-[10px] text-[var(--vm-text-muted)] font-mono-tabular">
                        N{idx + 1} · {Math.round((node.opacity ?? 0.9) * 100)}%
                      </span>
                      <input
                        type="color"
                        aria-label={`Mesh Node ${idx + 1} Color`}
                        value={normalizeHex(node.color)}
                        onClick={() => setActiveMeshNodeIdx(idx)}
                        onChange={(e) => {
                          const col = e.target.value;
                          setActiveMeshNodeIdx(idx);
                          onUpdateSelected((o) => {
                            if (!o.fill.mesh) return {};
                            const nodes = o.fill.mesh.nodes.map((n, nIdx) => (nIdx === idx ? { ...n, color: col } : n));
                            return { fill: { ...o.fill, mesh: { ...o.fill.mesh, nodes } } };
                          }, 'Mesh Node Color');
                        }}
                        className="w-6 h-5 rounded border border-[var(--vm-border)] bg-transparent cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>

      {activeGrad && (
        <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--vm-text-secondary)]">Active Gradient</span>
            <select
              value={activeGrad.type}
              onChange={(e) =>
                onCommitDoc((d) => {
                  const g = d.gradients[activeGrad.id];
                  if (g) g.type = e.target.value as 'linear' | 'radial' | 'freeform';
                }, 'Gradient Type')
              }
              className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
            >
              <option value="linear">Linear</option>
              <option value="radial">Radial</option>
              <option value="freeform">Freeform</option>
            </select>
          </div>
          {activeGrad.type === 'linear' && (
            <label className="flex items-center gap-2">
              <span className="text-[var(--vm-text-muted)]">Angle</span>
              <input
                type="range"
                min={0}
                max={360}
                value={activeGrad.angle}
                onChange={(e) => {
                  const angle = Number(e.target.value);
                  onCommitDoc((d) => {
                    const g = d.gradients[activeGrad.id];
                    if (g) g.angle = angle;
                  }, 'Gradient Angle');
                }}
                className="flex-1 accent-sky-500"
              />
              <span className="w-9 text-right font-mono-tabular">{activeGrad.angle}°</span>
            </label>
          )}
          {activeGrad.type === 'freeform' && activeGrad.freeformPoints ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-[var(--vm-text-muted)]">
                <span>Drag nodes on canvas to sculpt stops</span>
                <button
                  type="button"
                  onClick={() =>
                    onCommitDoc((d) => {
                      const g = d.gradients[activeGrad.id];
                      if (!g) return;
                      g.freeformPoints = [
                        ...(g.freeformPoints ?? []),
                        { id: nextId('fp'), xRatio: 0.5, yRatio: 0.5, color: '#22D3EE', opacity: 0.9, radius: 0.55 },
                      ];
                    }, 'Add Freeform Point')
                  }
                  className="text-sky-400 hover:underline"
                >
                  + Point
                </button>
              </div>
              {activeGrad.freeformPoints.map((fp, idx) => (
                <div key={fp.id} className="flex items-center gap-2">
                  <input
                    type="color"
                    value={normalizeHex(fp.color)}
                    onChange={(e) => {
                      const c = e.target.value;
                      onCommitDoc((d) => {
                        const g = d.gradients[activeGrad.id];
                        if (g?.freeformPoints?.[idx]) g.freeformPoints[idx].color = c;
                      }, 'Freeform Point Color');
                    }}
                    className="w-7 h-6 rounded border border-[var(--vm-border)] bg-transparent"
                  />
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={Math.round((fp.radius ?? 0.55) * 100)}
                    onChange={(e) => {
                      const r = Number(e.target.value) / 100;
                      onCommitDoc((d) => {
                        const g = d.gradients[activeGrad.id];
                        if (g?.freeformPoints?.[idx]) g.freeformPoints[idx].radius = r;
                      }, 'Freeform Spread');
                    }}
                    className="flex-1 accent-sky-500"
                  />
                  {activeGrad.freeformPoints!.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        onCommitDoc((d) => {
                          const g = d.gradients[activeGrad.id];
                          if (g?.freeformPoints) g.freeformPoints = g.freeformPoints.filter((x) => x.id !== fp.id);
                        }, 'Remove Freeform Point')
                      }
                      className="text-rose-400 hover:text-rose-300 text-[11px]"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              {activeGrad.stops.map((st, idx) => (
                <div key={st.id} className="flex items-center gap-2">
                  <input
                    type="color"
                    value={normalizeHex(st.color)}
                    onChange={(e) => {
                      const c = e.target.value;
                      onCommitDoc((d) => {
                        const g = d.gradients[activeGrad.id];
                        if (g && g.stops[idx]) g.stops[idx].color = c;
                      }, 'Gradient Stop Color');
                    }}
                    className="w-7 h-6 rounded border border-[var(--vm-border)] bg-transparent"
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(st.offset * 100)}
                    onChange={(e) => {
                      const off = Number(e.target.value) / 100;
                      onCommitDoc((d) => {
                        const g = d.gradients[activeGrad.id];
                        if (g && g.stops[idx]) g.stops[idx].offset = off;
                      }, 'Gradient Stop Offset');
                    }}
                    className="flex-1 accent-sky-500"
                  />
                  <span className="w-8 text-right font-mono-tabular">{Math.round(st.offset * 100)}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
