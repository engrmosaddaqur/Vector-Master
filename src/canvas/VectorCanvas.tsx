import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { objectToWorldPolygon, pointInPolygon, runPathfinderOperation } from '../engine/booleanOps';
import { getSelectionBounds } from '../engine/documentFactory';
import { createDefaultFill, createDefaultStroke, createVectorObject } from '../engine/documentFactory';
import { hasActiveObjectEffects } from '../engine/effectsEngine';
import { convertTextObjectToGlyphOutlines, wrapTextLines } from '../engine/fontOutlineEngine';
import { exportDocument } from '../export/exportEngine';
import {
  applyCornerRadiusToPath,
  applyCustomHandleToAnchor,
  applySmoothToAnchor,
  buildVariableWidthOutlinePathData,
  computeAnchorCornerInfo,
  createArcPathData,
  createSpiralPathData,
  findClosestSegmentOnPath,
  generateBlendObjects,
  nextId,
  normalizePathToOrigin,
  pathDataToSvgD,
  shapeToPathData,
  smoothPathPoints,
  svgDToPathData,
} from '../engine/pathEngine';
import { hexToRgb, rgbToHex } from '../engine/colorEngine';
import { pxToUnit, unitToPx } from '../engine/documentFactory';
import {
  buildPerspectiveGridGeometry,
  buildPerspectiveQuadFromDrag,
  DEFAULT_PERSPECTIVE_SETTINGS,
} from '../engine/perspectiveEngine';
import {
  AlignmentGuideLine,
  EqualSpacingIndicator,
  computeDynamicSmartGuides,
  computeResizeSmartGuides,
  snapDraggedGuidePosition,
} from '../engine/smartGuides';
import {
  buildSnapGeometryIndex,
  PolarGuideRay,
  resolvePrecisionSnap,
  SnapCandidate,
} from '../engine/snapEngine';
import { BBox, buildSpatialIndexFromBounds } from '../engine/spatialIndex';
import {
  AnchorPoint,
  Artboard,
  GradientDef,
  GuideLine,
  PathData,
  Point2D,
  ToolId,
  UnitType,
  VectorDocument,
  VectorObject,
  ViewSettings,
} from '../engine/types';
import { ToolOptions } from '../app/useVectorEditor';
import { GRADIENT_PRESETS, SHAPE_LIBRARY } from '../presets/presetsData';
import { PerspectiveHandleTarget, PerspectiveOverlay, PerspectivePlaneHud } from './PerspectiveOverlay';
import { RulersOverlay } from './RulersOverlay';

function collectSubtreeIds(root: VectorObject, objects: Record<string, VectorObject>): string[] {
  const ids: string[] = [];
  const stack = [root.id];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (ids.includes(id)) continue;
    ids.push(id);
    const cur = objects[id];
    if (cur?.childrenIds?.length) {
      cur.childrenIds.forEach((cid) => stack.push(cid));
    }
  }
  return ids;
}

interface VectorCanvasProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedIds: string[];
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  selectedAnchor: { objId: string; pointIndex: number } | null;
  setSelectedAnchor: (anchor: { objId: string; pointIndex: number } | null) => void;
  selectedAnchors: Array<{ objId: string; pointIndex: number }>;
  setSelectedAnchors: (anchors: Array<{ objId: string; pointIndex: number }>) => void;
  activeTool: ToolId;
  setActiveTool: (tool: ToolId) => void;
  toolOptions: ToolOptions;
  onUpdateToolOptions?: React.Dispatch<React.SetStateAction<ToolOptions>>;
  view: ViewSettings;
  setView: React.Dispatch<React.SetStateAction<ViewSettings>>;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onMutateSilent: (updater: (draft: VectorDocument) => void) => void;
  onPushSnapshot: (label: string) => void;
  onAddObjects: (items: VectorObject[], selectNew?: boolean, label?: string) => void;
  onModifyAnchor: (action: 'add' | 'delete' | 'convert' | 'smooth' | 'split', objId: string, idx: number, tParam?: number) => void;
  onRoundAnchorCorners?: (objId: string, pointIndices: number[], radius: number) => void;
  onSmoothAnchorPoint?: (objId: string, pointIndices: number[], tension?: number) => void;
  onApplyRepeatGrid?: (rows: number, cols: number, gap: number, radialCount?: number) => void;
  onApplyPathfinderUnite: (explicitIds?: string[]) => void;
  onApplyPathfinderOp?: (op: 'unite' | 'minus-front' | 'intersect' | 'divide', explicitIds?: string[]) => void;
  isolatedGroupId?: string | null;
  onSetIsolatedGroupId?: (groupId: string | null) => void;
  virtualShift?: boolean;
  virtualAlt?: boolean;
  onDeleteSelected: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onArrange: (dir: 'front' | 'forward' | 'backward' | 'back') => void;
  onExpandToPaths: () => void | Promise<void>;
  onSetStatus: (msg: string) => void;
  isTouchLayout: boolean;
}

type DragMode =
  | { kind: 'none' }
  | { kind: 'pan'; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
  | { kind: 'move'; startWorld: Point2D; origPositions: Record<string, { x: number; y: number }> }
  | {
      kind: 'resize';
      handle: string;
      startWorld: Point2D;
      origBox: { x: number; y: number; width: number; height: number };
      rootIds: string[];
      origObjects: Record<string, VectorObject>;
    }
  | { kind: 'rotate'; center: Point2D; startAngle: number; origRotations: Record<string, number> }
  | { kind: 'marquee'; startWorld: Point2D; currWorld: Point2D }
  | { kind: 'anchor-marquee'; startWorld: Point2D; currWorld: Point2D }
  | { kind: 'lasso'; points: Point2D[] }
  | { kind: 'draw-shape'; tool: ToolId; startWorld: Point2D; currWorld: Point2D }
  | { kind: 'freehand'; tool: ToolId; points: Point2D[] }
  | { kind: 'pen-handle'; index: number; startWorld: Point2D }
  | {
      kind: 'anchor-drag';
      objId: string;
      pointIndex: number;
      part: 'point' | 'in' | 'out';
      startWorld: Point2D;
      origObjects: Record<string, VectorObject>;
    }
  | { kind: 'gradient-gizmo'; gradientId: string; objId: string; handle: 'start' | 'end' | 'center' | 'radius'; origGradient: GradientDef }
  | { kind: 'transform-tool'; tool: ToolId; startWorld: Point2D; rootIds: string[]; origObjects: Record<string, VectorObject> }
  | { kind: 'knife'; startWorld: Point2D; currWorld: Point2D }
  | { kind: 'erase'; erasedIds: string[] }
  | {
      kind: 'guide-drag';
      guideId: string | null;
      orientation: 'horizontal' | 'vertical';
      position: number;
      isNew: boolean;
      overRuler: boolean;
    }
  | {
      kind: 'corner-radius';
      objId: string;
      objX: number;
      objY: number;
      pointIndices: number[];
      basePath: PathData;
      bisector: Point2D;
      anchorWorld: Point2D;
      radius: number;
      maxRadius: number;
      previewPath: PathData;
    }
  | {
      kind: 'anchor-smooth';
      objId: string;
      objX: number;
      objY: number;
      pointIndex: number;
      basePath: PathData;
      anchorWorld: Point2D;
      previewPath: PathData;
      outDx: number;
      outDy: number;
      hasDragged: boolean;
    }
  | { kind: 'measure'; startWorld: Point2D; currWorld: Point2D }
  | { kind: 'perspective-handle'; target: PerspectiveHandleTarget }
  | { kind: 'mesh-node'; objId: string; nodeId: string }
  | {
      kind: 'width-profile';
      objId: string;
      t: number;
      startWorld: Point2D;
      baseWidth: number;
      origProfile: Array<{ t: number; scale: number }>;
    }
  | {
      kind: 'live-rect-corner';
      objId: string;
      cornerX: number;
      cornerY: number;
      dirX: number;
      dirY: number;
      maxRadius: number;
      radius: number;
    }
  | {
      kind: 'text-path-offset';
      objId: string;
      startPt: Point2D;
      endPt: Point2D;
      offsetPct: number;
    };

export const VectorCanvas: React.FC<VectorCanvasProps> = ({
  doc,
  activeArtboard,
  selectedIds,
  setSelectedIds,
  selectedAnchor,
  setSelectedAnchor,
  selectedAnchors,
  setSelectedAnchors,
  activeTool,
  setActiveTool,
  toolOptions,
  onUpdateToolOptions,
  view,
  setView,
  onCommitDoc,
  onMutateSilent,
  onPushSnapshot,
  onAddObjects,
  onModifyAnchor,
  onRoundAnchorCorners,
  onSmoothAnchorPoint,
  onApplyRepeatGrid,
  onApplyPathfinderUnite,
  onApplyPathfinderOp,
  isolatedGroupId = null,
  onSetIsolatedGroupId,
  virtualShift = false,
  virtualAlt = false,
  onDeleteSelected,
  onCopy,
  onCut,
  onPaste,
  onDuplicate,
  onGroup,
  onUngroup,
  onArrange,
  onExpandToPaths,
  onSetStatus,
  isTouchLayout,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragMode>({ kind: 'none' });
  const [spacePressed, setSpacePressed] = useState(false);
  const [penPoints, setPenPoints] = useState<AnchorPoint[]>([]);
  const [cursorWorld, setCursorWorld] = useState<Point2D>({ x: 0, y: 0 });
  const [cursorScreen, setCursorScreen] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [smartGuides, setSmartGuides] = useState<{
    lines: AlignmentGuideLine[];
    spacing: EqualSpacingIndicator[];
  }>({ lines: [], spacing: [] });
  const [shapeBuilderPreview, setShapeBuilderPreview] = useState<{
    d: string;
    mode: 'unite' | 'subtract';
    targetIds: string[];
  } | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const [guideEditor, setGuideEditor] = useState<{
    guideId: string;
    orientation: 'horizontal' | 'vertical';
    valueStr: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const handleOutside = (e: PointerEvent) => {
      if (contextMenuRef.current && contextMenuRef.current.contains(e.target as Node)) return;
      setContextMenu(null);
    };
    const handleClose = () => setContextMenu(null);
    window.addEventListener('pointerdown', handleOutside);
    window.addEventListener('blur', handleClose);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('blur', handleClose);
    };
  }, [contextMenu]);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({ width: 960, height: 640 });
  const [activeSnap, setActiveSnap] = useState<SnapCandidate | null>(null);
  const [activePolarRay, setActivePolarRay] = useState<PolarGuideRay | null>(null);
  const [lastMeasure, setLastMeasure] = useState<{ start: Point2D; end: Point2D } | null>(null);

  // Touch pinch-to-zoom, 2-finger pan, stylus palm rejection & pressure tracking
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number; midX: number; midY: number; panX: number; panY: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const activePenPointerIdRef = useRef<number | null>(null);
  const strokePressuresRef = useRef<number[]>([]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setViewportSize({ width: Math.max(100, r.width), height: Math.max(100, r.height) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Point2D => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const rulerOffset = view.showRulers && !isTouchLayout ? 24 : 0;
      const centerX = (rect.width - rulerOffset) / 2;
      const centerY = (rect.height - rulerOffset) / 2;
      const sx = clientX - rect.left - rulerOffset - centerX - view.panX;
      const sy = clientY - rect.top - rulerOffset - centerY - view.panY;
      return {
        x: sx / view.zoom + activeArtboard.width / 2 + activeArtboard.x,
        y: sy / view.zoom + activeArtboard.height / 2 + activeArtboard.y,
      };
    },
    [activeArtboard, isTouchLayout, view.panX, view.panY, view.showRulers, view.zoom]
  );

  // Geometry snap index excluding currently moving/resized objects so objects don't self-snap
  const excludeIdsForSnap = useMemo(() => {
    if (drag.kind === 'move' || drag.kind === 'resize' || drag.kind === 'anchor-drag') {
      return selectedIds;
    }
    return [];
  }, [drag.kind, selectedIds]);

  const snapIndex = useMemo(
    () =>
      buildSnapGeometryIndex(
        doc,
        excludeIdsForSnap,
        (view.snapToPoint || view.snapToObject) && (view.snapIntersections ?? true)
      ),
    [doc, excludeIdsForSnap, view.snapIntersections, view.snapToObject, view.snapToPoint]
  );

  const perspSettings = view.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS;

  const perspectiveGeo = useMemo(
    () => (perspSettings.mode !== 'off' ? buildPerspectiveGridGeometry(activeArtboard, perspSettings) : null),
    [activeArtboard, perspSettings]
  );

  const snapWorldPoint = useCallback(
    (world: Point2D, fromOrigin?: Point2D | null, forceShift = false) =>
      resolvePrecisionSnap({
        cursor: world,
        fromOrigin,
        doc,
        artboard: activeArtboard,
        view,
        index: snapIndex,
        forceOrthoShift: forceShift,
        perspectiveGeo,
      }),
    [activeArtboard, doc, perspectiveGeo, snapIndex, view]
  );

  // Finish Pen/Curvature path
  const commitPenPath = useCallback(
    (closePath = false, overridePoints?: AnchorPoint[]) => {
      const sourcePts = overridePoints ?? penPoints;
      if (sourcePts.length < 2) {
        setPenPoints([]);
        return;
      }
      const norm = normalizePathToOrigin({ closed: closePath, points: sourcePts });
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      const newObj = createVectorObject('path', layer.id, {
        name: closePath ? 'Closed Vector Path' : 'Open Vector Path',
        x: norm.offsetX,
        y: norm.offsetY,
        width: norm.width,
        height: norm.height,
        pathData: norm.normalized,
        opacity: toolOptions.defaultOpacity ?? 1,
        fill:
          closePath && !toolOptions.defaultFillNone
            ? createDefaultFill({ color: toolOptions.defaultFill })
            : createDefaultFill({ type: 'none' }),
        stroke: toolOptions.defaultStrokeNone
          ? createDefaultStroke({ type: 'none', width: 0 })
          : createDefaultStroke({
              color: toolOptions.defaultStroke,
              width: toolOptions.strokeWidth,
              dashArray: toolOptions.defaultDashArray ?? [],
              lineCap: toolOptions.defaultLineCap ?? 'round',
            }),
      });
      onAddObjects([newObj], true, 'Draw Pen Path');
      setPenPoints([]);
      onSetStatus('Path created');
    },
    [doc.activeLayerId, doc.layers, onAddObjects, onSetStatus, penPoints, toolOptions]
  );

  useEffect(() => {
    if (activeTool !== 'pen' && activeTool !== 'curvature' && penPoints.length > 0) {
      setPenPoints([]);
    }
  }, [activeTool, penPoints.length]);

  // Spacebar pan + Enter/Escape for Pen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      }
      if (e.key === 'Enter' && penPoints.length >= 2) {
        commitPenPath(false);
      }
      if (e.key === 'Escape') {
        setPenPoints([]);
        setContextMenu(null);
        setEditingTextId(null);
        setLastMeasure(null);
        setShapeBuilderPreview(null);
        if (isolatedGroupId) {
          onSetIsolatedGroupId?.(null);
          setSelectedIds([]);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [commitPenPath, isolatedGroupId, onSetIsolatedGroupId, penPoints.length, setSelectedIds]);

  const isolatedGroup = useMemo(
    () => (isolatedGroupId ? doc.objects[isolatedGroupId] ?? null : null),
    [doc.objects, isolatedGroupId]
  );

  const isoOrigin = useMemo<Point2D>(
    () => (isolatedGroup ? { x: isolatedGroup.x, y: isolatedGroup.y } : { x: 0, y: 0 }),
    [isolatedGroup]
  );

  const selectedObjects = useMemo(
    () => selectedIds.map((id) => doc.objects[id]).filter(Boolean),
    [doc.objects, selectedIds]
  );

  const selectionBounds = useMemo(() => {
    const raw = getSelectionBounds(selectedObjects);
    if (!raw || !isolatedGroup) return raw;
    const anyIsolatedChild = selectedObjects.some((o) => o.parentId === isolatedGroup.id);
    if (!anyIsolatedChild) return raw;
    return {
      x: raw.x + isolatedGroup.x,
      y: raw.y + isolatedGroup.y,
      width: raw.width,
      height: raw.height,
    };
  }, [isolatedGroup, selectedObjects]);

  // Spatial Quadtree index & z-order table for fast hit-testing, marquee queries, and viewport culling
  const { spatialIndex, zOrderMap } = useMemo(() => {
    const entries: Array<{ id: string; bounds: BBox }> = [];
    const order = new Map<string, number>();
    let z = 0;

    if (isolatedGroup && isolatedGroup.childrenIds) {
      for (const cid of isolatedGroup.childrenIds) {
        const child = doc.objects[cid];
        if (!child || !child.visible) continue;
        order.set(child.id, z++);
        const pad = Math.max(8, child.stroke.width);
        entries.push({
          id: child.id,
          bounds: {
            x: isolatedGroup.x + child.x - pad,
            y: isolatedGroup.y + child.y - pad,
            width: Math.max(8, child.width + pad * 2),
            height: Math.max(8, child.height + pad * 2),
          },
        });
      }
    } else {
      for (let li = 0; li < doc.layers.length; li++) {
        const layer = doc.layers[li];
        if (!layer.visible) continue;
        for (const oid of layer.objectIds) {
          const obj = doc.objects[oid];
          if (!obj || !obj.visible || obj.parentId) continue;
          order.set(obj.id, z++);
          const pad = Math.max(8, obj.stroke.width);
          entries.push({
            id: obj.id,
            bounds: {
              x: obj.x - pad,
              y: obj.y - pad,
              width: Math.max(8, obj.width + pad * 2),
              height: Math.max(8, obj.height + pad * 2),
            },
          });
        }
      }
    }

    return {
      spatialIndex: buildSpatialIndexFromBounds(entries),
      zOrderMap: order,
    };
  }, [doc.layers, doc.objects, isolatedGroup]);

  // Viewport culling set for large scenes (>36 top-level objects)
  const visibleCulledSet = useMemo<Set<string> | null>(() => {
    if (zOrderMap.size <= 36) return null;
    const tl = clientToWorld(0, 0);
    const br = clientToWorld(viewportSize.width, viewportSize.height);
    const margin = 360 / Math.max(0.1, view.zoom);
    const hits = spatialIndex.queryRect({
      x: Math.min(tl.x, br.x) - margin,
      y: Math.min(tl.y, br.y) - margin,
      width: Math.abs(br.x - tl.x) + margin * 2,
      height: Math.abs(br.y - tl.y) + margin * 2,
    });
    const set = new Set<string>(hits.map((h) => h.id));
    selectedIds.forEach((id) => set.add(id));
    if (isolatedGroupId) set.add(isolatedGroupId);
    return set;
  }, [clientToWorld, isolatedGroupId, selectedIds, spatialIndex, view.zoom, viewportSize.height, viewportSize.width, zOrderMap.size]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setView((v) => ({
        ...v,
        zoom: Math.max(0.01, Math.min(64, Number((v.zoom * factor).toFixed(3)))),
      }));
    }
  };

  // Find topmost selectable object at world point using Quadtree + exact rotated hit check + Isolation Mode
  const hitTestWorld = useCallback(
    (pt: Point2D): VectorObject | null => {
      const pointInRotatedBox = (px: number, py: number, ox: number, oy: number, w: number, h: number, rotDeg: number, pad: number) => {
        let tx = px;
        let ty = py;
        if (rotDeg) {
          const cx = ox + w / 2;
          const cy = oy + h / 2;
          const rad = (-rotDeg * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const dx = px - cx;
          const dy = py - cy;
          tx = cx + dx * cos - dy * sin;
          ty = cy + dx * sin + dy * cos;
        }
        return tx >= ox - pad && tx <= ox + w + pad && ty >= oy - pad && ty <= oy + h + pad;
      };

      const testGroupChild = (grp: VectorObject, offsetX: number, offsetY: number): VectorObject | null => {
        if (!grp.childrenIds) return null;
        for (let ci = grp.childrenIds.length - 1; ci >= 0; ci--) {
          const child = doc.objects[grp.childrenIds[ci]];
          if (!child || !child.visible || child.locked) continue;
          const wx = offsetX + child.x;
          const wy = offsetY + child.y;
          if (child.type === 'group' && child.childrenIds) {
            const deepHit = testGroupChild(child, wx, wy);
            if (deepHit) return deepHit;
          } else {
            const pad = Math.max(6, child.stroke.width / 2);
            if (pointInRotatedBox(pt.x, pt.y, wx, wy, child.width, child.height, child.rotation || 0, pad)) {
              return child;
            }
          }
        }
        return null;
      };

      const candidates = spatialIndex
        .queryPoint(pt.x, pt.y, 16)
        .sort((a, b) => (zOrderMap.get(b.id) ?? 0) - (zOrderMap.get(a.id) ?? 0));

      for (const entry of candidates) {
        const obj = doc.objects[entry.id];
        if (!obj || !obj.visible || obj.locked) continue;
        const parentLayer = doc.layers.find((l) => l.id === obj.layerId);
        if (parentLayer && parentLayer.locked) continue;

        const wx = obj.x + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
        const wy = obj.y + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y : 0);

        if (activeTool === 'group-select' && obj.type === 'group' && obj.childrenIds) {
          const childHit = testGroupChild(obj, wx, wy);
          if (childHit) return childHit;
        }
        const pad = Math.max(6, obj.stroke.width / 2);
        if (pointInRotatedBox(pt.x, pt.y, wx, wy, obj.width, obj.height, obj.rotation || 0, pad)) {
          return obj;
        }
      }
      return null;
    },
    [activeTool, doc.layers, doc.objects, isolatedGroup, spatialIndex, zOrderMap]
  );

  const worldToObjectLocal = useCallback(
    (obj: VectorObject, pt: Point2D): Point2D => {
      const ox = obj.x + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
      const oy = obj.y + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y : 0);
      let tx = pt.x;
      let ty = pt.y;
      if (obj.rotation) {
        const cx = ox + obj.width / 2;
        const cy = oy + obj.height / 2;
        const rad = (-obj.rotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const dx = pt.x - cx;
        const dy = pt.y - cy;
        tx = cx + dx * cos - dy * sin;
        ty = cy + dx * sin + dy * cos;
      }
      return { x: tx - ox, y: ty - oy };
    },
    [isolatedGroup]
  );

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Stylus palm rejection: ignore accidental palm/finger touches while pen is actively drawing
    if (e.pointerType === 'pen') {
      activePenPointerIdRef.current = e.pointerId;
    } else if (e.pointerType === 'touch' && activePenPointerIdRef.current !== null) {
      return;
    }

    const shiftHeld = e.shiftKey || virtualShift;
    const altHeld = e.altKey || virtualAlt;
    strokePressuresRef.current = e.pressure > 0 ? [e.pressure] : [];

    setContextMenu(null);
    setGuideEditor(null);
    if (editingTextId) {
      setEditingTextId(null);
    }

    if (e.pointerType === 'mouse' && e.button === 2) {
      const worldPt = clientToWorld(e.clientX, e.clientY);
      const hitObj = hitTestWorld(worldPt);
      if (hitObj && !selectedIds.includes(hitObj.id)) {
        setSelectedIds([hitObj.id]);
      }
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) {
      return;
    }

    // Track multi-touch for Android pinch/pan
    if (e.pointerType === 'touch') {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchesRef.current.size === 2) {
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        pinchStartRef.current = {
          dist: Math.max(1, dist),
          zoom: view.zoom,
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
          panX: view.panX,
          panY: view.panY,
        };
        setDrag({ kind: 'none' });
        return;
      }

      // Long press on touch opens context menu
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
      const cx = e.clientX;
      const cy = e.clientY;
      longPressTimerRef.current = window.setTimeout(() => {
        setContextMenu({ x: cx, y: cy });
      }, 650);
    }

    if (e.button === 1 || activeTool === 'hand' || spacePressed) {
      setDrag({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: view.panX,
        origPanY: view.panY,
      });
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);
    const penOrigin = (activeTool === 'pen' || activeTool === 'curvature') && penPoints.length > 0 ? penPoints[penPoints.length - 1] : null;
    const precision = snapWorldPoint(world, penOrigin, shiftHeld);
    const snapped = precision.point;

    if (activeTool === 'zoom') {
      const factor = altHeld ? 0.72 : 1.38;
      setView((v) => ({
        ...v,
        zoom: Math.max(0.01, Math.min(64, Number((v.zoom * factor).toFixed(3)))),
      }));
      return;
    }

    // Text creation tools
    if (activeTool === 'text' || activeTool === 'vertical-text' || activeTool === 'area-type' || activeTool === 'type-on-path') {
      const hit = hitTestWorld(world);
      if (hit && hit.type === 'text') {
        setSelectedIds([hit.id]);
        setEditingTextId(hit.id);
        return;
      }
      const hitShapeForPath =
        activeTool === 'type-on-path' && hit && hit.type !== 'group' && hit.type !== 'image' ? hit : null;
      const derivedPath = hitShapeForPath ? hitShapeForPath.pathData ?? shapeToPathData(hitShapeForPath) : null;
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      const textObj = createVectorObject('text', layer.id, {
        name: activeTool === 'vertical-text' ? 'Vertical Text' : hitShapeForPath ? `${hitShapeForPath.name} Text` : 'Text Layer',
        x: hitShapeForPath ? hitShapeForPath.x : snapped.x,
        y: hitShapeForPath ? hitShapeForPath.y : snapped.y,
        width: hitShapeForPath ? Math.max(120, hitShapeForPath.width) : activeTool === 'area-type' ? 280 : 240,
        height: hitShapeForPath ? Math.max(80, hitShapeForPath.height) : activeTool === 'area-type' ? 140 : 48,
        text: activeTool === 'type-on-path' ? 'CURVED VECTOR TYPOGRAPHY' : 'Double-click to edit text',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 28,
        fontWeight: 600,
        verticalText: activeTool === 'vertical-text',
        textBoxMode: activeTool === 'area-type' ? 'area' : 'point',
        textOnPathData:
          activeTool === 'type-on-path'
            ? derivedPath ?? {
                closed: false,
                points: [
                  { id: nextId(), x: 0, y: 80, outHandle: { dx: 90, dy: -90 }, pointType: 'smooth' },
                  { id: nextId(), x: 260, y: 80, inHandle: { dx: -90, dy: -90 }, pointType: 'smooth' },
                ],
              }
            : undefined,
        fill: createDefaultFill({ color: '#0F172A' }),
      });
      onAddObjects([textObj], true, 'Create Text');
      setEditingTextId(textObj.id);
      setActiveTool('select');
      return;
    }

    // Pen & Curvature tools (click places corner, click-and-drag pulls symmetric Bezier handles)
    if (activeTool === 'pen' || activeTool === 'curvature') {
      if (penPoints.length >= 3) {
        const first = penPoints[0];
        if (Math.hypot(world.x - first.x, world.y - first.y) < 12 / view.zoom) {
          commitPenPath(true);
          return;
        }
      }
      const newPt: AnchorPoint = {
        id: nextId(),
        x: snapped.x,
        y: snapped.y,
        pointType: activeTool === 'curvature' ? 'smooth' : 'corner',
        inHandle: activeTool === 'curvature' && penPoints.length > 0 ? { dx: -24, dy: -16 } : undefined,
        outHandle: activeTool === 'curvature' ? { dx: 24, dy: 16 } : undefined,
      };
      const nextIndex = penPoints.length;
      setPenPoints((prev) => [...prev, newPt]);
      setDrag({ kind: 'pen-handle', index: nextIndex, startWorld: snapped });
      return;
    }

    // Symbol sprayer quick stamp
    if (activeTool === 'symbol') {
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      const sym = createVectorObject('star', layer.id, {
        name: 'Symbol Star',
        x: snapped.x - 32,
        y: snapped.y - 32,
        width: 64,
        height: 64,
        spikes: 5,
        innerRadiusRatio: 0.45,
        fill: createDefaultFill({ color: toolOptions.defaultFill }),
        stroke: createDefaultStroke({ color: toolOptions.defaultStroke, width: 1.5 }),
      });
      onAddObjects([sym], true, 'Stamp Symbol');
      return;
    }

    // Perspective Grid tool auto-enables 2-point grid if currently off
    if (activeTool === 'perspective-grid' && perspSettings.mode === 'off') {
      setView((v) => ({
        ...v,
        perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), mode: '2-point' },
      }));
      onSetStatus('2-Point Perspective Grid active — select planes or drag VP handles');
      return;
    }

    // Measure & Dimension tool
    if (activeTool === 'measure') {
      setLastMeasure(null);
      setDrag({ kind: 'measure', startWorld: snapped, currWorld: snapped });
      return;
    }

    // Shape / Line / Callout / Preset Shape / Artboard drawing tools
    const drawTools: ToolId[] = [
      'rect',
      'rounded-rect',
      'ellipse',
      'polygon',
      'star',
      'line',
      'arc',
      'spiral',
      'preset-shape',
      'callout',
      'graph',
      'artboard',
    ];
    if (drawTools.includes(activeTool)) {
      setDrag({ kind: 'draw-shape', tool: activeTool, startWorld: snapped, currWorld: snapped });
      return;
    }

    // Freehand drawing tools
    if (activeTool === 'pencil' || activeTool === 'paintbrush' || activeTool === 'blob-brush') {
      setDrag({ kind: 'freehand', tool: activeTool, points: [world] });
      return;
    }

    // Knife tool
    if (activeTool === 'knife') {
      setDrag({ kind: 'knife', startWorld: world, currWorld: world });
      return;
    }

    // Lasso selection
    if (activeTool === 'lasso') {
      setDrag({ kind: 'lasso', points: [world] });
      return;
    }

    // Object click tools
    const hit = hitTestWorld(world);

    if (activeTool === 'eyedropper') {
      if (hit && selectedIds.length > 0) {
        onCommitDoc((draft) => {
          for (const sid of selectedIds) {
            const target = draft.objects[sid];
            if (target && !target.locked) {
              target.fill = structuredClone(hit.fill);
              target.stroke = structuredClone(hit.stroke);
              target.opacity = hit.opacity;
            }
          }
        }, 'Eyedropper Sample');
        onSetStatus(`Sampled appearance from "${hit.name}"`);
      } else if (hit) {
        setSelectedIds([hit.id]);
        onUpdateToolOptions?.((p) => ({
          ...p,
          defaultFill: hit.fill.type === 'none' ? p.defaultFill : hit.fill.color,
          defaultFillNone: hit.fill.type === 'none',
          defaultStroke: hit.stroke.type === 'none' ? p.defaultStroke : hit.stroke.color,
          defaultStrokeNone: hit.stroke.type === 'none',
          strokeWidth: hit.stroke.width,
          defaultDashArray: hit.stroke.dashArray ?? [],
          defaultLineCap: hit.stroke.lineCap ?? 'round',
          defaultOpacity: hit.opacity,
        }));
        onSetStatus(`Sampled defaults from "${hit.name}"`);
      }
      return;
    }

    if (activeTool === 'eraser') {
      const erasedIds: string[] = [];
      if (hit) {
        const treeIds = collectSubtreeIds(hit, doc.objects);
        erasedIds.push(...treeIds);
        const removeSet = new Set(treeIds);
        onMutateSilent((draft) => {
          for (const id of removeSet) {
            delete draft.objects[id];
          }
          for (const o of Object.values(draft.objects)) {
            if (o.childrenIds) {
              o.childrenIds = o.childrenIds.filter((cid) => !removeSet.has(cid));
            }
          }
          for (const l of draft.layers) {
            l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
          }
        });
        setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
      }
      setDrag({ kind: 'erase', erasedIds });
      return;
    }

    if (activeTool === 'magic-wand') {
      if (hit) {
        const matches = Object.values(doc.objects)
          .filter((o) => o.visible && !o.locked && o.fill.color === hit.fill.color && o.fill.type === hit.fill.type)
          .map((o) => o.id);
        setSelectedIds(matches);
        onSetStatus(`Magic Wand selected ${matches.length} matching object(s)`);
      }
      return;
    }

    if (activeTool === 'shape-builder') {
      const targets =
        shapeBuilderPreview?.targetIds.length && shapeBuilderPreview.targetIds.length >= 2
          ? shapeBuilderPreview.targetIds
          : selectedIds.length >= 2
            ? selectedIds
            : selectedIds.length === 1 && hit && hit.id !== selectedIds[0]
              ? [selectedIds[0], hit.id]
              : [];

      if (targets.length >= 2) {
        if (altHeld && onApplyPathfinderOp) {
          onApplyPathfinderOp('minus-front', targets);
        } else {
          onApplyPathfinderUnite(targets);
        }
        setShapeBuilderPreview(null);
      } else if (hit) {
        setSelectedIds([hit.id]);
        onSetStatus('Hover & click overlapping shape to merge (Alt+Click to subtract).');
      }
      return;
    }

    if (activeTool === 'gradient' || activeTool === 'mesh') {
      const targetId = hit?.id ?? selectedIds[0];
      if (targetId) {
        const targetObj = doc.objects[targetId];
        if (activeTool === 'mesh') {
          if (targetObj && targetObj.fill.type !== 'mesh') {
            const c1 = targetObj.fill.type === 'solid' ? targetObj.fill.color : '#38BDF8';
            onCommitDoc((draft) => {
              const obj = draft.objects[targetId];
              if (obj && !obj.locked) {
                obj.fill = {
                  type: 'mesh',
                  color: c1,
                  mesh: {
                    rows: 2,
                    cols: 2,
                    nodes: [
                      { id: 'mn_tl', row: 0, col: 0, xRatio: 0, yRatio: 0, color: c1 },
                      { id: 'mn_tr', row: 0, col: 1, xRatio: 1, yRatio: 0, color: '#6366F1' },
                      { id: 'mn_bl', row: 1, col: 0, xRatio: 0, yRatio: 1, color: '#06B6D4' },
                      { id: 'mn_br', row: 1, col: 1, xRatio: 1, yRatio: 1, color: '#EC4899' },
                    ],
                  },
                };
              }
            }, 'Create 2×2 Mesh Fill');
          }
        } else if (targetObj && targetObj.fill.type !== 'gradient' && targetObj.fill.type !== 'mesh') {
          onCommitDoc((draft) => {
            if (!draft.gradients['grad_sky_ocean']) {
              const seedGrad = GRADIENT_PRESETS.find((g) => g.id === 'grad_sky_ocean') ?? GRADIENT_PRESETS[0];
              if (seedGrad) draft.gradients[seedGrad.id] = structuredClone(seedGrad);
            }
            const obj = draft.objects[targetId];
            if (obj && !obj.locked) {
              obj.fill = { type: 'gradient', color: '#38BDF8', gradientId: 'grad_sky_ocean' };
            }
          }, 'Apply Gradient');
        }
        setSelectedIds([targetId]);
      }
      return;
    }

    if (activeTool === 'blend') {
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      let sourceA: VectorObject | undefined;
      let sourceB: VectorObject | undefined;
      if (selectedObjects.length >= 2) {
        sourceA = selectedObjects[0];
        sourceB = selectedObjects[1];
      } else if (selectedObjects.length === 1 && hit && hit.id !== selectedObjects[0].id) {
        sourceA = selectedObjects[0];
        sourceB = hit;
      }

      if (sourceA && sourceB) {
        const created = generateBlendObjects(sourceA, sourceB, 5, sourceA.layerId || layer.id);
        onAddObjects(created, true, 'Blend Objects');
        onSetStatus(`Created ${created.length}-step blend between "${sourceA.name}" & "${sourceB.name}"`);
      } else if (hit) {
        setSelectedIds([hit.id]);
        onSetStatus(`Selected "${hit.name}" — click a second object with Blend Tool to interpolate.`);
      } else {
        onSetStatus('Select 2 objects (or click 1st then 2nd object) with Blend Tool to create blend.');
      }
      return;
    }

    if (activeTool === 'repeat-grid') {
      if (hit && !selectedIds.includes(hit.id)) {
        setSelectedIds([hit.id]);
      }
      onApplyRepeatGrid?.(toolOptions.repeatRows, toolOptions.repeatCols, toolOptions.repeatGap);
      return;
    }

    if ((activeTool === 'smooth' || activeTool === 'corner-radius') && hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text') {
      if (!selectedIds.includes(hit.id)) {
        setSelectedIds([hit.id]);
        onSetStatus(
          activeTool === 'corner-radius'
            ? `Selected "${hit.name}" — drag corner widgets inward to round corners, or drag anchors to smooth`
            : `Selected "${hit.name}" — click or drag any anchor point to preview smooth handles`
        );
      } else if (activeTool === 'smooth') {
        const pd = hit.pathData ?? shapeToPathData(hit);
        const allIndices = pd.points.map((_, idx) => idx);
        onSmoothAnchorPoint?.(hit.id, allIndices, toolOptions.smoothTension);
      }
      return;
    }

    if (activeTool === 'width' && hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text') {
      const pd = hit.pathData ?? shapeToPathData(hit);
      const local = worldToObjectLocal(hit, world);
      const match = findClosestSegmentOnPath(pd, local);
      const totalSegs = Math.max(1, pd.closed ? pd.points.length : pd.points.length - 1);
      const normT = Math.max(0, Math.min(1, (match.segmentIndex + match.t) / totalSegs));
      setSelectedIds([hit.id]);
      setDrag({
        kind: 'width-profile',
        objId: hit.id,
        t: Number(normT.toFixed(3)),
        startWorld: world,
        baseWidth: Math.max(2, hit.stroke.width || 4),
        origProfile: structuredClone(hit.stroke.widthProfile ?? [{ t: 0, scale: 1 }, { t: 1, scale: 1 }]),
      });
      return;
    }

    if (activeTool === 'scissors' && hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text') {
      const pd = hit.pathData ?? shapeToPathData(hit);
      const local = worldToObjectLocal(hit, world);
      const match = findClosestSegmentOnPath(pd, local);
      onModifyAnchor('split', hit.id, match.segmentIndex, match.t);
      onSetStatus(`Split "${hit.name}" at segment ${match.segmentIndex + 1}`);
      return;
    }

    if (activeTool === 'add-anchor' && hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text') {
      const pd = hit.pathData ?? shapeToPathData(hit);
      const local = worldToObjectLocal(hit, world);
      const match = findClosestSegmentOnPath(pd, local);
      setSelectedIds([hit.id]);
      onModifyAnchor('add', hit.id, match.segmentIndex, match.t);
      onSetStatus(`Added anchor point on "${hit.name}"`);
      return;
    }

    if (activeTool === 'reflect' && (hit || selectedIds.length > 0)) {
      const targets = selectedIds.length > 0 ? selectedIds : hit ? [hit.id] : [];
      onCommitDoc((draft) => {
        for (const tid of targets) {
          const obj = draft.objects[tid];
          if (obj && !obj.locked) {
            obj.scaleX = (obj.scaleX || 1) * -1;
          }
        }
      }, 'Reflect Horizontal');
      return;
    }

    if (activeTool === 'rotate' || activeTool === 'scale' || activeTool === 'shear') {
      const targets = selectedObjects.length > 0 ? selectedObjects : hit ? [hit] : [];
      if (targets.length > 0) {
        if (selectedIds.length === 0 && hit) setSelectedIds([hit.id]);
        const origObjects: Record<string, VectorObject> = {};
        const captureSubtree = (o: VectorObject) => {
          if (origObjects[o.id]) return;
          origObjects[o.id] = structuredClone(o);
          if (o.type === 'group' && o.childrenIds) {
            for (const cid of o.childrenIds) {
              const child = doc.objects[cid];
              if (child) captureSubtree(child);
            }
          }
        };
        targets.forEach(captureSubtree);
        setDrag({
          kind: 'transform-tool',
          tool: activeTool,
          startWorld: world,
          rootIds: targets.map((t) => t.id),
          origObjects,
        });
        return;
      }
    }

    // Direct Selection empty drag rubber-band selects anchors if objects are selected
    if (hit) {
      let nextSelection: string[];
      if (shiftHeld) {
        nextSelection = selectedIds.includes(hit.id)
          ? selectedIds.filter((id) => id !== hit.id)
          : [...selectedIds, hit.id];
      } else {
        nextSelection = selectedIds.includes(hit.id) ? selectedIds : [hit.id];
      }
      setSelectedIds(nextSelection);

      if (activeTool === 'select' || activeTool === 'free-transform' || activeTool === 'group-select' || activeTool === 'direct-select') {
        const origPositions: Record<string, { x: number; y: number }> = {};
        for (const id of nextSelection) {
          const obj = doc.objects[id];
          if (obj) origPositions[id] = { x: obj.x, y: obj.y };
        }
        setDrag({ kind: 'move', startWorld: world, origPositions });
      }
    } else {
      if (activeTool === 'direct-select' && selectedObjects.length > 0) {
        if (!shiftHeld) {
          setSelectedAnchor(null);
          setSelectedAnchors([]);
        }
        setDrag({ kind: 'anchor-marquee', startWorld: world, currWorld: world });
      } else {
        if (!shiftHeld) {
          setSelectedIds([]);
          setSelectedAnchor(null);
          setSelectedAnchors([]);
        }
        setDrag({ kind: 'marquee', startWorld: world, currWorld: world });
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && activePenPointerIdRef.current !== null) return;
    const shiftHeld = e.shiftKey || virtualShift;
    const altHeld = e.altKey || virtualAlt;

    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    // Update multi-touch tracking
    if (activeTouchesRef.current.has(e.pointerId)) {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchesRef.current.size === 2 && pinchStartRef.current) {
        const start = pinchStartRef.current;
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const ratio = dist / start.dist;
        const nextZoom = Number(Math.max(0.05, Math.min(32, start.zoom * ratio)).toFixed(3));
        const nextPanX = start.panX + (midX - start.midX);
        const nextPanY = start.panY + (midY - start.midY);
        setView((v) => ({
          ...v,
          zoom: nextZoom,
          panX: nextPanX,
          panY: nextPanY,
        }));
        return;
      }
    }

    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      setCursorScreen({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }

    const world = clientToWorld(e.clientX, e.clientY);
    setCursorWorld(world);

    if (drag.kind === 'none') {
      if (activeTool === 'shape-builder') {
        const candidatePool =
          selectedObjects.length >= 2
            ? selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text')
            : (() => {
                const hit = hitTestWorld(world);
                const pool = [...selectedObjects];
                if (hit && !pool.some((p) => p.id === hit.id)) pool.push(hit);
                return pool.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text');
              })();

        const underCursor = candidatePool.filter((o) => {
          const poly = objectToWorldPolygon(o);
          return poly.length >= 3 && pointInPolygon(world, poly);
        });

        if (underCursor.length >= 2) {
          const res = runPathfinderOperation(underCursor.slice(0, 2), 'intersect');
          if (res[0]) {
            setShapeBuilderPreview({
              d: pathDataToSvgD({
                ...res[0].pathData,
                points: res[0].pathData.points.map((p) => ({
                  ...p,
                  x: p.x + res[0].x,
                  y: p.y + res[0].y,
                })),
              }),
              mode: altHeld ? 'subtract' : 'unite',
              targetIds: candidatePool.map((c) => c.id),
            });
          } else {
            setShapeBuilderPreview(null);
          }
        } else if (underCursor.length === 1 && candidatePool.length >= 2) {
          const o = underCursor[0];
          const pd = shapeToPathData(o);
          setShapeBuilderPreview({
            d: pathDataToSvgD({
              ...pd,
              points: pd.points.map((p) => ({ ...p, x: p.x + o.x, y: p.y + o.y })),
            }),
            mode: altHeld ? 'subtract' : 'unite',
            targetIds: candidatePool.map((c) => c.id),
          });
        } else if (shapeBuilderPreview) {
          setShapeBuilderPreview(null);
        }
        return;
      } else if (shapeBuilderPreview) {
        setShapeBuilderPreview(null);
      }

      const hoverPrecisionTools: ToolId[] = [
        'pen',
        'curvature',
        'line',
        'callout',
        'measure',
        'rect',
        'rounded-rect',
        'ellipse',
        'polygon',
        'star',
        'arc',
        'spiral',
        'preset-shape',
        'direct-select',
        'corner-radius',
        'smooth',
        'knife',
      ];
      if (hoverPrecisionTools.includes(activeTool)) {
        const origin = (activeTool === 'pen' || activeTool === 'curvature') && penPoints.length > 0 ? penPoints[penPoints.length - 1] : null;
        const hoverRes = snapWorldPoint(world, origin, shiftHeld);
        setActiveSnap(hoverRes.candidate);
        setActivePolarRay(hoverRes.polarRay);
        if (hoverRes.snapped) setCursorWorld(hoverRes.point);
      } else {
        if (activeSnap) setActiveSnap(null);
        if (activePolarRay) setActivePolarRay(null);
      }
      return;
    }

    if (drag.kind === 'guide-drag') {
      const rOff = view.showRulers && !isTouchLayout ? 24 : 0;
      const overRuler = rect
        ? drag.orientation === 'horizontal'
          ? e.clientY - rect.top < rOff
          : e.clientX - rect.left < rOff
        : false;
      const rawCoord = drag.orientation === 'horizontal' ? world.y : world.x;
      const snappedGuide = snapDraggedGuidePosition({
        rawWorldPos: rawCoord,
        orientation: drag.orientation,
        doc,
        activeArtboard,
        units: doc.units,
        zoom: view.zoom,
        snapToObjects: view.showSmartGuides || view.snapToObject || view.snapToPoint,
        snapToGrid: view.snapToGrid,
        snapToRulerTicks: shiftHeld,
      });
      setActiveSnap(
        snappedGuide.label
          ? {
              kind: 'guide',
              x: drag.orientation === 'vertical' ? snappedGuide.position : world.x,
              y: drag.orientation === 'horizontal' ? snappedGuide.position : world.y,
              label: snappedGuide.label,
            }
          : null
      );
      setActivePolarRay(null);
      setDrag({ ...drag, position: snappedGuide.position, overRuler });
      return;
    }

    if (drag.kind === 'pen-handle') {
      const dx = world.x - drag.startWorld.x;
      const dy = world.y - drag.startWorld.y;
      if (Math.hypot(dx, dy) > 3 / view.zoom) {
        setPenPoints((prev) =>
          prev.map((pt, idx) =>
            idx === drag.index
              ? {
                  ...pt,
                  pointType: 'symmetric',
                  outHandle: { dx, dy },
                  inHandle: { dx: -dx, dy: -dy },
                }
              : pt
          )
        );
      }
      return;
    }

    if (drag.kind === 'gradient-gizmo') {
      const obj = doc.objects[drag.objId];
      if (!obj) return;
      const ox = obj.x + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
      const oy = obj.y + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y : 0);
      onMutateSilent((draft) => {
        const g = draft.gradients[drag.gradientId];
        if (!g) return;
        const cx = ox + obj.width / 2;
        const cy = oy + obj.height / 2;
        if (g.type === 'linear') {
          if (drag.handle === 'end') {
            const ang = (Math.atan2(world.y - cy, world.x - cx) * 180) / Math.PI;
            g.angle = Math.round((ang + 360) % 360);
          } else if (drag.handle === 'start') {
            const ang = (Math.atan2(cy - world.y, cx - world.x) * 180) / Math.PI;
            g.angle = Math.round((ang + 360) % 360);
          }
        } else {
          if (drag.handle === 'center') {
            g.cx = Math.max(0.05, Math.min(0.95, Number(((world.x - ox) / Math.max(1, obj.width)).toFixed(2))));
            g.cy = Math.max(0.05, Math.min(0.95, Number(((world.y - oy) / Math.max(1, obj.height)).toFixed(2))));
          } else if (drag.handle === 'radius') {
            const gcx = ox + (g.cx ?? 0.5) * obj.width;
            const gcy = oy + (g.cy ?? 0.5) * obj.height;
            const dist = Math.hypot(world.x - gcx, world.y - gcy);
            g.r = Math.max(0.1, Math.min(1.5, Number((dist / Math.max(1, Math.max(obj.width, obj.height))).toFixed(2))));
          }
        }
      });
      return;
    }

    if (drag.kind === 'mesh-node') {
      const obj = doc.objects[drag.objId];
      if (!obj) return;
      const ox = obj.x + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
      const oy = obj.y + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y : 0);
      const rx = Math.max(0, Math.min(1, Number(((world.x - ox) / Math.max(1, obj.width)).toFixed(3))));
      const ry = Math.max(0, Math.min(1, Number(((world.y - oy) / Math.max(1, obj.height)).toFixed(3))));
      onMutateSilent((draft) => {
        const target = draft.objects[drag.objId];
        const node = target?.fill.mesh?.nodes.find((n) => n.id === drag.nodeId);
        if (node) {
          node.xRatio = rx;
          node.yRatio = ry;
        }
      });
      return;
    }

    if (drag.kind === 'width-profile') {
      const dist = Math.hypot(world.x - drag.startWorld.x, world.y - drag.startWorld.y);
      const scale = Number(Math.max(0.25, Math.min(4.5, 1 + dist / Math.max(8, drag.baseWidth * 3))).toFixed(2));
      onMutateSilent((draft) => {
        const target = draft.objects[drag.objId];
        if (!target || target.locked) return;
        if (target.stroke.type === 'none') target.stroke.type = 'solid';
        target.stroke.width = Math.max(2, drag.baseWidth);
        const nextProfile = structuredClone(drag.origProfile);
        const existingIdx = nextProfile.findIndex((n) => Math.abs(n.t - drag.t) < 0.08);
        if (existingIdx >= 0) {
          nextProfile[existingIdx].scale = scale;
        } else {
          nextProfile.push({ t: drag.t, scale });
          nextProfile.sort((a, b) => a.t - b.t);
        }
        target.stroke.widthProfile = nextProfile;
      });
      return;
    }

    if (drag.kind === 'live-rect-corner') {
      const proj = ((world.x - drag.cornerX) * drag.dirX + (world.y - drag.cornerY) * drag.dirY) * Math.SQRT1_2;
      const radius = Math.max(0, Math.min(drag.maxRadius, Math.round(proj)));
      onMutateSilent((draft) => {
        const target = draft.objects[drag.objId];
        if (!target || target.locked) return;
        target.rx = radius;
        target.ry = radius;
      });
      setDrag({ ...drag, radius });
      return;
    }

    if (drag.kind === 'text-path-offset') {
      const vx = drag.endPt.x - drag.startPt.x;
      const vy = drag.endPt.y - drag.startPt.y;
      const lenSq = Math.max(1, vx * vx + vy * vy);
      const t = ((world.x - drag.startPt.x) * vx + (world.y - drag.startPt.y) * vy) / lenSq;
      const offsetPct = Math.max(0, Math.min(85, Math.round(t * 100)));
      onMutateSilent((draft) => {
        const target = draft.objects[drag.objId];
        if (!target || target.locked) return;
        target.textPathStartOffset = offsetPct;
      });
      setDrag({ ...drag, offsetPct });
      return;
    }

    if (drag.kind === 'pan') {
      const nextPanX = drag.origPanX + (e.clientX - drag.startClientX);
      const nextPanY = drag.origPanY + (e.clientY - drag.startClientY);
      setView((v) => ({
        ...v,
        panX: nextPanX,
        panY: nextPanY,
      }));
      return;
    }

    if (drag.kind === 'move') {
      const rawDx = world.x - drag.startWorld.x;
      const rawDy = world.y - drag.startWorld.y;

      const firstId = Object.keys(drag.origPositions)[0];
      const firstOrig = firstId ? drag.origPositions[firstId] : null;
      let dx = rawDx;
      let dy = rawDy;
      let moveSnap: SnapCandidate | null = null;
      let movePolar: PolarGuideRay | null = null;

      // Priority 1: Polar tracking / high-precision OSNAP points (Endpoint, Vertex, Midpoint, Intersection)
      if (firstOrig) {
        const movedOrigin = { x: isoOrigin.x + firstOrig.x + rawDx, y: isoOrigin.y + firstOrig.y + rawDy };
        const polarRes = snapWorldPoint(world, drag.startWorld, shiftHeld);
        if (polarRes.polarRay && !polarRes.candidate?.kind.match(/endpoint|vertex|midpoint|intersection|perpendicular/)) {
          dx = polarRes.point.x - drag.startWorld.x;
          dy = polarRes.point.y - drag.startWorld.y;
          movePolar = polarRes.polarRay;
          moveSnap = polarRes.candidate;
        } else {
          const cornerRes = snapWorldPoint(movedOrigin, null, shiftHeld);
          if (
            cornerRes.snapped &&
            cornerRes.candidate?.kind !== 'grid' &&
            cornerRes.candidate?.kind !== 'guide'
          ) {
            dx = cornerRes.point.x - (isoOrigin.x + firstOrig.x);
            dy = cornerRes.point.y - (isoOrigin.y + firstOrig.y);
            moveSnap = cornerRes.candidate;
          }
        }
      }

      // Priority 2: Dynamic Smart Guides (alignment across sibling objects, artboard, equal spacing & interactive guides)
      let sgLines: AlignmentGuideLine[] = [];
      let sgSpacing: EqualSpacingIndicator[] = [];
      let sgSnappedX = false;
      let sgSnappedY = false;

      if (view.showSmartGuides && !movePolar) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        const movedIds = Object.keys(drag.origPositions);
        for (const id of movedIds) {
          const orig = drag.origPositions[id];
          const obj = doc.objects[id];
          if (!orig || !obj) continue;
          const ox = isoOrigin.x + orig.x + dx;
          const oy = isoOrigin.y + orig.y + dy;
          minX = Math.min(minX, ox);
          minY = Math.min(minY, oy);
          maxX = Math.max(maxX, ox + obj.width);
          maxY = Math.max(maxY, oy + obj.height);
        }
        if (Number.isFinite(minX)) {
          const movingBox = { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
          const includeGuides = view.showGuides && (view.snapToGuides ?? true);
          const sg = computeDynamicSmartGuides(
            movingBox,
            doc,
            activeArtboard,
            movedIds,
            7 / Math.max(0.1, view.zoom),
            isolatedGroup?.id ?? null,
            includeGuides
          );
          if (Math.abs(sg.snappedX - movingBox.x) > 0.001) {
            dx += sg.snappedX - movingBox.x;
            sgSnappedX = true;
          }
          if (Math.abs(sg.snappedY - movingBox.y) > 0.001) {
            dy += sg.snappedY - movingBox.y;
            sgSnappedY = true;
          }
          sgLines = sg.guides;
          sgSpacing = sg.spacing;
        }
      }

      // Priority 3: Fallback to interactive Guide / Magnetic Grid snap on axes not snapped by Smart Guides / OSNAP
      if (firstOrig && !moveSnap && !movePolar && (!sgSnappedX || !sgSnappedY)) {
        const movedOrigin = { x: isoOrigin.x + firstOrig.x + dx, y: isoOrigin.y + firstOrig.y + dy };
        const fallbackRes = snapWorldPoint(movedOrigin, null, shiftHeld);
        if (fallbackRes.snapped) {
          if (!sgSnappedX) dx = fallbackRes.point.x - (isoOrigin.x + firstOrig.x);
          if (!sgSnappedY) dy = fallbackRes.point.y - (isoOrigin.y + firstOrig.y);
          moveSnap = fallbackRes.candidate;
        }
      }

      setActiveSnap(moveSnap);
      setActivePolarRay(movePolar);

      onMutateSilent((draft) => {
        for (const [id, orig] of Object.entries(drag.origPositions)) {
          const obj = draft.objects[id];
          if (!obj || obj.locked) continue;
          obj.x = Math.round((orig.x + dx) * 100) / 100;
          obj.y = Math.round((orig.y + dy) * 100) / 100;
        }
      });
      setSmartGuides({ lines: sgLines, spacing: sgSpacing });
      return;
    }

    if (drag.kind === 'resize') {
      const { handle, startWorld, origBox, rootIds, origObjects } = drag;
      const snappedCursor = snapWorldPoint(world, null, shiftHeld);
      setActiveSnap(snappedCursor.candidate);
      setActivePolarRay(null);
      const dx = snappedCursor.point.x - startWorld.x;
      const dy = snappedCursor.point.y - startWorld.y;

      let nx = origBox.x;
      let ny = origBox.y;
      let nw = origBox.width;
      let nh = origBox.height;

      if (handle.includes('e')) nw = Math.max(8, origBox.width + dx);
      if (handle.includes('s')) nh = Math.max(8, origBox.height + dy);
      if (handle.includes('w')) {
        nw = Math.max(8, origBox.width - dx);
        nx = origBox.x + (origBox.width - nw);
      }
      if (handle.includes('n')) {
        nh = Math.max(8, origBox.height - dy);
        ny = origBox.y + (origBox.height - nh);
      }

      if (shiftHeld) {
        const aspect = origBox.width / Math.max(1, origBox.height);
        nh = nw / aspect;
      } else if (view.showSmartGuides) {
        const sgResize = computeResizeSmartGuides(
          { x: nx, y: ny, width: nw, height: nh },
          {
            left: handle.includes('w'),
            right: handle.includes('e'),
            top: handle.includes('n'),
            bottom: handle.includes('s'),
          },
          doc,
          activeArtboard,
          rootIds,
          7 / Math.max(0.1, view.zoom),
          isolatedGroup?.id ?? null,
          view.showGuides && (view.snapToGuides ?? true)
        );
        nx = sgResize.snappedBox.x;
        ny = sgResize.snappedBox.y;
        nw = sgResize.snappedBox.width;
        nh = sgResize.snappedBox.height;
        setSmartGuides({ lines: sgResize.guides, spacing: sgResize.spacing });
      } else {
        setSmartGuides({ lines: [], spacing: [] });
      }

      const sx = nw / Math.max(1, origBox.width);
      const sy = nh / Math.max(1, origBox.height);

      const scalePath = (pd: PathData, scalePtX: number, scalePtY: number): PathData => ({
        ...pd,
        points: pd.points.map((p) => ({
          ...p,
          x: p.x * scalePtX,
          y: p.y * scalePtY,
          inHandle: p.inHandle ? { dx: p.inHandle.dx * scalePtX, dy: p.inHandle.dy * scalePtY } : undefined,
          outHandle: p.outHandle ? { dx: p.outHandle.dx * scalePtX, dy: p.outHandle.dy * scalePtY } : undefined,
        })),
      });

      const scaleObjectRecursive = (
        draft: VectorDocument,
        id: string,
        isRoot: boolean
      ) => {
        const orig = origObjects[id];
        const obj = draft.objects[id];
        if (!orig || !obj || obj.locked) return;

        if (isRoot) {
          const nxRel = obj.x + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
          const relX = (isRoot && isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x + orig.x : orig.x) - origBox.x;
          const relY = (isRoot && isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y + orig.y : orig.y) - origBox.y;
          const oxOff = isRoot && isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0;
          const oyOff = isRoot && isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y : 0;
          void nxRel;
          obj.x = Math.round(nx + relX * sx - oxOff);
          obj.y = Math.round(ny + relY * sy - oyOff);
        } else {
          obj.x = Math.round(orig.x * sx);
          obj.y = Math.round(orig.y * sy);
        }

        obj.width = Math.max(4, Math.round(orig.width * sx));
        obj.height = Math.max(4, Math.round(orig.height * sy));
        if (obj.type === 'text' && orig.fontSize) {
          obj.fontSize = Math.max(8, Math.round(orig.fontSize * ((sx + sy) / 2)));
        }

        const scalePtX = obj.width / Math.max(1, orig.width);
        const scalePtY = obj.height / Math.max(1, orig.height);
        if (orig.pathData) {
          obj.pathData = scalePath(orig.pathData, scalePtX, scalePtY);
        }
        if (orig.compoundPaths?.length) {
          obj.compoundPaths = orig.compoundPaths.map((cp) => scalePath(cp, scalePtX, scalePtY));
        }

        if (obj.type === 'group' && obj.childrenIds) {
          for (const cid of obj.childrenIds) {
            scaleObjectRecursive(draft, cid, false);
          }
        }
      };

      onMutateSilent((draft) => {
        for (const rootId of rootIds) {
          scaleObjectRecursive(draft, rootId, true);
        }
      });
      return;
    }

    if (drag.kind === 'rotate') {
      const angle = (Math.atan2(world.y - drag.center.y, world.x - drag.center.x) * 180) / Math.PI;
      let delta = angle - drag.startAngle;
      onMutateSilent((draft) => {
        for (const [id, origRot] of Object.entries(drag.origRotations)) {
          const obj = draft.objects[id];
          if (!obj || obj.locked) continue;
          let rot = origRot + delta;
          if (shiftHeld) rot = Math.round(rot / 15) * 15;
          obj.rotation = Math.round(rot);
        }
      });
      return;
    }

    if (drag.kind === 'anchor-drag') {
      let dx = world.x - drag.startWorld.x;
      let dy = world.y - drag.startWorld.y;

      if (drag.part === 'point') {
        const baseObj = drag.origObjects[drag.objId];
        const basePd = baseObj?.pathData ? baseObj.pathData : baseObj ? shapeToPathData(baseObj) : null;
        const basePt = basePd?.points[drag.pointIndex];
        if (baseObj && basePd && basePt) {
          const oxOff = isolatedGroup && baseObj.parentId === isolatedGroup.id ? isolatedGroup.x : 0;
          const oyOff = isolatedGroup && baseObj.parentId === isolatedGroup.id ? isolatedGroup.y : 0;
          const origAnchorWorld = { x: baseObj.x + oxOff + basePt.x, y: baseObj.y + oyOff + basePt.y };
          const prevIdx = (drag.pointIndex - 1 + basePd.points.length) % basePd.points.length;
          const prevPt = basePd.points.length > 1 ? basePd.points[prevIdx] : null;
          const polarOrigin = prevPt ? { x: baseObj.x + oxOff + prevPt.x, y: baseObj.y + oyOff + prevPt.y } : origAnchorWorld;
          const targetCursorWorld = { x: origAnchorWorld.x + dx, y: origAnchorWorld.y + dy };
          const snappedRes = snapWorldPoint(targetCursorWorld, polarOrigin, shiftHeld);
          setActiveSnap(snappedRes.candidate);
          setActivePolarRay(snappedRes.polarRay);
          if (snappedRes.snapped) {
            dx = snappedRes.point.x - origAnchorWorld.x;
            dy = snappedRes.point.y - origAnchorWorld.y;
          }
        }
      } else {
        setActiveSnap(null);
        setActivePolarRay(null);
      }

      onMutateSilent((draft) => {
        if (drag.part === 'point') {
          const targets =
            selectedAnchors.length > 0 &&
            selectedAnchors.some((a) => a.objId === drag.objId && a.pointIndex === drag.pointIndex)
              ? selectedAnchors
              : [{ objId: drag.objId, pointIndex: drag.pointIndex }];

          // Reset affected objects from origObjects before applying collective delta
          const touchedObjIds = new Set(targets.map((t) => t.objId));
          for (const oid of touchedObjIds) {
            const orig = drag.origObjects[oid];
            const obj = draft.objects[oid];
            if (!orig || !obj) continue;
            const pd = orig.pathData ? structuredClone(orig.pathData) : shapeToPathData(orig);
            for (const target of targets) {
              if (target.objId === oid && pd.points[target.pointIndex]) {
                pd.points[target.pointIndex].x += dx;
                pd.points[target.pointIndex].y += dy;
              }
            }
            obj.type = 'path';
            obj.pathData = pd;
          }
          return;
        }

        const orig = drag.origObjects[drag.objId];
        const obj = draft.objects[drag.objId];
        if (!orig || !obj) return;
        const pd = orig.pathData ? structuredClone(orig.pathData) : shapeToPathData(orig);
        const pt = pd.points[drag.pointIndex];
        if (!pt) return;
        const oxOff = isolatedGroup && orig.parentId === isolatedGroup.id ? isolatedGroup.x : 0;
        const oyOff = isolatedGroup && orig.parentId === isolatedGroup.id ? isolatedGroup.y : 0;
        const localX = world.x - (orig.x + oxOff);
        const localY = world.y - (orig.y + oyOff);
        if (drag.part === 'in') {
          pt.inHandle = { dx: localX - pt.x, dy: localY - pt.y };
          if (pt.pointType === 'symmetric') {
            pt.outHandle = { dx: -(localX - pt.x), dy: -(localY - pt.y) };
          }
        } else if (drag.part === 'out') {
          pt.outHandle = { dx: localX - pt.x, dy: localY - pt.y };
          if (pt.pointType === 'symmetric') {
            pt.inHandle = { dx: -(localX - pt.x), dy: -(localY - pt.y) };
          }
        }
        obj.type = 'path';
        obj.pathData = pd;
      });
      return;
    }

    if (drag.kind === 'transform-tool') {
      const dx = world.x - drag.startWorld.x;
      const dy = world.y - drag.startWorld.y;
      const factor = Math.max(0.15, 1 + dx / 180);
      const scalePathUniform = (pd: PathData, sx: number, sy: number): PathData => ({
        ...pd,
        points: pd.points.map((p) => ({
          ...p,
          x: p.x * sx,
          y: p.y * sy,
          inHandle: p.inHandle ? { dx: p.inHandle.dx * sx, dy: p.inHandle.dy * sy } : undefined,
          outHandle: p.outHandle ? { dx: p.outHandle.dx * sx, dy: p.outHandle.dy * sy } : undefined,
        })),
      });
      const scaleRecursive = (draft: VectorDocument, id: string, isRoot: boolean) => {
        const orig = drag.origObjects[id];
        const obj = draft.objects[id];
        if (!orig || !obj || obj.locked) return;
        const nextW = Math.max(8, Math.round(orig.width * factor));
        const nextH = Math.max(8, Math.round(orig.height * factor));
        if (isRoot) {
          obj.x = Math.round(orig.x + (orig.width - nextW) / 2);
          obj.y = Math.round(orig.y + (orig.height - nextH) / 2);
        } else {
          obj.x = Math.round(orig.x * factor);
          obj.y = Math.round(orig.y * factor);
        }
        obj.width = nextW;
        obj.height = nextH;
        const sx = nextW / Math.max(1, orig.width);
        const sy = nextH / Math.max(1, orig.height);
        if (obj.type === 'text' && orig.fontSize) {
          obj.fontSize = Math.max(8, Math.round(orig.fontSize * ((sx + sy) / 2)));
        }
        if (orig.pathData) {
          obj.pathData = scalePathUniform(orig.pathData, sx, sy);
        }
        if (orig.compoundPaths?.length) {
          obj.compoundPaths = orig.compoundPaths.map((cp) => scalePathUniform(cp, sx, sy));
        }
        if (obj.type === 'group' && obj.childrenIds) {
          obj.childrenIds.forEach((cid) => scaleRecursive(draft, cid, false));
        }
      };

      onMutateSilent((draft) => {
        for (const rootId of drag.rootIds) {
          const orig = drag.origObjects[rootId];
          const obj = draft.objects[rootId];
          if (!orig || !obj || obj.locked) continue;
          if (drag.tool === 'rotate') {
            obj.rotation = Math.round((orig.rotation || 0) + dx * 0.5);
          } else if (drag.tool === 'scale') {
            scaleRecursive(draft, rootId, true);
          } else if (drag.tool === 'shear') {
            obj.skewX = Math.max(-45, Math.min(45, Math.round(dx * 0.25)));
            obj.skewY = Math.max(-45, Math.min(45, Math.round(dy * 0.25)));
          }
        }
      });
      return;
    }

    if (drag.kind === 'erase') {
      const hit = hitTestWorld(world);
      if (hit && !drag.erasedIds.includes(hit.id)) {
        const treeIds = collectSubtreeIds(hit, doc.objects);
        const removeSet = new Set(treeIds);
        const nextErased = [...drag.erasedIds, ...treeIds];
        onMutateSilent((draft) => {
          for (const id of removeSet) {
            delete draft.objects[id];
          }
          for (const o of Object.values(draft.objects)) {
            if (o.childrenIds) {
              o.childrenIds = o.childrenIds.filter((cid) => !removeSet.has(cid));
            }
          }
          for (const l of draft.layers) {
            l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
          }
        });
        setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
        setDrag({ kind: 'erase', erasedIds: nextErased });
      }
      return;
    }

    if (drag.kind === 'corner-radius') {
      const dx = world.x - drag.anchorWorld.x;
      const dy = world.y - drag.anchorWorld.y;
      const proj = dx * drag.bisector.x + dy * drag.bisector.y;
      const clampedR = Math.max(0, Math.min(drag.maxRadius, Number(proj.toFixed(1))));
      const preview = applyCornerRadiusToPath(drag.basePath, drag.pointIndices, clampedR);
      setDrag({ ...drag, radius: clampedR, previewPath: preview });
      return;
    }

    if (drag.kind === 'anchor-smooth') {
      const dx = world.x - drag.anchorWorld.x;
      const dy = world.y - drag.anchorWorld.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 3 / view.zoom || drag.hasDragged) {
        const symmetric = !altHeld;
        const preview = applyCustomHandleToAnchor(drag.basePath, drag.pointIndex, dx, dy, symmetric);
        setDrag({
          ...drag,
          outDx: dx,
          outDy: dy,
          hasDragged: true,
          previewPath: preview,
        });
      }
      return;
    }

    if (drag.kind === 'measure') {
      const res = snapWorldPoint(world, drag.startWorld, shiftHeld);
      setActiveSnap(res.candidate);
      setActivePolarRay(res.polarRay);
      setDrag({ ...drag, currWorld: res.point });
      return;
    }

    if (drag.kind === 'perspective-handle') {
      const rx = (world.x - activeArtboard.x) / Math.max(1, activeArtboard.width);
      const ry = (world.y - activeArtboard.y) / Math.max(1, activeArtboard.height);
      setView((v) => {
        const prev = v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS;
        const next = { ...prev };
        if (drag.target === 'horizon') {
          next.horizonRatio = Number(Math.max(-0.5, Math.min(1.5, ry)).toFixed(3));
        } else if (drag.target === 'vp1') {
          next.vp1XRatio = Number(Math.max(-1.5, Math.min(2.5, rx)).toFixed(3));
          next.horizonRatio = Number(Math.max(-0.5, Math.min(1.5, ry)).toFixed(3));
        } else if (drag.target === 'vpLeft') {
          next.vpLeftXRatio = Number(Math.max(-2.5, Math.min(0.45, rx)).toFixed(3));
          next.horizonRatio = Number(Math.max(-0.5, Math.min(1.5, ry)).toFixed(3));
        } else if (drag.target === 'vpRight') {
          next.vpRightXRatio = Number(Math.max(0.55, Math.min(3.5, rx)).toFixed(3));
          next.horizonRatio = Number(Math.max(-0.5, Math.min(1.5, ry)).toFixed(3));
        } else if (drag.target === 'vpVertical') {
          next.vpVerticalXRatio = Number(Math.max(-1.5, Math.min(2.5, rx)).toFixed(3));
          next.vpVerticalYRatio = Number(Math.max(-2.5, Math.min(3.5, ry)).toFixed(3));
        }
        return { ...v, perspective: next };
      });
      return;
    }

    if (drag.kind === 'draw-shape' || drag.kind === 'knife') {
      const res = snapWorldPoint(world, drag.startWorld, shiftHeld);
      let nextCurr = res.point;
      if (
        drag.kind === 'draw-shape' &&
        view.showSmartGuides &&
        drag.tool !== 'line' &&
        drag.tool !== 'callout' &&
        !shiftHeld
      ) {
        const boxX = Math.min(drag.startWorld.x, res.point.x);
        const boxY = Math.min(drag.startWorld.y, res.point.y);
        const boxW = Math.max(4, Math.abs(res.point.x - drag.startWorld.x));
        const boxH = Math.max(4, Math.abs(res.point.y - drag.startWorld.y));
        const draggingRight = res.point.x >= drag.startWorld.x;
        const draggingBottom = res.point.y >= drag.startWorld.y;
        const sgDraw = computeResizeSmartGuides(
          { x: boxX, y: boxY, width: boxW, height: boxH },
          {
            left: !draggingRight,
            right: draggingRight,
            top: !draggingBottom,
            bottom: draggingBottom,
          },
          doc,
          activeArtboard,
          [],
          7 / Math.max(0.1, view.zoom),
          isolatedGroup?.id ?? null,
          view.showGuides && (view.snapToGuides ?? true)
        );
        if (sgDraw.snapped) {
          nextCurr = {
            x: draggingRight ? sgDraw.snappedBox.x + sgDraw.snappedBox.width : sgDraw.snappedBox.x,
            y: draggingBottom ? sgDraw.snappedBox.y + sgDraw.snappedBox.height : sgDraw.snappedBox.y,
          };
        }
        setSmartGuides({ lines: sgDraw.guides, spacing: sgDraw.spacing });
      }
      setActiveSnap(res.candidate);
      setActivePolarRay(res.polarRay);
      setDrag({ ...drag, currWorld: nextCurr });
      return;
    }

    if (drag.kind === 'marquee' || drag.kind === 'anchor-marquee') {
      setDrag({ ...drag, currWorld: world });
      return;
    }

    if (drag.kind === 'lasso' || drag.kind === 'freehand') {
      const last = drag.points[drag.points.length - 1];
      if (!last || Math.hypot(world.x - last.x, world.y - last.y) > 4 / view.zoom) {
        if (drag.kind === 'freehand' && e.pressure > 0) {
          strokePressuresRef.current.push(e.pressure);
        }
        setDrag({ ...drag, points: [...drag.points, world] });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId === activePenPointerIdRef.current) {
      activePenPointerIdRef.current = null;
    }
    const shiftHeld = e.shiftKey || virtualShift;
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    activeTouchesRef.current.delete(e.pointerId);
    if (activeTouchesRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    setSmartGuides({ lines: [], spacing: [] });
    setActiveSnap(null);
    setActivePolarRay(null);

    if (drag.kind === 'guide-drag') {
      const origin = drag.orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x;
      const formattedVal = `${pxToUnit(drag.position - origin, doc.units)} ${doc.units}`;
      if (!drag.overRuler) {
        if (drag.isNew) {
          onCommitDoc((draft) => {
            draft.guides.push({
              id: nextId('gd'),
              orientation: drag.orientation,
              position: drag.position,
            });
          }, `Create ${drag.orientation} guide`);
          onSetStatus(`Added ${drag.orientation} guide at ${formattedVal}`);
        } else if (drag.guideId) {
          onCommitDoc((draft) => {
            const g = draft.guides.find((item) => item.id === drag.guideId);
            if (g) g.position = drag.position;
          }, 'Reposition Guide');
          onSetStatus(`Moved guide to ${formattedVal}`);
        }
      } else if (!drag.isNew && drag.guideId) {
        onCommitDoc((draft) => {
          draft.guides = draft.guides.filter((item) => item.id !== drag.guideId);
        }, 'Remove Guide');
        onSetStatus('Guide removed');
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'corner-radius') {
      if (drag.radius > 0.4) {
        if (onRoundAnchorCorners) {
          onRoundAnchorCorners(drag.objId, drag.pointIndices, drag.radius);
        } else {
          onCommitDoc((draft) => {
            const obj = draft.objects[drag.objId];
            if (!obj) return;
            const norm = normalizePathToOrigin(drag.previewPath);
            obj.type = 'path';
            obj.x += norm.offsetX;
            obj.y += norm.offsetY;
            obj.width = norm.width;
            obj.height = norm.height;
            obj.pathData = norm.normalized;
          }, `Corner Radius (${Math.round(drag.radius)}px)`);
        }
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'anchor-smooth') {
      if (drag.hasDragged) {
        onCommitDoc((draft) => {
          const obj = draft.objects[drag.objId];
          if (!obj) return;
          const norm = normalizePathToOrigin(drag.previewPath);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = norm.width;
          obj.height = norm.height;
          obj.pathData = norm.normalized;
        }, 'Smooth Anchor Handles');
        onSetStatus('Updated smooth Bezier handle');
      } else if (onSmoothAnchorPoint) {
        onSmoothAnchorPoint(drag.objId, [drag.pointIndex], toolOptions.smoothTension);
      } else {
        onCommitDoc((draft) => {
          const obj = draft.objects[drag.objId];
          if (!obj) return;
          const smoothed = applySmoothToAnchor(drag.basePath, drag.pointIndex, toolOptions.smoothTension);
          const norm = normalizePathToOrigin(smoothed);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = norm.width;
          obj.height = norm.height;
          obj.pathData = norm.normalized;
        }, 'Smooth Anchor Point');
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'measure') {
      const dist = Math.hypot(drag.currWorld.x - drag.startWorld.x, drag.currWorld.y - drag.startWorld.y);
      if (dist > 2) {
        setLastMeasure({ start: drag.startWorld, end: drag.currWorld });
        const dx = drag.currWorld.x - drag.startWorld.x;
        const dy = drag.currWorld.y - drag.startWorld.y;
        const ang = ((-Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
        onSetStatus(`Measure: ${Math.round(dist)} px (ΔX: ${Math.round(dx)}, ΔY: ${Math.round(dy)}, ${ang.toFixed(1)}°)`);
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'perspective-handle') {
      onSetStatus('Updated perspective grid vanishing point');
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'move') {
      onPushSnapshot('Move Objects');
    } else if (drag.kind === 'resize') {
      onPushSnapshot('Resize Objects');
    } else if (drag.kind === 'rotate') {
      onPushSnapshot('Rotate Objects');
    } else if (drag.kind === 'transform-tool') {
      onPushSnapshot(`Transform (${drag.tool})`);
    } else if (drag.kind === 'gradient-gizmo') {
      onPushSnapshot('Adjust Gradient Gizmo');
    } else if (drag.kind === 'mesh-node') {
      onPushSnapshot('Adjust Mesh Gradient');
    } else if (drag.kind === 'width-profile') {
      onPushSnapshot('Adjust Variable Stroke Width');
    } else if (drag.kind === 'live-rect-corner') {
      onPushSnapshot(`Round Corners (${drag.radius}px)`);
    } else if (drag.kind === 'text-path-offset') {
      onPushSnapshot(`Text Path Offset (${drag.offsetPct}%)`);
    } else if (drag.kind === 'pen-handle') {
      setDrag({ kind: 'none' });
      return;
    } else if (drag.kind === 'anchor-drag') {
      onCommitDoc((draft) => {
        for (const oid of Object.keys(drag.origObjects)) {
          const obj = draft.objects[oid];
          if (obj && obj.pathData) {
            const norm = normalizePathToOrigin(obj.pathData);
            obj.x += norm.offsetX;
            obj.y += norm.offsetY;
            obj.width = norm.width;
            obj.height = norm.height;
            obj.pathData = norm.normalized;
          }
        }
      }, 'Edit Anchor Point(s)');
    } else if (drag.kind === 'anchor-marquee') {
      const minX = Math.min(drag.startWorld.x, drag.currWorld.x);
      const minY = Math.min(drag.startWorld.y, drag.currWorld.y);
      const maxX = Math.max(drag.startWorld.x, drag.currWorld.x);
      const maxY = Math.max(drag.startWorld.y, drag.currWorld.y);
      if (maxX - minX > 4 || maxY - minY > 4) {
        const picked: Array<{ objId: string; pointIndex: number }> = [];
        for (const obj of selectedObjects) {
          const pd = obj.pathData ?? shapeToPathData(obj);
          const ox = obj.x + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
          const oy = obj.y + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y : 0);
          pd.points.forEach((pt, idx) => {
            const wx = ox + pt.x;
            const wy = oy + pt.y;
            if (wx >= minX && wx <= maxX && wy >= minY && wy <= maxY) {
              picked.push({ objId: obj.id, pointIndex: idx });
            }
          });
        }
        setSelectedAnchors(picked);
        setSelectedAnchor(picked[0] ?? null);
        onSetStatus(`Selected ${picked.length} anchor point(s)`);
      } else if (!shiftHeld) {
        setSelectedIds([]);
      }
    } else if (drag.kind === 'marquee') {
      const minX = Math.min(drag.startWorld.x, drag.currWorld.x);
      const minY = Math.min(drag.startWorld.y, drag.currWorld.y);
      const maxX = Math.max(drag.startWorld.x, drag.currWorld.x);
      const maxY = Math.max(drag.startWorld.y, drag.currWorld.y);
      if (maxX - minX > 4 || maxY - minY > 4) {
        const hits = spatialIndex
          .queryRect({ x: minX, y: minY, width: maxX - minX, height: maxY - minY })
          .map((entry) => doc.objects[entry.id])
          .filter((o): o is VectorObject => {
            if (!o || !o.visible || o.locked) return false;
            const wx = o.x + (isolatedGroup && o.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
            const wy = o.y + (isolatedGroup && o.parentId === isolatedGroup.id ? isolatedGroup.y : 0);
            return wx + o.width >= minX && wx <= maxX && wy + o.height >= minY && wy <= maxY;
          })
          .map((o) => o.id);
        setSelectedIds(hits);
      }
    } else if (drag.kind === 'lasso' && drag.points.length >= 3) {
      const minX = Math.min(...drag.points.map((p) => p.x));
      const maxX = Math.max(...drag.points.map((p) => p.x));
      const minY = Math.min(...drag.points.map((p) => p.y));
      const maxY = Math.max(...drag.points.map((p) => p.y));
      const hits = Object.values(doc.objects)
        .filter(
          (o) =>
            o.visible &&
            !o.locked &&
            !o.parentId &&
            o.x + o.width / 2 >= minX &&
            o.x + o.width / 2 <= maxX &&
            o.y + o.height / 2 >= minY &&
            o.y + o.height / 2 <= maxY
        )
        .map((o) => o.id);
      setSelectedIds(hits);
    } else if (drag.kind === 'draw-shape') {
      let x = Math.min(drag.startWorld.x, drag.currWorld.x);
      let y = Math.min(drag.startWorld.y, drag.currWorld.y);
      let w = Math.abs(drag.currWorld.x - drag.startWorld.x);
      let h = Math.abs(drag.currWorld.y - drag.startWorld.y);

      if (w < 6 && h < 6) {
        w = 140;
        h = drag.tool === 'line' ? 2 : 140;
      }
      if (shiftHeld && drag.tool !== 'line') {
        const side = Math.max(w, h);
        w = side;
        h = side;
      }

      if (drag.tool === 'artboard') {
        const abId = nextId('ab');
        onCommitDoc((draft) => {
          draft.artboards.push({
            id: abId,
            name: `Artboard ${draft.artboards.length + 1}`,
            x: Math.round(x),
            y: Math.round(y),
            width: Math.max(100, Math.round(w)),
            height: Math.max(100, Math.round(h)),
            background: 'white',
          });
          draft.activeArtboardId = abId;
        }, 'Create Artboard');
        setDrag({ kind: 'none' });
        return;
      }

      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      const defaultOpacity = toolOptions.defaultOpacity ?? 1;
      const defaultDashArray = toolOptions.defaultDashArray ?? [];
      const defaultLineCap = toolOptions.defaultLineCap ?? 'round';

      if (drag.tool === 'graph') {
        const grpId = nextId('grp');
        const gx = Math.round(x);
        const gy = Math.round(y);
        const gw = Math.max(60, Math.round(w));
        const gh = Math.max(40, Math.round(h));
        const bars: VectorObject[] = [0.42, 0.72, 0.56, 0.94].map((ratio, idx) =>
          createVectorObject('rect', layer.id, {
            name: `Chart Bar ${idx + 1}`,
            parentId: grpId,
            x: Math.round(idx * (gw / 4) + 6),
            y: Math.round(gh * (1 - ratio)),
            width: Math.max(12, Math.round(gw / 4 - 12)),
            height: Math.max(12, Math.round(gh * ratio)),
            rx: 4,
            ry: 4,
            opacity: defaultOpacity,
            fill: createDefaultFill({ color: ['#94A3B8', '#38BDF8', '#2563EB', '#4F46E5'][idx] }),
            stroke: createDefaultStroke({ type: 'none', width: 0 }),
          })
        );
        const chartGroup = createVectorObject('group', layer.id, {
          id: grpId,
          name: 'Bar Chart',
          x: gx,
          y: gy,
          width: gw,
          height: gh,
          opacity: defaultOpacity,
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
          childrenIds: bars.map((b) => b.id),
        });
        onAddObjects([chartGroup, ...bars], true, 'Insert Bar Chart');
      } else if (drag.tool === 'line' || drag.tool === 'callout') {
        const norm = normalizePathToOrigin({
          closed: false,
          points: [
            { id: nextId(), x: drag.startWorld.x, y: drag.startWorld.y, pointType: 'corner' },
            { id: nextId(), x: drag.currWorld.x, y: drag.currWorld.y, pointType: 'corner' },
          ],
        });
        const isCallout = drag.tool === 'callout';
        const lineObj = createVectorObject('path', layer.id, {
          name: isCallout ? 'Callout Arrow' : 'Line Segment',
          x: norm.offsetX,
          y: norm.offsetY,
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          opacity: defaultOpacity,
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({
            color: toolOptions.defaultStroke,
            width: Math.max(2, toolOptions.strokeWidth),
            dashArray: defaultDashArray,
            lineCap: defaultLineCap,
            endArrow: isCallout ? toolOptions.calloutArrowStyle : 'none',
          }),
        });
        onAddObjects([lineObj], true, isCallout ? 'Draw Callout Arrow' : 'Draw Line');
      } else if (drag.tool === 'preset-shape') {
        const preset =
          SHAPE_LIBRARY.find((s) => s.id === toolOptions.selectedShapePresetId) ?? SHAPE_LIBRARY[0];
        const parsed = svgDToPathData(preset.d);
        const sx = w / Math.max(1, preset.viewBoxW);
        const sy = h / Math.max(1, preset.viewBoxH);
        const scaled: PathData = {
          closed: parsed.closed,
          points: parsed.points.map((pt) => ({
            ...pt,
            x: Number((pt.x * sx).toFixed(2)),
            y: Number((pt.y * sy).toFixed(2)),
            inHandle: pt.inHandle
              ? { dx: Number((pt.inHandle.dx * sx).toFixed(2)), dy: Number((pt.inHandle.dy * sy).toFixed(2)) }
              : undefined,
            outHandle: pt.outHandle
              ? { dx: Number((pt.outHandle.dx * sx).toFixed(2)), dy: Number((pt.outHandle.dy * sy).toFixed(2)) }
              : undefined,
          })),
        };
        const norm = normalizePathToOrigin(scaled);
        const obj = createVectorObject('path', layer.id, {
          name: preset.name,
          x: Math.round(x + norm.offsetX),
          y: Math.round(y + norm.offsetY),
          width: Math.max(4, Math.round(norm.width)),
          height: Math.max(4, Math.round(norm.height)),
          pathData: norm.normalized,
          opacity: defaultOpacity,
          fill:
            preset.fill === 'none' || toolOptions.defaultFillNone
              ? createDefaultFill({ type: 'none', color: toolOptions.defaultFill })
              : createDefaultFill({ color: toolOptions.defaultFill }),
          stroke: toolOptions.defaultStrokeNone
            ? createDefaultStroke({ type: 'none', width: 0, color: toolOptions.defaultStroke })
            : createDefaultStroke({
                color: toolOptions.defaultStroke,
                width: Math.max(1, toolOptions.strokeWidth),
                dashArray: defaultDashArray,
                lineCap: defaultLineCap,
              }),
        });
        onAddObjects([obj], true, `Draw Preset: ${preset.name}`);
      } else if (drag.tool === 'arc' || drag.tool === 'spiral') {
        const pd = drag.tool === 'arc' ? createArcPathData(w, h) : createSpiralPathData(w, h, 3);
        const obj = createVectorObject('path', layer.id, {
          name: drag.tool === 'arc' ? 'Arc Path' : 'Spiral Path',
          x: Math.round(x),
          y: Math.round(y),
          width: Math.round(w),
          height: Math.round(h),
          pathData: pd,
          opacity: defaultOpacity,
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({
            color: toolOptions.defaultStroke,
            width: Math.max(2, toolOptions.strokeWidth),
            dashArray: defaultDashArray,
            lineCap: defaultLineCap,
          }),
        });
        onAddObjects([obj], true, `Draw ${drag.tool}`);
      } else {
        // If Perspective Grid is active with plane locking, draw rect/rounded-rect projected onto the locked 3D plane
        const perspQuad =
          (drag.tool === 'rect' || drag.tool === 'rounded-rect') &&
          perspSettings.mode !== 'off' &&
          perspSettings.snapToPlane &&
          perspSettings.activePlane !== 'free'
            ? buildPerspectiveQuadFromDrag(drag.startWorld, drag.currWorld, activeArtboard, perspSettings)
            : null;

        if (perspQuad) {
          const norm = normalizePathToOrigin(perspQuad);
          const pObj = createVectorObject('path', layer.id, {
            name: `Perspective ${perspSettings.activePlane} Quad`,
            x: Math.round(norm.offsetX),
            y: Math.round(norm.offsetY),
            width: Math.max(4, Math.round(norm.width)),
            height: Math.max(4, Math.round(norm.height)),
            pathData: norm.normalized,
            opacity: defaultOpacity,
            fill: toolOptions.defaultFillNone
              ? createDefaultFill({ type: 'none', color: toolOptions.defaultFill })
              : createDefaultFill({ color: toolOptions.defaultFill }),
            stroke: toolOptions.defaultStrokeNone
              ? createDefaultStroke({ type: 'none', width: 0, color: toolOptions.defaultStroke })
              : createDefaultStroke({
                  color: toolOptions.defaultStroke,
                  width: toolOptions.strokeWidth,
                  dashArray: defaultDashArray,
                  lineCap: defaultLineCap,
                }),
          });
          onAddObjects([pObj], true, `Draw Perspective Quad (${perspSettings.activePlane})`);
        } else {
          const typeMap: Partial<Record<ToolId, VectorObject['type']>> = {
            rect: 'rect',
            'rounded-rect': 'rect',
            ellipse: 'ellipse',
            polygon: 'polygon',
            star: 'star',
          };
          const objType = typeMap[drag.tool] ?? 'rect';
          const shapeObj = createVectorObject(objType, layer.id, {
            x: Math.round(x),
            y: Math.round(y),
            width: Math.round(w),
            height: Math.round(h),
            rx: drag.tool === 'rounded-rect' ? toolOptions.cornerRadius : 0,
            ry: drag.tool === 'rounded-rect' ? toolOptions.cornerRadius : 0,
            sides: toolOptions.polygonSides,
            spikes: toolOptions.starSpikes,
            innerRadiusRatio: 0.45,
            opacity: defaultOpacity,
            fill: toolOptions.defaultFillNone
              ? createDefaultFill({ type: 'none', color: toolOptions.defaultFill })
              : createDefaultFill({ color: toolOptions.defaultFill }),
            stroke: toolOptions.defaultStrokeNone
              ? createDefaultStroke({ type: 'none', width: 0, color: toolOptions.defaultStroke })
              : createDefaultStroke({
                  color: toolOptions.defaultStroke,
                  width: toolOptions.strokeWidth,
                  dashArray: defaultDashArray,
                  lineCap: defaultLineCap,
                }),
          });
          onAddObjects([shapeObj], true, `Draw ${shapeObj.name}`);
        }
      }
    } else if (drag.kind === 'freehand' && drag.points.length >= 2) {
      const rawPts: AnchorPoint[] = drag.points.map((p) => ({
        id: nextId(),
        x: p.x,
        y: p.y,
        pointType: 'smooth',
      }));
      const smoothed = smoothPathPoints(rawPts, 2);
      const norm = normalizePathToOrigin({ closed: drag.tool === 'blob-brush', points: smoothed });
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      const baseW =
        drag.tool === 'paintbrush'
          ? Math.max(2, toolOptions.brushSize || 8)
          : Math.max(1, toolOptions.strokeWidth || 2);
      const pressures = strokePressuresRef.current;
      const hasPressure = e.pointerType === 'pen' && pressures.length >= 3;
      const widthProfile =
        hasPressure
          ? [0, 0.25, 0.5, 0.75, 1].map((t) => {
              const idx = Math.min(pressures.length - 1, Math.round(t * (pressures.length - 1)));
              return { t, scale: Number((0.45 + pressures[idx] * 1.15).toFixed(2)) };
            })
          : undefined;
      const pathObj = createVectorObject('path', layer.id, {
        name: drag.tool === 'pencil' ? 'Pencil Sketch' : drag.tool === 'blob-brush' ? 'Blob Brush' : 'Brush Stroke',
        x: norm.offsetX,
        y: norm.offsetY,
        width: norm.width,
        height: norm.height,
        pathData: norm.normalized,
        opacity: toolOptions.defaultOpacity ?? 1,
        fill:
          drag.tool === 'blob-brush'
            ? createDefaultFill({ color: toolOptions.defaultFillNone ? toolOptions.defaultStroke : toolOptions.defaultFill })
            : createDefaultFill({ type: 'none' }),
        stroke:
          drag.tool === 'blob-brush'
            ? createDefaultStroke({ type: 'none', width: 0 })
            : createDefaultStroke({
                color: toolOptions.defaultStroke,
                width: baseW,
                dashArray: toolOptions.defaultDashArray ?? [],
                lineCap: toolOptions.defaultLineCap ?? 'round',
                lineJoin: 'round',
                widthProfile,
              }),
      });
      onAddObjects([pathObj], true, `Draw ${pathObj.name}`);
    } else if (drag.kind === 'erase') {
      if (drag.erasedIds.length > 0) {
        onPushSnapshot(`Erase ${drag.erasedIds.length} Object(s)`);
        onSetStatus(`Erased ${drag.erasedIds.length} object(s)`);
      }
    } else if (drag.kind === 'knife') {
      const mid: Point2D = {
        x: (drag.startWorld.x + drag.currWorld.x) / 2,
        y: (drag.startWorld.y + drag.currWorld.y) / 2,
      };
      const target = selectedObjects[0] ?? hitTestWorld(mid) ?? hitTestWorld(drag.startWorld) ?? hitTestWorld(drag.currWorld);
      if (target && target.type !== 'group' && target.type !== 'image' && target.type !== 'text') {
        const pd = target.pathData ?? shapeToPathData(target);
        const local = worldToObjectLocal(target, mid);
        const match = findClosestSegmentOnPath(pd, local);
        onModifyAnchor('split', target.id, match.segmentIndex, match.t);
        onSetStatus(`Knife cut "${target.name}"`);
      }
    }

    setDrag({ kind: 'none' });
  };

  // Render individual vector object inside SVG artboard stage
  const renderVectorObject = (obj: VectorObject, insideIsolatedTree = false) => {
    if (!obj.visible) return null;
    if (!insideIsolatedTree && !obj.parentId && visibleCulledSet && !visibleCulledSet.has(obj.id)) {
      return null;
    }

    const cx = obj.width / 2;
    const cy = obj.height / 2;
    const transformParts = [`translate(${obj.x}, ${obj.y})`];
    if (obj.rotation) transformParts.push(`rotate(${obj.rotation}, ${cx}, ${cy})`);
    if (obj.scaleX !== 1 || obj.scaleY !== 1) {
      transformParts.push(`translate(${cx}, ${cy}) scale(${obj.scaleX}, ${obj.scaleY}) translate(${-cx}, ${-cy})`);
    }
    if (obj.skewX) transformParts.push(`skewX(${obj.skewX})`);
    if (obj.skewY) transformParts.push(`skewY(${obj.skewY})`);

    const fillVal =
      obj.fill.type === 'none'
        ? 'none'
        : obj.fill.type === 'mesh' && obj.fill.mesh?.nodes.length
          ? `url(#mesh_pat_${obj.id})`
          : obj.fill.type === 'gradient' && obj.fill.gradientId && doc.gradients[obj.fill.gradientId]
            ? `url(#${obj.fill.gradientId})`
            : obj.fill.color;

    const strokeVal =
      obj.stroke.type === 'none' || obj.stroke.width <= 0
        ? 'none'
        : obj.stroke.type === 'gradient' && obj.stroke.gradientId && doc.gradients[obj.stroke.gradientId]
          ? `url(#${obj.stroke.gradientId})`
          : obj.stroke.color;

    const hasVariableWidth =
      strokeVal !== 'none' &&
      obj.stroke.width > 0 &&
      Boolean(obj.stroke.widthProfile && obj.stroke.widthProfile.length >= 2) &&
      (obj.type === 'path' || obj.type === 'polygon' || obj.type === 'star' || obj.type === 'line' || obj.type === 'rect' || obj.type === 'ellipse');

    const variableWidthOutline = hasVariableWidth
      ? buildVariableWidthOutlinePathData(shapeToPathData(obj), obj.stroke.width, obj.stroke.widthProfile ?? [])
      : null;
    const variableWidthRibbonD = variableWidthOutline ? pathDataToSvgD(variableWidthOutline) : null;

    const filterAttr = hasActiveObjectEffects(obj.effects) ? `url(#fx_${obj.id})` : undefined;

    const commonProps = {
      fill: fillVal,
      stroke: hasVariableWidth ? 'none' : strokeVal,
      strokeWidth: strokeVal === 'none' || hasVariableWidth ? 0 : obj.stroke.width,
      strokeDasharray: obj.stroke.dashArray.length ? obj.stroke.dashArray.join(' ') : undefined,
      strokeLinecap: obj.stroke.lineCap,
      strokeLinejoin: obj.stroke.lineJoin,
      strokeMiterlimit: obj.stroke.miterLimit,
      markerStart: obj.stroke.startArrow !== 'none' ? `url(#mk_${obj.stroke.startArrow})` : undefined,
      markerEnd: obj.stroke.endArrow !== 'none' ? `url(#mk_${obj.stroke.endArrow})` : undefined,
    };

    const isDimmedByIsolation =
      Boolean(isolatedGroupId) && !insideIsolatedTree && obj.id !== isolatedGroupId;
    const isNowInIsolatedSubtree = insideIsolatedTree || obj.id === isolatedGroupId;

    return (
      <g
        key={obj.id}
        transform={transformParts.join(' ')}
        opacity={isDimmedByIsolation ? (obj.opacity ?? 1) * 0.18 : obj.opacity}
        style={{
          mixBlendMode: obj.blendMode,
          pointerEvents: isDimmedByIsolation ? 'none' : undefined,
        }}
        filter={filterAttr}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (obj.type === 'text') setEditingTextId(obj.id);
          else if (obj.type === 'group') {
            onSetIsolatedGroupId?.(obj.id);
            setSelectedIds([]);
            onSetStatus(`Isolation Mode: ${obj.name} (Esc to exit)`);
          }
        }}
      >
        {obj.type === 'group' && obj.childrenIds && (
          obj.isClippingMask && obj.childrenIds.length >= 2 ? (
            <>
              <g clipPath={`url(#clip_${obj.id})`}>
                {obj.childrenIds
                  .slice(0, -1)
                  .map((cid) => doc.objects[cid])
                  .filter(Boolean)
                  .map((child) => renderVectorObject(child, isNowInIsolatedSubtree))}
              </g>
              {(() => {
                const maskObj = doc.objects[obj.childrenIds[obj.childrenIds.length - 1]];
                if (!maskObj || !maskObj.visible || maskObj.stroke.type === 'none' || maskObj.stroke.width <= 0) return null;
                return renderVectorObject({ ...maskObj, fill: { type: 'none', color: '#000000' } }, isNowInIsolatedSubtree);
              })()}
            </>
          ) : (
            <g>
              {obj.childrenIds
                .map((cid) => doc.objects[cid])
                .filter(Boolean)
                .map((child) => renderVectorObject(child, isNowInIsolatedSubtree))}
            </g>
          )
        )}

        {obj.type === 'rect' && (
          <rect x={0} y={0} width={obj.width} height={obj.height} rx={obj.rx ?? 0} ry={obj.ry ?? 0} {...commonProps} />
        )}

        {obj.type === 'ellipse' && <ellipse cx={cx} cy={cy} rx={cx} ry={cy} {...commonProps} />}

        {(obj.type === 'polygon' || obj.type === 'star' || obj.type === 'path' || obj.type === 'line') && (
          <path
            d={
              obj.isCompoundPath && obj.compoundPaths?.length
                ? obj.compoundPaths.map(pathDataToSvgD).join(' ')
                : pathDataToSvgD(shapeToPathData(obj))
            }
            fillRule={obj.isCompoundPath ? 'evenodd' : 'nonzero'}
            {...commonProps}
          />
        )}

        {variableWidthRibbonD && (
          <path d={variableWidthRibbonD} fill={strokeVal} stroke="none" pointerEvents="none" />
        )}

        {obj.type === 'image' && obj.src && (
          <image href={obj.src} x={0} y={0} width={obj.width} height={obj.height} preserveAspectRatio="none" />
        )}

        {obj.type === 'text' && !obj.textOnPathData && (
          <text
            y={0}
            fill={fillVal}
            stroke={strokeVal}
            strokeWidth={strokeVal === 'none' ? 0 : obj.stroke.width}
            fontFamily={obj.fontFamily ?? 'Plus Jakarta Sans'}
            fontSize={obj.fontSize ?? 24}
            fontWeight={obj.fontWeight ?? 400}
            fontStyle={obj.fontStyle ?? 'normal'}
            textDecoration={obj.textDecoration ?? 'none'}
            letterSpacing={obj.letterSpacing ?? 0}
            textAnchor={obj.textAlign === 'center' ? 'middle' : obj.textAlign === 'right' ? 'end' : 'start'}
            style={{
              writingMode: obj.verticalText ? 'vertical-rl' : 'horizontal-tb',
              userSelect: 'none',
            }}
          >
            {(() => {
              const fs = obj.fontSize ?? 24;
              const lh = fs * (obj.lineHeight ?? 1.3);
              const tx = obj.textAlign === 'center' ? obj.width / 2 : obj.textAlign === 'right' ? obj.width : 0;
              const isArea = obj.textBoxMode === 'area' && obj.width > 12;
              const renderedLines = isArea
                ? wrapTextLines(obj.text ?? '', obj.width, fs, obj.letterSpacing ?? 0)
                : (obj.text ?? '').split('\n');
              return renderedLines.map((line, idx) => (
                <tspan key={idx} x={tx} dy={idx === 0 ? fs : lh}>
                  {line || ' '}
                </tspan>
              ));
            })()}
          </text>
        )}

        {obj.type === 'text' && obj.textOnPathData && (
          <>
            <path id={`tpath_${obj.id}`} d={pathDataToSvgD(obj.textOnPathData)} fill="none" stroke="rgba(56,189,248,0.35)" strokeDasharray="4 4" />
            <text
              fill={fillVal}
              fontFamily={obj.fontFamily ?? 'Plus Jakarta Sans'}
              fontSize={obj.fontSize ?? 24}
              fontWeight={obj.fontWeight ?? 600}
            >
              <textPath href={`#tpath_${obj.id}`} startOffset={`${Math.max(0, Math.min(95, obj.textPathStartOffset ?? 5))}%`}>
                {obj.text}
              </textPath>
            </text>
          </>
        )}

        {/* Extra appearances (Appearance panel) */}
        {obj.extraStrokes?.map((es) => (
          <path
            key={es.id}
            d={
              obj.isCompoundPath && obj.compoundPaths?.length
                ? obj.compoundPaths.map(pathDataToSvgD).join(' ')
                : pathDataToSvgD(shapeToPathData(obj))
            }
            fill="none"
            stroke={es.stroke.color}
            strokeWidth={es.stroke.width}
            strokeLinecap={es.stroke.lineCap}
            strokeLinejoin={es.stroke.lineJoin}
            strokeDasharray={es.stroke.dashArray.length ? es.stroke.dashArray.join(' ') : undefined}
            opacity={es.opacity}
          />
        ))}
      </g>
    );
  };

  // Keep latest pointer handlers reachable from window-level listeners while dragging outside canvas bounds
  const moveHandlerRef = useRef<(e: PointerEvent) => void>(() => {});
  const upHandlerRef = useRef<(e: PointerEvent) => void>(() => {});
  moveHandlerRef.current = (e: PointerEvent) => handlePointerMove(e as unknown as React.PointerEvent<HTMLDivElement>);
  upHandlerRef.current = (e: PointerEvent) => handlePointerUp(e as unknown as React.PointerEvent<HTMLDivElement>);

  useEffect(() => {
    if (drag.kind === 'none') return;
    const onWinMove = (e: PointerEvent) => moveHandlerRef.current(e);
    const onWinUp = (e: PointerEvent) => upHandlerRef.current(e);
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
    };
  }, [drag.kind]);

  // Compute SVG stage transform
  const rulerOffset = view.showRulers && !isTouchLayout ? 24 : 0;

  return (
    <div
      ref={containerRef}
      className="relative flex-1 h-full overflow-hidden bg-[var(--vm-bg-canvas-void)] select-none touch-none"
      onWheel={handleWheel}
      onDoubleClick={() => {
        if ((activeTool === 'pen' || activeTool === 'curvature') && penPoints.length >= 2) {
          let trimmed = penPoints;
          if (trimmed.length >= 3) {
            const last = trimmed[trimmed.length - 1];
            const prev = trimmed[trimmed.length - 2];
            if (Math.hypot(last.x - prev.x, last.y - prev.y) < 3 / view.zoom) {
              trimmed = trimmed.slice(0, -1);
            }
          }
          commitPenPath(false, trimmed);
        }
      }}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={(e) => {
        if (drag.kind === 'none') handlePointerMove(e);
      }}
      onPointerUp={(e) => {
        if (drag.kind === 'none') handlePointerUp(e);
      }}
      onPointerCancel={() => {
        activePenPointerIdRef.current = null;
        activeTouchesRef.current.clear();
        pinchStartRef.current = null;
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
        setDrag({ kind: 'none' });
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        setGuideEditor(null);
        setDrag({ kind: 'none' });
        const worldPt = clientToWorld(e.clientX, e.clientY);
        const hitObj = hitTestWorld(worldPt);
        if (hitObj && !selectedIds.includes(hitObj.id)) {
          setSelectedIds([hitObj.id]);
        }
        setContextMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      {/* Calibrated Top & Left Precision Rulers (px / mm / in) + Interactive Guides */}
      {view.showRulers && !isTouchLayout && (
        <RulersOverlay
          containerWidth={viewportSize.width}
          containerHeight={viewportSize.height}
          activeArtboard={activeArtboard}
          units={doc.units}
          zoom={view.zoom}
          panX={view.panX}
          panY={view.panY}
          cursorWorld={cursorWorld}
          guides={view.showGuides ? doc.guides : []}
          lockGuides={Boolean(view.lockGuides)}
          onStartRulerGuideDrag={(orientation, clientX, clientY) => {
            const w = clientToWorld(clientX, clientY);
            const raw = orientation === 'horizontal' ? w.y : w.x;
            setDrag({
              kind: 'guide-drag',
              guideId: null,
              orientation,
              position: doc.units === 'px' ? Math.round(raw) : Number(raw.toFixed(2)),
              isNew: true,
              overRuler: true,
            });
          }}
          onStartMoveExistingGuide={(guide) => {
            setDrag({
              kind: 'guide-drag',
              guideId: guide.id,
              orientation: guide.orientation,
              position: guide.position,
              isNew: false,
              overRuler: false,
            });
          }}
          onDoubleClickRulerCreateGuide={(orientation, clientX, clientY) => {
            const w = clientToWorld(clientX, clientY);
            const pos =
              orientation === 'horizontal'
                ? doc.units === 'px'
                  ? Math.round(w.y)
                  : Number(w.y.toFixed(2))
                : doc.units === 'px'
                  ? Math.round(w.x)
                  : Number(w.x.toFixed(2));
            const origin = orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x;
            onCommitDoc((draft) => {
              draft.guides.push({ id: nextId('gd'), orientation, position: pos });
            }, `Create ${orientation} guide`);
            setView((v) => ({ ...v, showGuides: true }));
            onSetStatus(`Added ${orientation} guide at ${pxToUnit(pos - origin, doc.units)} ${doc.units}`);
          }}
          onEditGuide={(g, clientX, clientY) => {
            const origin = g.orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x;
            setGuideEditor({
              guideId: g.id,
              orientation: g.orientation,
              valueStr: String(pxToUnit(g.position - origin, doc.units)),
              x: clientX,
              y: clientY,
            });
          }}
          onCycleUnits={() => {
            const order: UnitType[] = ['px', 'pt', 'mm', 'in'];
            const idx = order.indexOf(doc.units);
            const next = order[(idx === -1 ? 0 : idx + 1) % order.length];
            onCommitDoc((d) => {
              d.units = next;
            }, `Switch Units (${next})`);
            onSetStatus(`Ruler units: ${next}`);
          }}
          onSelectUnits={(unit) => {
            onCommitDoc((d) => {
              d.units = unit;
            }, `Switch Units (${unit})`);
            onSetStatus(`Ruler units: ${unit}`);
          }}
          onToggleLockGuides={() => {
            setView((v) => {
              const next = !v.lockGuides;
              onSetStatus(next ? 'Guides locked' : 'Guides unlocked');
              return { ...v, lockGuides: next };
            });
          }}
          onClearAllGuides={() => {
            onCommitDoc((draft) => {
              draft.guides = [];
            }, 'Clear All Guides');
            onSetStatus('Cleared all guides');
          }}
        />
      )}

      {/* Infinite Workspace Viewport */}
      <div
        className="absolute inset-0 flex items-center justify-center pointer-events-none"
        style={{
          left: rulerOffset,
          top: rulerOffset,
        }}
      >
        <div
          className="relative pointer-events-none"
          style={{
            width: activeArtboard.width,
            height: activeArtboard.height,
            transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`,
            transformOrigin: 'center center',
          }}
        >
          {/* Overflowing SVG Canvas covering infinite artboard space */}
          <svg
            width={activeArtboard.width}
            height={activeArtboard.height}
            viewBox={`${activeArtboard.x} ${activeArtboard.y} ${activeArtboard.width} ${activeArtboard.height}`}
            className="overflow-visible pointer-events-auto"
            style={{
              cursor:
                activeTool === 'hand' || spacePressed
                  ? 'grab'
                  : activeTool === 'zoom'
                    ? 'zoom-in'
                    : activeTool === 'select'
                      ? 'default'
                      : 'crosshair',
            }}
          >
            <defs>
              {/* Gradients */}
              {Object.values(doc.gradients).map((g) => {
                if (g.type === 'radial') {
                  return (
                    <radialGradient key={g.id} id={g.id} cx={g.cx ?? 0.5} cy={g.cy ?? 0.5} r={g.r ?? 0.65}>
                      {g.stops.map((s) => (
                        <stop key={s.id} offset={`${s.offset * 100}%`} stopColor={s.color} stopOpacity={s.opacity} />
                      ))}
                    </radialGradient>
                  );
                }
                const rad = ((g.angle ?? 0) * Math.PI) / 180;
                const x1 = 50 - Math.cos(rad) * 50;
                const y1 = 50 - Math.sin(rad) * 50;
                const x2 = 50 + Math.cos(rad) * 50;
                const y2 = 50 + Math.sin(rad) * 50;
                return (
                  <linearGradient key={g.id} id={g.id} x1={`${x1}%`} y1={`${y1}%`} x2={`${x2}%`} y2={`${y2}%`}>
                    {g.stops.map((s) => (
                      <stop key={s.id} offset={`${s.offset * 100}%`} stopColor={s.color} stopOpacity={s.opacity} />
                    ))}
                  </linearGradient>
                );
              })}

              {/* 2x2 Mesh Gradient Patterns */}
              {Object.values(doc.objects).map((obj) => {
                if (obj.fill.type !== 'mesh' || !obj.fill.mesh?.nodes.length) return null;
                return (
                  <pattern
                    key={`mesh_pat_${obj.id}`}
                    id={`mesh_pat_${obj.id}`}
                    patternUnits="objectBoundingBox"
                    width="1"
                    height="1"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                  >
                    <rect width="100" height="100" fill={obj.fill.mesh.nodes[0]?.color ?? obj.fill.color} />
                    {obj.fill.mesh.nodes.map((node) => {
                      const gid = `mg_${obj.id}_${node.id}`;
                      return (
                        <React.Fragment key={gid}>
                          <radialGradient id={gid} cx="50%" cy="50%" r="68%">
                            <stop offset="0%" stopColor={node.color} stopOpacity={0.95} />
                            <stop offset="100%" stopColor={node.color} stopOpacity={0} />
                          </radialGradient>
                          <rect
                            x={node.xRatio * 100 - 70}
                            y={node.yRatio * 100 - 70}
                            width="140"
                            height="140"
                            fill={`url(#${gid})`}
                          />
                        </React.Fragment>
                      );
                    })}
                  </pattern>
                );
              })}

              {/* Calibrated Grid Pattern anchored to active artboard origin with intersection ticks */}
              <pattern
                id="vm_grid_pattern"
                x={activeArtboard.x}
                y={activeArtboard.y}
                width={doc.gridSize}
                height={doc.gridSize}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${doc.gridSize} 0 L 0 0 0 ${doc.gridSize}`}
                  fill="none"
                  stroke={view.snapToGrid ? 'rgba(56,189,248,0.28)' : 'rgba(148,163,184,0.22)'}
                  strokeWidth={1 / view.zoom}
                />
                {view.snapToGrid && (
                  <circle cx={0} cy={0} r={1.6 / view.zoom} fill="rgba(56,189,248,0.55)" />
                )}
              </pattern>

              {/* Checkerboard for transparent artboards */}
              <pattern id="vm_checker" width="24" height="24" patternUnits="userSpaceOnUse">
                <rect width="24" height="24" fill="#ffffff" />
                <rect width="12" height="12" fill="#e2e8f0" />
                <rect x="12" y="12" width="12" height="12" fill="#e2e8f0" />
              </pattern>

              {/* Arrow Markers */}
              <marker id="mk_arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke" />
              </marker>
              <marker id="mk_circle" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5">
                <circle cx="5" cy="5" r="4" fill="context-stroke" />
              </marker>
              <marker id="mk_diamond" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 5 0 L 10 5 L 5 10 L 0 5 z" fill="context-stroke" />
              </marker>

              {/* Object Effects Filters */}
              {Object.values(doc.objects).map((obj) => {
                if (!hasActiveObjectEffects(obj.effects)) return null;
                const hasBlur = Boolean(obj.effects.blur?.enabled);
                const hasShadow = Boolean(obj.effects.dropShadow?.enabled);
                const hasGlow = Boolean(obj.effects.glow?.enabled);
                const baseInput = hasBlur ? 'fxBlurBase' : 'SourceGraphic';

                if (hasBlur && !hasShadow && !hasGlow) {
                  return (
                    <filter key={`fx_${obj.id}`} id={`fx_${obj.id}`} x="-60%" y="-60%" width="220%" height="220%">
                      <feGaussianBlur stdDeviation={obj.effects.blur!.radius} />
                    </filter>
                  );
                }

                return (
                  <filter key={`fx_${obj.id}`} id={`fx_${obj.id}`} x="-60%" y="-60%" width="220%" height="220%">
                    {hasBlur && (
                      <feGaussianBlur
                        in="SourceGraphic"
                        stdDeviation={obj.effects.blur!.radius}
                        result="fxBlurBase"
                      />
                    )}
                    {hasShadow && obj.effects.dropShadow && (
                      <>
                        <feGaussianBlur
                          in={baseInput}
                          stdDeviation={obj.effects.dropShadow.blur}
                          result="fxShadowBlur"
                        />
                        <feFlood
                          floodColor={obj.effects.dropShadow.color}
                          floodOpacity={obj.effects.dropShadow.opacity}
                          result="fxShadowColor"
                        />
                        <feComposite in="fxShadowColor" in2="fxShadowBlur" operator="in" result="fxShadowMasked" />
                        <feOffset
                          in="fxShadowMasked"
                          dx={obj.effects.dropShadow.dx}
                          dy={obj.effects.dropShadow.dy}
                          result="fxShadowOut"
                        />
                      </>
                    )}
                    {hasGlow && obj.effects.glow && (
                      <>
                        <feGaussianBlur
                          in={baseInput}
                          stdDeviation={obj.effects.glow.radius}
                          result="fxGlowBlur"
                        />
                        <feFlood
                          floodColor={obj.effects.glow.color}
                          floodOpacity={obj.effects.glow.opacity}
                          result="fxGlowColor"
                        />
                        <feComposite in="fxGlowColor" in2="fxGlowBlur" operator="in" result="fxGlowMasked" />
                        <feOffset
                          in="fxGlowMasked"
                          dx={obj.effects.glow.dx ?? 0}
                          dy={obj.effects.glow.dy ?? 0}
                          result="fxGlowOut"
                        />
                      </>
                    )}
                    <feMerge>
                      {hasShadow && <feMergeNode in="fxShadowOut" />}
                      {hasGlow && <feMergeNode in="fxGlowOut" />}
                      <feMergeNode in={baseInput} />
                    </feMerge>
                  </filter>
                );
              })}

              {/* Clipping Mask Definitions */}
              {Object.values(doc.objects).map((grp) => {
                if (grp.type !== 'group' || !grp.isClippingMask || !grp.childrenIds || grp.childrenIds.length < 2) return null;
                const maskObj = doc.objects[grp.childrenIds[grp.childrenIds.length - 1]];
                if (!maskObj) return null;
                const mcx = maskObj.width / 2;
                const mcy = maskObj.height / 2;
                const mTrans = [`translate(${maskObj.x}, ${maskObj.y})`];
                if (maskObj.rotation) mTrans.push(`rotate(${maskObj.rotation}, ${mcx}, ${mcy})`);
                if (maskObj.scaleX !== 1 || maskObj.scaleY !== 1) {
                  mTrans.push(`translate(${mcx}, ${mcy}) scale(${maskObj.scaleX}, ${maskObj.scaleY}) translate(${-mcx}, ${-mcy})`);
                }
                const mAttr = mTrans.join(' ');
                return (
                  <clipPath key={`clip_${grp.id}`} id={`clip_${grp.id}`}>
                    {maskObj.type === 'rect' ? (
                      <rect x={0} y={0} width={maskObj.width} height={maskObj.height} rx={maskObj.rx ?? 0} ry={maskObj.ry ?? 0} transform={mAttr} />
                    ) : maskObj.type === 'ellipse' ? (
                      <ellipse cx={mcx} cy={mcy} rx={mcx} ry={mcy} transform={mAttr} />
                    ) : (
                      <path
                        d={
                          maskObj.isCompoundPath && maskObj.compoundPaths?.length
                            ? maskObj.compoundPaths.map(pathDataToSvgD).join(' ')
                            : pathDataToSvgD(shapeToPathData(maskObj))
                        }
                        transform={mAttr}
                      />
                    )}
                  </clipPath>
                );
              })}
            </defs>

            {/* Artboards */}
            {doc.artboards.map((ab) => {
              const isActive = ab.id === activeArtboard.id;
              return (
                <g key={ab.id}>
                  <rect
                    x={ab.x}
                    y={ab.y}
                    width={ab.width}
                    height={ab.height}
                    fill={ab.background === 'transparent' ? 'url(#vm_checker)' : ab.background}
                    stroke={isActive ? '#38BDF8' : '#334155'}
                    strokeWidth={(isActive ? 2 : 1) / view.zoom}
                  />
                  {view.showGrid && (
                    <rect
                      x={ab.x}
                      y={ab.y}
                      width={ab.width}
                      height={ab.height}
                      fill="url(#vm_grid_pattern)"
                      pointerEvents="none"
                    />
                  )}
                  {doc.bleed > 0 && (
                    <rect
                      x={ab.x - doc.bleed}
                      y={ab.y - doc.bleed}
                      width={ab.width + doc.bleed * 2}
                      height={ab.height + doc.bleed * 2}
                      fill="none"
                      stroke="#F43F5E"
                      strokeWidth={1 / view.zoom}
                      strokeDasharray={`${4 / view.zoom} ${4 / view.zoom}`}
                      pointerEvents="none"
                    />
                  )}
                </g>
              );
            })}

            {/* Render All Vector Layers & Objects */}
            {doc.layers.map((layer) => {
              if (!layer.visible) return null;
              return (
                <g key={layer.id}>
                  {layer.objectIds.map((oid) => {
                    const obj = doc.objects[oid];
                    if (!obj || obj.parentId) return null;
                    return renderVectorObject(obj);
                  })}
                </g>
              );
            })}

            {/* 1-Point / 2-Point / 3-Point Perspective Grid Overlay & Vanishing Point Handles */}
            {perspectiveGeo && !view.presentationMode && (
              <PerspectiveOverlay
                artboard={activeArtboard}
                settings={perspSettings}
                geometry={perspectiveGeo}
                zoom={view.zoom}
                isGridToolActive={activeTool === 'perspective-grid'}
                onStartDragHandle={(target) => {
                  setDrag({ kind: 'perspective-handle', target });
                }}
              />
            )}

            {/* Interactive Draggable Guides */}
            {view.showGuides &&
              !view.presentationMode &&
              doc.guides.map((g) => {
                const isDraggingThis = drag.kind === 'guide-drag' && drag.guideId === g.id;
                const isEditingThis = guideEditor?.guideId === g.id;
                const pos = isDraggingThis ? drag.position : g.position;
                const isH = g.orientation === 'horizontal';
                const origin = isH ? activeArtboard.y : activeArtboard.x;
                const openEditor = (clientX: number, clientY: number) => {
                  setGuideEditor({
                    guideId: g.id,
                    orientation: g.orientation,
                    valueStr: String(pxToUnit(g.position - origin, doc.units)),
                    x: clientX,
                    y: clientY,
                  });
                };
                return (
                  <g key={g.id}>
                    <line
                      x1={isH ? activeArtboard.x - 4000 : pos}
                      y1={isH ? pos : activeArtboard.y - 4000}
                      x2={isH ? activeArtboard.x + activeArtboard.width + 4000 : pos}
                      y2={isH ? pos : activeArtboard.y + activeArtboard.height + 4000}
                      stroke={isDraggingThis || isEditingThis ? '#38BDF8' : '#22D3EE'}
                      strokeWidth={(isDraggingThis || isEditingThis ? 1.85 : 1.15) / view.zoom}
                      strokeDasharray={view.lockGuides ? undefined : `${6 / view.zoom} ${4 / view.zoom}`}
                      pointerEvents="none"
                    />
                    <line
                      x1={isH ? activeArtboard.x - 4000 : pos}
                      y1={isH ? pos : activeArtboard.y - 4000}
                      x2={isH ? activeArtboard.x + activeArtboard.width + 4000 : pos}
                      y2={isH ? pos : activeArtboard.y + activeArtboard.height + 4000}
                      stroke="transparent"
                      strokeWidth={11 / view.zoom}
                      style={{ cursor: view.lockGuides ? 'default' : isH ? 'ns-resize' : 'ew-resize' }}
                      onPointerDown={(e) => {
                        if (e.button !== 0 || view.lockGuides) return;
                        e.stopPropagation();
                        setGuideEditor(null);
                        setDrag({
                          kind: 'guide-drag',
                          guideId: g.id,
                          orientation: g.orientation,
                          position: g.position,
                          isNew: false,
                          overRuler: false,
                        });
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        openEditor(e.clientX, e.clientY);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        openEditor(e.clientX, e.clientY);
                      }}
                    />
                  </g>
                );
              })}

            {/* Live New Guide Drag Preview from Ruler */}
            {drag.kind === 'guide-drag' && drag.isNew && !drag.overRuler && (
              <line
                x1={drag.orientation === 'horizontal' ? activeArtboard.x - 4000 : drag.position}
                y1={drag.orientation === 'horizontal' ? drag.position : activeArtboard.y - 4000}
                x2={drag.orientation === 'horizontal' ? activeArtboard.x + activeArtboard.width + 4000 : drag.position}
                y2={drag.orientation === 'horizontal' ? drag.position : activeArtboard.y + activeArtboard.height + 4000}
                stroke="#38BDF8"
                strokeWidth={1.6 / view.zoom}
                strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                pointerEvents="none"
              />
            )}

            {/* Dynamic Smart Guides & Equal Spacing Indicators */}
            {smartGuides.lines.map((line, idx) => {
              const strokeCol = line.isGuide ? '#22D3EE' : '#EC4899';
              return line.axis === 'x' ? (
                <g key={`sgx_${idx}`} pointerEvents="none">
                  <line
                    x1={line.position}
                    y1={line.spanStart}
                    x2={line.position}
                    y2={line.spanEnd}
                    stroke={strokeCol}
                    strokeWidth={1.35 / view.zoom}
                  />
                  {line.label && (
                    <text
                      x={line.position + 4 / view.zoom}
                      y={line.spanStart + 10 / view.zoom}
                      fill={strokeCol}
                      fontSize={9 / view.zoom}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={600}
                    >
                      {line.label}
                    </text>
                  )}
                </g>
              ) : (
                <g key={`sgy_${idx}`} pointerEvents="none">
                  <line
                    x1={line.spanStart}
                    y1={line.position}
                    x2={line.spanEnd}
                    y2={line.position}
                    stroke={strokeCol}
                    strokeWidth={1.35 / view.zoom}
                  />
                  {line.label && (
                    <text
                      x={line.spanStart + 4 / view.zoom}
                      y={line.position - 4 / view.zoom}
                      fill={strokeCol}
                      fontSize={9 / view.zoom}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={600}
                    >
                      {line.label}
                    </text>
                  )}
                </g>
              );
            })}
            {smartGuides.spacing.map((sp, sIdx) =>
              sp.segments.map((seg, i) => {
                const mx = sp.axis === 'x' ? (seg.from + seg.to) / 2 : seg.crossPos;
                const my = sp.axis === 'x' ? seg.crossPos : (seg.from + seg.to) / 2;
                return (
                  <g key={`sgsp_${sIdx}_${i}`} pointerEvents="none">
                    <line
                      x1={sp.axis === 'x' ? seg.from : seg.crossPos}
                      y1={sp.axis === 'x' ? seg.crossPos : seg.from}
                      x2={sp.axis === 'x' ? seg.to : seg.crossPos}
                      y2={sp.axis === 'x' ? seg.crossPos : seg.to}
                      stroke="#EC4899"
                      strokeWidth={1.25 / view.zoom}
                    />
                    <rect
                      x={mx - 18 / view.zoom}
                      y={my - 8 / view.zoom}
                      width={36 / view.zoom}
                      height={15 / view.zoom}
                      rx={3 / view.zoom}
                      fill="#EC4899"
                    />
                    <text
                      x={mx}
                      y={my + 3 / view.zoom}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize={9 / view.zoom}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={600}
                    >
                      {sp.gap}
                    </text>
                  </g>
                );
              })
            )}

            {/* Shape Builder Live Hover Preview */}
            {activeTool === 'shape-builder' && shapeBuilderPreview && (
              <path
                d={shapeBuilderPreview.d}
                fill={shapeBuilderPreview.mode === 'subtract' ? 'rgba(239, 68, 68, 0.28)' : 'rgba(56, 189, 248, 0.28)'}
                stroke={shapeBuilderPreview.mode === 'subtract' ? '#EF4444' : '#38BDF8'}
                strokeWidth={2 / view.zoom}
                strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                pointerEvents="none"
              />
            )}

            {/* Polar Tracking Ray (30°, 45°, 60°, 75°, 90°, etc.) */}
            {activePolarRay && (() => {
              const rad = (-activePolarRay.angleDeg * Math.PI) / 180;
              const extLen = Math.max(activePolarRay.distance + 400, 1400 / view.zoom);
              const ex = activePolarRay.origin.x + Math.cos(rad) * extLen;
              const ey = activePolarRay.origin.y + Math.sin(rad) * extLen;
              return (
                <g pointerEvents="none">
                  <line
                    x1={activePolarRay.origin.x}
                    y1={activePolarRay.origin.y}
                    x2={ex}
                    y2={ey}
                    stroke="#10B981"
                    strokeWidth={1.25 / view.zoom}
                    strokeDasharray={`${6 / view.zoom} ${4 / view.zoom}`}
                  />
                  <circle
                    cx={activePolarRay.origin.x}
                    cy={activePolarRay.origin.y}
                    r={3.5 / view.zoom}
                    fill="#10B981"
                  />
                </g>
              );
            })()}

            {/* Active CAD Snap Marker (End Point / Mid Point / Intersection / Perpendicular / Vertex / Grid) */}
            {activeSnap && (() => {
              const sz = 5.5 / view.zoom;
              const sw = 1.8 / view.zoom;
              const { kind, x, y } = activeSnap;
              return (
                <g pointerEvents="none">
                  {kind === 'endpoint' && (
                    <rect x={x - sz} y={y - sz} width={sz * 2} height={sz * 2} fill="none" stroke="#10B981" strokeWidth={sw} />
                  )}
                  {kind === 'midpoint' && (
                    <polygon
                      points={`${x},${y - sz * 1.15} ${x - sz * 1.1},${y + sz} ${x + sz * 1.1},${y + sz}`}
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth={sw}
                    />
                  )}
                  {kind === 'intersection' && (
                    <g stroke="#F43F5E" strokeWidth={sw}>
                      <line x1={x - sz} y1={y - sz} x2={x + sz} y2={y + sz} />
                      <line x1={x + sz} y1={y - sz} x2={x - sz} y2={y + sz} />
                    </g>
                  )}
                  {kind === 'perpendicular' && (
                    <g stroke="#06B6D4" strokeWidth={sw} fill="none">
                      <path d={`M ${x - sz} ${y + sz} L ${x - sz} ${y - sz * 0.4} L ${x + sz * 0.4} ${y - sz * 0.4}`} />
                      <rect x={x - sz} y={y - sz * 0.4} width={sz * 0.9} height={sz * 0.9} fill="none" />
                    </g>
                  )}
                  {kind === 'vertex' && (
                    <polygon
                      points={`${x},${y - sz * 1.2} ${x + sz * 1.2},${y} ${x},${y + sz * 1.2} ${x - sz * 1.2},${y}`}
                      fill="none"
                      stroke="#A855F7"
                      strokeWidth={sw}
                    />
                  )}
                  {(kind === 'grid' || kind === 'guide') && (
                    <g stroke={kind === 'grid' ? '#38BDF8' : '#22D3EE'} strokeWidth={sw}>
                      <line x1={x - sz} y1={y} x2={x + sz} y2={y} />
                      <line x1={x} y1={y - sz} x2={x} y2={y + sz} />
                    </g>
                  )}
                  {kind === 'polar' && (
                    <circle cx={x} cy={y} r={sz} fill="none" stroke="#10B981" strokeWidth={sw} />
                  )}
                  {kind === 'perspective' && (
                    <polygon
                      points={`${x},${y - sz * 1.1} ${x + sz * 1.1},${y} ${x},${y + sz * 1.1} ${x - sz * 1.1},${y}`}
                      fill="rgba(168,85,247,0.25)"
                      stroke="#C084FC"
                      strokeWidth={sw}
                    />
                  )}
                </g>
              );
            })()}

            {/* Pen Tool Live Preview (with Bezier handle lines) */}
            {penPoints.length > 0 && (
              <g pointerEvents="none">
                <path
                  d={`${pathDataToSvgD({ closed: false, points: penPoints })} L ${cursorWorld.x} ${cursorWorld.y}`}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={2 / view.zoom}
                  strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                />
                {penPoints.map((pt, idx) => (
                  <g key={pt.id}>
                    {pt.inHandle && (
                      <>
                        <line
                          x1={pt.x}
                          y1={pt.y}
                          x2={pt.x + pt.inHandle.dx}
                          y2={pt.y + pt.inHandle.dy}
                          stroke="#38BDF8"
                          strokeWidth={1.1 / view.zoom}
                        />
                        <circle
                          cx={pt.x + pt.inHandle.dx}
                          cy={pt.y + pt.inHandle.dy}
                          r={3.5 / view.zoom}
                          fill="#38BDF8"
                        />
                      </>
                    )}
                    {pt.outHandle && (
                      <>
                        <line
                          x1={pt.x}
                          y1={pt.y}
                          x2={pt.x + pt.outHandle.dx}
                          y2={pt.y + pt.outHandle.dy}
                          stroke="#38BDF8"
                          strokeWidth={1.1 / view.zoom}
                        />
                        <circle
                          cx={pt.x + pt.outHandle.dx}
                          cy={pt.y + pt.outHandle.dy}
                          r={3.5 / view.zoom}
                          fill="#38BDF8"
                        />
                      </>
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={(idx === 0 ? 5.5 : 4) / view.zoom}
                      fill={idx === 0 ? '#38BDF8' : '#FFFFFF'}
                      stroke="#0F172A"
                      strokeWidth={1.5 / view.zoom}
                    />
                  </g>
                ))}
              </g>
            )}

            {/* Live Drawing Previews (including Perspective Quad, Preset Shape & Callout Arrow) */}
            {drag.kind === 'draw-shape' &&
              (() => {
                if (drag.tool === 'line' || drag.tool === 'callout') {
                  return (
                    <line
                      x1={drag.startWorld.x}
                      y1={drag.startWorld.y}
                      x2={drag.currWorld.x}
                      y2={drag.currWorld.y}
                      stroke="#38BDF8"
                      strokeWidth={Math.max(1.8, toolOptions.strokeWidth) / view.zoom}
                      markerEnd={drag.tool === 'callout' && toolOptions.calloutArrowStyle !== 'none' ? `url(#mk_${toolOptions.calloutArrowStyle})` : undefined}
                      pointerEvents="none"
                    />
                  );
                }

                const rx = Math.min(drag.startWorld.x, drag.currWorld.x);
                const ry = Math.min(drag.startWorld.y, drag.currWorld.y);
                const rw = Math.max(2, Math.abs(drag.currWorld.x - drag.startWorld.x));
                const rh = Math.max(2, Math.abs(drag.currWorld.y - drag.startWorld.y));

                if (drag.tool === 'preset-shape') {
                  const preset =
                    SHAPE_LIBRARY.find((s) => s.id === toolOptions.selectedShapePresetId) ?? SHAPE_LIBRARY[0];
                  const sx = rw / Math.max(1, preset.viewBoxW);
                  const sy = rh / Math.max(1, preset.viewBoxH);
                  return (
                    <g pointerEvents="none">
                      <rect
                        x={rx}
                        y={ry}
                        width={rw}
                        height={rh}
                        fill="none"
                        stroke="rgba(56,189,248,0.45)"
                        strokeWidth={1 / view.zoom}
                        strokeDasharray={`${4 / view.zoom} ${4 / view.zoom}`}
                      />
                      <path
                        d={preset.d}
                        transform={`translate(${rx}, ${ry}) scale(${sx}, ${sy})`}
                        fill="rgba(56, 189, 248, 0.2)"
                        stroke="#38BDF8"
                        strokeWidth={1.6 / (view.zoom * Math.max(0.25, (sx + sy) / 2))}
                      />
                    </g>
                  );
                }

                const quad =
                  (drag.tool === 'rect' || drag.tool === 'rounded-rect') &&
                  perspSettings.mode !== 'off' &&
                  perspSettings.snapToPlane &&
                  perspSettings.activePlane !== 'free'
                    ? buildPerspectiveQuadFromDrag(drag.startWorld, drag.currWorld, activeArtboard, perspSettings)
                    : null;

                if (quad) {
                  return (
                    <path
                      d={pathDataToSvgD(quad)}
                      fill="rgba(168, 85, 247, 0.16)"
                      stroke="#C084FC"
                      strokeWidth={1.6 / view.zoom}
                      pointerEvents="none"
                    />
                  );
                }

                return (
                  <rect
                    x={rx}
                    y={ry}
                    width={rw}
                    height={rh}
                    fill="rgba(56, 189, 248, 0.14)"
                    stroke="#38BDF8"
                    strokeWidth={1.5 / view.zoom}
                    strokeDasharray={`${4 / view.zoom} ${4 / view.zoom}`}
                    pointerEvents="none"
                  />
                );
              })()}

            {/* Interactive Corner Radius Live Preview */}
            {drag.kind === 'corner-radius' && (
              <g pointerEvents="none">
                <path
                  d={pathDataToSvgD(drag.previewPath)}
                  transform={`translate(${drag.objX}, ${drag.objY})`}
                  fill="rgba(245, 158, 11, 0.16)"
                  stroke="#F59E0B"
                  strokeWidth={2.2 / view.zoom}
                />
                <line
                  x1={drag.anchorWorld.x}
                  y1={drag.anchorWorld.y}
                  x2={drag.anchorWorld.x + drag.bisector.x * drag.radius}
                  y2={drag.anchorWorld.y + drag.bisector.y * drag.radius}
                  stroke="#F59E0B"
                  strokeWidth={1.4 / view.zoom}
                  strokeDasharray={`${3 / view.zoom} ${2 / view.zoom}`}
                />
              </g>
            )}

            {/* Interactive Anchor Smoothing Live Handle & Curve Preview */}
            {drag.kind === 'anchor-smooth' &&
              (() => {
                const pt = drag.previewPath.points[drag.pointIndex];
                if (!pt) return null;
                const wx = drag.objX + pt.x;
                const wy = drag.objY + pt.y;
                const hr = 4.5 / view.zoom;
                return (
                  <g pointerEvents="none">
                    <path
                      d={pathDataToSvgD(drag.previewPath)}
                      transform={`translate(${drag.objX}, ${drag.objY})`}
                      fill="none"
                      stroke="#10B981"
                      strokeWidth={2.4 / view.zoom}
                    />
                    {pt.inHandle && (
                      <>
                        <line
                          x1={wx}
                          y1={wy}
                          x2={wx + pt.inHandle.dx}
                          y2={wy + pt.inHandle.dy}
                          stroke="#10B981"
                          strokeWidth={1.4 / view.zoom}
                        />
                        <circle
                          cx={wx + pt.inHandle.dx}
                          cy={wy + pt.inHandle.dy}
                          r={hr}
                          fill="#10B981"
                          stroke="#FFFFFF"
                          strokeWidth={1.2 / view.zoom}
                        />
                      </>
                    )}
                    {pt.outHandle && (
                      <>
                        <line
                          x1={wx}
                          y1={wy}
                          x2={wx + pt.outHandle.dx}
                          y2={wy + pt.outHandle.dy}
                          stroke="#10B981"
                          strokeWidth={1.4 / view.zoom}
                        />
                        <circle
                          cx={wx + pt.outHandle.dx}
                          cy={wy + pt.outHandle.dy}
                          r={hr}
                          fill="#10B981"
                          stroke="#FFFFFF"
                          strokeWidth={1.2 / view.zoom}
                        />
                      </>
                    )}
                    <circle cx={wx} cy={wy} r={5 / view.zoom} fill="#FFFFFF" stroke="#10B981" strokeWidth={2 / view.zoom} />
                  </g>
                );
              })()}

            {/* Live Measure & Dimension Overlay */}
            {(() => {
              const m =
                drag.kind === 'measure'
                  ? { start: drag.startWorld, end: drag.currWorld }
                  : activeTool === 'measure'
                    ? lastMeasure
                    : null;
              if (!m) return null;
              const dx = m.end.x - m.start.x;
              const dy = m.end.y - m.start.y;
              const dist = Math.hypot(dx, dy);
              if (dist < 1) return null;
              const midX = (m.start.x + m.end.x) / 2;
              const midY = (m.start.y + m.end.y) / 2;
              const sw = 1.6 / view.zoom;
              return (
                <g pointerEvents="none">
                  {/* Delta X / Delta Y right-triangle guides */}
                  <polyline
                    points={`${m.start.x},${m.start.y} ${m.end.x},${m.start.y} ${m.end.x},${m.end.y}`}
                    fill="none"
                    stroke="rgba(56,189,248,0.45)"
                    strokeWidth={1 / view.zoom}
                    strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                  />
                  <line
                    x1={m.start.x}
                    y1={m.start.y}
                    x2={m.end.x}
                    y2={m.end.y}
                    stroke="#F59E0B"
                    strokeWidth={sw}
                    markerStart="url(#mk_circle)"
                    markerEnd="url(#mk_circle)"
                  />
                  <rect
                    x={midX - 42 / view.zoom}
                    y={midY - 22 / view.zoom}
                    width={84 / view.zoom}
                    height={16 / view.zoom}
                    rx={3 / view.zoom}
                    fill="#0F172A"
                    stroke="#F59E0B"
                    strokeWidth={1 / view.zoom}
                  />
                  <text
                    x={midX}
                    y={midY - 11 / view.zoom}
                    textAnchor="middle"
                    fill="#FDE68A"
                    fontSize={10 / view.zoom}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight={600}
                  >
                    {Math.round(dist)} px
                  </text>
                </g>
              );
            })()}

            {drag.kind === 'freehand' && drag.points.length > 1 && (
              <polyline
                points={drag.points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#38BDF8"
                strokeWidth={2 / view.zoom}
                pointerEvents="none"
              />
            )}

            {(drag.kind === 'marquee' || drag.kind === 'anchor-marquee') && (
              <rect
                x={Math.min(drag.startWorld.x, drag.currWorld.x)}
                y={Math.min(drag.startWorld.y, drag.currWorld.y)}
                width={Math.abs(drag.currWorld.x - drag.startWorld.x)}
                height={Math.abs(drag.currWorld.y - drag.startWorld.y)}
                fill={drag.kind === 'anchor-marquee' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(56, 189, 248, 0.12)'}
                stroke={drag.kind === 'anchor-marquee' ? '#10B981' : '#38BDF8'}
                strokeWidth={1.2 / view.zoom}
                pointerEvents="none"
              />
            )}

            {drag.kind === 'lasso' && drag.points.length > 1 && (
              <polyline
                points={drag.points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="rgba(56, 189, 248, 0.1)"
                stroke="#38BDF8"
                strokeWidth={1.5 / view.zoom}
                strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                pointerEvents="none"
              />
            )}

            {drag.kind === 'knife' && (
              <line
                x1={drag.startWorld.x}
                y1={drag.startWorld.y}
                x2={drag.currWorld.x}
                y2={drag.currWorld.y}
                stroke="#F43F5E"
                strokeWidth={2 / view.zoom}
                strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                pointerEvents="none"
              />
            )}

            {/* Selection Bounding Box & Transform Handles */}
            {view.showEdges && !view.presentationMode && selectionBounds && activeTool !== 'direct-select' && (
              <g>
                <rect
                  x={selectionBounds.x}
                  y={selectionBounds.y}
                  width={selectionBounds.width}
                  height={selectionBounds.height}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={1.5 / view.zoom}
                  pointerEvents="none"
                />
                {/* Rotation Handle */}
                <line
                  x1={selectionBounds.x + selectionBounds.width / 2}
                  y1={selectionBounds.y}
                  x2={selectionBounds.x + selectionBounds.width / 2}
                  y2={selectionBounds.y - 24 / view.zoom}
                  stroke="#38BDF8"
                  strokeWidth={1.2 / view.zoom}
                />
                <circle
                  cx={selectionBounds.x + selectionBounds.width / 2}
                  cy={selectionBounds.y - 24 / view.zoom}
                  r={(isTouchLayout ? 9 : 5.5) / view.zoom}
                  fill="#FFFFFF"
                  stroke="#0284C7"
                  strokeWidth={2 / view.zoom}
                  style={{ cursor: 'grab' }}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    e.stopPropagation();
                    const center = {
                      x: selectionBounds.x + selectionBounds.width / 2,
                      y: selectionBounds.y + selectionBounds.height / 2,
                    };
                    const w = clientToWorld(e.clientX, e.clientY);
                    const startAngle = (Math.atan2(w.y - center.y, w.x - center.x) * 180) / Math.PI;
                    const origRotations: Record<string, number> = {};
                    selectedObjects.forEach((o) => {
                      origRotations[o.id] = o.rotation || 0;
                    });
                    setDrag({ kind: 'rotate', center, startAngle, origRotations });
                  }}
                />
                {/* 8 Resize Handles */}
                {[
                  { id: 'nw', x: selectionBounds.x, y: selectionBounds.y, cursor: 'nwse-resize' },
                  { id: 'n', x: selectionBounds.x + selectionBounds.width / 2, y: selectionBounds.y, cursor: 'ns-resize' },
                  { id: 'ne', x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y, cursor: 'nesw-resize' },
                  { id: 'e', x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y + selectionBounds.height / 2, cursor: 'ew-resize' },
                  { id: 'se', x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y + selectionBounds.height, cursor: 'nwse-resize' },
                  { id: 's', x: selectionBounds.x + selectionBounds.width / 2, y: selectionBounds.y + selectionBounds.height, cursor: 'ns-resize' },
                  { id: 'sw', x: selectionBounds.x, y: selectionBounds.y + selectionBounds.height, cursor: 'nesw-resize' },
                  { id: 'w', x: selectionBounds.x, y: selectionBounds.y + selectionBounds.height / 2, cursor: 'ew-resize' },
                ].map((h) => {
                  const sz = (isTouchLayout ? 14 : 8) / view.zoom;
                  return (
                    <rect
                      key={h.id}
                      x={h.x - sz / 2}
                      y={h.y - sz / 2}
                      width={sz}
                      height={sz}
                      rx={1.5 / view.zoom}
                      fill="#FFFFFF"
                      stroke="#0284C7"
                      strokeWidth={1.5 / view.zoom}
                      style={{ cursor: h.cursor }}
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' && e.button !== 0) return;
                        e.stopPropagation();
                        const w = clientToWorld(e.clientX, e.clientY);
                        const origObjects: Record<string, VectorObject> = {};
                        const captureRecursive = (item: VectorObject) => {
                          origObjects[item.id] = structuredClone(item);
                          if (item.type === 'group' && item.childrenIds) {
                            for (const cid of item.childrenIds) {
                              const child = doc.objects[cid];
                              if (child) captureRecursive(child);
                            }
                          }
                        };
                        selectedObjects.forEach((o) => captureRecursive(o));
                        setDrag({
                          kind: 'resize',
                          handle: h.id,
                          startWorld: w,
                          origBox: { ...selectionBounds },
                          rootIds: selectedObjects.map((o) => o.id),
                          origObjects,
                        });
                      }}
                    />
                  );
                })}
              </g>
            )}

            {/* Direct Selection, Corner Radius Widgets & Interactive Anchor Smooth Handles */}
            {(activeTool === 'direct-select' ||
              activeTool === 'delete-anchor' ||
              activeTool === 'convert-anchor' ||
              activeTool === 'add-anchor' ||
              activeTool === 'corner-radius' ||
              activeTool === 'smooth') &&
              selectedObjects
                .filter((obj) => obj.type !== 'group' && obj.type !== 'image' && obj.type !== 'text')
                .map((obj) => {
                const pd = obj.pathData ?? shapeToPathData(obj);
                const r = (isTouchLayout ? 8 : 4.5) / view.zoom;
                const ox = obj.x + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
                const oy = obj.y + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y : 0);
                const cornerOffsetPx = Math.min(20 / view.zoom, Math.max(10 / view.zoom, Math.min(obj.width, obj.height) * 0.14));
                return (
                  <g key={`anchors_${obj.id}`}>
                    <path
                      d={pathDataToSvgD(pd)}
                      transform={`translate(${ox}, ${oy})`}
                      fill="none"
                      stroke={activeTool === 'smooth' ? '#10B981' : activeTool === 'corner-radius' ? '#F59E0B' : '#38BDF8'}
                      strokeWidth={1.5 / view.zoom}
                      pointerEvents="none"
                    />
                    {pd.points.map((pt, idx) => {
                      const wx = ox + pt.x;
                      const wy = oy + pt.y;
                      const isSel =
                        (selectedAnchor?.objId === obj.id && selectedAnchor?.pointIndex === idx) ||
                        selectedAnchors.some((a) => a.objId === obj.id && a.pointIndex === idx);
                      const cornerInfo =
                        (activeTool === 'corner-radius' || activeTool === 'direct-select') &&
                        obj.type !== 'ellipse'
                          ? computeAnchorCornerInfo(pd, idx)
                          : null;

                      const buildOrigMap = () => {
                        const origMap: Record<string, VectorObject> = {};
                        selectedObjects.forEach((so) => {
                          origMap[so.id] = structuredClone(so);
                        });
                        origMap[obj.id] = structuredClone(obj);
                        return origMap;
                      };
                      return (
                        <g key={pt.id}>
                          {pt.inHandle && (
                            <>
                              <line
                                x1={wx}
                                y1={wy}
                                x2={wx + pt.inHandle.dx}
                                y2={wy + pt.inHandle.dy}
                                stroke="#38BDF8"
                                strokeWidth={1 / view.zoom}
                              />
                              <circle
                                cx={wx + pt.inHandle.dx}
                                cy={wy + pt.inHandle.dy}
                                r={r * 0.85}
                                fill="#38BDF8"
                                stroke="#FFFFFF"
                                strokeWidth={1 / view.zoom}
                                style={{ cursor: 'pointer' }}
                                onPointerDown={(e) => {
                                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                                  e.stopPropagation();
                                  setDrag({
                                    kind: 'anchor-drag',
                                    objId: obj.id,
                                    pointIndex: idx,
                                    part: 'in',
                                    startWorld: clientToWorld(e.clientX, e.clientY),
                                    origObjects: buildOrigMap(),
                                  });
                                }}
                              />
                            </>
                          )}
                          {pt.outHandle && (
                            <>
                              <line
                                x1={wx}
                                y1={wy}
                                x2={wx + pt.outHandle.dx}
                                y2={wy + pt.outHandle.dy}
                                stroke="#38BDF8"
                                strokeWidth={1 / view.zoom}
                              />
                              <circle
                                cx={wx + pt.outHandle.dx}
                                cy={wy + pt.outHandle.dy}
                                r={r * 0.85}
                                fill="#38BDF8"
                                stroke="#FFFFFF"
                                strokeWidth={1 / view.zoom}
                                style={{ cursor: 'pointer' }}
                                onPointerDown={(e) => {
                                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                                  e.stopPropagation();
                                  setDrag({
                                    kind: 'anchor-drag',
                                    objId: obj.id,
                                    pointIndex: idx,
                                    part: 'out',
                                    startWorld: clientToWorld(e.clientX, e.clientY),
                                    origObjects: buildOrigMap(),
                                  });
                                }}
                              />
                            </>
                          )}

                          {/* Live Corner Radius Circular Widget */}
                          {cornerInfo && cornerInfo.eligible && cornerInfo.maxRadius >= 2 && (
                            <g
                              style={{ cursor: 'pointer' }}
                              onPointerDown={(e) => {
                                if (e.pointerType === 'mouse' && e.button !== 0) return;
                                e.stopPropagation();
                                const targetIndices = e.shiftKey || virtualShift
                                  ? [idx]
                                  : activeTool === 'corner-radius' && !(e.altKey || virtualAlt)
                                    ? pd.points.map((_, pIdx) => pIdx)
                                    : [idx];
                                setDrag({
                                  kind: 'corner-radius',
                                  objId: obj.id,
                                  objX: ox,
                                  objY: oy,
                                  pointIndices: targetIndices,
                                  basePath: structuredClone(pd),
                                  bisector: cornerInfo.bisector,
                                  anchorWorld: { x: wx, y: wy },
                                  radius: 0,
                                  maxRadius: cornerInfo.maxRadius,
                                  previewPath: structuredClone(pd),
                                });
                              }}
                            >
                              <circle
                                cx={wx + cornerInfo.bisector.x * cornerOffsetPx}
                                cy={wy + cornerInfo.bisector.y * cornerOffsetPx}
                                r={(isTouchLayout ? 7.5 : 4.5) / view.zoom}
                                fill="#FFFFFF"
                                stroke="#F59E0B"
                                strokeWidth={1.6 / view.zoom}
                              />
                              <circle
                                cx={wx + cornerInfo.bisector.x * cornerOffsetPx}
                                cy={wy + cornerInfo.bisector.y * cornerOffsetPx}
                                r={1.6 / view.zoom}
                                fill="#F59E0B"
                                pointerEvents="none"
                              />
                            </g>
                          )}

                          <rect
                            x={wx - r}
                            y={wy - r}
                            width={r * 2}
                            height={r * 2}
                            rx={activeTool === 'smooth' ? r : 0}
                            fill={
                              activeTool === 'smooth'
                                ? '#10B981'
                                : isSel
                                  ? '#0EA5E9'
                                  : '#FFFFFF'
                            }
                            stroke={activeTool === 'smooth' ? '#FFFFFF' : '#0284C7'}
                            strokeWidth={1.5 / view.zoom}
                            style={{ cursor: activeTool === 'smooth' || activeTool === 'corner-radius' ? 'grab' : 'pointer' }}
                            onPointerDown={(e) => {
                              if (e.pointerType === 'mouse' && e.button !== 0) return;
                              e.stopPropagation();
                              const clicked = { objId: obj.id, pointIndex: idx };
                              if (e.shiftKey || virtualShift) {
                                const exists = selectedAnchors.some((a) => a.objId === obj.id && a.pointIndex === idx);
                                const next = exists
                                  ? selectedAnchors.filter((a) => !(a.objId === obj.id && a.pointIndex === idx))
                                  : [...selectedAnchors, clicked];
                                setSelectedAnchors(next);
                                setSelectedAnchor(next[0] ?? null);
                              } else {
                                if (!selectedAnchors.some((a) => a.objId === obj.id && a.pointIndex === idx)) {
                                  setSelectedAnchors([clicked]);
                                }
                                setSelectedAnchor(clicked);
                              }

                              if (activeTool === 'delete-anchor') {
                                onModifyAnchor('delete', obj.id, idx);
                                return;
                              }
                              if (activeTool === 'convert-anchor') {
                                onModifyAnchor('convert', obj.id, idx);
                                return;
                              }
                              if (activeTool === 'smooth' || activeTool === 'corner-radius') {
                                const previewInit = applySmoothToAnchor(pd, idx, toolOptions.smoothTension);
                                setDrag({
                                  kind: 'anchor-smooth',
                                  objId: obj.id,
                                  objX: ox,
                                  objY: oy,
                                  pointIndex: idx,
                                  basePath: structuredClone(pd),
                                  anchorWorld: { x: wx, y: wy },
                                  previewPath: previewInit,
                                  outDx: previewInit.points[idx]?.outHandle?.dx ?? 0,
                                  outDy: previewInit.points[idx]?.outHandle?.dy ?? 0,
                                  hasDragged: false,
                                });
                                return;
                              }
                              setDrag({
                                kind: 'anchor-drag',
                                objId: obj.id,
                                pointIndex: idx,
                                part: 'point',
                                startWorld: clientToWorld(e.clientX, e.clientY),
                                origObjects: buildOrigMap(),
                              });
                            }}
                          />
                        </g>
                      );
                    })}
                  </g>
                );
              })}

            {/* Live Corner Widgets for selected Rectangle in Select mode */}
            {activeTool === 'select' &&
              !view.presentationMode &&
              selectedObjects.length === 1 &&
              selectedObjects[0].type === 'rect' &&
              (() => {
                const obj = selectedObjects[0];
                const ox = obj.x + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
                const oy = obj.y + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y : 0);
                const maxR = Math.floor(Math.min(obj.width, obj.height) / 2);
                if (maxR < 4) return null;
                const curR = Math.max(0, Math.min(maxR, obj.rx ?? 0));
                const inset = Math.min(maxR, Math.max(curR, 14 / view.zoom));
                const corners = [
                  { id: 'tl', cx: ox, cy: oy, dx: 1, dy: 1 },
                  { id: 'tr', cx: ox + obj.width, cy: oy, dx: -1, dy: 1 },
                  { id: 'br', cx: ox + obj.width, cy: oy + obj.height, dx: -1, dy: -1 },
                  { id: 'bl', cx: ox, cy: oy + obj.height, dx: 1, dy: -1 },
                ];
                const widgetR = (isTouchLayout ? 6.5 : 4.2) / view.zoom;
                return (
                  <g>
                    {corners.map((c) => {
                      const wx = c.cx + c.dx * inset;
                      const wy = c.cy + c.dy * inset;
                      return (
                        <g
                          key={`rect_cr_${c.id}`}
                          style={{ cursor: 'pointer' }}
                          onPointerDown={(e) => {
                            if (e.pointerType === 'mouse' && e.button !== 0) return;
                            e.stopPropagation();
                            setDrag({
                              kind: 'live-rect-corner',
                              objId: obj.id,
                              cornerX: c.cx,
                              cornerY: c.cy,
                              dirX: c.dx,
                              dirY: c.dy,
                              maxRadius: maxR,
                              radius: curR,
                            });
                          }}
                        >
                          <circle
                            cx={wx}
                            cy={wy}
                            r={widgetR}
                            fill="#FFFFFF"
                            stroke="#0284C7"
                            strokeWidth={1.5 / view.zoom}
                          />
                          <circle cx={wx} cy={wy} r={widgetR * 0.38} fill="#0284C7" pointerEvents="none" />
                        </g>
                      );
                    })}
                  </g>
                );
              })()}

            {/* Draggable Text-on-Path Start Offset Handle */}
            {!view.presentationMode &&
              selectedObjects.length === 1 &&
              selectedObjects[0].type === 'text' &&
              selectedObjects[0].textOnPathData &&
              selectedObjects[0].textOnPathData.points.length >= 2 &&
              (() => {
                const obj = selectedObjects[0];
                const ox = obj.x + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
                const oy = obj.y + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y : 0);
                const pts = obj.textOnPathData!.points;
                const startPt = { x: ox + pts[0].x, y: oy + pts[0].y };
                const endPt = { x: ox + pts[pts.length - 1].x, y: oy + pts[pts.length - 1].y };
                const pct = Math.max(0, Math.min(85, obj.textPathStartOffset ?? 5));
                const t = pct / 100;
                const hx = startPt.x + (endPt.x - startPt.x) * t;
                const hy = startPt.y + (endPt.y - startPt.y) * t;
                const hr = (isTouchLayout ? 7.5 : 5) / view.zoom;
                return (
                  <g>
                    <line
                      x1={startPt.x}
                      y1={startPt.y}
                      x2={endPt.x}
                      y2={endPt.y}
                      stroke="rgba(245,158,11,0.45)"
                      strokeWidth={1 / view.zoom}
                      strokeDasharray={`${3 / view.zoom} ${3 / view.zoom}`}
                      pointerEvents="none"
                    />
                    <rect
                      x={hx - hr}
                      y={hy - hr}
                      width={hr * 2}
                      height={hr * 2}
                      transform={`rotate(45 ${hx} ${hy})`}
                      fill="#F59E0B"
                      stroke="#FFFFFF"
                      strokeWidth={1.6 / view.zoom}
                      style={{ cursor: 'ew-resize' }}
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' && e.button !== 0) return;
                        e.stopPropagation();
                        setDrag({
                          kind: 'text-path-offset',
                          objId: obj.id,
                          startPt,
                          endPt,
                          offsetPct: pct,
                        });
                      }}
                    />
                  </g>
                );
              })()}

            {/* Interactive On-Canvas Gradient & 2x2 Mesh Node Gizmos (surfaced in Select, Gradient, and Mesh tools) */}
            {(activeTool === 'gradient' || activeTool === 'mesh' || (activeTool === 'select' && selectedObjects.length === 1)) &&
              !view.presentationMode &&
              selectedObjects[0] &&
              (() => {
                const obj = selectedObjects[0];
                const ox = obj.x + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
                const oy = obj.y + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y : 0);
                const handleR = (isTouchLayout ? 9 : 6) / view.zoom;

                if (obj.fill.type === 'mesh' && obj.fill.mesh?.nodes.length) {
                  const nodes = obj.fill.mesh.nodes;
                  const pts = nodes.map((n) => ({
                    ...n,
                    wx: ox + n.xRatio * obj.width,
                    wy: oy + n.yRatio * obj.height,
                  }));
                  return (
                    <g>
                      {pts.length === 4 && (
                        <path
                          d={`M ${pts[0].wx} ${pts[0].wy} L ${pts[1].wx} ${pts[1].wy} L ${pts[3].wx} ${pts[3].wy} L ${pts[2].wx} ${pts[2].wy} Z`}
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth={1.4 / view.zoom}
                          strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                          pointerEvents="none"
                        />
                      )}
                      {pts.map((n) => (
                        <circle
                          key={n.id}
                          cx={n.wx}
                          cy={n.wy}
                          r={handleR * 1.1}
                          fill={n.color}
                          stroke="#FFFFFF"
                          strokeWidth={2 / view.zoom}
                          style={{ cursor: 'move' }}
                          onPointerDown={(e) => {
                            if (e.pointerType === 'mouse' && e.button !== 0) return;
                            e.stopPropagation();
                            setDrag({ kind: 'mesh-node', objId: obj.id, nodeId: n.id });
                          }}
                        />
                      ))}
                    </g>
                  );
                }

                if (obj.fill.type !== 'gradient' || !obj.fill.gradientId || !doc.gradients[obj.fill.gradientId]) {
                  return null;
                }
                const grad = doc.gradients[obj.fill.gradientId];
                if (grad.type === 'radial') {
                  const gcx = ox + (grad.cx ?? 0.5) * obj.width;
                  const gcy = oy + (grad.cy ?? 0.5) * obj.height;
                  const radPx = (grad.r ?? 0.65) * Math.max(obj.width, obj.height);
                  return (
                    <g>
                      <circle
                        cx={gcx}
                        cy={gcy}
                        r={radPx}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth={1.2 / view.zoom}
                        strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                        pointerEvents="none"
                      />
                      <line x1={gcx} y1={gcy} x2={gcx + radPx} y2={gcy} stroke="#F59E0B" strokeWidth={1.5 / view.zoom} pointerEvents="none" />
                      <circle
                        cx={gcx}
                        cy={gcy}
                        r={handleR}
                        fill="#FFFFFF"
                        stroke="#F59E0B"
                        strokeWidth={2 / view.zoom}
                        style={{ cursor: 'move' }}
                        onPointerDown={(e) => {
                          if (e.pointerType === 'mouse' && e.button !== 0) return;
                          e.stopPropagation();
                          setDrag({
                            kind: 'gradient-gizmo',
                            gradientId: grad.id,
                            objId: obj.id,
                            handle: 'center',
                            origGradient: structuredClone(grad),
                          });
                        }}
                      />
                      <circle
                        cx={gcx + radPx}
                        cy={gcy}
                        r={handleR}
                        fill="#F59E0B"
                        stroke="#FFFFFF"
                        strokeWidth={2 / view.zoom}
                        style={{ cursor: 'ew-resize' }}
                        onPointerDown={(e) => {
                          if (e.pointerType === 'mouse' && e.button !== 0) return;
                          e.stopPropagation();
                          setDrag({
                            kind: 'gradient-gizmo',
                            gradientId: grad.id,
                            objId: obj.id,
                            handle: 'radius',
                            origGradient: structuredClone(grad),
                          });
                        }}
                      />
                    </g>
                  );
                }

                const rad = ((grad.angle ?? 0) * Math.PI) / 180;
                const cx = ox + obj.width / 2;
                const cy = oy + obj.height / 2;
                const halfSpan = Math.max(obj.width, obj.height) * 0.45;
                const x1 = cx - Math.cos(rad) * halfSpan;
                const y1 = cy - Math.sin(rad) * halfSpan;
                const x2 = cx + Math.cos(rad) * halfSpan;
                const y2 = cy + Math.sin(rad) * halfSpan;
                return (
                  <g>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#F59E0B" strokeWidth={2 / view.zoom} pointerEvents="none" />
                    {grad.stops.map((s) => (
                      <circle
                        key={s.id}
                        cx={x1 + (x2 - x1) * s.offset}
                        cy={y1 + (y2 - y1) * s.offset}
                        r={handleR * 0.65}
                        fill={s.color}
                        stroke="#FFFFFF"
                        strokeWidth={1.3 / view.zoom}
                        pointerEvents="none"
                      />
                    ))}
                    <circle
                      cx={x1}
                      cy={y1}
                      r={handleR}
                      fill="#FFFFFF"
                      stroke="#F59E0B"
                      strokeWidth={2 / view.zoom}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' && e.button !== 0) return;
                        e.stopPropagation();
                        setDrag({
                          kind: 'gradient-gizmo',
                          gradientId: grad.id,
                          objId: obj.id,
                          handle: 'start',
                          origGradient: structuredClone(grad),
                        });
                      }}
                    />
                    <circle
                      cx={x2}
                      cy={y2}
                      r={handleR}
                      fill="#F59E0B"
                      stroke="#FFFFFF"
                      strokeWidth={2 / view.zoom}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' && e.button !== 0) return;
                        e.stopPropagation();
                        setDrag({
                          kind: 'gradient-gizmo',
                          gradientId: grad.id,
                          objId: obj.id,
                          handle: 'end',
                          origGradient: structuredClone(grad),
                        });
                      }}
                    />
                  </g>
                );
              })()}
          </svg>

          {/* Interactive Artboard Header Bars with Single-Click PNG & SVG Quick Export */}
          {!view.presentationMode &&
            doc.artboards.map((ab) => {
              const isActive = ab.id === activeArtboard.id;
              const quickExportArtboard = async (fmt: 'png' | 'svg') => {
                const baseSlug =
                  ab.name
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, '') || 'artboard';
                const scopedDoc: VectorDocument = { ...doc, activeArtboardId: ab.id };
                try {
                  onSetStatus(`Exporting ${ab.name} as ${fmt.toUpperCase()}...`);
                  await exportDocument(scopedDoc, [], {
                    format: fmt,
                    scope: 'artboard',
                    scale: fmt === 'png' ? 2 : 1,
                    transparentBg: ab.background === 'transparent',
                    backgroundColor: ab.background === 'transparent' ? '#FFFFFF' : ab.background,
                    quality: 0.95,
                    filename: baseSlug,
                  });
                  onSetStatus(`Quick-exported ${baseSlug}.${fmt}`);
                } catch (err) {
                  onSetStatus(err instanceof Error ? err.message : `Failed to export ${fmt.toUpperCase()}`);
                }
              };

              return (
                <div
                  key={`ab_hdr_${ab.id}`}
                  data-testid={`artboard-header-${ab.id}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  style={{
                    left: ab.x - activeArtboard.x,
                    top: ab.y - activeArtboard.y - 6 / view.zoom,
                    transform: `translateY(-100%) scale(${1 / view.zoom})`,
                    transformOrigin: 'bottom left',
                  }}
                  className={`absolute pointer-events-auto flex items-center gap-1.5 px-1.5 py-0.5 rounded-xs border shadow-sm whitespace-nowrap select-none ${
                    isActive
                      ? 'bg-[var(--vm-bg-panel)]/95 border-sky-500/60 text-sky-300'
                      : 'bg-[var(--vm-bg-panel)]/90 border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!isActive) {
                        onMutateSilent((draft) => {
                          draft.activeArtboardId = ab.id;
                        });
                        onSetStatus(`Active artboard: ${ab.name}`);
                      }
                    }}
                    className="text-[11px] font-semibold hover:text-white transition-colors"
                    title="Select artboard"
                  >
                    {ab.name}
                  </button>
                  <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
                    {ab.width}×{ab.height}
                  </span>
                  <div className="h-3 w-px bg-[var(--vm-border)] mx-0.5" />
                  <button
                    type="button"
                    data-quick-export="png"
                    onClick={() => void quickExportArtboard('png')}
                    title="Quick Export PNG (2x)"
                    className="px-1.5 py-0.5 rounded-xs text-[10px] font-mono-tabular font-semibold bg-sky-500/15 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 transition-colors"
                  >
                    PNG
                  </button>
                  <button
                    type="button"
                    data-quick-export="svg"
                    onClick={() => void quickExportArtboard('svg')}
                    title="Quick Export SVG"
                    className="px-1.5 py-0.5 rounded-xs text-[10px] font-mono-tabular font-semibold bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 transition-colors"
                  >
                    SVG
                  </button>
                </div>
              );
            })}
        </div>
      </div>

      {/* Group / Clipping Mask Isolation Mode Breadcrumb Bar */}
      {isolatedGroup && !view.presentationMode && (
        <div
          className="absolute z-30 flex items-center gap-2 px-2.5 py-1 rounded bg-slate-950/92 border border-sky-500/40 text-xs text-slate-100 shadow-lg"
          style={{ left: rulerOffset + 12, top: rulerOffset + 10 }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              onSetIsolatedGroupId?.(null);
              setSelectedIds([]);
            }}
            className="text-sky-400 hover:underline font-medium"
          >
            Canvas
          </button>
          <span className="text-slate-500">›</span>
          <span className="font-semibold text-white">
            {isolatedGroup.isClippingMask ? `Clipping Group (${isolatedGroup.name})` : isolatedGroup.name}
          </span>
          <button
            type="button"
            onClick={() => {
              onSetIsolatedGroupId?.(null);
              setSelectedIds([]);
            }}
            className="ml-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300"
          >
            Exit (Esc)
          </button>
        </div>
      )}

      {/* Floating Perspective Cube Plane Switcher HUD */}
      {perspSettings.mode !== 'off' && !view.presentationMode && (
        <PerspectivePlaneHud
          settings={perspSettings}
          rulerOffset={rulerOffset}
          onChange={(next) => setView((v) => ({ ...v, perspective: next }))}
        />
      )}

      {/* Floating Measure Action Card after measuring */}
      {activeTool === 'measure' && lastMeasure && drag.kind === 'none' && (
        <div
          className="absolute z-30 bottom-4 left-1/2 -translate-x-1/2 bg-slate-950/92 border border-amber-500/40 rounded-md shadow-xl px-3 py-1.5 flex items-center gap-3 text-xs text-slate-200"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {(() => {
            const dx = lastMeasure.end.x - lastMeasure.start.x;
            const dy = lastMeasure.end.y - lastMeasure.start.y;
            const dist = Math.hypot(dx, dy);
            const ang = ((-Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
            return (
              <>
                <span className="font-mono-tabular text-amber-300">
                  D: {pxToUnit(dist, doc.units)} {doc.units} ({Math.round(dist)} px) · ΔX {Math.round(dx)} · ΔY {Math.round(dy)} · {ang.toFixed(1)}°
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
                    const norm = normalizePathToOrigin({
                      closed: false,
                      points: [
                        { id: nextId(), x: lastMeasure.start.x, y: lastMeasure.start.y, pointType: 'corner' },
                        { id: nextId(), x: lastMeasure.end.x, y: lastMeasure.end.y, pointType: 'corner' },
                      ],
                    });
                    const dimLine = createVectorObject('path', layer.id, {
                      name: `Dimension (${Math.round(dist)}px)`,
                      x: norm.offsetX,
                      y: norm.offsetY,
                      width: norm.width,
                      height: norm.height,
                      pathData: norm.normalized,
                      fill: createDefaultFill({ type: 'none' }),
                      stroke: createDefaultStroke({
                        color: toolOptions.defaultStroke,
                        width: 1.5,
                        startArrow: 'arrow',
                        endArrow: 'arrow',
                      }),
                    });
                    const labelObj = createVectorObject('text', layer.id, {
                      name: 'Dimension Label',
                      x: Math.round((lastMeasure.start.x + lastMeasure.end.x) / 2 - 28),
                      y: Math.round((lastMeasure.start.y + lastMeasure.end.y) / 2 - 24),
                      width: 96,
                      height: 24,
                      text: `${pxToUnit(dist, doc.units)} ${doc.units}`,
                      fontFamily: 'JetBrains Mono',
                      fontSize: 13,
                      fontWeight: 600,
                      fill: createDefaultFill({ color: toolOptions.defaultStroke }),
                    });
                    onAddObjects([dimLine, labelObj], true, 'Stamp Dimension');
                    setLastMeasure(null);
                  }}
                  className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 hover:bg-amber-500/30 whitespace-nowrap"
                >
                  Stamp Dimension
                </button>
                <button
                  type="button"
                  onClick={() => setLastMeasure(null)}
                  className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 hover:text-white whitespace-nowrap"
                >
                  Clear
                </button>
              </>
            );
          })()}
        </div>
      )}

      {/* Live Transform, Corner Radius, Anchor Smooth, CAD OSNAP & Polar Telemetry HUD near Cursor */}
      {(drag.kind === 'resize' ||
        drag.kind === 'rotate' ||
        drag.kind === 'transform-tool' ||
        drag.kind === 'draw-shape' ||
        drag.kind === 'guide-drag' ||
        drag.kind === 'corner-radius' ||
        drag.kind === 'live-rect-corner' ||
        drag.kind === 'text-path-offset' ||
        drag.kind === 'anchor-smooth' ||
        drag.kind === 'measure' ||
        activeSnap ||
        activePolarRay) && (
        <div
          className="absolute z-40 pointer-events-none px-2 py-1 rounded bg-slate-950/90 border border-sky-500/40 text-[11px] font-mono-tabular text-sky-300 shadow-lg whitespace-nowrap flex items-center gap-2"
          style={{
            left: Math.max(28, cursorScreen.x + 16),
            top: Math.max(28, cursorScreen.y + 18),
          }}
        >
          {drag.kind === 'live-rect-corner' && (
            <span className="text-sky-300">
              Corner Radius: {drag.radius} px (max {drag.maxRadius} px)
            </span>
          )}
          {drag.kind === 'text-path-offset' && (
            <span className="text-amber-300">
              Path Start Offset: {drag.offsetPct}%
            </span>
          )}
          {drag.kind === 'corner-radius' && (
            <span className="text-amber-300">
              Corner R: {drag.radius} px (max {Math.round(drag.maxRadius)} px)
            </span>
          )}
          {drag.kind === 'anchor-smooth' && (
            <span className="text-emerald-300">
              {drag.hasDragged
                ? `Handle: ${Math.round(Math.hypot(drag.outDx, drag.outDy))} px · ${(
                    ((-Math.atan2(drag.outDy, drag.outDx) * 180) / Math.PI + 360) %
                    360
                  ).toFixed(0)}°`
                : 'Click to auto-smooth · Drag to sculpt Bezier handle'}
            </span>
          )}
          {drag.kind === 'measure' && (() => {
            const dx = drag.currWorld.x - drag.startWorld.x;
            const dy = drag.currWorld.y - drag.startWorld.y;
            const dist = Math.hypot(dx, dy);
            const ang = ((-Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
            return (
              <span className="text-amber-300">
                D: {Math.round(dist)} px · ΔX {Math.round(dx)} · ΔY {Math.round(dy)} · {ang.toFixed(1)}°
              </span>
            );
          })()}
          {drag.kind === 'guide-drag' && (
            <span className={drag.overRuler ? 'text-rose-400' : 'text-cyan-300'}>
              {drag.overRuler
                ? 'Release on ruler to remove guide'
                : `${drag.orientation === 'horizontal' ? 'Guide Y' : 'Guide X'}: ${pxToUnit(
                    drag.position - (drag.orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x),
                    doc.units
                  )} ${doc.units}`}
            </span>
          )}
          {drag.kind === 'resize' &&
            selectionBounds &&
            `W: ${pxToUnit(selectionBounds.width, doc.units)}  H: ${pxToUnit(selectionBounds.height, doc.units)} ${doc.units}`}
          {drag.kind === 'rotate' && selectedObjects[0] && `Angle: ${selectedObjects[0].rotation || 0}°`}
          {drag.kind === 'transform-tool' &&
            selectedObjects[0] &&
            (drag.tool === 'rotate'
              ? `Angle: ${selectedObjects[0].rotation || 0}°`
              : drag.tool === 'scale'
                ? `W: ${pxToUnit(selectedObjects[0].width, doc.units)}  H: ${pxToUnit(selectedObjects[0].height, doc.units)} ${doc.units}`
                : `Skew: ${selectedObjects[0].skewX || 0}° / ${selectedObjects[0].skewY || 0}°`)}
          {drag.kind === 'draw-shape' &&
            (drag.tool === 'line' || drag.tool === 'callout'
              ? `L: ${pxToUnit(Math.hypot(drag.currWorld.x - drag.startWorld.x, drag.currWorld.y - drag.startWorld.y), doc.units)} ${doc.units}`
              : `W: ${pxToUnit(Math.abs(drag.currWorld.x - drag.startWorld.x), doc.units)}  H: ${pxToUnit(Math.abs(drag.currWorld.y - drag.startWorld.y), doc.units)} ${doc.units}`)}
          {activePolarRay && (
            <span className="text-emerald-400">
              ∠ {activePolarRay.angleDeg}° · {pxToUnit(activePolarRay.distance, doc.units)} {doc.units}
            </span>
          )}
          {activeSnap && activeSnap.kind !== 'polar' && (
            <span className="text-amber-300">
              [{activeSnap.label}] {pxToUnit(activeSnap.x - activeArtboard.x, doc.units)}, {pxToUnit(activeSnap.y - activeArtboard.y, doc.units)} {doc.units}
            </span>
          )}
        </div>
      )}

      {/* Pen Tool Floating Finish Pill when drawing */}
      {penPoints.length > 0 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-lg text-xs">
          <span className="text-[var(--vm-text-secondary)]">
            Pen: {penPoints.length} point{penPoints.length > 1 ? 's' : ''}
          </span>
          <button
            onClick={() => commitPenPath(false)}
            disabled={penPoints.length < 2}
            className="px-2.5 py-1 rounded bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-40 whitespace-nowrap"
          >
            Finish Open
          </button>
          <button
            onClick={() => commitPenPath(true)}
            disabled={penPoints.length < 3}
            className="px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40 whitespace-nowrap"
          >
            Close Shape
          </button>
          <button
            onClick={() => setPenPoints([])}
            className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] whitespace-nowrap"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Inline Text Editor Modal */}
      {editingTextId && doc.objects[editingTextId] && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-[1px]"
          onClick={() => setEditingTextId(null)}
        >
          <div
            className="w-full max-w-md mx-4 p-4 rounded-xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--vm-text-primary)]">
                Edit Text (English &amp; বাংলা Unicode Supported)
              </h3>
              <button
                onClick={() => setEditingTextId(null)}
                className="px-2.5 py-1 text-xs rounded bg-sky-600 text-white hover:bg-sky-500"
              >
                Done
              </button>
            </div>
            <textarea
              autoFocus
              rows={4}
              value={doc.objects[editingTextId].text ?? ''}
              onChange={(e) => {
                const val = e.target.value;
                onCommitDoc((draft) => {
                  const obj = draft.objects[editingTextId];
                  if (obj) obj.text = val;
                }, 'Edit Text');
              }}
              className="w-full p-3 rounded-lg bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-sm text-[var(--vm-text-primary)] focus:outline-none focus:border-sky-500"
              style={{ fontFamily: doc.objects[editingTextId].fontFamily }}
              placeholder="Type English or বাংলা text..."
            />
          </div>
        </div>
      )}

      {/* Presentation Mode Exit Floating Button */}
      {view.presentationMode && (
        <button
          onClick={() => setView((v) => ({ ...v, presentationMode: false }))}
          className="absolute top-4 right-4 z-50 px-3 py-1.5 rounded-lg bg-[var(--vm-bg-panel)]/90 border border-[var(--vm-border)] text-xs font-medium text-[var(--vm-text-primary)] shadow-lg hover:bg-[var(--vm-bg-elevated)]"
        >
          Exit Presentation Mode
        </button>
      )}

      {/* Right-Click / Long-Press Context Menu */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          className="fixed z-50 w-52 py-1.5 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl text-xs text-[var(--vm-text-primary)]"
          style={{
            left: Math.max(8, Math.min(contextMenu.x, window.innerWidth - 216)),
            top: Math.max(8, Math.min(contextMenu.y, window.innerHeight - 360)),
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          {[
            { label: 'Cut', shortcut: 'Ctrl+X', action: onCut, disabled: selectedIds.length === 0 },
            { label: 'Copy', shortcut: 'Ctrl+C', action: onCopy, disabled: selectedIds.length === 0 },
            { label: 'Paste', shortcut: 'Ctrl+V', action: onPaste, disabled: false },
            { label: 'Duplicate', shortcut: 'Ctrl+D', action: onDuplicate, disabled: selectedIds.length === 0 },
            {
              label: 'Select All',
              shortcut: 'Ctrl+A',
              action: () => {
                const allTopIds: string[] = [];
                for (const l of doc.layers) {
                  if (!l.visible || l.locked) continue;
                  for (const oid of l.objectIds) {
                    const o = doc.objects[oid];
                    if (o && o.visible && !o.locked && !o.parentId) allTopIds.push(oid);
                  }
                }
                setSelectedIds(allTopIds);
              },
              disabled: Object.keys(doc.objects).length === 0,
            },
            { label: 'Group', shortcut: 'Ctrl+G', action: onGroup, disabled: selectedIds.length < 2 },
            {
              label: 'Ungroup',
              shortcut: 'Ctrl+Shift+G',
              action: onUngroup,
              disabled: !selectedObjects.some((o) => o.type === 'group' && Boolean(o.childrenIds?.length)),
            },
            { label: 'Bring to Front', action: () => onArrange('front'), disabled: selectedIds.length === 0 },
            { label: 'Send to Back', action: () => onArrange('back'), disabled: selectedIds.length === 0 },
            { label: 'Expand to Paths', action: onExpandToPaths, disabled: selectedIds.length === 0 },
            { label: 'Delete', shortcut: 'Del', action: onDeleteSelected, disabled: selectedIds.length === 0, danger: true },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={item.disabled}
              onClick={(e) => {
                e.stopPropagation();
                if (item.disabled) return;
                item.action();
                setContextMenu(null);
              }}
              className={`w-full text-left px-3 py-1.5 flex items-center justify-between hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35 disabled:pointer-events-none ${
                item.danger ? 'text-rose-400' : ''
              }`}
            >
              <span>{item.label}</span>
              {item.shortcut && (
                <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">{item.shortcut}</span>
              )}
            </button>
          ))}
        </div>
      )}
      {/* Interactive Guide Line Numeric Position & Actions Popover */}
      {guideEditor && (
        <div
          className="fixed z-50 w-64 p-3 rounded-lg bg-[var(--vm-bg-panel)] border border-cyan-500/40 shadow-2xl text-xs text-[var(--vm-text-primary)] space-y-2.5"
          style={{
            left: Math.min(guideEditor.x + 8, window.innerWidth - 270),
            top: Math.min(guideEditor.y + 8, window.innerHeight - 210),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-cyan-300">
              {guideEditor.orientation === 'horizontal' ? 'Horizontal Guide' : 'Vertical Guide'}
            </span>
            <button
              type="button"
              onClick={() => setGuideEditor(null)}
              className="text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] px-1"
            >
              ✕
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = Number(guideEditor.valueStr);
              if (!Number.isFinite(val)) return;
              const origin = guideEditor.orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x;
              const pxOffset =
                doc.units === 'px'
                  ? val
                  : doc.units === 'pt'
                    ? val / 0.75
                    : doc.units === 'in'
                      ? val * 96
                      : (val / 25.4) * 96;
              const nextPos = Number((origin + pxOffset).toFixed(2));
              onCommitDoc((draft) => {
                const target = draft.guides.find((item) => item.id === guideEditor.guideId);
                if (target) target.position = nextPos;
              }, 'Edit Guide Position');
              onSetStatus(`Guide set to ${val} ${doc.units}`);
              setGuideEditor(null);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="number"
              step="any"
              autoFocus
              value={guideEditor.valueStr}
              onChange={(e) => setGuideEditor({ ...guideEditor, valueStr: e.target.value })}
              className="flex-1 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular text-xs focus:outline-none focus:border-cyan-400"
            />
            <span className="text-[11px] font-mono-tabular text-[var(--vm-text-muted)] uppercase">
              {doc.units}
            </span>
            <button
              type="submit"
              className="px-2.5 py-1 rounded bg-cyan-600 text-white hover:bg-cyan-500 font-medium"
            >
              Set
            </button>
          </form>
          <div className="grid grid-cols-3 gap-1 pt-1 border-t border-[var(--vm-border)]">
            <button
              type="button"
              onClick={() => {
                const centerPos =
                  guideEditor.orientation === 'horizontal'
                    ? activeArtboard.y + activeArtboard.height / 2
                    : activeArtboard.x + activeArtboard.width / 2;
                onCommitDoc((draft) => {
                  const target = draft.guides.find((item) => item.id === guideEditor.guideId);
                  if (target) target.position = centerPos;
                }, 'Center Guide');
                setGuideEditor(null);
              }}
              className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 text-[11px]"
            >
              Center
            </button>
            <button
              type="button"
              onClick={() => {
                onCommitDoc((draft) => {
                  const target = draft.guides.find((item) => item.id === guideEditor.guideId);
                  if (target) {
                    draft.guides.push({
                      id: nextId('gd'),
                      orientation: target.orientation,
                      position: target.position + unitToPx(doc.units === 'in' ? 0.5 : doc.units === 'mm' ? 10 : 20, doc.units),
                    });
                  }
                }, 'Duplicate Guide');
                setGuideEditor(null);
              }}
              className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 text-[11px]"
            >
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => {
                onCommitDoc((draft) => {
                  draft.guides = draft.guides.filter((item) => item.id !== guideEditor.guideId);
                }, 'Delete Guide');
                onSetStatus('Guide deleted');
                setGuideEditor(null);
              }}
              className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[11px]"
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
