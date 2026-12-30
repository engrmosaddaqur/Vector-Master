import React, { useState } from 'react';
import {
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  FolderPlus,
  Lock,
  Plus,
  Scissors,
  Trash2,
  Unlock,
} from 'lucide-react';
import { createVectorObject } from '../engine/documentFactory';
import { nextId } from '../engine/pathEngine';
import type { VectorDocument } from '../engine/types';

export interface LayersPanelProps {
  doc: VectorDocument;
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onAddLayer: () => void;
  onDeleteLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onMakeClippingMask?: () => void;
  onStatus?: (msg: string) => void;
  [extra: string]: unknown;
}

export const LayersPanel: React.FC<LayersPanelProps> = ({
  doc,
  selectedIds,
  setSelectedIds,
  onCommitDoc,
  onAddLayer,
  onDeleteLayer,
  onDuplicateLayer,
  onMakeClippingMask,
  onStatus,
}) => {
  const [dragState, setDragState] = useState<
    | { kind: 'layer'; fromIdx: number }
    | { kind: 'obj'; oid: string; fromLayerId: string }
    | null
  >(null);
  const [dropGuide, setDropGuide] = useState<{
    targetId: string;
    pos: 'before' | 'inside' | 'after';
    blocked?: boolean;
  } | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const activeLayer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];

  const handleAddSublayer = () => {
    const targetLayerId = doc.activeLayerId || doc.layers[0]?.id;
    const layer = doc.layers.find((l) => l.id === targetLayerId);
    if (!layer || layer.locked) {
      onStatus?.('Unlock active layer before adding a sublayer.');
      return;
    }
    const subId = nextId('grp');
    onCommitDoc((d) => {
      const lyr = d.layers.find((x) => x.id === targetLayerId);
      if (!lyr) return;
      const subName = `Sublayer ${Object.values(d.objects).filter((o) => o.type === 'group').length + 1}`;
      d.objects[subId] = createVectorObject('group', lyr.id, {
        id: subId,
        name: subName,
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        visible: true,
        locked: false,
        fill: { type: 'none', color: '#FFFFFF' },
        stroke: {
          type: 'none',
          color: '#0F172A',
          width: 0,
          dashArray: [],
          lineCap: 'round',
          lineJoin: 'round',
          miterLimit: 4,
          startArrow: 'none',
          endArrow: 'none',
        },
        childrenIds: [],
      });
      lyr.objectIds.push(subId);
    }, 'New Sublayer');
    setSelectedIds([subId]);
  };

  const handleLocateSelected = () => {
    if (selectedIds.length === 0) return;
    const target = doc.objects[selectedIds[0]];
    if (!target) return;
    onCommitDoc((d) => {
      d.activeLayerId = target.layerId;
    }, 'Locate Object Layer');
    onStatus?.(`Located "${target.name}"`);
  };

  const renderObjectRow = (oid: string, layerId: string, layerLocked: boolean, depth = 0): React.ReactNode => {
    const obj = doc.objects[oid];
    if (!obj) return null;
    const isSel = selectedIds.includes(oid);
    const isGroup = obj.type === 'group' && Array.isArray(obj.childrenIds);
    const isExpanded = expandedGroups[oid] !== false;
    const guideHere = dropGuide?.targetId === oid ? dropGuide : null;
    const isLockedParent = layerLocked || obj.locked;

    return (
      <div key={oid} className="space-y-0.5">
        <div
          draggable={!obj.locked && !layerLocked}
          onDragStart={(e) => {
            e.stopPropagation();
            setDragState({ kind: 'obj', oid, fromLayerId: layerId });
          }}
          onDragOver={(e) => {
            if (!dragState || dragState.kind !== 'obj' || dragState.oid === oid) return;
            e.preventDefault();
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const rel = (e.clientY - rect.top) / Math.max(1, rect.height);
            const pos: 'before' | 'inside' | 'after' =
              isGroup && rel > 0.25 && rel < 0.75 ? 'inside' : rel < 0.5 ? 'before' : 'after';
            const blocked = pos === 'inside' && isLockedParent;
            setDropGuide({ targetId: oid, pos, blocked });
          }}
          onDragLeave={() => setDropGuide((g) => (g?.targetId === oid ? null : g))}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!dragState || dragState.kind !== 'obj' || dragState.oid === oid) {
              setDragState(null);
              setDropGuide(null);
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const rel = (e.clientY - rect.top) / Math.max(1, rect.height);
            const pos: 'before' | 'inside' | 'after' =
              isGroup && rel > 0.25 && rel < 0.75 ? 'inside' : rel < 0.5 ? 'before' : 'after';
            if ((pos === 'inside' && isLockedParent) || layerLocked) {
              onStatus?.('Cannot drop into a locked layer or group.');
              setDragState(null);
              setDropGuide(null);
              return;
            }
            const movingId = dragState.oid;
            const fromLyrId = dragState.fromLayerId;
            onCommitDoc((d) => {
              const fromLyr = d.layers.find((x) => x.id === fromLyrId);
              const toLyr = d.layers.find((x) => x.id === layerId);
              const movingObj = d.objects[movingId];
              if (!fromLyr || !toLyr || !movingObj) return;
              fromLyr.objectIds = fromLyr.objectIds.filter((x) => x !== movingId);
              for (const maybeGrp of Object.values(d.objects)) {
                if (maybeGrp.childrenIds?.includes(movingId)) {
                  maybeGrp.childrenIds = maybeGrp.childrenIds.filter((x) => x !== movingId);
                }
              }
              movingObj.layerId = layerId;
              if (pos === 'inside' && d.objects[oid]?.type === 'group') {
                const grp = d.objects[oid];
                grp.childrenIds = [...(grp.childrenIds ?? []), movingId];
              } else {
                const tIdx = toLyr.objectIds.indexOf(oid);
                const insertAt = tIdx === -1 ? toLyr.objectIds.length : pos === 'before' ? tIdx + 1 : tIdx;
                toLyr.objectIds.splice(insertAt, 0, movingId);
              }
            }, 'Reorder Layer Object');
            setDragState(null);
            setDropGuide(null);
          }}
          onClick={() => setSelectedIds([oid])}
          style={{ paddingLeft: `${6 + depth * 12}px` }}
          className={`relative flex items-center justify-between pr-1.5 py-1 rounded cursor-pointer text-[11px] transition-colors ${
            isSel
              ? 'bg-sky-500/20 text-sky-200'
              : 'text-[var(--vm-text-secondary)] hover:bg-black/15'
          } ${
            guideHere?.pos === 'before'
              ? 'border-t-2 border-t-sky-400'
              : guideHere?.pos === 'after'
                ? 'border-b-2 border-b-sky-400'
                : guideHere?.pos === 'inside'
                  ? guideHere.blocked
                    ? 'ring-1 ring-rose-500 bg-rose-500/15'
                    : 'ring-1 ring-sky-400 bg-sky-500/20'
                  : ''
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            {isGroup && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedGroups((prev) => ({ ...prev, [oid]: !(prev[oid] !== false) }));
                }}
                className="text-[9px] text-[var(--vm-text-muted)] w-3 shrink-0"
              >
                {isExpanded ? '▾' : '▸'}
              </button>
            )}
            <span className="text-[9px] uppercase font-mono-tabular px-1 rounded bg-white/5 text-[var(--vm-text-muted)] shrink-0">
              {obj.type === 'group' ? (obj.isClippingMask ? 'MSK' : 'GRP') : obj.type.slice(0, 3)}
            </span>
            <span className="truncate">{obj.name}</span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              title="Toggle Visibility"
              onClick={(e) => {
                e.stopPropagation();
                onCommitDoc((d) => {
                  if (d.objects[oid]) d.objects[oid].visible = !d.objects[oid].visible;
                }, 'Toggle Object Visibility');
              }}
            >
              {obj.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-40" />}
            </button>
            <button
              type="button"
              title="Toggle Lock"
              onClick={(e) => {
                e.stopPropagation();
                onCommitDoc((d) => {
                  if (d.objects[oid]) d.objects[oid].locked = !d.objects[oid].locked;
                }, 'Toggle Object Lock');
              }}
            >
              {obj.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3 opacity-45" />}
            </button>
            <button
              type="button"
              title="Target / Select Object"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedIds(e.shiftKey ? Array.from(new Set([...selectedIds, oid])) : [oid]);
              }}
              className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                isSel ? 'border-sky-400 ring-1 ring-sky-400/50 bg-sky-400/30' : 'border-[var(--vm-text-muted)]/50 hover:border-sky-400'
              }`}
            >
              {isSel && <span className="w-1.5 h-1.5 rounded-full bg-sky-300" />}
            </button>
          </div>
        </div>
        {isGroup && isExpanded && obj.childrenIds && obj.childrenIds.length > 0 && (
          <div className="space-y-0.5">
            {[...obj.childrenIds].reverse().map((cid) => renderObjectRow(cid, layerId, isLockedParent, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-2 flex flex-col gap-2 text-xs h-full">
      <div className="flex items-center justify-between px-1">
        <span className="font-semibold text-[var(--vm-text-secondary)]">Layers ({doc.layers.length})</span>
        <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
          {selectedIds.length > 0 ? `${selectedIds.length} sel` : 'Drag to reorder'}
        </span>
      </div>

      <div className="space-y-1.5 flex-1 min-h-0 max-h-80 overflow-y-auto pr-0.5">
        {doc.layers.map((layer, idx) => {
          const isActive = layer.id === doc.activeLayerId;
          const layerGuide = dropGuide?.targetId === layer.id ? dropGuide : null;
          const childSet = new Set<string>();
          for (const oid of layer.objectIds) {
            const o = doc.objects[oid];
            if (o?.childrenIds) o.childrenIds.forEach((cid) => childSet.add(cid));
          }
          const topLevelIds = layer.objectIds.filter((oid) => !childSet.has(oid));
          const hasSelectedChild = layer.objectIds.some((oid) => selectedIds.includes(oid));

          return (
            <div
              key={layer.id}
              draggable
              onDragStart={() => setDragState({ kind: 'layer', fromIdx: idx })}
              onDragOver={(e) => {
                if (!dragState) return;
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                const rel = (e.clientY - rect.top) / Math.max(1, rect.height);
                const pos: 'before' | 'inside' | 'after' =
                  dragState.kind === 'obj' && rel > 0.2 && rel < 0.8 ? 'inside' : rel < 0.5 ? 'before' : 'after';
                setDropGuide({ targetId: layer.id, pos, blocked: dragState.kind === 'obj' && layer.locked });
              }}
              onDragLeave={() => setDropGuide((g) => (g?.targetId === layer.id ? null : g))}
              onDrop={(e) => {
                e.preventDefault();
                if (!dragState) return;
                if (dragState.kind === 'layer') {
                  if (dragState.fromIdx !== idx) {
                    onCommitDoc((draft) => {
                      const [moved] = draft.layers.splice(dragState.fromIdx, 1);
                      draft.layers.splice(idx, 0, moved);
                    }, 'Reorder Layers');
                  }
                } else if (dragState.kind === 'obj') {
                  if (layer.locked) {
                    onStatus?.('Cannot drop into a locked layer.');
                  } else {
                    const movingId = dragState.oid;
                    const fromLyrId = dragState.fromLayerId;
                    onCommitDoc((d) => {
                      const fromLyr = d.layers.find((x) => x.id === fromLyrId);
                      const toLyr = d.layers.find((x) => x.id === layer.id);
                      const movingObj = d.objects[movingId];
                      if (!fromLyr || !toLyr || !movingObj) return;
                      fromLyr.objectIds = fromLyr.objectIds.filter((x) => x !== movingId);
                      for (const g of Object.values(d.objects)) {
                        if (g.childrenIds?.includes(movingId)) {
                          g.childrenIds = g.childrenIds.filter((x) => x !== movingId);
                        }
                      }
                      movingObj.layerId = layer.id;
                      toLyr.objectIds.push(movingId);
                    }, 'Move Object to Layer');
                  }
                }
                setDragState(null);
                setDropGuide(null);
              }}
              className={`relative rounded-lg border overflow-hidden transition-colors ${
                isActive ? 'border-sky-500/60 bg-sky-500/10' : 'border-[var(--vm-border)] bg-[var(--vm-bg-elevated)]'
              } ${
                layerGuide?.pos === 'before'
                  ? 'border-t-2 border-t-sky-400'
                  : layerGuide?.pos === 'after'
                    ? 'border-b-2 border-b-sky-400'
                    : layerGuide?.pos === 'inside'
                      ? layerGuide.blocked
                        ? 'ring-1 ring-rose-500'
                        : 'ring-1 ring-sky-400'
                      : ''
              }`}
            >
              <span
                aria-hidden
                className="absolute left-0 top-0 bottom-0 w-[3px]"
                style={{ backgroundColor: layer.color }}
              />
              <div
                className="flex items-center justify-between pl-2.5 pr-1.5 py-1.5 cursor-pointer gap-1"
                onClick={() => onCommitDoc((d) => { d.activeLayerId = layer.id; }, 'Select Layer')}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <input
                    type="text"
                    value={layer.name}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      const val = e.target.value;
                      onCommitDoc((d) => {
                        const l = d.layers.find((x) => x.id === layer.id);
                        if (l) l.name = val;
                      }, 'Rename Layer');
                    }}
                    className="w-full bg-transparent text-xs font-medium text-[var(--vm-text-primary)] focus:outline-none truncate"
                  />
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    title="Toggle Visibility"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCommitDoc((d) => {
                        const l = d.layers.find((x) => x.id === layer.id);
                        if (l) l.visible = !l.visible;
                      }, 'Toggle Layer Visibility');
                    }}
                    className="p-1 rounded hover:bg-black/15"
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-40" />}
                  </button>
                  <button
                    type="button"
                    title="Toggle Lock"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCommitDoc((d) => {
                        const l = d.layers.find((x) => x.id === layer.id);
                        if (l) l.locked = !l.locked;
                      }, 'Toggle Layer Lock');
                    }}
                    className="p-1 rounded hover:bg-black/15"
                  >
                    {layer.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5 opacity-60" />}
                  </button>
                  <button
                    type="button"
                    title="Duplicate Layer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateLayer(layer.id);
                    }}
                    className="p-1 rounded hover:bg-black/15"
                  >
                    <Copy className="w-3 h-3 opacity-70" />
                  </button>
                  <button
                    type="button"
                    title="Select All on Layer"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!layer.locked) {
                        setSelectedIds(layer.objectIds.filter((oid) => Boolean(doc.objects[oid]) && !doc.objects[oid].locked));
                      }
                    }}
                    className={`ml-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                      hasSelectedChild ? 'border-sky-400 ring-1 ring-sky-400/50 bg-sky-400/20' : 'border-[var(--vm-text-muted)]/60 hover:border-sky-400'
                    }`}
                  >
                    {hasSelectedChild && <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />}
                  </button>
                </div>
              </div>

              {topLevelIds.length > 0 && (
                <div className="border-t border-[var(--vm-border-subtle)] pl-1 pr-1 py-1 space-y-0.5 max-h-40 overflow-y-auto">
                  {[...topLevelIds].reverse().map((oid) => renderObjectRow(oid, layer.id, layer.locked, 0))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="pt-1.5 border-t border-[var(--vm-border-subtle)] flex items-center justify-between gap-1 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="New Sublayer"
            onClick={handleAddSublayer}
            className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="New Layer"
            onClick={onAddLayer}
            className="p-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Make Clipping Mask"
            disabled={selectedIds.length < 2 || !onMakeClippingMask}
            onClick={() => onMakeClippingMask?.()}
            className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-35"
          >
            <Scissors className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Locate Selected Object"
            disabled={selectedIds.length === 0}
            onClick={handleLocateSelected}
            className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-35"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
        </div>
        {activeLayer && doc.layers.length > 1 && (
          <button
            type="button"
            title={`Delete ${activeLayer.name}`}
            onClick={() => onDeleteLayer(activeLayer.id)}
            className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-rose-500 text-rose-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
