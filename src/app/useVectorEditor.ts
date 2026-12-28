import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PathfinderOp, PathfinderResult, runPathfinderOperation } from '../engine/booleanOps';
import { ShapeBuilderMode } from '../engine/shapeBuilderEngine';
import { convertTextObjectToGlyphOutlines } from '../engine/fontOutlineEngine';
import {
  AlignMode,
  DistributeMode,
  computeAlignedPositions,
  computeDistributedPositions,
  computeDistributedSpacingPositions,
  createDefaultFill,
  createDefaultStroke,
  createNewDocument,
  createVectorObject,
  getSelectionBounds,
} from '../engine/documentFactory';
import {
  addAnchorAtSegment,
  addMidpointAnchorsToPath,
  alignAnchorPointsOnPath,
  applyCornerRadiusToPath,
  applySmoothToAnchor,
  averageAnchorPointsOnPath,
  computePathBoundingBox,
  deleteAnchorAt,
  deleteSelectedAnchorsOnPath,
  distributeAnchorPointsOnPath,
  generateBlendObjects,
  joinOpenObjects,
  nextId,
  normalizePathToOrigin,
  nudgeAnchorPointsOnPath,
  offsetPathData,
  outlineObjectStroke,
  retractAnchorHandlesOnPath,
  reversePathDirection,
  setAnchorPointTypeOnPath,
  setFirstVertexOnPath,
  shapeToPathData,
  simplifyPathData,
  smoothPathPoints,
  splitObjectBoundsIntoGrid,
  splitPathAtSegment,
  splitPathAtVertex,
  toggleAnchorPointType,
  togglePathClosed,
  updateAnchorVertexOnPath,
} from '../engine/pathEngine';
import {
  BUILTIN_GRAPHIC_STYLES,
  expandAppearanceToVectorObjects,
  extractGraphicStyleFromObject,
} from '../engine/appearanceStackEngine';
import {
  buildLivePaintRegionsFromObjects,
  expandLivePaintGroupToObjects,
} from '../engine/livePaintEngine';
import { createPatternFromObjects } from '../engine/patternEngine';
import { propagateGlobalSwatchToDoc } from '../engine/recolorEngine';
import { DEFAULT_PERSPECTIVE_SETTINGS } from '../engine/perspectiveEngine';
import {
  computeCenteredArtboardFitZoom,
  computeCenteredArtboardView,
  computeCenteredPanForBounds,
  estimateCanvasViewportSize,
} from '../engine/viewportCulling';
import { runSimplifyOffThread } from '../engine/geometryWorkerBridge';
import { QrErrorCorrectionLevel, QrModuleStyle } from '../engine/qrEngine';
import { VectorGridPattern } from '../engine/vectorGridEngine';
import {
  applyWarpEnvelopeToPath,
  mutateDocCopyOnWrite,
} from '../engine/advancedToolsEngine';
import {
  PathDistortEffectType,
  PathDistortOptions,
  applyPathDistortEffectToObject,
} from '../engine/pathEffectsEngine';
import {
  createRichDataGraphObjects,
  detectGroupPathCrossings,
  expandRepeatGroupToObjects,
  generateBlendObjectsAlongSpine,
  runVectorMasterScript,
} from '../engine/universalStudioEngine';
import {
  AnchorPoint,
  ArrowHeadType,
  Artboard,
  EditorPreferences,
  GradientDef,
  GraphChartType,
  GraphChartData,
  GraphicStyleDef,
  HistoryEntry,
  Layer,
  LiquifyMode,
  PanelId,
  PatternTileMode,
  SymbolDef,
  SymbolStampPreset,
  ToolId,
  VectorDocument,
  VectorObject,
  ViewSettings,
  WarpPresetId,
  WorkspaceMode,
} from '../engine/types';
import {
  DEFAULT_PREFERENCES,
  loadAutosaveRecovery,
  loadPreferences,
  saveAutosaveRecovery,
  savePreferences,
  saveProjectToStore,
  scheduleAutosaveRecovery,
} from '../storage/projectStorage';

export type DrawMode = 'normal' | 'behind' | 'inside';

export interface ToolOptions {
  polygonSides: number;
  starSpikes: number;
  cornerRadius: number;
  smoothTension: number;
  selectedShapePresetId: string;
  calloutArrowStyle: ArrowHeadType;
  repeatRows: number;
  repeatCols: number;
  repeatGap: number;
  strokeWidth: number;
  brushSize: number;
  defaultFill: string;
  defaultStroke: string;
  defaultFillNone?: boolean;
  defaultStrokeNone?: boolean;
  defaultDashArray: number[];
  defaultLineCap: 'butt' | 'round' | 'square';
  defaultOpacity: number;
  drawMode: DrawMode;
  qrText: string;
  qrEcc: QrErrorCorrectionLevel;
  qrStyle: QrModuleStyle;
  qrMargin: number;
  qrFgColor: string;
  qrBgColor: string;
  qrTransparentBg: boolean;
  qrSize: number;
  magicWandTolerance: number;
  magicWandMatchStroke: boolean;
  symbolPreset: SymbolStampPreset;
  symbolSize: number;
  graphType: GraphChartType;
  graphValues: string;
  blendSteps: number;
  brushTaper: 'none' | 'taper-both' | 'calligraphic';
  meshGridSize: 2 | 3 | 4;
  eraserSize: number;
  vectorGridPattern: VectorGridPattern;
  vectorGridCols: number;
  vectorGridRows: number;
  vectorGridDotRadius: number;
  vectorGridIncludeBorder: boolean;
  liquifyMode: LiquifyMode;
  liquifyRadius: number;
  liquifyStrength: number;
  shapeBuilderMode: ShapeBuilderMode;
  shapeBuilderUseFill: boolean;
}

interface ClipboardTree {
  roots: string[];
  objects: Record<string, VectorObject>;
}

function cloneSubtreeForPaste(
  tree: ClipboardTree,
  offset: number
): { rootIds: string[]; items: VectorObject[] } {
  const idMap = new Map<string, string>();
  const allClones: Record<string, VectorObject> = {};

  for (const oldId of Object.keys(tree.objects)) {
    const src = tree.objects[oldId];
    const cloned = structuredClone(src);
    const newId = nextId(src.type === 'group' ? 'grp' : 'obj');
    idMap.set(oldId, newId);
    cloned.id = newId;
    allClones[oldId] = cloned;
  }

  for (const oldId of Object.keys(allClones)) {
    const cloned = allClones[oldId];
    const isRoot = tree.roots.includes(oldId);
    if (isRoot) {
      cloned.name = `${cloned.name} Copy`;
      cloned.x += offset;
      cloned.y += offset;
      cloned.parentId = null;
    } else if (cloned.parentId) {
      cloned.parentId = idMap.get(cloned.parentId) ?? null;
    }
    if (cloned.childrenIds?.length) {
      cloned.childrenIds = cloned.childrenIds.map((cid) => idMap.get(cid) ?? cid);
    }
  }

  return {
    rootIds: tree.roots.map((rid) => idMap.get(rid)!).filter(Boolean),
    items: Object.values(allClones),
  };
}

function collectObjectTreeFromDoc(
  selected: VectorObject[],
  allObjects: Record<string, VectorObject>
): ClipboardTree {
  const captured: Record<string, VectorObject> = {};
  const visit = (obj: VectorObject) => {
    if (captured[obj.id]) return;
    captured[obj.id] = structuredClone(obj);
    if (obj.childrenIds?.length) {
      for (const cid of obj.childrenIds) {
        const child = allObjects[cid];
        if (child) visit(child);
      }
    }
  };
  for (const root of selected) {
    visit(root);
  }
  return {
    roots: selected.map((o) => o.id),
    objects: captured,
  };
}

export function useVectorEditor() {
  const [initialDoc] = useState<VectorDocument>(() => {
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

  const [doc, setDoc] = useState<VectorDocument>(initialDoc);
  const [history, setHistory] = useState<HistoryEntry[]>(() => [
    {
      id: nextId('hist'),
      label: 'Initial Document',
      timestamp: Date.now(),
      snapshot: structuredClone(initialDoc),
    },
  ]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const docRef = useRef<VectorDocument>(doc);
  const historyRef = useRef<HistoryEntry[]>(history);
  const historyIndexRef = useRef<number>(historyIndex);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedAnchor, setSelectedAnchor] = useState<{ objId: string; pointIndex: number } | null>(null);
  const [selectedAnchors, setSelectedAnchors] = useState<Array<{ objId: string; pointIndex: number }>>([]);
  const [clipboard, setClipboard] = useState<ClipboardTree | null>(null);

  const [activeTool, setActiveTool] = useState<ToolId>('select');
  const [toolOptions, setToolOptions] = useState<ToolOptions>({
    polygonSides: 6,
    starSpikes: 5,
    cornerRadius: 16,
    smoothTension: 0.35,
    selectedShapePresetId: 'sh_shield',
    calloutArrowStyle: 'arrow',
    repeatRows: 2,
    repeatCols: 3,
    repeatGap: 24,
    strokeWidth: 2,
    brushSize: 8,
    defaultFill: '#38BDF8',
    defaultStroke: '#0F172A',
    defaultFillNone: false,
    defaultStrokeNone: false,
    defaultDashArray: [],
    defaultLineCap: 'round',
    defaultOpacity: 1,
    drawMode: 'normal',
    qrText: 'https://vectormaster.studio',
    qrEcc: 'M',
    qrStyle: 'square',
    qrMargin: 2,
    qrFgColor: '#0F172A',
    qrBgColor: '#FFFFFF',
    qrTransparentBg: false,
    qrSize: 220,
    magicWandTolerance: 22,
    magicWandMatchStroke: false,
    symbolPreset: 'sparkle',
    symbolSize: 56,
    graphType: 'bar',
    graphValues: '42, 72, 56, 94',
    blendSteps: 5,
    brushTaper: 'none',
    meshGridSize: 2,
    eraserSize: 16,
    vectorGridPattern: 'lines',
    vectorGridCols: 6,
    vectorGridRows: 6,
    vectorGridDotRadius: 4,
    vectorGridIncludeBorder: true,
    liquifyMode: 'twirl',
    liquifyRadius: 36,
    liquifyStrength: 0.4,
    shapeBuilderMode: 'merge',
    shapeBuilderUseFill: false,
  });
  const drawModeRef = useRef<DrawMode>('normal');
  drawModeRef.current = toolOptions.drawMode;
  const selectedIdsRef = useRef<string[]>([]);
  selectedIdsRef.current = selectedIds;

  const [preferences, setPreferences] = useState<EditorPreferences>(() => loadPreferences());
  const [view, setView] = useState<ViewSettings>(() => {
    const ab = initialDoc.artboards.find((a) => a.id === initialDoc.activeArtboardId) ?? initialDoc.artboards[0];
    const vp =
      typeof window !== 'undefined'
        ? estimateCanvasViewportSize(window.innerWidth, window.innerHeight, preferences.workspaceMode, true)
        : { width: 1080, height: 720 };
    const centered = ab
      ? computeCenteredArtboardView(ab, vp.width, vp.height)
      : { zoom: 0.62, panX: 0, panY: 0 };
    return {
      zoom: centered.zoom,
      panX: 0,
      panY: 0,
      showRulers: true,
    showGuides: true,
    lockGuides: false,
    showSmartGuides: true,
    showGrid: false,
    snapToGrid: false,
    snapToPoint: true,
    snapToObject: true,
    snapToGuides: true,
    snapEndpoints: true,
    snapMidpoints: true,
    snapCenters: true,
    snapIntersections: true,
    snapPerpendicular: true,
    snapVertices: true,
    snapNearest: false,
    polarEnabled: true,
    polarPreset: '30-45-60-75-90',
    perspective: { ...DEFAULT_PERSPECTIVE_SETTINGS },
    showEdges: true,
    presentationMode: false,
    viewMode: 'preview',
      livePaintGapSize: 'medium',
    };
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
  const [panelFocusNonce, setPanelFocusNonce] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('Ready');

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
      saveAutosaveRecovery(docRef.current);
    }, ms);
    return () => window.clearInterval(timer);
  }, [preferences.autoSaveIntervalSec]);

  const [liveSyncEnabled, setLiveSyncEnabled] = useState<boolean>(false);
  const liveSyncSenderRef = useRef<string>(nextId('tab'));
  const liveSyncChannelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (!liveSyncEnabled || typeof BroadcastChannel === 'undefined') {
      liveSyncChannelRef.current?.close();
      liveSyncChannelRef.current = null;
      return;
    }
    const ch = new BroadcastChannel('vector-master-sync-v1');
    liveSyncChannelRef.current = ch;
    ch.onmessage = (ev: MessageEvent<{ senderId?: string; doc?: VectorDocument }>) => {
      const payload = ev.data;
      if (!payload || payload.senderId === liveSyncSenderRef.current || !payload.doc) return;
      if (payload.doc.id !== docRef.current.id) return;
      const incoming = payload.doc;
      docRef.current = incoming;
      setDoc(incoming);
      setStatusMessage('Synced update from linked studio tab');
    };
    return () => {
      ch.close();
      if (liveSyncChannelRef.current === ch) liveSyncChannelRef.current = null;
    };
  }, [liveSyncEnabled]);

  const broadcastSyncIfEnabled = useCallback((nextDoc: VectorDocument) => {
    if (liveSyncChannelRef.current) {
      try {
        liveSyncChannelRef.current.postMessage({
          senderId: liveSyncSenderRef.current,
          doc: nextDoc,
        });
      } catch {
        // Ignore non-cloneable channel errors
      }
    }
  }, []);

  const commitDoc = useCallback((updater: (draft: VectorDocument) => void, label = 'Edit') => {
    const draft = structuredClone(docRef.current);
    updater(draft);
    draft.updatedAt = new Date().toISOString();

    const truncated = historyRef.current.slice(0, historyIndexRef.current + 1);
    const nextEntry: HistoryEntry = {
      id: nextId('hist'),
      label,
      timestamp: Date.now(),
      snapshot: structuredClone(draft),
    };
    const combined = [...truncated, nextEntry].slice(-60);
    const nextIdx = combined.length - 1;

    docRef.current = draft;
    historyRef.current = combined;
    historyIndexRef.current = nextIdx;

    setDoc(draft);
    setHistory(combined);
    setHistoryIndex(nextIdx);
    scheduleAutosaveRecovery(draft);
    broadcastSyncIfEnabled(draft);
  }, [broadcastSyncIfEnabled]);

  // Live preview mutation without pushing history: Copy-on-Write clones only touched objects (O(1) drag frames)
  const mutateDocSilent = useCallback((updater: (draft: VectorDocument) => void) => {
    const draft = mutateDocCopyOnWrite(docRef.current, updater);
    docRef.current = draft;
    setDoc(draft);
  }, []);

  const pushCurrentSnapshotToHistory = useCallback((label: string) => {
    const current = structuredClone(docRef.current);
    current.updatedAt = new Date().toISOString();
    docRef.current = current;

    const truncated = historyRef.current.slice(0, historyIndexRef.current + 1);
    const nextEntry: HistoryEntry = {
      id: nextId('hist'),
      label,
      timestamp: Date.now(),
      snapshot: structuredClone(current),
    };
    const combined = [...truncated, nextEntry].slice(-60);
    const nextIdx = combined.length - 1;

    historyRef.current = combined;
    historyIndexRef.current = nextIdx;

    setDoc(current);
    setHistory(combined);
    setHistoryIndex(nextIdx);
    scheduleAutosaveRecovery(current);
    broadcastSyncIfEnabled(current);
  }, [broadcastSyncIfEnabled]);

  const undo = useCallback(() => {
    const curIdx = historyIndexRef.current;
    if (curIdx <= 0) return;
    const targetIdx = curIdx - 1;
    const target = historyRef.current[targetIdx];
    if (target) {
      const snap = structuredClone(target.snapshot);
      const undoneLabel = historyRef.current[curIdx]?.label ?? '';
      docRef.current = snap;
      historyIndexRef.current = targetIdx;
      setDoc(snap);
      setHistoryIndex(targetIdx);
      setSelectedIds([]);
      setSelectedAnchor(null);
      setSelectedAnchors([]);
      scheduleAutosaveRecovery(snap);
      broadcastSyncIfEnabled(snap);
      setStatusMessage(`Undid: ${undoneLabel}`);
    }
  }, [broadcastSyncIfEnabled]);

  const redo = useCallback(() => {
    const curIdx = historyIndexRef.current;
    if (curIdx >= historyRef.current.length - 1) return;
    const targetIdx = curIdx + 1;
    const target = historyRef.current[targetIdx];
    if (target) {
      const snap = structuredClone(target.snapshot);
      docRef.current = snap;
      historyIndexRef.current = targetIdx;
      setDoc(snap);
      setHistoryIndex(targetIdx);
      setSelectedIds([]);
      setSelectedAnchor(null);
      setSelectedAnchors([]);
      scheduleAutosaveRecovery(snap);
      broadcastSyncIfEnabled(snap);
      setStatusMessage(`Redid: ${target.label}`);
    }
  }, [broadcastSyncIfEnabled]);

  const jumpToHistory = useCallback((idx: number) => {
    if (idx < 0 || idx >= historyRef.current.length) return;
    const snap = structuredClone(historyRef.current[idx].snapshot);
    docRef.current = snap;
    historyIndexRef.current = idx;
    setDoc(snap);
    setHistoryIndex(idx);
    setSelectedIds([]);
    setSelectedAnchor(null);
    setSelectedAnchors([]);
    scheduleAutosaveRecovery(snap);
    broadcastSyncIfEnabled(snap);
  }, [broadcastSyncIfEnabled]);

  const activeArtboard = useMemo(
    () => doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0],
    [doc.artboards, doc.activeArtboardId]
  );

  const selectedObjects = useMemo(
    () => selectedIds.map((id) => doc.objects[id]).filter(Boolean),
    [doc.objects, selectedIds]
  );

  const replaceDocument = useCallback((newDoc: VectorDocument, label = 'Open Document') => {
    const snap = structuredClone(newDoc);
    const initHist: HistoryEntry[] = [
      {
        id: nextId('hist'),
        label,
        timestamp: Date.now(),
        snapshot: structuredClone(snap),
      },
    ];
    docRef.current = snap;
    historyRef.current = initHist;
    historyIndexRef.current = 0;
    setDoc(snap);
    setSelectedIds([]);
    setSelectedAnchor(null);
    setSelectedAnchors([]);
    setHistory(initHist);
    setHistoryIndex(0);
    const ab = snap.artboards.find((a) => a.id === snap.activeArtboardId) ?? snap.artboards[0];
    if (ab) {
      setView((v) => {
        const rulerOffset = v.showRulers ? 24 : 0;
        let vp =
          typeof window !== 'undefined'
            ? estimateCanvasViewportSize(window.innerWidth, window.innerHeight, preferences.workspaceMode, v.showRulers)
            : { width: 1080, height: 720 };
        if (typeof document !== 'undefined') {
          const el = document.querySelector('[data-vm-canvas-viewport="true"]');
          if (el) {
            const rect = el.getBoundingClientRect();
            if (rect.width >= 120 && rect.height >= 120) {
              vp = {
                width: Math.max(120, rect.width - rulerOffset),
                height: Math.max(120, rect.height - rulerOffset),
              };
            }
          }
        }
        const centered = computeCenteredArtboardView(ab, vp.width, vp.height);
        return { ...v, zoom: centered.zoom, panX: 0, panY: 0 };
      });
    } else {
      setView((v) => ({ ...v, panX: 0, panY: 0 }));
    }
    saveAutosaveRecovery(snap);
    setStatusMessage(`Opened "${snap.name}"`);
  }, [preferences.workspaceMode]);

  const hydrateTabState = useCallback(
    (tabState: {
      doc: VectorDocument;
      history: HistoryEntry[];
      historyIndex: number;
      selectedIds: string[];
      view: ViewSettings;
    }) => {
      const snapDoc = structuredClone(tabState.doc);
      const snapHist = tabState.history.length
        ? tabState.history
        : [
            {
              id: nextId('hist'),
              label: snapDoc.name,
              timestamp: Date.now(),
              snapshot: structuredClone(snapDoc),
            },
          ];
      const clampedIdx = Math.max(0, Math.min(snapHist.length - 1, tabState.historyIndex));
      docRef.current = snapDoc;
      historyRef.current = snapHist;
      historyIndexRef.current = clampedIdx;
      setDoc(snapDoc);
      setHistory(snapHist);
      setHistoryIndex(clampedIdx);
      setSelectedIds(tabState.selectedIds);
      setSelectedAnchor(null);
      setSelectedAnchors([]);
      setView(tabState.view);
      saveAutosaveRecovery(snapDoc);
      setStatusMessage(`Switched to "${snapDoc.name}"`);
    },
    []
  );

  const addObjects = useCallback(
    (items: VectorObject[], selectNew = true, label = 'Add Object') => {
      if (items.length === 0) return;
      const mode = drawModeRef.current;
      const anchorSelId = selectedIdsRef.current[0];
      let createdClipId: string | null = null;

      commitDoc((draft) => {
        const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];

        if (mode === 'inside' && items.length === 1 && anchorSelId && draft.objects[anchorSelId] && !items[0].parentId) {
          const target = draft.objects[anchorSelId];
          const item = items[0];
          item.layerId = target.layerId || layer.id;

          if (target.type === 'group' && target.isClippingMask && target.childrenIds && target.childrenIds.length >= 2) {
            item.parentId = target.id;
            item.x -= target.x;
            item.y -= target.y;
            draft.objects[item.id] = item;
            // Insert just before the mask path (last child)
            target.childrenIds.splice(target.childrenIds.length - 1, 0, item.id);
            return;
          }

          if (target.type !== 'group' && !target.parentId) {
            const targetLayer = draft.layers.find((l) => l.id === target.layerId) ?? layer;
            const grpId = nextId('grp');
            const minX = Math.min(target.x, item.x);
            const minY = Math.min(target.y, item.y);
            const maxX = Math.max(target.x + target.width, item.x + item.width);
            const maxY = Math.max(target.y + target.height, item.y + item.height);

            target.parentId = grpId;
            target.x -= minX;
            target.y -= minY;
            item.parentId = grpId;
            item.x -= minX;
            item.y -= minY;
            draft.objects[item.id] = item;

            const clipGrp = createVectorObject('group', targetLayer.id, {
              id: grpId,
              name: `${target.name} (Draw Inside)`,
              x: minX,
              y: minY,
              width: Math.max(1, maxX - minX),
              height: Math.max(1, maxY - minY),
              childrenIds: [item.id, target.id],
              isClippingMask: true,
            });
            draft.objects[grpId] = clipGrp;
            const idx = targetLayer.objectIds.indexOf(target.id);
            if (idx >= 0) targetLayer.objectIds.splice(idx, 1, grpId);
            else targetLayer.objectIds.push(grpId);
            createdClipId = grpId;
            return;
          }
        }

        for (const item of items) {
          item.layerId = layer.id;
          draft.objects[item.id] = item;
          if (!item.parentId && !layer.objectIds.includes(item.id)) {
            if (mode === 'behind') layer.objectIds.unshift(item.id);
            else layer.objectIds.push(item.id);
          }
        }
      }, label);

      if (selectNew) {
        if (createdClipId) {
          setSelectedIds([createdClipId]);
        } else {
          const roots = items.filter((i) => !i.parentId).map((i) => i.id);
          setSelectedIds(roots.length > 0 ? roots : items.map((i) => i.id));
        }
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
      const toRemove = new Set<string>();
      const collect = (id: string) => {
        if (toRemove.has(id)) return;
        toRemove.add(id);
        const o = draft.objects[id];
        if (o?.childrenIds) {
          o.childrenIds.forEach(collect);
        }
      };
      selectedIds.forEach(collect);

      for (const id of toRemove) {
        delete draft.objects[id];
      }
      for (const obj of Object.values(draft.objects)) {
        if (obj.childrenIds) {
          obj.childrenIds = obj.childrenIds.filter((cid) => !toRemove.has(cid));
        }
      }
      for (const layer of draft.layers) {
        layer.objectIds = layer.objectIds.filter((oid) => !toRemove.has(oid));
      }
    }, 'Delete Selection');
    setSelectedIds([]);
    setSelectedAnchor(null);
    setSelectedAnchors([]);
  }, [commitDoc, selectedIds]);

  const copySelected = useCallback(() => {
    if (selectedObjects.length === 0) return;
    setClipboard(collectObjectTreeFromDoc(selectedObjects, docRef.current.objects));
    setStatusMessage(`Copied ${selectedObjects.length} object(s)`);
  }, [selectedObjects]);

  const cutSelected = useCallback(() => {
    if (selectedObjects.length === 0) return;
    setClipboard(collectObjectTreeFromDoc(selectedObjects, docRef.current.objects));
    deleteSelected();
    setStatusMessage(`Cut ${selectedObjects.length} object(s)`);
  }, [selectedObjects, deleteSelected]);

  const pasteClipboard = useCallback(
    (inPlace = false) => {
      if (!clipboard || clipboard.roots.length === 0) return;
      const offset = inPlace ? 0 : 24;
      const { rootIds, items } = cloneSubtreeForPaste(clipboard, offset);
      addObjects(items, false, inPlace ? 'Paste in Place' : 'Paste');
      setSelectedIds(rootIds);
    },
    [clipboard, addObjects]
  );

  const duplicateSelected = useCallback(() => {
    if (selectedObjects.length === 0) return;
    const tree = collectObjectTreeFromDoc(selectedObjects, docRef.current.objects);
    const { rootIds, items } = cloneSubtreeForPaste(tree, 24);
    addObjects(items, false, 'Duplicate');
    setSelectedIds(rootIds);
  }, [selectedObjects, addObjects]);

  const selectAll = useCallback(() => {
    const ids: string[] = [];
    for (const l of docRef.current.layers) {
      if (!l.visible || l.locked) continue;
      for (const oid of l.objectIds) {
        const o = docRef.current.objects[oid];
        if (o && o.visible && !o.locked && !o.parentId) {
          ids.push(oid);
        }
      }
    }
    setSelectedIds(ids);
  }, []);

  const deselectAll = useCallback(() => {
    setSelectedIds([]);
    setSelectedAnchor(null);
    setSelectedAnchors([]);
  }, []);

  const selectInverse = useCallback(() => {
    const current = new Set(selectedIds);
    const ids: string[] = [];
    for (const l of docRef.current.layers) {
      if (!l.visible || l.locked) continue;
      for (const oid of l.objectIds) {
        const o = docRef.current.objects[oid];
        if (o && o.visible && !o.locked && !o.parentId && !current.has(oid)) {
          ids.push(oid);
        }
      }
    }
    setSelectedIds(ids);
  }, [selectedIds]);

  const selectByCriteria = useCallback(
    (
      mode: 'fill' | 'stroke' | 'stroke-weight' | 'opacity' | 'blend-mode' | 'appearance' | 'type',
      targetType?: string
    ) => {
      const ref = selectedObjects[0];
      const ids: string[] = [];
      for (const o of Object.values(docRef.current.objects)) {
        if (!o.visible || o.locked || o.parentId) continue;
        if (mode === 'type' && targetType && o.type === targetType) ids.push(o.id);
        if (!ref) continue;
        if (mode === 'fill' && o.fill.color === ref.fill.color && o.fill.type === ref.fill.type) ids.push(o.id);
        if (mode === 'stroke' && o.stroke.color === ref.stroke.color && o.stroke.type === ref.stroke.type) ids.push(o.id);
        if (mode === 'stroke-weight' && Math.abs((o.stroke.width ?? 0) - (ref.stroke.width ?? 0)) < 0.05) ids.push(o.id);
        if (mode === 'opacity' && Math.abs(o.opacity - ref.opacity) < 0.01) ids.push(o.id);
        if (mode === 'blend-mode' && o.blendMode === ref.blendMode) ids.push(o.id);
        if (
          mode === 'appearance' &&
          o.fill.color === ref.fill.color &&
          o.fill.type === ref.fill.type &&
          o.stroke.color === ref.stroke.color &&
          Math.abs((o.stroke.width ?? 0) - (ref.stroke.width ?? 0)) < 0.05 &&
          Math.abs(o.opacity - ref.opacity) < 0.01 &&
          o.blendMode === ref.blendMode
        ) {
          ids.push(o.id);
        }
      }
      setSelectedIds(ids);
      setStatusMessage(`Selected ${ids.length} object(s) matching ${mode}`);
    },
    [selectedObjects]
  );

  const groupSelected = useCallback(() => {
    const curObjs = docRef.current.objects;
    const topObjs = selectedIds.map((id) => curObjs[id]).filter((o): o is VectorObject => Boolean(o && !o.parentId));
    if (topObjs.length < 2) return;
    const bounds = getSelectionBounds(topObjs);
    if (!bounds) return;

    const groupId = nextId('grp');
    const orderedIds = topObjs.map((o) => o.id);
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
        childrenIds: orderedIds,
      });
      for (const cid of orderedIds) {
        const child = draft.objects[cid];
        if (child) {
          child.parentId = groupId;
          child.x -= bounds.x;
          child.y -= bounds.y;
          child.layerId = layer.id;
        }
        for (const l of draft.layers) {
          l.objectIds = l.objectIds.filter((oid) => oid !== cid);
        }
      }
      draft.objects[groupId] = groupObj;
      layer.objectIds.push(groupId);
    }, 'Group Objects');
    setSelectedIds([groupId]);
  }, [commitDoc, selectedIds]);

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
        const gcx = g.width / 2;
        const gcy = g.height / 2;
        const rad = ((g.rotation || 0) * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const sx = g.scaleX ?? 1;
        const sy = g.scaleY ?? 1;

        for (const cid of childList) {
          const child = draft.objects[cid];
          if (child) {
            if (g.rotation || sx !== 1 || sy !== 1) {
              const ccx = child.x + child.width / 2 - gcx;
              const ccy = child.y + child.height / 2 - gcy;
              const scx = ccx * sx;
              const scy = ccy * sy;
              const rx = scx * cos - scy * sin + gcx;
              const ry = scx * sin + scy * cos + gcy;
              child.width = Math.max(2, Math.abs(child.width * sx));
              child.height = Math.max(2, Math.abs(child.height * sy));
              child.x = g.x + rx - child.width / 2;
              child.y = g.y + ry - child.height / 2;
              child.rotation = (child.rotation || 0) + (g.rotation || 0);
            } else {
              child.x += g.x;
              child.y += g.y;
            }
            child.parentId = g.parentId ?? null;
            child.layerId = layer.id;
            releasedIds.push(cid);
          }
        }

        if (g.parentId && draft.objects[g.parentId]?.childrenIds) {
          const parentGrp = draft.objects[g.parentId];
          parentGrp.childrenIds = parentGrp.childrenIds!.flatMap((id) => (id === g.id ? childList : [id]));
        } else {
          layer.objectIds.splice(Math.max(0, idx), 1, ...childList);
        }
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

    const textOutlineResults = new Map<string, Awaited<ReturnType<typeof convertTextObjectToGlyphOutlines>>>();
    for (const id of selectedIds) {
      const obj = docRef.current.objects[id];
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
  }, [commitDoc, selectedIds]);

  const applyPathfinder = useCallback(
    (op: PathfinderOp, explicitIds?: string[]) => {
      const targetIds = explicitIds && explicitIds.length >= 2 ? explicitIds : selectedIds;
      const targetObjs = targetIds.map((id) => docRef.current.objects[id]).filter(Boolean);
      if (targetObjs.length < 2) {
        setStatusMessage('Select at least 2 overlapping shapes to use Pathfinder.');
        return;
      }
      const pieces = runPathfinderOperation(targetObjs, op);
      if (pieces.length === 0) {
        setStatusMessage('Pathfinder produced no overlapping geometry.');
        return;
      }
      const newIds: string[] = [];
      commitDoc((draft) => {
        const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
        const removeSet = new Set(targetIds);
        for (const id of removeSet) {
          delete draft.objects[id];
        }
        for (const l of draft.layers) {
          l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
        }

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
    [commitDoc, selectedIds]
  );

  const applyShapeBuilderPieces = useCallback(
    (sourceIds: string[], pieces: PathfinderResult[], actionLabel = 'Shape Builder') => {
      if (sourceIds.length === 0) return;
      const newIds: string[] = [];
      commitDoc((draft) => {
        const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
        const removeSet = new Set(sourceIds);
        for (const id of removeSet) {
          delete draft.objects[id];
        }
        for (const l of draft.layers) {
          l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
        }

        for (const piece of pieces) {
          const obj = createVectorObject('path', layer.id, {
            name: actionLabel,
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
      }, actionLabel);
      setSelectedIds(newIds);
      setStatusMessage(`${actionLabel} (${newIds.length} shape${newIds.length === 1 ? '' : 's'})`);
    },
    [commitDoc]
  );

  const applyLiveCompoundBoolean = useCallback(
    (op: 'unite' | 'subtract' | 'intersect' | 'exclude', explicitIds?: string[]) => {
      const targetIds = explicitIds && explicitIds.length >= 2 ? explicitIds : selectedIds;
      const targetObjs = targetIds.map((id) => docRef.current.objects[id]).filter(Boolean);
      if (targetObjs.length < 2) {
        setStatusMessage('Select at least 2 shapes to create a Live Compound Boolean group.');
        return;
      }
      const box = getSelectionBounds(targetObjs);
      if (!box) return;
      const grpId = nextId('cbool');
      commitDoc((draft) => {
        const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
        const removeSet = new Set(targetIds);
        for (const l of draft.layers) {
          l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
        }
        for (const tid of targetIds) {
          const child = draft.objects[tid];
          if (child) {
            child.x -= box.x;
            child.y -= box.y;
            child.parentId = grpId;
          }
        }
        const grp = createVectorObject('group', layer.id, {
          id: grpId,
          name: `Live Compound (${op})`,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          childrenIds: [...targetIds],
          compoundOp: op,
          fill: structuredClone(targetObjs[0].fill),
          stroke: structuredClone(targetObjs[0].stroke),
        });
        draft.objects[grpId] = grp;
        layer.objectIds.push(grpId);
      }, `Live Compound: ${op}`);
      setSelectedIds([grpId]);
      setStatusMessage(`Created Live Compound (${op}) — double-click to edit source shapes`);
    },
    [commitDoc, selectedIds]
  );

  const applyWarpPreset = useCallback(
    (preset: WarpPresetId, bend = 0.35) => {
      const targets = selectedIds.filter((id) => {
        const o = docRef.current.objects[id];
        return o && o.type !== 'group' && o.type !== 'image' && o.type !== 'text';
      });
      if (targets.length === 0) {
        setStatusMessage('Select a shape or path first to apply a Warp Envelope.');
        return;
      }
      commitDoc((draft) => {
        for (const tid of targets) {
          const obj = draft.objects[tid];
          if (!obj || obj.locked) continue;
          const pd = obj.pathData ?? shapeToPathData(obj);
          const warped = applyWarpEnvelopeToPath(pd, preset, bend);
          const norm = normalizePathToOrigin(warped);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = norm.width;
          obj.height = norm.height;
          obj.pathData = norm.normalized;
        }
      }, `Warp: ${preset}`);
      setStatusMessage(`Applied ${preset} warp envelope`);
    },
    [commitDoc, selectedIds]
  );

  const applyPathDistortEffect = useCallback(
    (effect: PathDistortEffectType, options: PathDistortOptions = {}) => {
      const targets = selectedIds.filter((id) => {
        const o = docRef.current.objects[id];
        return o && o.type !== 'group' && o.type !== 'image' && o.type !== 'text';
      });
      if (targets.length === 0) {
        setStatusMessage('Select a shape or path first to apply a Path Distort effect.');
        return;
      }
      commitDoc((draft) => {
        for (const tid of targets) {
          const obj = draft.objects[tid];
          if (!obj || obj.locked) continue;
          const distorted = applyPathDistortEffectToObject(obj, effect, options);
          const norm = normalizePathToOrigin(distorted);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = norm.width;
          obj.height = norm.height;
          obj.pathData = norm.normalized;
        }
      }, `Path Effect: ${effect}`);
      setStatusMessage(`Applied ${effect} path effect`);
    },
    [commitDoc, selectedIds]
  );

  const alignSelected = useCallback(
    (mode: AlignMode, toArtboard: boolean, keyObjectId?: string | null) => {
      if (selectedObjects.length === 0) return;
      const keyObj = keyObjectId ? selectedObjects.find((o) => o.id === keyObjectId) : null;
      const target = keyObj
        ? { x: keyObj.x, y: keyObj.y, width: keyObj.width, height: keyObj.height }
        : toArtboard || selectedObjects.length === 1
          ? { x: activeArtboard.x, y: activeArtboard.y, width: activeArtboard.width, height: activeArtboard.height }
          : getSelectionBounds(selectedObjects);
      if (!target) return;
      const updates = computeAlignedPositions(selectedObjects, mode, target, keyObj?.id ?? null);
      commitDoc((draft) => {
        for (const [id, pos] of Object.entries(updates)) {
          if (draft.objects[id] && !draft.objects[id].locked) {
            draft.objects[id].x = Math.round(pos.x);
            draft.objects[id].y = Math.round(pos.y);
          }
        }
      }, keyObj ? `Align ${mode} (to Key)` : `Align ${mode}`);
    },
    [activeArtboard, commitDoc, selectedObjects]
  );

  const distributeSelected = useCallback(
    (mode: DistributeMode, spacingPx?: number | null, keyObjectId?: string | null) => {
      const useExactSpacing = typeof spacingPx === 'number' && Number.isFinite(spacingPx);
      if (useExactSpacing) {
        if (selectedObjects.length < 2) {
          setStatusMessage('Select at least 2 objects to apply exact spacing.');
          return;
        }
        const updates = computeDistributedSpacingPositions(selectedObjects, mode, spacingPx, keyObjectId);
        commitDoc((draft) => {
          for (const [id, pos] of Object.entries(updates)) {
            if (draft.objects[id] && !draft.objects[id].locked) {
              draft.objects[id].x = Math.round(pos.x);
              draft.objects[id].y = Math.round(pos.y);
            }
          }
        }, `Distribute ${mode} spacing (${spacingPx}px)`);
        return;
      }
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
      const targets =
        selectedObjects.length > 0
          ? selectedObjects
          : Object.values(docRef.current.objects).filter((o) => o.type !== 'group');
      if (targets.length === 0) return;
      commitDoc((draft) => {
        targets.forEach((t, idx) => {
          const obj = draft.objects[t.id];
          if (obj && !obj.locked && obj.type !== 'group') {
            obj.fill = { type: 'solid', color: colors[idx % colors.length] };
          }
        });
      }, 'Apply Color Palette');
      setStatusMessage('Applied color palette');
    },
    [commitDoc, selectedObjects]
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
    const curObjs = docRef.current.objects;
    const topObjs = selectedIds.map((id) => curObjs[id]).filter((o): o is VectorObject => Boolean(o && !o.parentId));
    if (topObjs.length < 2) {
      setStatusMessage('Select 2+ objects (topmost shape acts as mask).');
      return;
    }
    const bounds = getSelectionBounds(topObjs);
    if (!bounds) return;

    const groupId = nextId('grp');
    const orderedIds = topObjs.map((o) => o.id);
    commitDoc((draft) => {
      const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
      const groupObj = createVectorObject('group', layer.id, {
        id: groupId,
        name: 'Clipping Group',
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        isClippingMask: true,
        fill: createDefaultFill({ type: 'none' }),
        stroke: createDefaultStroke({ type: 'none', width: 0 }),
        childrenIds: orderedIds,
      });
      for (const cid of orderedIds) {
        const child = draft.objects[cid];
        if (child) {
          child.parentId = groupId;
          child.x -= bounds.x;
          child.y -= bounds.y;
          child.layerId = layer.id;
        }
        for (const l of draft.layers) {
          l.objectIds = l.objectIds.filter((oid) => oid !== cid);
        }
      }
      draft.objects[groupId] = groupObj;
      layer.objectIds.push(groupId);
    }, 'Make Clipping Mask');
    setSelectedIds([groupId]);
    setStatusMessage('Created clipping mask group');
  }, [commitDoc, selectedIds]);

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
      for (const l of draft.layers) {
        l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
      }
      draft.objects[compoundId] = cmp;
      layer.objectIds.push(compoundId);
    }, 'Make Compound Path');
    setSelectedIds([compoundId]);
  }, [commitDoc, selectedIds, selectedObjects]);

  const flipSelected = useCallback(
    (axis: 'horizontal' | 'vertical') => {
      if (selectedIds.length === 0) return;
      commitDoc((draft) => {
        for (const id of selectedIds) {
          const obj = draft.objects[id];
          if (!obj || obj.locked) continue;
          if (axis === 'horizontal') {
            obj.scaleX = (obj.scaleX ?? 1) * -1;
          } else {
            obj.scaleY = (obj.scaleY ?? 1) * -1;
          }
        }
      }, axis === 'horizontal' ? 'Flip Horizontal' : 'Flip Vertical');
      setStatusMessage(axis === 'horizontal' ? 'Flipped horizontally' : 'Flipped vertically');
    },
    [commitDoc, selectedIds]
  );

  const rotateSelected90 = useCallback(
    (deltaDeg: number) => {
      if (selectedIds.length === 0) return;
      commitDoc((draft) => {
        for (const id of selectedIds) {
          const obj = draft.objects[id];
          if (!obj || obj.locked) continue;
          obj.rotation = ((obj.rotation || 0) + deltaDeg) % 360;
        }
      }, `Rotate ${deltaDeg > 0 ? '+' : ''}${deltaDeg}°`);
      setStatusMessage(`Rotated ${deltaDeg > 0 ? '90° CW' : '90° CCW'}`);
    },
    [commitDoc, selectedIds]
  );

  const releaseCompoundOrMask = useCallback(() => {
    if (selectedObjects.length === 0) return;
    const releasedIds: string[] = [];
    let didRelease = false;

    commitDoc((draft) => {
      const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
      for (const sel of selectedObjects) {
        const obj = draft.objects[sel.id];
        if (!obj) continue;

        if (obj.type === 'group' && obj.isClippingMask && obj.childrenIds?.length) {
          didRelease = true;
          const idx = layer.objectIds.indexOf(obj.id);
          const childList = [...obj.childrenIds];
          for (const cid of childList) {
            const child = draft.objects[cid];
            if (child) {
              child.x += obj.x;
              child.y += obj.y;
              child.parentId = obj.parentId ?? null;
              releasedIds.push(cid);
            }
          }
          layer.objectIds.splice(Math.max(0, idx), 1, ...childList);
          delete draft.objects[obj.id];
        } else if (obj.isCompoundPath && obj.compoundPaths && obj.compoundPaths.length > 1) {
          didRelease = true;
          const idx = layer.objectIds.indexOf(obj.id);
          const createdIds: string[] = [];
          obj.compoundPaths.forEach((sub, subIdx) => {
            const norm = normalizePathToOrigin(sub);
            const piece = createVectorObject('path', obj.layerId || layer.id, {
              name: `${obj.name} #${subIdx + 1}`,
              x: obj.x + norm.offsetX,
              y: obj.y + norm.offsetY,
              width: norm.width,
              height: norm.height,
              pathData: norm.normalized,
              fill: structuredClone(obj.fill),
              stroke: structuredClone(obj.stroke),
              opacity: obj.opacity,
            });
            draft.objects[piece.id] = piece;
            createdIds.push(piece.id);
            releasedIds.push(piece.id);
          });
          layer.objectIds.splice(Math.max(0, idx), 1, ...createdIds);
          delete draft.objects[obj.id];
        }
      }
    }, 'Release Compound / Mask');

    if (didRelease && releasedIds.length > 0) {
      setSelectedIds(releasedIds);
      setStatusMessage(`Released ${releasedIds.length} sub-object(s)`);
    } else {
      setStatusMessage('Select a Compound Path or Clipping Mask to release.');
    }
  }, [commitDoc, selectedObjects]);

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
      if (docRef.current.layers.length <= 1) return;
      commitDoc((draft) => {
        const target = draft.layers.find((l) => l.id === layerId);
        if (target) {
          const removeRec = (oid: string) => {
            const obj = draft.objects[oid];
            if (obj?.childrenIds) obj.childrenIds.forEach(removeRec);
            delete draft.objects[oid];
          };
          target.objectIds.forEach(removeRec);
        }
        draft.layers = draft.layers.filter((l) => l.id !== layerId);
        if (draft.activeLayerId === layerId) {
          draft.activeLayerId = draft.layers[0].id;
        }
      }, 'Delete Layer');
    },
    [commitDoc]
  );

  const duplicateLayer = useCallback(
    (layerId: string) => {
      commitDoc((draft) => {
        const src = draft.layers.find((l) => l.id === layerId);
        if (!src) return;
        const newLid = nextId('lyr');
        const roots = src.objectIds.map((oid) => draft.objects[oid]).filter(Boolean);
        const tree = collectObjectTreeFromDoc(roots, draft.objects);
        const { rootIds, items } = cloneSubtreeForPaste(tree, 0);
        for (const item of items) {
          item.layerId = newLid;
          draft.objects[item.id] = item;
        }
        const cloneLayer: Layer = {
          ...structuredClone(src),
          id: newLid,
          name: `${src.name} Copy`,
          objectIds: rootIds,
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
    (action: 'add' | 'delete' | 'convert' | 'smooth' | 'split', objId: string, pointOrSegIndex: number, tParam = 0.5) => {
      commitDoc((draft) => {
        const obj = draft.objects[objId];
        if (!obj || obj.locked || obj.type === 'group' || obj.type === 'image' || obj.type === 'text') return;

        if (obj.isCompoundPath && obj.compoundPaths?.length) {
          if (action === 'smooth') {
            obj.compoundPaths = obj.compoundPaths.map((sub) => ({
              ...sub,
              points: smoothPathPoints(sub.points, 2),
            }));
          } else {
            let sub0 = structuredClone(obj.compoundPaths[0]);
            if (action === 'add') sub0 = addAnchorAtSegment(sub0, pointOrSegIndex, tParam);
            else if (action === 'delete') sub0 = deleteAnchorAt(sub0, pointOrSegIndex);
            else if (action === 'convert') {
              sub0 = {
                ...sub0,
                points: sub0.points.map((pt, i) => (i === pointOrSegIndex ? toggleAnchorPointType(pt) : pt)),
              };
            }
            obj.compoundPaths[0] = sub0;
          }
          const bbox = computePathBoundingBox(obj.compoundPaths.flatMap((sp) => sp.points));
          obj.compoundPaths = obj.compoundPaths.map((sp) => ({
            ...sp,
            points: sp.points.map((pt) => ({ ...pt, x: pt.x - bbox.x, y: pt.y - bbox.y })),
          }));
          obj.pathData = obj.compoundPaths[0];
          obj.x += bbox.x;
          obj.y += bbox.y;
          obj.width = bbox.width;
          obj.height = bbox.height;
          return;
        }

        let pd = obj.pathData ?? shapeToPathData(obj);
        if (action === 'add') {
          pd = addAnchorAtSegment(pd, pointOrSegIndex, tParam);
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
              fill: createDefaultFill({ type: 'none' }),
              stroke: structuredClone(obj.stroke.type === 'none' ? createDefaultStroke() : obj.stroke),
            });
            draft.objects[secondObj.id] = secondObj;
            const lyr = draft.layers.find((l) => l.id === obj.layerId);
            lyr?.objectIds.push(secondObj.id);
          } else {
            obj.fill = createDefaultFill({ type: 'none' });
            if (obj.stroke.type === 'none') {
              obj.stroke = createDefaultStroke();
            }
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

  const roundAnchorCorners = useCallback(
    (objId: string, pointIndices: number[], radius: number) => {
      commitDoc((draft) => {
        const obj = draft.objects[objId];
        if (!obj || obj.locked || obj.type === 'group' || obj.type === 'image' || obj.type === 'text') return;
        if (obj.type === 'rect' && pointIndices.length >= 4) {
          obj.rx = Math.max(0, Math.round(radius));
          obj.ry = Math.max(0, Math.round(radius));
          return;
        }
        const basePd = obj.pathData ?? shapeToPathData(obj);
        const rounded = applyCornerRadiusToPath(basePd, pointIndices, radius);
        const norm = normalizePathToOrigin(rounded);
        obj.type = 'path';
        obj.x += norm.offsetX;
        obj.y += norm.offsetY;
        obj.width = norm.width;
        obj.height = norm.height;
        obj.pathData = norm.normalized;
      }, `Corner Radius (${Math.round(radius)}px)`);
      setStatusMessage(`Applied ${Math.round(radius)}px corner radius`);
    },
    [commitDoc]
  );

  const smoothAnchorPoint = useCallback(
    (objId: string, pointIndices: number[], tension = 0.35) => {
      commitDoc((draft) => {
        const obj = draft.objects[objId];
        if (!obj || obj.locked || obj.type === 'group' || obj.type === 'image' || obj.type === 'text') return;
        let pd = obj.pathData ?? shapeToPathData(obj);
        for (const idx of pointIndices) {
          pd = applySmoothToAnchor(pd, idx, tension);
        }
        const norm = normalizePathToOrigin(pd);
        obj.type = 'path';
        obj.x += norm.offsetX;
        obj.y += norm.offsetY;
        obj.width = norm.width;
        obj.height = norm.height;
        obj.pathData = norm.normalized;
      }, `Smooth Anchor (${Math.round(tension * 100)}%)`);
      setStatusMessage(`Smoothed ${pointIndices.length} anchor(s) at ${Math.round(tension * 100)}%`);
    },
    [commitDoc]
  );

  const getActiveAnchorMap = useCallback((): Map<string, number[]> => {
    const byObj = new Map<string, number[]>();
    for (const a of selectedAnchors) {
      const list = byObj.get(a.objId) ?? [];
      if (!list.includes(a.pointIndex)) list.push(a.pointIndex);
      byObj.set(a.objId, list);
    }
    if (byObj.size === 0 && selectedAnchor) {
      byObj.set(selectedAnchor.objId, [selectedAnchor.pointIndex]);
    }
    return byObj;
  }, [selectedAnchor, selectedAnchors]);

  const updateSelectedVertex = useCallback(
    (
      objId: string,
      pointIndex: number,
      patch: {
        worldX?: number;
        worldY?: number;
        pointType?: AnchorPoint['pointType'];
        inHandle?: { dx: number; dy: number } | null;
        outHandle?: { dx: number; dy: number } | null;
        retractHandles?: boolean;
      }
    ) => {
      commitDoc((draft) => {
        const obj = draft.objects[objId];
        if (!obj || obj.locked || obj.type === 'group' || obj.type === 'image' || obj.type === 'text') return;
        let pd = obj.pathData ?? shapeToPathData(obj);
        if (pointIndex < 0 || pointIndex >= pd.points.length) return;

        let localX: number | undefined;
        let localY: number | undefined;
        if (patch.worldX !== undefined || patch.worldY !== undefined) {
          let pOffX = 0;
          let pOffY = 0;
          let pId = obj.parentId;
          while (pId && draft.objects[pId]) {
            pOffX += draft.objects[pId].x;
            pOffY += draft.objects[pId].y;
            pId = draft.objects[pId].parentId;
          }
          const curPt = pd.points[pointIndex];
          const cx = obj.width / 2;
          const cy = obj.height / 2;
          const sx = obj.scaleX ?? 1;
          const sy = obj.scaleY ?? 1;
          const rad = ((obj.rotation ?? 0) * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const curWorldX =
            pOffX + obj.x + cx + (curPt.x - cx) * sx * cos - (curPt.y - cy) * sy * sin;
          const curWorldY =
            pOffY + obj.y + cy + (curPt.x - cx) * sx * sin + (curPt.y - cy) * sy * cos;
          const targetWX = patch.worldX !== undefined ? patch.worldX : curWorldX;
          const targetWY = patch.worldY !== undefined ? patch.worldY : curWorldY;
          const dxW = targetWX - (pOffX + obj.x + cx);
          const dyW = targetWY - (pOffY + obj.y + cy);
          const rotBackX = dxW * cos + dyW * sin;
          const rotBackY = -dxW * sin + dyW * cos;
          localX = cx + (Math.abs(sx) > 1e-6 ? rotBackX / sx : rotBackX);
          localY = cy + (Math.abs(sy) > 1e-6 ? rotBackY / sy : rotBackY);
        }

        if (patch.retractHandles) {
          pd = retractAnchorHandlesOnPath(pd, [pointIndex]);
        } else {
          pd = updateAnchorVertexOnPath(pd, pointIndex, {
            x: localX,
            y: localY,
            pointType: patch.pointType,
            inHandle: patch.inHandle,
            outHandle: patch.outHandle,
          });
        }
        const norm = normalizePathToOrigin(pd);
        obj.type = 'path';
        obj.x += norm.offsetX;
        obj.y += norm.offsetY;
        obj.width = norm.width;
        obj.height = norm.height;
        obj.pathData = norm.normalized;
      }, 'Edit Vertex');
    },
    [commitDoc]
  );

  const setSelectedAnchorsPointType = useCallback(
    (targetType: AnchorPoint['pointType'], retractHandles = false) => {
      const byObj = getActiveAnchorMap();
      if (byObj.size === 0) {
        setStatusMessage('Select one or more vertices with Direct Selection (A) first.');
        return;
      }
      commitDoc((draft) => {
        for (const [objId, indices] of byObj.entries()) {
          const obj = draft.objects[objId];
          if (!obj || obj.locked || obj.type === 'group' || obj.type === 'image' || obj.type === 'text') continue;
          let pd = obj.pathData ?? shapeToPathData(obj);
          if (retractHandles) {
            pd = retractAnchorHandlesOnPath(pd, indices);
          } else {
            for (const idx of indices) {
              pd = setAnchorPointTypeOnPath(pd, idx, targetType);
            }
          }
          const norm = normalizePathToOrigin(pd);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = norm.width;
          obj.height = norm.height;
          obj.pathData = norm.normalized;
        }
      }, retractHandles ? 'Retract Vertex Handles' : `Convert Vertex (${targetType})`);
      setStatusMessage(
        retractHandles
          ? 'Retracted Bezier handles to sharp corner'
          : `Converted selected vertices to ${targetType}`
      );
    },
    [commitDoc, getActiveAnchorMap]
  );

  const deleteSelectedAnchors = useCallback(() => {
    const byObj = getActiveAnchorMap();
    if (byObj.size === 0) return;
    const nextSel: Array<{ objId: string; pointIndex: number }> = [];
    commitDoc((draft) => {
      for (const [objId, indices] of byObj.entries()) {
        const obj = draft.objects[objId];
        if (!obj || obj.locked || obj.type === 'group' || obj.type === 'image' || obj.type === 'text') continue;
        const basePd = obj.pathData ?? shapeToPathData(obj);
        const updated = deleteSelectedAnchorsOnPath(basePd, indices);
        const norm = normalizePathToOrigin(updated);
        obj.type = 'path';
        obj.x += norm.offsetX;
        obj.y += norm.offsetY;
        obj.width = norm.width;
        obj.height = norm.height;
        obj.pathData = norm.normalized;
        if (norm.normalized.points.length > 0) {
          const minIdx = Math.min(...indices);
          const clampIdx = Math.max(0, Math.min(norm.normalized.points.length - 1, minIdx - 1));
          nextSel.push({ objId, pointIndex: clampIdx });
        }
      }
    }, 'Delete Vertices');
    setSelectedAnchors(nextSel);
    setSelectedAnchor(nextSel[0] ?? null);
    setStatusMessage('Deleted selected vertex point(s)');
  }, [commitDoc, getActiveAnchorMap]);

  const nudgeSelectedAnchors = useCallback(
    (dx: number, dy: number) => {
      const byObj = getActiveAnchorMap();
      if (byObj.size === 0) return;
      commitDoc((draft) => {
        for (const [objId, indices] of byObj.entries()) {
          const obj = draft.objects[objId];
          if (!obj || obj.locked || obj.type === 'group' || obj.type === 'image' || obj.type === 'text') continue;
          const basePd = obj.pathData ?? shapeToPathData(obj);
          const nudged = nudgeAnchorPointsOnPath(basePd, indices, dx, dy);
          const norm = normalizePathToOrigin(nudged);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = norm.width;
          obj.height = norm.height;
          obj.pathData = norm.normalized;
        }
      }, 'Nudge Vertex');
    },
    [commitDoc, getActiveAnchorMap]
  );

  const alignSelectedAnchors = useCallback(
    (
      mode:
        | 'left'
        | 'center'
        | 'right'
        | 'top'
        | 'middle'
        | 'bottom'
        | 'average-h'
        | 'average-v'
        | 'average-both'
        | 'distribute-h'
        | 'distribute-v'
    ) => {
      const byObj = getActiveAnchorMap();
      if (byObj.size === 0) {
        setStatusMessage('Select 2+ vertices with Direct Selection (A) to align or distribute.');
        return;
      }
      commitDoc((draft) => {
        for (const [objId, indices] of byObj.entries()) {
          const obj = draft.objects[objId];
          if (!obj || obj.locked || indices.length < 2) continue;
          const basePd = obj.pathData ?? shapeToPathData(obj);
          let nextPd = basePd;
          if (mode === 'average-h') nextPd = averageAnchorPointsOnPath(basePd, indices, 'horizontal');
          else if (mode === 'average-v') nextPd = averageAnchorPointsOnPath(basePd, indices, 'vertical');
          else if (mode === 'average-both') nextPd = averageAnchorPointsOnPath(basePd, indices, 'both');
          else if (mode === 'distribute-h') nextPd = distributeAnchorPointsOnPath(basePd, indices, 'horizontal');
          else if (mode === 'distribute-v') nextPd = distributeAnchorPointsOnPath(basePd, indices, 'vertical');
          else nextPd = alignAnchorPointsOnPath(basePd, indices, mode);

          const norm = normalizePathToOrigin(nextPd);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = norm.width;
          obj.height = norm.height;
          obj.pathData = norm.normalized;
        }
      }, `Vertices: ${mode}`);
      setStatusMessage(`Applied vertex ${mode}`);
    },
    [commitDoc, getActiveAnchorMap]
  );

  const transformSelectedPathTopology = useCallback(
    (op: 'reverse' | 'toggle-closed' | 'set-start' | 'split-at-vertex') => {
      const targetAnchor = selectedAnchor ?? selectedAnchors[0] ?? null;
      const targetObj = targetAnchor ? doc.objects[targetAnchor.objId] : selectedObjects[0];
      if (!targetObj || targetObj.locked || targetObj.type === 'group' || targetObj.type === 'image' || targetObj.type === 'text') {
        setStatusMessage('Select a shape or path first.');
        return;
      }

      if (op === 'split-at-vertex') {
        if (!targetAnchor) {
          setStatusMessage('Select a vertex point first to split path.');
          return;
        }
        commitDoc((draft) => {
          const obj = draft.objects[targetObj.id];
          if (!obj) return;
          const basePd = obj.pathData ?? shapeToPathData(obj);
          const parts = splitPathAtVertex(basePd, targetAnchor.pointIndex);
          const norm0 = normalizePathToOrigin(parts[0]);
          obj.type = 'path';
          obj.x += norm0.offsetX;
          obj.y += norm0.offsetY;
          obj.width = norm0.width;
          obj.height = norm0.height;
          obj.pathData = norm0.normalized;
          obj.fill = createDefaultFill({ type: 'none' });
          if (obj.stroke.type === 'none') obj.stroke = createDefaultStroke();
          if (parts[1]) {
            const norm1 = normalizePathToOrigin(parts[1]);
            const secondObj = createVectorObject('path', obj.layerId, {
              name: `${obj.name} Split`,
              x: obj.x - norm0.offsetX + norm1.offsetX,
              y: obj.y - norm0.offsetY + norm1.offsetY,
              width: norm1.width,
              height: norm1.height,
              pathData: norm1.normalized,
              fill: createDefaultFill({ type: 'none' }),
              stroke: structuredClone(obj.stroke),
            });
            draft.objects[secondObj.id] = secondObj;
            draft.layers.find((l) => l.id === obj.layerId)?.objectIds.push(secondObj.id);
          }
        }, 'Split Path at Vertex');
        setStatusMessage('Split path at selected vertex');
        return;
      }

      commitDoc((draft) => {
        const obj = draft.objects[targetObj.id];
        if (!obj) return;
        let pd = obj.pathData ?? shapeToPathData(obj);
        if (op === 'reverse') {
          pd = reversePathDirection(pd);
        } else if (op === 'toggle-closed') {
          pd = togglePathClosed(pd);
        } else if (op === 'set-start' && targetAnchor) {
          pd = setFirstVertexOnPath(pd, targetAnchor.pointIndex);
        }
        const norm = normalizePathToOrigin(pd);
        obj.type = 'path';
        obj.x += norm.offsetX;
        obj.y += norm.offsetY;
        obj.width = norm.width;
        obj.height = norm.height;
        obj.pathData = norm.normalized;
      }, `Path ${op}`);

      if (op === 'set-start' && targetAnchor) {
        const nextFirst = { objId: targetObj.id, pointIndex: 0 };
        setSelectedAnchor(nextFirst);
        setSelectedAnchors([nextFirst]);
      }
      setStatusMessage(
        op === 'reverse'
          ? 'Reversed path vertex direction'
          : op === 'toggle-closed'
            ? 'Toggled path Open / Closed'
            : 'Set selected vertex as Start (#1)'
      );
    },
    [commitDoc, doc.objects, selectedAnchor, selectedAnchors, selectedObjects]
  );

  const selectAdjacentVertex = useCallback(
    (delta: -1 | 1) => {
      const targetAnchor = selectedAnchor ?? selectedAnchors[0] ?? null;
      const obj = targetAnchor
        ? doc.objects[targetAnchor.objId]
        : selectedObjects.find((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text');
      if (!obj) return;
      const pd = obj.pathData ?? shapeToPathData(obj);
      if (pd.points.length === 0) return;
      const curIdx = targetAnchor && targetAnchor.objId === obj.id ? targetAnchor.pointIndex : 0;
      const nextIdx = (curIdx + delta + pd.points.length) % pd.points.length;
      const nextSel = { objId: obj.id, pointIndex: nextIdx };
      setSelectedAnchor(nextSel);
      setSelectedAnchors([nextSel]);
    },
    [doc.objects, selectedAnchor, selectedAnchors, selectedObjects]
  );

  const applyRepeatGrid = useCallback(
    (rows: number, cols: number, gap: number, radialCount = 0, brickStagger = false) => {
      const base = selectedObjects[0];
      if (!base) {
        setStatusMessage('Select an object first to create a Repeat Grid or Radial Array.');
        return;
      }
      const clones: VectorObject[] = [];
      if (radialCount >= 3) {
        const radius = Math.max(base.width, base.height) * 1.4 + gap;
        const cx = base.x + base.width / 2;
        const cy = base.y + base.height / 2;
        for (let i = 1; i < radialCount; i++) {
          const angle = (i / radialCount) * Math.PI * 2;
          const clone = structuredClone(base);
          clone.id = nextId('obj');
          clone.name = `${base.name} #${i + 1}`;
          clone.x = Math.round(cx + Math.cos(angle) * radius - base.width / 2);
          clone.y = Math.round(cy + Math.sin(angle) * radius - base.height / 2);
          clone.rotation = Math.round((base.rotation || 0) + (i * 360) / radialCount);
          clones.push(clone);
        }
        addObjects(clones, true, `Radial Array (${radialCount}x)`);
        setStatusMessage(`Created ${radialCount}-item radial array`);
        return;
      }

      const rCount = Math.max(1, Math.min(8, rows));
      const cCount = Math.max(1, Math.min(8, cols));
      const stepX = base.width + gap;
      const stepY = base.height + gap;
      for (let r = 0; r < rCount; r++) {
        const rowShift = brickStagger && r % 2 === 1 ? stepX * 0.5 : 0;
        for (let c = 0; c < cCount; c++) {
          if (r === 0 && c === 0) continue;
          const clone = structuredClone(base);
          clone.id = nextId('obj');
          clone.name = `${base.name} R${r + 1}C${c + 1}`;
          clone.x = Math.round(base.x + c * stepX + rowShift);
          clone.y = Math.round(base.y + r * stepY);
          clones.push(clone);
        }
      }
      if (clones.length > 0) {
        const label = brickStagger ? `Brick Grid ${rCount}×${cCount}` : `Repeat Grid ${rCount}×${cCount}`;
        addObjects(clones, true, label);
        setStatusMessage(`Created ${label.toLowerCase()}`);
      }
    },
    [addObjects, selectedObjects]
  );

  // Path Offset, Outline Stroke, Simplify Path
  const offsetSelectedPath = useCallback(
    (offsetPx: number) => {
      if (selectedObjects.length === 0) {
        setStatusMessage('Select a shape or path to offset.');
        return;
      }
      const created: VectorObject[] = [];
      for (const obj of selectedObjects) {
        if (obj.type === 'group' || obj.type === 'image' || obj.type === 'text') continue;
        const basePd = shapeToPathData(obj);
        const offsetPd = offsetPathData(basePd, offsetPx);
        const norm = normalizePathToOrigin(offsetPd);
        created.push(
          createVectorObject('path', obj.layerId, {
            name: `${obj.name} Offset (${offsetPx > 0 ? '+' : ''}${offsetPx}px)`,
            x: Math.round(obj.x + norm.offsetX),
            y: Math.round(obj.y + norm.offsetY),
            width: Math.max(2, norm.width),
            height: Math.max(2, norm.height),
            pathData: norm.normalized,
            opacity: obj.opacity,
            fill: structuredClone(obj.fill),
            stroke: structuredClone(obj.stroke),
          })
        );
      }
      if (created.length > 0) {
        addObjects(created, true, `Offset Path (${offsetPx}px)`);
        setStatusMessage(`Created offset path (${offsetPx > 0 ? '+' : ''}${offsetPx} px)`);
      }
    },
    [addObjects, selectedObjects]
  );

  const outlineSelectedStroke = useCallback(() => {
    const targets = selectedObjects.filter(
      (o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text' && o.stroke.type !== 'none' && o.stroke.width > 0
    );
    if (targets.length === 0) {
      setStatusMessage('Select a shape or path with a visible stroke to outline.');
      return;
    }
    const createdIds: string[] = [];
    commitDoc((draft) => {
      const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
      for (const t of targets) {
        const subpaths = outlineObjectStroke(t);
        if (subpaths.length === 0) continue;
        const bbox = computePathBoundingBox(subpaths.flatMap((sp) => sp.points));
        const normalizedSubs = subpaths.map((sp) => ({
          closed: sp.closed,
          points: sp.points.map((pt) => ({ ...pt, x: pt.x - bbox.x, y: pt.y - bbox.y })),
        }));
        const outlined = createVectorObject('path', t.layerId || layer.id, {
          name: `${t.name} (Outlined Stroke)`,
          x: Math.round(t.x + bbox.x),
          y: Math.round(t.y + bbox.y),
          width: Math.max(2, bbox.width),
          height: Math.max(2, bbox.height),
          pathData: normalizedSubs[0],
          compoundPaths: normalizedSubs.length > 1 ? normalizedSubs : undefined,
          isCompoundPath: normalizedSubs.length > 1,
          opacity: t.opacity,
          fill: createDefaultFill({ type: 'solid', color: t.stroke.color }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
        });
        draft.objects[outlined.id] = outlined;
        const targetLyr = draft.layers.find((l) => l.id === outlined.layerId) ?? layer;
        targetLyr.objectIds.push(outlined.id);
        createdIds.push(outlined.id);
      }
    }, 'Outline Stroke');
    if (createdIds.length > 0) {
      setSelectedIds(createdIds);
      setStatusMessage(`Outlined ${createdIds.length} stroke(s) into editable fills`);
    }
  }, [commitDoc, selectedObjects]);

  const simplifySelectedPath = useCallback(
    (tolerance = 2.5) => {
      const targets = selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text');
      if (targets.length === 0) {
        setStatusMessage('Select a path or shape to simplify.');
        return;
      }
      // For very dense paths (>=150 points), offload RDP simplification to the background geometry worker
      const heavyTarget = targets.find((t) => (t.pathData?.points.length ?? 0) >= 150);
      if (heavyTarget && heavyTarget.pathData) {
        const pts = heavyTarget.pathData.points.map((p) => ({ x: p.x, y: p.y }));
        void runSimplifyOffThread(pts, tolerance).then(({ usedWorker }) => {
          commitDoc((draft) => {
            for (const t of targets) {
              const obj = draft.objects[t.id];
              if (!obj || obj.locked) continue;
              const base = shapeToPathData(obj);
              const simplified = simplifyPathData(base, tolerance);
              const norm = normalizePathToOrigin(simplified);
              obj.type = 'path';
              obj.x += norm.offsetX;
              obj.y += norm.offsetY;
              obj.width = norm.width;
              obj.height = norm.height;
              obj.pathData = norm.normalized;
            }
          }, `Simplify Path (${tolerance}px)`);
          setStatusMessage(
            `Simplified path points (tolerance ${tolerance}px${usedWorker ? ', background worker' : ''})`
          );
        });
        return;
      }
      commitDoc((draft) => {
        for (const t of targets) {
          const obj = draft.objects[t.id];
          if (!obj || obj.locked) continue;
          const base = shapeToPathData(obj);
          const simplified = simplifyPathData(base, tolerance);
          const norm = normalizePathToOrigin(simplified);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = norm.width;
          obj.height = norm.height;
          obj.pathData = norm.normalized;
        }
      }, `Simplify Path (${tolerance}px)`);
      setStatusMessage(`Simplified path points (tolerance ${tolerance}px)`);
    },
    [commitDoc, selectedObjects]
  );

  // Symbols Workflow (Create, Insert Instance, Sync Linked Instances, Break Link)
  const createSymbolFromSelection = useCallback(
    (customName?: string) => {
      if (selectedObjects.length === 0) {
        setStatusMessage('Select an object to convert into a reusable Symbol.');
        return;
      }
      const source = selectedObjects[0];
      const symId = nextId('sym');
      const symName = (customName && customName.trim()) || `${source.name} Symbol`;
      commitDoc((draft) => {
        if (!draft.symbols) draft.symbols = {};
        const masterSnap = structuredClone(source);
        masterSnap.x = 0;
        masterSnap.y = 0;
        masterSnap.parentId = null;
        masterSnap.symbolId = symId;
        const symDef: SymbolDef = {
          id: symId,
          name: symName,
          width: masterSnap.width,
          height: masterSnap.height,
          objects: [masterSnap],
          createdAt: new Date().toISOString(),
        };
        draft.symbols[symId] = symDef;
        const live = draft.objects[source.id];
        if (live) {
          live.symbolId = symId;
        }
      }, `Create Symbol: ${symName}`);
      setStatusMessage(`Created Symbol "${symName}"`);
    },
    [commitDoc, selectedObjects]
  );

  const insertSymbolInstance = useCallback(
    (symbolId: string) => {
      const sym = docRef.current.symbols?.[symbolId];
      const masterObj = sym?.objects?.[0];
      if (!sym || !masterObj) return;
      const layer = docRef.current.layers.find((l) => l.id === docRef.current.activeLayerId) ?? docRef.current.layers[0];
      const clone = structuredClone(masterObj);
      clone.id = nextId('obj');
      clone.name = sym.name;
      clone.layerId = layer.id;
      clone.parentId = null;
      clone.symbolId = symbolId;
      clone.x = Math.round(activeArtboard.x + activeArtboard.width / 2 - clone.width / 2);
      clone.y = Math.round(activeArtboard.y + activeArtboard.height / 2 - clone.height / 2);
      addObjects([clone], true, `Insert Symbol: ${sym.name}`);
      setStatusMessage(`Inserted Symbol instance "${sym.name}"`);
    },
    [activeArtboard.height, activeArtboard.width, activeArtboard.x, activeArtboard.y, addObjects]
  );

  const syncSymbolInstances = useCallback(
    (symbolId: string) => {
      const editedSource = selectedObjects.find((o) => o.symbolId === symbolId) ?? null;
      let updatedCount = 0;
      commitDoc((draft) => {
        const sym = draft.symbols?.[symbolId];
        if (!sym) return;
        if (editedSource && draft.objects[editedSource.id]) {
          const freshMaster = structuredClone(draft.objects[editedSource.id]);
          freshMaster.x = 0;
          freshMaster.y = 0;
          freshMaster.parentId = null;
          sym.width = freshMaster.width;
          sym.height = freshMaster.height;
          sym.objects = [freshMaster];
        }
        const master = sym.objects?.[0];
        if (!master) return;
        for (const obj of Object.values(draft.objects)) {
          if (obj.symbolId !== symbolId) continue;
          if (editedSource && obj.id === editedSource.id) continue;
          const keepId = obj.id;
          const keepX = obj.x;
          const keepY = obj.y;
          const keepLayer = obj.layerId;
          const keepParent = obj.parentId;
          Object.assign(obj, structuredClone(master));
          obj.id = keepId;
          obj.x = keepX;
          obj.y = keepY;
          obj.layerId = keepLayer;
          obj.parentId = keepParent;
          obj.symbolId = symbolId;
          updatedCount++;
        }
      }, 'Sync Symbol Instances');
      setStatusMessage(`Synced ${updatedCount} linked Symbol instance(s)`);
    },
    [commitDoc, selectedObjects]
  );

  const unlinkSymbolInstance = useCallback(() => {
    const linked = selectedObjects.filter((o) => Boolean(o.symbolId));
    if (linked.length === 0) return;
    commitDoc((draft) => {
      for (const o of linked) {
        if (draft.objects[o.id]) {
          delete draft.objects[o.id].symbolId;
        }
      }
    }, 'Unlink Symbol Instance');
    setStatusMessage(`Unlinked ${linked.length} symbol instance(s)`);
  }, [commitDoc, selectedObjects]);

  const updateBlendSteps = useCallback(
    (sourceAId: string, sourceBId: string, steps: number, overrides?: { spinePathId?: string | null; alignToPath?: boolean; reverseOrder?: boolean }) => {
      const curDoc = docRef.current;
      const a = curDoc.objects[sourceAId];
      const b = curDoc.objects[sourceBId];
      if (!a || !b) {
        setStatusMessage('Original blend source objects were removed.');
        return;
      }
      const existingFirst = Object.values(curDoc.objects).find(
        (o) => o.blendGroup?.sourceAId === sourceAId && o.blendGroup?.sourceBId === sourceBId
      );
      const spineId = overrides?.spinePathId !== undefined ? overrides.spinePathId : existingFirst?.blendGroup?.spinePathId;
      const spineObj = spineId ? curDoc.objects[spineId] ?? null : null;
      const alignToPath = overrides?.alignToPath ?? existingFirst?.blendGroup?.alignToPath ?? false;
      const reverseOrder = overrides?.reverseOrder ?? existingFirst?.blendGroup?.reverseOrder ?? false;

      const nextBlends = spineObj || alignToPath || reverseOrder
        ? generateBlendObjectsAlongSpine(a, b, spineObj, steps, a.layerId, { alignToPath, reverseOrder })
        : generateBlendObjects(a, b, steps, a.layerId);
      const newIds = nextBlends.map((o) => o.id);
      commitDoc((draft) => {
        const oldIds = Object.values(draft.objects)
          .filter((o) => o.blendGroup?.sourceAId === sourceAId && o.blendGroup?.sourceBId === sourceBId)
          .map((o) => o.id);
        const removeSet = new Set(oldIds);
        for (const id of removeSet) delete draft.objects[id];
        for (const l of draft.layers) {
          l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
        }
        const targetLayer = draft.layers.find((l) => l.id === a.layerId) ?? draft.layers[0];
        for (const nb of nextBlends) {
          draft.objects[nb.id] = nb;
          targetLayer.objectIds.push(nb.id);
        }
      }, `Update Blend (${steps} steps)`);
      setSelectedIds(newIds);
      setStatusMessage(`Updated blend to ${steps} step(s)`);
    },
    [commitDoc]
  );

  const setRepeatModeOnSelection = useCallback(
    (mode: 'none' | 'radial' | 'mirror' | 'grid') => {
      if (selectedObjects.length === 0) {
        setStatusMessage('Select one or more objects to apply Live Repeat.');
        return;
      }
      let targetGroupId: string | null = null;
      commitDoc((draft) => {
        const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
        const firstGrp = selectedObjects.find((o) => o.type === 'group' && !o.isClippingMask && !o.compoundOp);
        if (firstGrp && selectedObjects.length === 1) {
          const grp = draft.objects[firstGrp.id];
          if (grp) {
            grp.repeatMode = mode;
            if (mode === 'radial') {
              grp.repeatCount = grp.repeatCount ?? 8;
              grp.repeatRadius = grp.repeatRadius ?? 120;
            } else if (mode === 'mirror') {
              grp.repeatMirrorAngle = grp.repeatMirrorAngle ?? 0;
              grp.repeatMirrorGap = grp.repeatMirrorGap ?? 24;
            } else if (mode === 'grid') {
              grp.repeatGridRows = grp.repeatGridRows ?? 2;
              grp.repeatGridCols = grp.repeatGridCols ?? 3;
              grp.repeatGridGapX = grp.repeatGridGapX ?? 24;
              grp.repeatGridGapY = grp.repeatGridGapY ?? 24;
            }
            targetGroupId = grp.id;
          }
          return;
        }
        if (mode === 'none') return;
        const targets = selectedObjects.map((s) => draft.objects[s.id]).filter(Boolean);
        const box = getSelectionBounds(targets) ?? { x: 0, y: 0, width: 100, height: 100 };
        const grpId = nextId('grp');
        const grp = createVectorObject('group', layer.id, {
          id: grpId,
          name: `${mode.charAt(0).toUpperCase() + mode.slice(1)} Repeat`,
          x: box.x,
          y: box.y,
          width: Math.max(1, box.width),
          height: Math.max(1, box.height),
          childrenIds: targets.map((t) => t.id),
          repeatMode: mode,
          repeatCount: 8,
          repeatRadius: 120,
          repeatAngleOffset: 0,
          repeatMirrorAngle: 0,
          repeatMirrorGap: 24,
          repeatGridRows: 2,
          repeatGridCols: 3,
          repeatGridGapX: 24,
          repeatGridGapY: 24,
        });
        const removeSet = new Set(targets.map((t) => t.id));
        for (const t of targets) {
          t.parentId = grpId;
          t.x = Number((t.x - box.x).toFixed(2));
          t.y = Number((t.y - box.y).toFixed(2));
        }
        for (const l of draft.layers) {
          l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
        }
        draft.objects[grpId] = grp;
        layer.objectIds.push(grpId);
        targetGroupId = grpId;
      }, `Live Repeat: ${mode}`);
      if (targetGroupId) setSelectedIds([targetGroupId]);
      setStatusMessage(`Applied ${mode === 'none' ? 'No Repeat' : `${mode} Live Repeat`}`);
    },
    [commitDoc, selectedObjects]
  );

  const expandSelectedRepeatGroup = useCallback(
    (groupId?: string) => {
      const curDoc = docRef.current;
      const target = groupId
        ? curDoc.objects[groupId]
        : selectedObjects.find((o) => o.type === 'group' && o.repeatMode && o.repeatMode !== 'none');
      if (!target || target.type !== 'group') {
        setStatusMessage('Select a Live Repeat group to expand.');
        return;
      }
      const created = expandRepeatGroupToObjects(curDoc, target);
      if (created.length === 0) return;
      commitDoc((draft) => {
        const layer = draft.layers.find((l) => l.id === target.layerId) ?? draft.layers[0];
        const grp = draft.objects[target.id];
        if (grp) {
          const rmIds = new Set([grp.id, ...(grp.childrenIds ?? [])]);
          for (const id of rmIds) delete draft.objects[id];
          for (const l of draft.layers) l.objectIds = l.objectIds.filter((oid) => !rmIds.has(oid));
        }
        for (const c of created) {
          draft.objects[c.id] = c;
          layer.objectIds.push(c.id);
        }
      }, 'Expand Live Repeat');
      setSelectedIds(created.map((c) => c.id));
      setStatusMessage(`Expanded repeat into ${created.length} editable object(s)`);
    },
    [commitDoc, selectedObjects]
  );

  const detectIntertwineOnSelection = useCallback(() => {
    if (selectedObjects.length === 0) {
      setStatusMessage('Select a group or multiple overlapping shapes to Intertwine.');
      return;
    }
    let grpId: string | null = null;
    let crossingsCount = 0;
    commitDoc((draft) => {
      const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
      let grp = selectedObjects.length === 1 && selectedObjects[0].type === 'group' ? draft.objects[selectedObjects[0].id] : undefined;
      if (!grp && selectedObjects.length >= 2) {
        const targets = selectedObjects.map((s) => draft.objects[s.id]).filter(Boolean);
        const box = getSelectionBounds(targets) ?? { x: 0, y: 0, width: 100, height: 100 };
        const id = nextId('grp');
        grp = createVectorObject('group', layer.id, {
          id,
          name: 'Intertwine Group',
          x: box.x,
          y: box.y,
          width: Math.max(1, box.width),
          height: Math.max(1, box.height),
          childrenIds: targets.map((t) => t.id),
        });
        const removeSet = new Set(targets.map((t) => t.id));
        for (const t of targets) {
          t.parentId = id;
          t.x = Number((t.x - box.x).toFixed(2));
          t.y = Number((t.y - box.y).toFixed(2));
        }
        for (const l of draft.layers) l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
        draft.objects[id] = grp;
        layer.objectIds.push(id);
      }
      if (!grp) return;
      const crossings = detectGroupPathCrossings(draft, grp);
      grp.intertwineCrossings = crossings;
      grpId = grp.id;
      crossingsCount = crossings.length;
    }, 'Vector Intertwine');
    if (grpId) setSelectedIds([grpId]);
    setStatusMessage(
      crossingsCount > 0
        ? `Intertwined ${crossingsCount} path crossing(s) — flip crossings in Appearance`
        : 'Created Intertwine group (no segment crossings detected yet)'
    );
  }, [commitDoc, selectedObjects]);

  const flipIntertwineCrossing = useCallback(
    (groupId: string, crossingId: string) => {
      commitDoc((draft) => {
        const grp = draft.objects[groupId];
        if (!grp || !grp.intertwineCrossings || !grp.childrenIds?.length) return;
        const cids = grp.childrenIds;
        grp.intertwineCrossings = grp.intertwineCrossings.map((cr) => {
          if (cr.id !== crossingId) return cr;
          const idx = cids.indexOf(cr.frontChildId);
          const nextCid = cids[(idx + 1) % cids.length] ?? cids[0];
          return { ...cr, frontChildId: nextCid };
        });
      }, 'Flip Intertwine Weave');
      setStatusMessage('Flipped over/under intertwine crossing');
    },
    [commitDoc]
  );

  const replaceBlendSpineWithSelection = useCallback(() => {
    const curDoc = docRef.current;
    const blendStep = selectedObjects.find((o) => Boolean(o.blendGroup));
    const spineObj = selectedObjects.find((o) => !o.blendGroup && o.type !== 'group' && o.type !== 'text' && o.type !== 'image');
    if (!blendStep?.blendGroup || !spineObj) {
      setStatusMessage('Select any existing Blend step plus a path to replace the Blend spine.');
      return;
    }
    const { sourceAId, sourceBId } = blendStep.blendGroup;
    const steps = blendStep.blendGroup.steps;
    if (!sourceAId || !sourceBId || !curDoc.objects[sourceAId] || !curDoc.objects[sourceBId]) {
      setStatusMessage('Blend source endpoints not found.');
      return;
    }
    updateBlendSteps(sourceAId, sourceBId, steps, { spinePathId: spineObj.id });
    setStatusMessage(`Replaced blend spine with "${spineObj.name}"`);
  }, [selectedObjects, updateBlendSteps]);

  const reverseBlendOrder = useCallback(() => {
    const blendStep = selectedObjects.find((o) => Boolean(o.blendGroup));
    if (!blendStep?.blendGroup?.sourceAId || !blendStep?.blendGroup?.sourceBId) {
      setStatusMessage('Select a blended object step to reverse blend direction.');
      return;
    }
    const { sourceAId, sourceBId, steps, reverseOrder } = blendStep.blendGroup;
    updateBlendSteps(sourceAId, sourceBId, steps, { reverseOrder: !reverseOrder });
  }, [selectedObjects, updateBlendSteps]);

  const updateGraphObjectData = useCallback(
    (groupId: string, nextData: GraphChartData) => {
      const curDoc = docRef.current;
      const grp = curDoc.objects[groupId];
      if (!grp) return;
      const created = createRichDataGraphObjects(
        nextData,
        grp.layerId,
        { x: grp.x, y: grp.y, width: Math.max(120, grp.width), height: Math.max(90, grp.height) },
        grp.opacity ?? 1,
        grp.id
      );
      commitDoc((draft) => {
        const old = draft.objects[groupId];
        const rmIds = new Set<string>(old?.childrenIds ?? []);
        for (const id of rmIds) delete draft.objects[id];
        for (const obj of created) {
          draft.objects[obj.id] = obj;
        }
      }, `Update Graph (${nextData.chartType})`);
      setSelectedIds([groupId]);
      setStatusMessage(`Updated ${nextData.chartType} chart`);
    },
    [commitDoc]
  );

  const runScriptOnDocument = useCallback(
    (code: string) => {
      const preview = runVectorMasterScript(code, docRef.current, selectedIdsRef.current);
      if (preview.error) {
        setStatusMessage(`Script error: ${preview.error}`);
        return preview;
      }
      commitDoc((draft) => {
        runVectorMasterScript(code, draft, selectedIdsRef.current);
      }, 'Run JS Macro Script');
      setStatusMessage(preview.logs[0] ?? 'Executed script macro');
      return preview;
    },
    [commitDoc]
  );

  // Pillar 1-7 Studio Operations: Expand Appearance, Path Precision, Live Paint, Patterns, Global Swatches, Graphic Styles, Threaded Text
  const expandSelectedAppearance = useCallback(() => {
    if (selectedObjects.length === 0) {
      setStatusMessage('Select an object with Live Effects or Live Paint to expand.');
      return;
    }
    const createdIds: string[] = [];
    commitDoc((draft) => {
      const layer = draft.layers.find((l) => l.id === draft.activeLayerId) ?? draft.layers[0];
      for (const sel of selectedObjects) {
        const obj = draft.objects[sel.id];
        if (!obj || obj.locked) continue;
        if (obj.livePaint) {
          const childObjs = (obj.childrenIds ?? [])
            .map((cid) => draft.objects[cid])
            .filter((c): c is VectorObject => Boolean(c));
          const faces = expandLivePaintGroupToObjects(obj, childObjs);
          if (faces.length > 0) {
            const targetLyr = draft.layers.find((l) => l.id === obj.layerId) ?? layer;
            const idx = targetLyr.objectIds.indexOf(obj.id);
            for (const cid of obj.childrenIds ?? []) {
              delete draft.objects[cid];
            }
            for (const f of faces) {
              draft.objects[f.id] = f;
              createdIds.push(f.id);
            }
            targetLyr.objectIds.splice(Math.max(0, idx), 1, ...faces.map((f) => f.id));
            delete draft.objects[obj.id];
          }
          continue;
        }
        const expanded = expandAppearanceToVectorObjects(obj);
        if (expanded.length > 0) {
          const targetLyr = draft.layers.find((l) => l.id === obj.layerId) ?? layer;
          const idx = targetLyr.objectIds.indexOf(obj.id);
          for (const ex of expanded) {
            draft.objects[ex.id] = ex;
            createdIds.push(ex.id);
          }
          targetLyr.objectIds.splice(Math.max(0, idx), 1, ...expanded.map((e) => e.id));
          delete draft.objects[obj.id];
        }
      }
    }, 'Expand Appearance');
    if (createdIds.length > 0) {
      setSelectedIds(createdIds);
      setStatusMessage(`Expanded appearance into ${createdIds.length} editable vector object(s)`);
    }
  }, [commitDoc, selectedObjects]);

  const joinSelectedPaths = useCallback(() => {
    const targets = selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text');
    if (targets.length === 0) {
      setStatusMessage('Select 1 open path or 2+ paths to join.');
      return;
    }
    const joinedRes = joinOpenObjects(targets);
    if (!joinedRes) {
      setStatusMessage('Unable to join selected paths.');
      return;
    }
    const joined = createVectorObject('path', targets[0].layerId, {
      name: `${targets[0].name} (Joined)`,
      x: joinedRes.x,
      y: joinedRes.y,
      width: joinedRes.width,
      height: joinedRes.height,
      fill: structuredClone(targets[0].fill),
      stroke: structuredClone(targets[0].stroke),
      opacity: targets[0].opacity,
      blendMode: targets[0].blendMode,
      pathData: joinedRes.joinedPath,
    });
    commitDoc((draft) => {
      const layer = draft.layers.find((l) => l.id === targets[0].layerId) ?? draft.layers[0];
      const removeSet = new Set(targets.map((t) => t.id));
      for (const rid of removeSet) delete draft.objects[rid];
      for (const l of draft.layers) {
        l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
      }
      draft.objects[joined.id] = joined;
      layer.objectIds.push(joined.id);
    }, 'Join Paths');
    setSelectedIds([joined.id]);
    setStatusMessage(`Joined ${targets.length} path(s) cleanly`);
  }, [commitDoc, selectedObjects]);

  const averageSelectedAnchors = useCallback(
    (axis: 'both' | 'horizontal' | 'vertical' = 'both') => {
      const byObj = new Map<string, number[]>();
      for (const a of selectedAnchors) {
        const list = byObj.get(a.objId) ?? [];
        list.push(a.pointIndex);
        byObj.set(a.objId, list);
      }
      if (byObj.size === 0 && selectedAnchor) {
        byObj.set(selectedAnchor.objId, [selectedAnchor.pointIndex]);
      }
      if (byObj.size === 0) {
        setStatusMessage('Select 2+ anchor points with Direct Selection (A) to average.');
        return;
      }
      commitDoc((draft) => {
        for (const [objId, indices] of byObj.entries()) {
          const obj = draft.objects[objId];
          if (!obj || obj.locked || indices.length < 2) continue;
          const pd = obj.pathData ?? shapeToPathData(obj);
          const avgPd = averageAnchorPointsOnPath(pd, indices, axis);
          const norm = normalizePathToOrigin(avgPd);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = norm.width;
          obj.height = norm.height;
          obj.pathData = norm.normalized;
        }
      }, `Average Anchors (${axis})`);
      setStatusMessage(`Averaged anchor points (${axis})`);
    },
    [commitDoc, selectedAnchor, selectedAnchors]
  );

  const addAnchorPointsSelected = useCallback(() => {
    const targets = selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text');
    if (targets.length === 0) {
      setStatusMessage('Select a shape or path to subdivide with midpoint anchors.');
      return;
    }
    commitDoc((draft) => {
      for (const t of targets) {
        const obj = draft.objects[t.id];
        if (!obj || obj.locked) continue;
        const base = obj.pathData ?? shapeToPathData(obj);
        const subdivided = addMidpointAnchorsToPath(base);
        const norm = normalizePathToOrigin(subdivided);
        obj.type = 'path';
        obj.x += norm.offsetX;
        obj.y += norm.offsetY;
        obj.width = norm.width;
        obj.height = norm.height;
        obj.pathData = norm.normalized;
      }
    }, 'Add Anchor Points');
    setStatusMessage('Inserted midpoint anchors on all segments');
  }, [commitDoc, selectedObjects]);

  const splitSelectedIntoGrid = useCallback(
    (rows = 2, cols = 2, gutter = 8) => {
      const target = selectedObjects[0];
      if (!target) {
        setStatusMessage('Select an object to split into a grid.');
        return;
      }
      const cells = splitObjectBoundsIntoGrid(target, rows, cols, gutter);
      if (cells.length === 0) return;
      commitDoc((draft) => {
        const layer = draft.layers.find((l) => l.id === target.layerId) ?? draft.layers[0];
        const idx = layer.objectIds.indexOf(target.id);
        delete draft.objects[target.id];
        for (const c of cells) {
          draft.objects[c.id] = c;
        }
        layer.objectIds.splice(Math.max(0, idx), 1, ...cells.map((c) => c.id));
      }, `Split Into ${rows}×${cols} Grid`);
      setSelectedIds(cells.map((c) => c.id));
      setStatusMessage(`Split selection into ${rows}×${cols} grid`);
    },
    [commitDoc, selectedObjects]
  );

  const cleanUpDocument = useCallback(() => {
    let removedCount = 0;
    commitDoc((draft) => {
      const toDelete = new Set<string>();
      for (const obj of Object.values(draft.objects)) {
        if (obj.parentId) continue;
        const isStrayPoint =
          obj.type === 'path' &&
          (!obj.pathData || obj.pathData.points.length <= 1);
        const isEmptyText = obj.type === 'text' && !(obj.text ?? '').trim();
        const isUnpainted =
          obj.type !== 'group' &&
          obj.type !== 'image' &&
          obj.type !== 'text' &&
          obj.fill.type === 'none' &&
          (obj.stroke.type === 'none' || obj.stroke.width <= 0);
        if (isStrayPoint || isEmptyText || isUnpainted) {
          toDelete.add(obj.id);
        }
      }
      removedCount = toDelete.size;
      for (const id of toDelete) delete draft.objects[id];
      for (const l of draft.layers) {
        l.objectIds = l.objectIds.filter((oid) => !toDelete.has(oid));
      }
    }, 'Clean Up Stray Objects');
    setSelectedIds((prev) => prev.filter((id) => Boolean(docRef.current.objects[id])));
    setStatusMessage(
      removedCount > 0 ? `Cleaned up ${removedCount} stray/unpainted object(s)` : 'Document is already clean'
    );
  }, [commitDoc]);

  const convertSelectionToLivePaint = useCallback(() => {
    const candidates = selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text');
    if (candidates.length === 0) {
      setStatusMessage('Select 1+ shapes or overlapping paths to create a Live Paint group.');
      return;
    }
    const lpData = buildLivePaintRegionsFromObjects(candidates, view.livePaintGapSize ?? 'medium');
    const bounds = getSelectionBounds(candidates);
    if (!bounds) return;
    const grpId = nextId('lp');
    commitDoc((draft) => {
      const layer = draft.layers.find((l) => l.id === candidates[0].layerId) ?? draft.layers[0];
      const childIds = candidates.map((c) => c.id);
      for (const cid of childIds) {
        const ch = draft.objects[cid];
        if (ch) {
          ch.parentId = grpId;
          ch.x -= bounds.x;
          ch.y -= bounds.y;
        }
        for (const l of draft.layers) {
          l.objectIds = l.objectIds.filter((oid) => oid !== cid);
        }
      }
      const lpGroup = createVectorObject('group', layer.id, {
        id: grpId,
        name: `Live Paint (${lpData.regions.length} faces)`,
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        childrenIds: childIds,
        fill: createDefaultFill({ type: 'none' }),
        stroke: createDefaultStroke({ type: 'none', width: 0 }),
        livePaint: {
          gapSize: lpData.gapSize,
          regions: lpData.regions.map((r) => ({
            ...r,
            pathData: {
              ...r.pathData,
              points: r.pathData.points.map((pt) => ({ ...pt, x: pt.x - bounds.x, y: pt.y - bounds.y })),
            },
            seedPoint: { x: r.seedPoint.x - bounds.x, y: r.seedPoint.y - bounds.y },
          })),
        },
      });
      draft.objects[grpId] = lpGroup;
      layer.objectIds.push(grpId);
    }, 'Make Live Paint Group');
    setSelectedIds([grpId]);
    setStatusMessage(`Created Live Paint group (${lpData.regions.length} fillable faces)`);
  }, [commitDoc, selectedObjects, view.livePaintGapSize]);

  const createPatternFromSelected = useCallback(
    (name = 'Custom Pattern', tileMode: PatternTileMode = 'grid') => {
      const targets = selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image');
      if (targets.length === 0) {
        setStatusMessage('Select 1+ shapes or paths to create a vector Pattern Swatch.');
        return null;
      }
      const pat = createPatternFromObjects(targets, name, tileMode);
      if (!pat) return null;
      commitDoc((draft) => {
        if (!draft.patterns) draft.patterns = {};
        draft.patterns[pat.id] = pat;
        for (const t of targets) {
          const obj = draft.objects[t.id];
          if (obj && !obj.locked) {
            obj.fill = {
              ...obj.fill,
              type: 'pattern',
              patternId: pat.id,
              patternScale: 1,
              patternRotation: 0,
            };
          }
        }
      }, `Create Pattern: ${pat.name}`);
      setStatusMessage(`Created seamless "${pat.name}" (${tileMode}) swatch`);
      return pat.id;
    },
    [commitDoc, selectedObjects]
  );

  const updateGlobalSwatchColor = useCallback(
    (swatchId: string, nextHex: string) => {
      let updatedObjs = 0;
      commitDoc((draft) => {
        const sw = draft.swatches.find((s) => s.id === swatchId);
        const prevHex = sw?.color ?? nextHex;
        if (sw) {
          sw.color = nextHex;
          sw.isGlobal = true;
        }
        updatedObjs = propagateGlobalSwatchToDoc(draft, swatchId, prevHex, nextHex);
      }, `Update Global Swatch (${nextHex})`);
      setStatusMessage(`Global swatch updated across ${updatedObjs} object(s)`);
    },
    [commitDoc]
  );

  const applyGraphicStyle = useCallback(
    (styleOrId: GraphicStyleDef | string) => {
      const style =
        typeof styleOrId === 'string'
          ? [...BUILTIN_GRAPHIC_STYLES, ...(docRef.current.graphicStyles ?? [])].find((g) => g.id === styleOrId)
          : styleOrId;
      if (!style) return;
      if (selectedIds.length === 0) {
        setStatusMessage('Select an object to apply this Graphic Style.');
        return;
      }
      commitDoc((draft) => {
        for (const id of selectedIds) {
          const obj = draft.objects[id];
          if (!obj || obj.locked) continue;
          obj.fill = structuredClone(style.fill);
          obj.stroke = structuredClone(style.stroke);
          obj.opacity = style.opacity;
          obj.blendMode = style.blendMode;
          if (style.effects) obj.effects = structuredClone(style.effects);
          obj.liveEffects = style.liveEffects ? structuredClone(style.liveEffects) : [];
          obj.graphicStyleId = style.id;
        }
      }, `Apply Style: ${style.name}`);
      setStatusMessage(`Applied "${style.name}" graphic style`);
    },
    [commitDoc, selectedIds]
  );

  const saveGraphicStyleFromSelection = useCallback(
    (name = '') => {
      const target = selectedObjects[0];
      if (!target) {
        setStatusMessage('Select a styled object first to save a Graphic Style.');
        return;
      }
      const style = extractGraphicStyleFromObject(target, name);
      commitDoc((draft) => {
        if (!Array.isArray(draft.graphicStyles)) draft.graphicStyles = [];
        draft.graphicStyles.push(style);
        const live = draft.objects[target.id];
        if (live) live.graphicStyleId = style.id;
      }, `Save Graphic Style: ${style.name}`);
      setStatusMessage(`Saved Graphic Style "${style.name}"`);
    },
    [commitDoc, selectedObjects]
  );

  const linkThreadedTextFrames = useCallback(() => {
    const texts = selectedObjects.filter((o) => o.type === 'text');
    if (texts.length < 2) {
      setStatusMessage('Select 2+ text objects to thread text overflow across frames.');
      return;
    }
    commitDoc((draft) => {
      for (let i = 0; i < texts.length; i++) {
        const cur = draft.objects[texts[i].id];
        if (!cur) continue;
        cur.textBoxMode = 'area';
        cur.threadedPrevId = i > 0 ? texts[i - 1].id : undefined;
        cur.threadedNextId = i < texts.length - 1 ? texts[i + 1].id : undefined;
      }
    }, `Thread ${texts.length} Text Frames`);
    setStatusMessage(`Threaded overflow across ${texts.length} text frames`);
  }, [commitDoc, selectedObjects]);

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
    try {
      await saveProjectToStore(docRef.current);
      setStatusMessage(`Saved "${docRef.current.name}" locally`);
    } catch {
      setStatusMessage('Unable to save project locally.');
    }
  }, []);

  const openPanelsRef = useRef(openPanels);
  openPanelsRef.current = openPanels;

  const togglePanel = useCallback((panelId: PanelId) => {
    const isCurrentlyOpen = openPanelsRef.current.includes(panelId);
    setOpenPanels((prev) =>
      prev.includes(panelId) ? prev.filter((p) => p !== panelId) : [...prev, panelId]
    );
    if (!isCurrentlyOpen) {
      setPanelFocusNonce((n) => n + 1);
    }
    setActiveRightPanel(panelId);
  }, []);

  const focusPanel = useCallback((panelId: PanelId) => {
    setOpenPanels((prev) => (prev.includes(panelId) ? prev : [...prev, panelId]));
    setActiveRightPanel(panelId);
    setPanelFocusNonce((n) => n + 1);
  }, []);

  const measureCanvasViewport = useCallback(
    (showRulers: boolean, workspaceMode: WorkspaceMode = preferences.workspaceMode) => {
      if (typeof document !== 'undefined') {
        const el = document.querySelector('[data-vm-canvas-viewport="true"]');
        if (el) {
          const rect = el.getBoundingClientRect();
          const rulerOffset = showRulers ? 24 : 0;
          if (rect.width >= 120 && rect.height >= 120) {
            return {
              width: Math.max(120, rect.width - rulerOffset),
              height: Math.max(120, rect.height - rulerOffset),
            };
          }
        }
      }
      if (typeof window !== 'undefined') {
        return estimateCanvasViewportSize(window.innerWidth, window.innerHeight, workspaceMode, showRulers);
      }
      return { width: 1080, height: 720 };
    },
    [preferences.workspaceMode]
  );

  const resetWorkspace = useCallback(() => {
    setOpenPanels(['properties', 'layers', 'color', 'swatches', 'stroke', 'align', 'pathfinder', 'gradient']);
    setActiveRightPanel('properties');
    setPanelFocusNonce((n) => n + 1);
    setPreferences((p) => ({ ...p, workspaceMode: 'standard' }));
    setView((v) => {
      const vp = measureCanvasViewport(v.showRulers, 'standard');
      const centered = activeArtboard
        ? computeCenteredArtboardView(activeArtboard, vp.width, vp.height)
        : { zoom: 0.62, panX: 0, panY: 0 };
      return { ...v, zoom: centered.zoom, panX: 0, panY: 0, presentationMode: false };
    });
  }, [activeArtboard, measureCanvasViewport]);

  const zoomToFit = useCallback(() => {
    const ab = activeArtboard;
    if (!ab) return;
    setView((v) => {
      const vp = measureCanvasViewport(v.showRulers);
      const centered = computeCenteredArtboardView(ab, vp.width, vp.height);
      return { ...v, zoom: centered.zoom, panX: 0, panY: 0 };
    });
  }, [activeArtboard, measureCanvasViewport]);

  const zoomToSelection = useCallback(() => {
    const bounds = getSelectionBounds(selectedObjects);
    if (!bounds || !activeArtboard) {
      zoomToFit();
      return;
    }
    setView((v) => {
      const vp = measureCanvasViewport(v.showRulers);
      const zoom = computeCenteredArtboardFitZoom(bounds.width, bounds.height, vp.width, vp.height, {
        paddingRatio: 0.7,
        minZoom: 0.1,
        maxZoom: 16,
      });
      const pan = computeCenteredPanForBounds(bounds, activeArtboard, zoom);
      return { ...v, zoom, panX: pan.panX, panY: pan.panY };
    });
  }, [activeArtboard, measureCanvasViewport, selectedObjects, zoomToFit]);

  const resetPreferences = useCallback(() => setPreferences(DEFAULT_PREFERENCES), []);

  return useMemo(
    () => ({
      doc,
      setDoc,
      commitDoc,
      mutateDocSilent,
      pushCurrentSnapshotToHistory,
      replaceDocument,
      hydrateTabState,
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
      panelFocusNonce,
      togglePanel,
      focusPanel,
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
      applyShapeBuilderPieces,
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
      flipSelected,
      rotateSelected90,
      releaseCompoundOrMask,
      addLayer,
      deleteLayer,
      duplicateLayer,
      modifyAnchor,
      roundAnchorCorners,
      smoothAnchorPoint,
      updateSelectedVertex,
      setSelectedAnchorsPointType,
      deleteSelectedAnchors,
      nudgeSelectedAnchors,
      alignSelectedAnchors,
      transformSelectedPathTopology,
      selectAdjacentVertex,
      applyRepeatGrid,
      offsetSelectedPath,
      outlineSelectedStroke,
      simplifySelectedPath,
      createSymbolFromSelection,
      insertSymbolInstance,
      syncSymbolInstances,
      unlinkSymbolInstance,
      updateBlendSteps,
      setRepeatModeOnSelection,
      expandSelectedRepeatGroup,
      detectIntertwineOnSelection,
      flipIntertwineCrossing,
      replaceBlendSpineWithSelection,
      reverseBlendOrder,
      updateGraphObjectData,
      runScriptOnDocument,
      addArtboard,
      saveCurrentProject,
      zoomToFit,
      zoomToSelection,
      resetPreferences,
      applyLiveCompoundBoolean,
      applyWarpPreset,
      applyPathDistortEffect,
      expandSelectedAppearance,
      joinSelectedPaths,
      averageSelectedAnchors,
      addAnchorPointsSelected,
      splitSelectedIntoGrid,
      cleanUpDocument,
      convertSelectionToLivePaint,
      createPatternFromSelected,
      updateGlobalSwatchColor,
      applyGraphicStyle,
      saveGraphicStyleFromSelection,
      linkThreadedTextFrames,
      liveSyncEnabled,
      setLiveSyncEnabled,
    }),
    [
      doc,
      commitDoc,
      mutateDocSilent,
      pushCurrentSnapshotToHistory,
      replaceDocument,
      hydrateTabState,
      history,
      historyIndex,
      undo,
      redo,
      jumpToHistory,
      selectedIds,
      selectedObjects,
      selectedAnchor,
      selectedAnchors,
      activeTool,
      toolOptions,
      preferences,
      view,
      openPanels,
      activeRightPanel,
      panelFocusNonce,
      togglePanel,
      focusPanel,
      resetWorkspace,
      statusMessage,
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
      applyShapeBuilderPieces,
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
      flipSelected,
      rotateSelected90,
      releaseCompoundOrMask,
      addLayer,
      deleteLayer,
      duplicateLayer,
      modifyAnchor,
      roundAnchorCorners,
      smoothAnchorPoint,
      updateSelectedVertex,
      setSelectedAnchorsPointType,
      deleteSelectedAnchors,
      nudgeSelectedAnchors,
      alignSelectedAnchors,
      transformSelectedPathTopology,
      selectAdjacentVertex,
      applyRepeatGrid,
      offsetSelectedPath,
      outlineSelectedStroke,
      simplifySelectedPath,
      createSymbolFromSelection,
      insertSymbolInstance,
      syncSymbolInstances,
      unlinkSymbolInstance,
      updateBlendSteps,
      setRepeatModeOnSelection,
      expandSelectedRepeatGroup,
      detectIntertwineOnSelection,
      flipIntertwineCrossing,
      replaceBlendSpineWithSelection,
      reverseBlendOrder,
      updateGraphObjectData,
      runScriptOnDocument,
      addArtboard,
      saveCurrentProject,
      zoomToFit,
      zoomToSelection,
      resetPreferences,
      applyLiveCompoundBoolean,
      applyWarpPreset,
      applyPathDistortEffect,
      expandSelectedAppearance,
      joinSelectedPaths,
      averageSelectedAnchors,
      addAnchorPointsSelected,
      splitSelectedIntoGrid,
      cleanUpDocument,
      convertSelectionToLivePaint,
      createPatternFromSelected,
      updateGlobalSwatchColor,
      applyGraphicStyle,
      saveGraphicStyleFromSelection,
      linkThreadedTextFrames,
      liveSyncEnabled,
    ]
  );
}
