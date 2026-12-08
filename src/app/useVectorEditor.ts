import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PathfinderOp, runPathfinderOperation } from '../engine/booleanOps';
import { convertTextObjectToGlyphOutlines } from '../engine/fontOutlineEngine';
import {
  AlignMode,
  DistributeMode,
  computeAlignedPositions,
  computeDistributedPositions,
  createDefaultFill,
  createDefaultStroke,
  createNewDocument,
  createVectorObject,
  getSelectionBounds,
} from '../engine/documentFactory';
import {
  addAnchorAtSegment,
  deleteAnchorAt,
  nextId,
  normalizePathToOrigin,
  shapeToPathData,
  smoothPathPoints,
  splitPathAtSegment,
  toggleAnchorPointType,
} from '../engine/pathEngine';
import {
  Artboard,
  EditorPreferences,
  GradientDef,
  HistoryEntry,
  Layer,
  PaintStyle,
  PanelId,
  StrokeStyle,
  ToolId,
  VectorDocument,
  VectorObject,
  ViewSettings,
} from '../engine/types';
import {
  DEFAULT_PREFERENCES,
  loadAutosaveRecovery,
  loadPreferences,
  saveAutosaveRecovery,
  savePreferences,
  saveProjectToStore,
} from '../storage/projectStorage';

export interface ToolOptions {
  polygonSides: number;
  starSpikes: number;
  cornerRadius: number;
  strokeWidth: number;
  defaultFill: string;
  defaultStroke: string;
}

export function useVectorEditor() {
  const [doc, setDoc] = useState<VectorDocument>(() => {
    const recovered = loadAutosaveRecovery();
    if (recovered) return recovered;
    return createNewDocument({
      name: 'Brand Studio Starter',
      width: 1080,
      height: 1080,
      background: 'white',
      starterContent: true,
    });
  });

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedAnchor, setSelectedAnchor] = useState<{ objId: string; pointIndex: number } | null>(null);
  const [selectedAnchors, setSelectedAnchors] = useState<Array<{ objId: string; pointIndex: number }>>([]);
  const [clipboard, setClipboard] = useState<VectorObject[]>([]);

  const [activeTool, setActiveTool] = useState<ToolId>('select');
  const [toolOptions, setToolOptions] = useState<ToolOptions>({
    polygonSides: 6,
    starSpikes: 5,
    cornerRadius: 16,
    strokeWidth: 2,
    defaultFill: '#38BDF8',
    defaultStroke: '#0F172A',
  });

  const [preferences, setPreferences] = useState<EditorPreferences>(() => loadPreferences());
  const [view, setView] = useState<ViewSettings>({
    zoom: 0.62,
    panX: 0,
    panY: 0,
    showRulers: true,
    showGuides: true,
    showSmartGuides: true,
    showGrid: false,
    snapToGrid: false,
    snapToPoint: true,
    snapToObject: true,
    showEdges: true,
    presentationMode: false,
  });

  const [openPanels, setOpenPanels] = useState<PanelId[]>([
    'properties',
    'layers',
    'color',
    'swatches',
    'stroke',
    'align',
    'pathfinder',
    'gradient',
  ]);
  const [activeRightPanel, setActiveRightPanel] = useState<PanelId>('properties');
  const [statusMessage, setStatusMessage] = useState<string>('Ready');

  // Seed initial history entry once
  const initializedRef = useRef(false);
  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      setHistory([
        {
          id: nextId('hist'),
          label: 'Initial Document',
          timestamp: Date.now(),
          snapshot: structuredClone(doc),
        },
      ]);
      setHistoryIndex(0);
    }
  }, [doc]);

  // Apply theme class on documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    savePreferences(preferences);
  }, [preferences]);

  // Auto-save recovery timer
  useEffect(() => {
    const ms = Math.max(5, preferences.autoSaveIntervalSec) * 1000;
    const timer = window.setInterval(() => {
      saveAutosaveRecovery(doc);
    }, ms);
    return () => window.clearInterval(timer);
  }, [doc, preferences.autoSaveIntervalSec]);

  const commitDoc = useCallback(
    (updater: (draft: VectorDocument) => void, label = 'Edit') => {
      setDoc((prev) => {
        const draft = structuredClone(prev);
        updater(draft);
        draft.updatedAt = new Date().toISOString();

        setHistory((prevHist) => {
          const truncated = prevHist.slice(0, historyIndex + 1);
          const nextEntry: HistoryEntry = {
            id: nextId('hist'),
            label,
            timestamp: Date.now(),
            snapshot: structuredClone(draft),
          };
          const combined = [...truncated, nextEntry].slice(-60);
          setHistoryIndex(combined.length - 1);
          return combined;
        });

        saveAutosaveRecovery(draft);
        return draft;
      });
    },
    [historyIndex]
  );

  // Live preview mutation without pushing history (for smooth dragging; commit on pointerUp)
  const mutateDocSilent = useCallback((updater: (draft: VectorDocument) => void) => {
    setDoc((prev) => {
      const draft = structuredClone(prev);
      updater(draft);
      return draft;
    });
  }, []);

  const pushCurrentSnapshotToHistory = useCallback(
    (label: string) => {
      setHistory((prevHist) => {
        const truncated = prevHist.slice(0, historyIndex + 1);
        const nextEntry: HistoryEntry = {
          id: nextId('hist'),
          label,
          timestamp: Date.now(),
          snapshot: structuredClone(doc),
        };
        const combined = [...truncated, nextEntry].slice(-60);
        setHistoryIndex(combined.length - 1);
        return combined;
      });
      saveAutosaveRecovery(doc);
    },
    [doc, historyIndex]
  );

  const undo = useCallback(() => {
    if (historyIndex <= 0) return;
    const targetIdx = historyIndex - 1;
    const target = history[targetIdx];
    if (target) {
      setDoc(structuredClone(target.snapshot));
      setHistoryIndex(targetIdx);
      setSelectedIds([]);
      setSelectedAnchor(null);
      setStatusMessage(`Undid: ${history[historyIndex]?.label ?? ''}`);
    }
  }, [history, historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const targetIdx = historyIndex + 1;
    const target = history[targetIdx];
    if (target) {
      setDoc(structuredClone(target.snapshot));
      setHistoryIndex(targetIdx);
      setSelectedIds([]);
      setSelectedAnchor(null);
      setStatusMessage(`Redid: ${target.label}`);
    }
  }, [history, historyIndex]);

  const jumpToHistory = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= history.length) return;
      setDoc(structuredClone(history[idx].snapshot));
      setHistoryIndex(idx);
      setSelectedIds([]);
      setSelectedAnchor(null);
    },
    [history]
  );

  const activeArtboard = useMemo(
    () => doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0],
    [doc.artboards, doc.activeArtboardId]
  );

  const selectedObjects = useMemo(
    () => selectedIds.map((id) => doc.objects[id]).filter(Boolean),
    [doc.objects, selectedIds]
  );

  const replaceDocument = useCallback((newDoc: VectorDocument, label = 'Open Document') => {
    setDoc(newDoc);
    setSelectedIds([]);
    setSelectedAnchor(null);
    setHistory([
      {
        id: nextId('hist'),
        label,
        timestamp: Date.now(),
        snapshot: structuredClone(newDoc),
      },
    ]);
    setHistoryIndex(0);
    saveAutosaveRecovery(newDoc);
    setStatusMessage(`Opened "${newDoc.name}"`);
  }, []);

  const addObjects = useCallback(
    (items: VectorObject[], selectNew = true, label = 'Add Object') => {
      if (items.length === 0) return;
      commitDoc((draft) => {
        const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
        for (const item of items) {
          item.layerId = layer.id;
          draft.objects[item.id] = item;
          layer.objectIds.push(item.id);
        }
      }, label);
      if (selectNew) {
        setSelectedIds(items.map((i) => i.id));
      }
    },
    [commitDoc]
  );

  const updateSelectedObjects = useCallback(
    (patch: Partial<VectorObject> | ((obj: VectorObject) => Partial<VectorObject>), label = 'Update Properties') => {
      if (selectedIds.length === 0) return;
      commitDoc((draft) => {
        for (const id of selectedIds) {
          const obj = draft.objects[id];
          if (!obj || obj.locked) continue;
          const delta = typeof patch === 'function' ? patch(obj) : patch;
          Object.assign(obj, delta);
        }
      }, label);
    },
    [commitDoc, selectedIds]
  );

  const deleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    commitDoc((draft) => {
      const toRemove = new Set<string>(selectedIds);
      for (const id of selectedIds) {
        const obj = draft.objects[id];
        if (obj?.childrenIds) {
          obj.childrenIds.forEach((cid) => toRemove.add(cid));
        }
      }
      for (const id of toRemove) {
        delete draft.objects[id];
      }
      for (const layer of draft.layers) {
        layer.objectIds = layer.objectIds.filter((oid) => !toRemove.has(oid));
      }
    }, 'Delete Selection');
    setSelectedIds([]);
    setSelectedAnchor(null);
  }, [commitDoc, selectedIds]);

  const copySelected = useCallback(() => {
    if (selectedObjects.length === 0) return;
    setClipboard(structuredClone(selectedObjects));
    setStatusMessage(`Copied ${selectedObjects.length} object(s)`);
  }, [selectedObjects]);

  const cutSelected = useCallback(() => {
    if (selectedObjects.length === 0) return;
    setClipboard(structuredClone(selectedObjects));
    deleteSelected();
    setStatusMessage(`Cut ${selectedObjects.length} object(s)`);
  }, [selectedObjects, deleteSelected]);

  const pasteClipboard = useCallback(
    (inPlace = false) => {
      if (clipboard.length === 0) return;
      const offset = inPlace ? 0 : 24;
      const clones = clipboard.map((item) => {
        const c = structuredClone(item);
        c.id = nextId('obj');
        c.name = `${c.name} Copy`;
        c.x += offset;
        c.y += offset;
        c.parentId = null;
        return c;
      });
      addObjects(clones, true, inPlace ? 'Paste in Place' : 'Paste');
    },
    [clipboard, addObjects]
  );

  const duplicateSelected = useCallback(() => {
    if (selectedObjects.length === 0) return;
    const clones = selectedObjects.map((item) => {
      const c = structuredClone(item);
      c.id = nextId('obj');
      c.name = `${c.name} Copy`;
      c.x += 24;
      c.y += 24;
      c.parentId = null;
      return c;
    });
    addObjects(clones, true, 'Duplicate');
  }, [selectedObjects, addObjects]);

  const selectAll = useCallback(() => {
    const ids: string[] = [];
    for (const l of doc.layers) {
      if (!l.visible || l.locked) continue;
      for (const oid of l.objectIds) {
        const o = doc.objects[oid];
        if (o && o.visible && !o.locked && !o.parentId) {
          ids.push(oid);
        }
      }
    }
    setSelectedIds(ids);
  }, [doc]);

  const deselectAll = useCallback(() => {
    setSelectedIds([]);
    setSelectedAnchor(null);
  }, []);

  const selectInverse = useCallback(() => {
    const current = new Set(selectedIds);
    const ids: string[] = [];
    for (const l of doc.layers) {
      if (!l.visible || l.locked) continue;
      for (const oid of l.objectIds) {
        const o = doc.objects[oid];
        if (o && o.visible && !o.locked && !o.parentId && !current.has(oid)) {
          ids.push(oid);
        }
      }
    }
    setSelectedIds(ids);
  }, [doc, selectedIds]);

  const selectByCriteria = useCallback(
    (mode: 'fill' | 'stroke' | 'appearance' | 'type', targetType?: string) => {
      const ref = selectedObjects[0];
      const ids: string[] = [];
      for (const o of Object.values(doc.objects)) {
        if (!o.visible || o.locked || o.parentId) continue;
        if (mode === 'type' && targetType && o.type === targetType) ids.push(o.id);
        if (!ref) continue;
        if (mode === 'fill' && o.fill.color === ref.fill.color && o.fill.type === ref.fill.type) ids.push(o.id);
        if (mode === 'stroke' && o.stroke.color === ref.stroke.color && o.stroke.type === ref.stroke.type) ids.push(o.id);
        if (
          mode === 'appearance' &&
          o.fill.color === ref.fill.color &&
          o.stroke.color === ref.stroke.color &&
          o.opacity === ref.opacity
        ) {
          ids.push(o.id);
        }
      }
      setSelectedIds(ids);
    },
    [doc.objects, selectedObjects]
  );

  const groupSelected = useCallback(() => {
    if (selectedIds.length < 2) return;
    const objs = selectedIds.map((id) => doc.objects[id]).filter(Boolean);
    const bounds = getSelectionBounds(objs);
    if (!bounds) return;

    const groupId = nextId('grp');
    commitDoc((draft) => {
      const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
      const groupObj = createVectorObject('group', layer.id, {
        id: groupId,
        name: 'Group',
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        fill: createDefaultFill({ type: 'none' }),
        stroke: createDefaultStroke({ type: 'none', width: 0 }),
        childrenIds: [...selectedIds],
      });
      for (const cid of selectedIds) {
        if (draft.objects[cid]) {
          draft.objects[cid].parentId = groupId;
        }
        layer.objectIds = layer.objectIds.filter((oid) => oid !== cid);
      }
      draft.objects[groupId] = groupObj;
      layer.objectIds.push(groupId);
    }, 'Group Objects');
    setSelectedIds([groupId]);
  }, [commitDoc, doc.objects, selectedIds]);

  const ungroupSelected = useCallback(() => {
    const groups = selectedObjects.filter((o) => o.type === 'group' && o.childrenIds?.length);
    if (groups.length === 0) return;
    const releasedIds: string[] = [];
    commitDoc((draft) => {
      for (const grp of groups) {
        const g = draft.objects[grp.id];
        if (!g || !g.childrenIds) continue;
        const layer = draft.layers.find((l) => l.id === g.layerId) ?? draft.layers[0];
        const idx = layer.objectIds.indexOf(g.id);
        const childList = [...g.childrenIds];
        for (const cid of childList) {
          if (draft.objects[cid]) {
            draft.objects[cid].parentId = null;
            releasedIds.push(cid);
          }
        }
        layer.objectIds.splice(Math.max(0, idx), 1, ...childList);
        delete draft.objects[g.id];
      }
    }, 'Ungroup Objects');
    setSelectedIds(releasedIds);
  }, [commitDoc, selectedObjects]);

  const arrangeSelected = useCallback(
    (direction: 'front' | 'forward' | 'backward' | 'back') => {
      if (selectedIds.length === 0) return;
      commitDoc((draft) => {
        for (const layer of draft.layers) {
          const list = [...layer.objectIds];
          for (const id of selectedIds) {
            const idx = list.indexOf(id);
            if (idx === -1) continue;
            list.splice(idx, 1);
            if (direction === 'front') list.push(id);
            else if (direction === 'back') list.unshift(id);
            else if (direction === 'forward') list.splice(Math.min(list.length, idx + 1), 0, id);
            else if (direction === 'backward') list.splice(Math.max(0, idx - 1), 0, id);
          }
          layer.objectIds = list;
        }
      }, `Arrange (${direction})`);
    },
    [commitDoc, selectedIds]
  );

  const expandSelectedToPaths = useCallback(async () => {
    if (selectedIds.length === 0) return;

    // Pre-compute OpenType glyph outlines for any selected text objects
    const textOutlineResults = new Map<string, Awaited<ReturnType<typeof convertTextObjectToGlyphOutlines>>>();
    for (const id of selectedIds) {
      const obj = doc.objects[id];
      if (obj && obj.type === 'text') {
        try {
          const res = await convertTextObjectToGlyphOutlines(obj);
          textOutlineResults.set(id, res);
        } catch {
          // Fallback handled below if font fails
        }
      }
    }

    commitDoc((draft) => {
      for (const id of selectedIds) {
        const obj = draft.objects[id];
        if (!obj) continue;
        if (obj.type === 'text') {
          const textBox = obj.text || 'TEXT';
          const outline = textOutlineResults.get(id);
          if (outline) {
            obj.type = 'path';
            obj.name = `${textBox.slice(0, 14)} (Outlines)`;
            obj.x = outline.x;
            obj.y = outline.y;
            obj.width = outline.width;
            obj.height = outline.height;
            obj.pathData = outline.pathData;
            obj.compoundPaths = outline.compoundPaths;
            obj.isCompoundPath = outline.compoundPaths.length > 1;
          } else {
            const w = Math.max(40, obj.width);
            const h = Math.max(24, obj.height);
            obj.type = 'path';
            obj.name = `${textBox.slice(0, 14)} (Outlined)`;
            obj.pathData = shapeToPathData({ ...obj, type: 'rect', width: w, height: h, rx: 4, ry: 4 });
          }
          continue;
        }
        if (obj.type === 'rect' || obj.type === 'ellipse' || obj.type === 'polygon' || obj.type === 'star' || obj.type === 'line') {
          obj.pathData = shapeToPathData(obj);
          obj.type = 'path';
          obj.name = `${obj.name} (Expanded)`;
        }
      }
    }, 'Expand to Paths');
    setStatusMessage('Expanded selection to editable Bezier vector paths');
  }, [commitDoc, doc.objects, selectedIds]);

  const applyPathfinder = useCallback(
    (op: PathfinderOp) => {
      if (selectedObjects.length < 2) {
        setStatusMessage('Select at least 2 overlapping shapes to use Pathfinder.');
        return;
      }
      const pieces = runPathfinderOperation(selectedObjects, op);
      if (pieces.length === 0) {
        setStatusMessage('Pathfinder produced no overlapping geometry.');
        return;
      }
      const newIds: string[] = [];
      commitDoc((draft) => {
        const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
        const removeSet = new Set(selectedIds);
        for (const id of removeSet) {
          delete draft.objects[id];
        }
        layer.objectIds = layer.objectIds.filter((oid) => !removeSet.has(oid));

        for (const piece of pieces) {
          const obj = createVectorObject('path', layer.id, {
            name: `Pathfinder ${op}`,
            x: piece.x,
            y: piece.y,
            width: piece.width,
            height: piece.height,
            pathData: piece.pathData,
            compoundPaths: piece.compoundPaths,
            isCompoundPath: piece.isCompoundPath,
            fill: piece.outlineOnly ? createDefaultFill({ type: 'none' }) : structuredClone(piece.sourceStyleObj.fill),
            stroke: piece.outlineOnly
              ? createDefaultStroke({ color: piece.sourceStyleObj.fill.color || '#0F172A', width: 2 })
              : structuredClone(piece.sourceStyleObj.stroke),
            opacity: piece.sourceStyleObj.opacity,
          });
          draft.objects[obj.id] = obj;
          layer.objectIds.push(obj.id);
          newIds.push(obj.id);
        }
      }, `Pathfinder: ${op}`);
      setSelectedIds(newIds);
      setStatusMessage(`Applied Pathfinder ${op}`);
    },
    [commitDoc, selectedIds, selectedObjects]
  );

  const alignSelected = useCallback(
    (mode: AlignMode, toArtboard: boolean) => {
      if (selectedObjects.length === 0) return;
      const target =
        toArtboard || selectedObjects.length === 1
          ? { x: activeArtboard.x, y: activeArtboard.y, width: activeArtboard.width, height: activeArtboard.height }
          : getSelectionBounds(selectedObjects);
      if (!target) return;
      const updates = computeAlignedPositions(selectedObjects, mode, target);
      commitDoc((draft) => {
        for (const [id, pos] of Object.entries(updates)) {
          if (draft.objects[id] && !draft.objects[id].locked) {
            draft.objects[id].x = Math.round(pos.x);
            draft.objects[id].y = Math.round(pos.y);
          }
        }
      }, `Align ${mode}`);
    },
    [activeArtboard, commitDoc, selectedObjects]
  );

  const distributeSelected = useCallback(
    (mode: DistributeMode) => {
      if (selectedObjects.length < 3) {
        setStatusMessage('Select at least 3 objects to distribute spacing.');
        return;
      }
      const updates = computeDistributedPositions(selectedObjects, mode);
      commitDoc((draft) => {
        for (const [id, pos] of Object.entries(updates)) {
          if (draft.objects[id] && !draft.objects[id].locked) {
            draft.objects[id].x = Math.round(pos.x);
            draft.objects[id].y = Math.round(pos.y);
          }
        }
      }, `Distribute ${mode}`);
    },
    [commitDoc, selectedObjects]
  );

  const applyColorPaletteToSelection = useCallback(
    (colors: string[]) => {
      if (colors.length === 0) return;
      const targets = selectedObjects.length > 0 ? selectedObjects : Object.values(doc.objects);
      if (targets.length === 0) return;
      commitDoc((draft) => {
        targets.forEach((t, idx) => {
          const obj = draft.objects[t.id];
          if (obj && !obj.locked) {
            obj.fill = { type: 'solid', color: colors[idx % colors.length] };
          }
        });
      }, 'Apply Color Palette');
      setStatusMessage('Applied color palette');
    },
    [commitDoc, doc.objects, selectedObjects]
  );

  const applyGradientPreset = useCallback(
    (gradient: GradientDef) => {
      commitDoc((draft) => {
        draft.gradients[gradient.id] = structuredClone(gradient);
        for (const id of selectedIds) {
          const obj = draft.objects[id];
          if (obj && !obj.locked) {
            obj.fill = {
              type: 'gradient',
              color: gradient.stops[0]?.color ?? '#38BDF8',
              gradientId: gradient.id,
            };
          }
        }
      }, `Apply Gradient: ${gradient.name}`);
    },
    [commitDoc, selectedIds]
  );

  const lockSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    commitDoc((draft) => {
      for (const id of selectedIds) {
        if (draft.objects[id]) draft.objects[id].locked = true;
      }
    }, 'Lock Objects');
    setSelectedIds([]);
  }, [commitDoc, selectedIds]);

  const unlockAll = useCallback(() => {
    commitDoc((draft) => {
      for (const obj of Object.values(draft.objects)) {
        obj.locked = false;
      }
      for (const layer of draft.layers) {
        layer.locked = false;
      }
    }, 'Unlock All');
  }, [commitDoc]);

  const hideSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    commitDoc((draft) => {
      for (const id of selectedIds) {
        if (draft.objects[id]) draft.objects[id].visible = false;
      }
    }, 'Hide Objects');
    setSelectedIds([]);
  }, [commitDoc, selectedIds]);

  const showAll = useCallback(() => {
    commitDoc((draft) => {
      for (const obj of Object.values(draft.objects)) {
        obj.visible = true;
      }
      for (const layer of draft.layers) {
        layer.visible = true;
      }
    }, 'Show All');
  }, [commitDoc]);

  const createClippingMask = useCallback(() => {
    if (selectedIds.length < 2) {
      setStatusMessage('Select 2+ objects (top shape acts as mask).');
      return;
    }
    groupSelected();
    commitDoc((draft) => {
      const grpId = Object.keys(draft.objects).find((k) => draft.objects[k].type === 'group' && draft.objects[k].childrenIds?.includes(selectedIds[0]));
      if (grpId && draft.objects[grpId]) {
        draft.objects[grpId].isClippingMask = true;
        draft.objects[grpId].name = 'Clipping Group';
      }
    }, 'Make Clipping Mask');
  }, [commitDoc, groupSelected, selectedIds]);

  const makeCompoundPath = useCallback(() => {
    if (selectedObjects.length < 2) {
      setStatusMessage('Select 2+ paths or shapes to combine into a compound path.');
      return;
    }
    const bounds = getSelectionBounds(selectedObjects);
    if (!bounds) return;
    const compoundId = nextId('cmp');
    commitDoc((draft) => {
      const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
      const subPaths = selectedObjects.map((o) => {
        const pd = shapeToPathData(o);
        return {
          closed: pd.closed,
          points: pd.points.map((pt) => ({
            ...pt,
            x: pt.x + (o.x - bounds.x),
            y: pt.y + (o.y - bounds.y),
          })),
        };
      });
      const base = selectedObjects[0];
      const cmp = createVectorObject('path', layer.id, {
        id: compoundId,
        name: 'Compound Path',
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        pathData: subPaths[0],
        compoundPaths: subPaths,
        isCompoundPath: true,
        fill: structuredClone(base.fill),
        stroke: structuredClone(base.stroke),
      });
      const removeSet = new Set(selectedIds);
      for (const rid of removeSet) delete draft.objects[rid];
      layer.objectIds = layer.objectIds.filter((oid) => !removeSet.has(oid));
      draft.objects[compoundId] = cmp;
      layer.objectIds.push(compoundId);
    }, 'Make Compound Path');
    setSelectedIds([compoundId]);
  }, [commitDoc, selectedIds, selectedObjects]);

  // Layer actions
  const addLayer = useCallback(() => {
    const lid = nextId('lyr');
    commitDoc((draft) => {
      const colors = ['#38BDF8', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];
      const newLayer: Layer = {
        id: lid,
        name: `Layer ${draft.layers.length + 1}`,
        visible: true,
        locked: false,
        color: colors[draft.layers.length % colors.length],
        expanded: true,
        objectIds: [],
      };
      draft.layers.unshift(newLayer);
      draft.activeLayerId = lid;
    }, 'New Layer');
  }, [commitDoc]);

  const deleteLayer = useCallback(
    (layerId: string) => {
      if (doc.layers.length <= 1) return;
      commitDoc((draft) => {
        const target = draft.layers.find((l) => l.id === layerId);
        if (target) {
          for (const oid of target.objectIds) {
            delete draft.objects[oid];
          }
        }
        draft.layers = draft.layers.filter((l) => l.id !== layerId);
        if (draft.activeLayerId === layerId) {
          draft.activeLayerId = draft.layers[0].id;
        }
      }, 'Delete Layer');
    },
    [commitDoc, doc.layers.length]
  );

  const duplicateLayer = useCallback(
    (layerId: string) => {
      commitDoc((draft) => {
        const src = draft.layers.find((l) => l.id === layerId);
        if (!src) return;
        const newLid = nextId('lyr');
        const newObjectIds: string[] = [];
        for (const oid of src.objectIds) {
          const o = draft.objects[oid];
          if (!o) continue;
          const clone = structuredClone(o);
          clone.id = nextId('obj');
          clone.layerId = newLid;
          draft.objects[clone.id] = clone;
          newObjectIds.push(clone.id);
        }
        const cloneLayer: Layer = {
          ...structuredClone(src),
          id: newLid,
          name: `${src.name} Copy`,
          objectIds: newObjectIds,
        };
        const idx = draft.layers.findIndex((l) => l.id === layerId);
        draft.layers.splice(idx, 0, cloneLayer);
        draft.activeLayerId = newLid;
      }, 'Duplicate Layer');
    },
    [commitDoc]
  );

  // Anchor editing operations
  const modifyAnchor = useCallback(
    (action: 'add' | 'delete' | 'convert' | 'smooth' | 'split', objId: string, pointOrSegIndex: number) => {
      commitDoc((draft) => {
        const obj = draft.objects[objId];
        if (!obj || obj.locked) return;
        let pd = obj.pathData ?? shapeToPathData(obj);
        if (action === 'add') {
          pd = addAnchorAtSegment(pd, pointOrSegIndex, 0.5);
        } else if (action === 'delete') {
          pd = deleteAnchorAt(pd, pointOrSegIndex);
        } else if (action === 'convert') {
          pd = {
            ...pd,
            points: pd.points.map((pt, i) => (i === pointOrSegIndex ? toggleAnchorPointType(pt) : pt)),
          };
        } else if (action === 'smooth') {
          pd = { ...pd, points: smoothPathPoints(pd.points, 2) };
        } else if (action === 'split') {
          const parts = splitPathAtSegment(pd, pointOrSegIndex);
          pd = parts[0];
          if (parts[1]) {
            const norm2 = normalizePathToOrigin(parts[1]);
            const secondObj = createVectorObject('path', obj.layerId, {
              name: `${obj.name} Split`,
              x: obj.x + norm2.offsetX,
              y: obj.y + norm2.offsetY,
              width: norm2.width,
              height: norm2.height,
              pathData: norm2.normalized,
              fill: structuredClone(obj.fill),
              stroke: structuredClone(obj.stroke),
            });
            draft.objects[secondObj.id] = secondObj;
            const lyr = draft.layers.find((l) => l.id === obj.layerId);
            lyr?.objectIds.push(secondObj.id);
          }
        }
        const norm = normalizePathToOrigin(pd);
        obj.type = 'path';
        obj.x += norm.offsetX;
        obj.y += norm.offsetY;
        obj.width = norm.width;
        obj.height = norm.height;
        obj.pathData = norm.normalized;
      }, `Anchor ${action}`);
    },
    [commitDoc]
  );

  // Artboard operations
  const addArtboard = useCallback(
    (width = 1080, height = 1080, name?: string) => {
      const id = nextId('ab');
      commitDoc((draft) => {
        const last = draft.artboards[draft.artboards.length - 1];
        const nextX = last ? last.x + last.width + 120 : 0;
        const ab: Artboard = {
          id,
          name: name ?? `Artboard ${draft.artboards.length + 1}`,
          x: nextX,
          y: last ? last.y : 0,
          width,
          height,
          background: 'white',
        };
        draft.artboards.push(ab);
        draft.activeArtboardId = id;
      }, 'Add Artboard');
    },
    [commitDoc]
  );

  const saveCurrentProject = useCallback(async () => {
    await saveProjectToStore(doc);
    setStatusMessage(`Saved "${doc.name}" locally`);
  }, [doc]);

  const togglePanel = useCallback((panelId: PanelId) => {
    setOpenPanels((prev) =>
      prev.includes(panelId) ? prev.filter((p) => p !== panelId) : [...prev, panelId]
    );
    setActiveRightPanel(panelId);
  }, []);

  const resetWorkspace = useCallback(() => {
    setOpenPanels(['properties', 'layers', 'color', 'swatches', 'stroke', 'align', 'pathfinder', 'gradient']);
    setActiveRightPanel('properties');
    setPreferences((p) => ({ ...p, workspaceMode: 'standard' }));
    setView((v) => ({ ...v, zoom: 0.62, panX: 0, panY: 0, presentationMode: false }));
  }, []);

  const zoomToFit = useCallback(() => {
    const ab = activeArtboard;
    if (!ab) return;
    const availW = Math.max(300, window.innerWidth - (preferences.workspaceMode === 'beginner' ? 320 : 420));
    const availH = Math.max(300, window.innerHeight - 160);
    const z = Math.min(availW / ab.width, availH / ab.height) * 0.85;
    setView((v) => ({ ...v, zoom: Math.max(0.05, Math.min(8, Number(z.toFixed(2)))), panX: 0, panY: 0 }));
  }, [activeArtboard, preferences.workspaceMode]);

  const zoomToSelection = useCallback(() => {
    const bounds = getSelectionBounds(selectedObjects);
    if (!bounds) {
      zoomToFit();
      return;
    }
    const availW = Math.max(300, window.innerWidth - 440);
    const availH = Math.max(300, window.innerHeight - 200);
    const z = Math.min(availW / bounds.width, availH / bounds.height) * 0.7;
    setView((v) => ({ ...v, zoom: Math.max(0.1, Math.min(16, Number(z.toFixed(2)))) }));
  }, [selectedObjects, zoomToFit]);

  return {
    doc,
    setDoc,
    commitDoc,
    mutateDocSilent,
    pushCurrentSnapshotToHistory,
    replaceDocument,
    history,
    historyIndex,
    undo,
    redo,
    jumpToHistory,
    selectedIds,
    setSelectedIds,
    selectedObjects,
    selectedAnchor,
    setSelectedAnchor,
    selectedAnchors,
    setSelectedAnchors,
    activeTool,
    setActiveTool,
    toolOptions,
    setToolOptions,
    preferences,
    setPreferences,
    view,
    setView,
    openPanels,
    setOpenPanels,
    activeRightPanel,
    setActiveRightPanel,
    togglePanel,
    resetWorkspace,
    statusMessage,
    setStatusMessage,
    activeArtboard,
    addObjects,
    updateSelectedObjects,
    deleteSelected,
    copySelected,
    cutSelected,
    pasteClipboard,
    duplicateSelected,
    selectAll,
    deselectAll,
    selectInverse,
    selectByCriteria,
    groupSelected,
    ungroupSelected,
    arrangeSelected,
    expandSelectedToPaths,
    applyPathfinder,
    alignSelected,
    distributeSelected,
    applyColorPaletteToSelection,
    applyGradientPreset,
    lockSelected,
    unlockAll,
    hideSelected,
    showAll,
    createClippingMask,
    makeCompoundPath,
    addLayer,
    deleteLayer,
    duplicateLayer,
    modifyAnchor,
    addArtboard,
    saveCurrentProject,
    zoomToFit,
    zoomToSelection,
    resetPreferences: () => setPreferences(DEFAULT_PREFERENCES),
  };
}
