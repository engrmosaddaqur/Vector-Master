import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeDocumentInkSeparations,
  cmykToHex,
  evaluateWcagContrast,
  generateColorHarmony,
  getPrintInkCoverage,
  hexToCmyk,
  hexToCmykWithProfile,
  hexToHsl,
  hexToRgb,
  hslToHex,
  ICC_PROFILES,
  mixHexColors,
  normalizeHex,
  parseCssColorToHex,
  rgbToHex,
} from '../src/engine/colorEngine';
import {
  applyEraserStrokeToDoc,
  eraseBrushStrokeFromObject,
} from '../src/engine/eraserEngine';
import {
  applyPathDistortEffectToObject,
  applyPuckerBloatToPath,
  applyRoughenToPath,
  applyTwistToPath,
  applyZigZagToPath,
} from '../src/engine/pathEffectsEngine';
import {
  computeAlignedPositions,
  computeDistributedPositions,
  createDefaultFill,
  createDefaultStroke,
  createNewDocument,
  createVectorObject,
  getSelectionBounds,
  pxToUnit,
  unitToPx,
} from '../src/engine/documentFactory';
import { hasActiveObjectEffects, offsetToPolar, polarToOffset } from '../src/engine/effectsEngine';
import { ALL_TOOLS, TOOL_GROUPS } from '../src/tools/toolDefinitions';
import {
  buildFontFeatureStyleStrings,
  convertTextObjectToGlyphOutlines,
  getRegisteredCustomFonts,
  inspectOpenTypeFontMetadata,
  registerCustomFontBuffer,
  wrapTextLines,
} from '../src/engine/fontOutlineEngine';
import { traceBitmapToVectorPaths } from '../src/engine/imageTraceEngine';
import {
  WIDTH_PROFILE_PRESETS,
  addAnchorAtSegment,
  addMidpointAnchorsToPath,
  alignAnchorPointsOnPath,
  applyCornerRadiusToPath,
  applyCustomHandleToAnchor,
  applySmoothToAnchor,
  averageAnchorPointsOnPath,
  buildVariableWidthOutlinePathData,
  computeAnchorCornerInfo,
  deleteAnchorAt,
  deleteSelectedAnchorsOnPath,
  distributeAnchorPointsOnPath,
  findClosestSegmentOnPath,
  generateBlendObjects,
  joinOpenObjects,
  nudgeAnchorPointsOnPath,
  offsetPathData,
  outlineObjectStroke,
  pathDataToSvgD,
  retractAnchorHandlesOnPath,
  reversePathDirection,
  setAnchorPointTypeOnPath,
  setFirstVertexOnPath,
  shapeToPathData,
  simplifyPathData,
  splitObjectBoundsIntoGrid,
  splitPathAtSegment,
  splitPathAtVertex,
  svgDToPathData,
  toggleAnchorPointType,
  togglePathClosed,
  updateAnchorVertexOnPath,
} from '../src/engine/pathEngine';
import { resolveShortcutMatch } from '../src/engine/shortcutRegistry';
import {
  buildPerspectiveGridGeometry,
  buildPerspectiveQuadFromDrag,
  DEFAULT_PERSPECTIVE_SETTINGS,
  PERSPECTIVE_PRESETS,
  snapPointToPerspectivePlane,
} from '../src/engine/perspectiveEngine';
import {
  buildPrintableHtmlDocument,
  buildPrintableSheetSvg,
  computePrintSheetLayouts,
  createDefaultPrintSettings,
  parseArtboardRange,
  pxToMm,
  resolvePaperSizeMm,
} from '../src/engine/printEngine';
import {
  buildQrPayload,
  generateQrPreviewSvgData,
  generateVectorQrObjects,
} from '../src/engine/qrEngine';
import {
  buildVectorGridPreviewPrimitives,
  generateVectorGridObjects,
} from '../src/engine/vectorGridEngine';
import { runPathfinderOperation } from '../src/engine/booleanOps';
import {
  computeAnchorAlignmentGuides,
  computeDynamicSmartGuides,
  computeResizeSmartGuides,
  computeRotationSmartSnap,
  snapDraggedGuidePosition,
} from '../src/engine/smartGuides';
import {
  buildSnapGeometryIndex,
  computePolarSnap,
  projectPointToSegment,
  resolvePrecisionSnap,
  segmentIntersection,
  snapPointToGrid,
} from '../src/engine/snapEngine';
import { buildSpatialIndexFromBounds } from '../src/engine/spatialIndex';
import { ViewSettings } from '../src/engine/types';
import {
  buildBatchExportPlan,
  buildNativePdfBytes,
  buildPressVectorPdfBytes,
  canExportNativePdfVectors,
  renderDocumentThumbnailSvg,
  runPrintPreflight,
  serializeArtboardToEps,
  serializeArtboardToSvg,
  serializeDocumentToDxf,
} from '../src/export/exportEngine';
import {
  applyWarpEnvelopeToPath,
  computeCatmullRomHandles,
  computeReflectedTransform,
  createGraphChartObjects,
  createMeshGridNodes,
  createSymbolStampObject,
  findMagicWandMatches,
  findObjectsInsideLasso,
  layoutMultiColumnAreaText,
  mutateDocCopyOnWrite,
  sliceObjectAlongWorldLine,
  subdivideMeshGrid,
} from '../src/engine/advancedToolsEngine';
import {
  applyEnvelopeDistortToPath,
  applyLiquifyBrushToPath,
  compute3DInflateLayers,
  compute3DRevolveFacets,
  computeRepeatInstanceTransforms,
  createLiveDimensionObject,
  createRichDataGraphObjects,
  detectGroupPathCrossings,
  expandRepeatGroupToObjects,
  generateBlendObjectsAlongSpine,
  generateDeveloperHandoffCode,
  parseDelimitedGraphData,
  runVectorMasterScript,
} from '../src/engine/universalStudioEngine';
import {
  extractEmbeddedVmpFromAiBuffer,
  importDxfToObjects,
  importEpsToObjects,
  importSvgPackage,
  sanitizeSvgMarkup,
  validateVmpProject,
} from '../src/import/fileImporter';
import {
  CORNER_RADIUS_PRESETS,
  DOCUMENT_PRESETS,
  EXPORT_PRESETS,
  GRADIENT_PRESETS,
  OBJECT_STYLE_PRESETS,
  SHAPE_LIBRARY,
  SMOOTH_TENSION_PRESETS,
  STROKE_PRESETS,
} from '../src/presets/presetsData';
import { DESIGN_TEMPLATES, getTemplateThumbnailUrl } from '../src/presets/templatesData';
import {
  BUILTIN_GRAPHIC_STYLES,
  evaluateObjectAppearanceStack,
  expandAppearanceToVectorObjects,
  extractGraphicStyleFromObject,
} from '../src/engine/appearanceStackEngine';
import { buildBrushRenderPaths, VECTOR_BRUSH_PRESETS } from '../src/engine/brushEngine';
import {
  BUILTIN_PATTERNS,
  createPatternFromObjects,
  expandPatternPrimitivesForTileMode,
  renderPatternDefToSvg,
  resolvePatternTileSize,
} from '../src/engine/patternEngine';
import {
  buildLivePaintRegionsFromObjects,
  expandLivePaintGroupToObjects,
  paintLivePaintRegionAtPoint,
} from '../src/engine/livePaintEngine';
import {
  applyColorMapToDoc,
  buildHueRotatedColorMap,
  extractColorsFromTargets,
  propagateGlobalSwatchToDoc,
} from '../src/engine/recolorEngine';
import {
  computeThreadedTextLayout,
  formatTextWithListStyle,
  layoutTextWithWrapObstructions,
} from '../src/engine/editorialTextEngine';
import { deformPathWithPuppetPins } from '../src/engine/puppetWarpEngine';
import { BUILTIN_ACTIONS, executeActionMacroOnDoc } from '../src/engine/actionsEngine';

let passed = 0;
const queue: Array<{ name: string; fn: () => void | Promise<void> }> = [];

function test(name: string, fn: () => void | Promise<void>) {
  queue.push({ name, fn });
}

// Lightweight XML DOMParser shim so SVG DOM import tests run cleanly in Node
function installNodeSvgDomShim() {
  if (typeof globalThis.DOMParser !== 'undefined') return;
  class MiniEl {
    tagName: string;
    attrs: Record<string, string>;
    children: MiniEl[] = [];
    textContent = '';
    constructor(tagName: string, attrs: Record<string, string> = {}) {
      this.tagName = tagName;
      this.attrs = attrs;
    }
    getAttribute(k: string): string | null {
      return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
    }
    querySelector(sel: string): MiniEl | null {
      return this.querySelectorAll(sel)[0] ?? null;
    }
    querySelectorAll(sel: string): MiniEl[] {
      const tags = sel.split(',').map((s) => s.trim().toLowerCase());
      const out: MiniEl[] = [];
      const walk = (n: MiniEl) => {
        if (tags.includes(n.tagName.toLowerCase())) out.push(n);
        n.children.forEach(walk);
      };
      walk(this);
      return out;
    }
  }
  (globalThis as unknown as { DOMParser: unknown }).DOMParser = class {
    parseFromString(xml: string) {
      const root = new MiniEl('document');
      const stack: MiniEl[] = [root];
      const tokenRe = /<(\/?)([a-zA-Z0-9:_-]+)([^>]*?)(\/?)>|([^<]+)/g;
      let m: RegExpExecArray | null;
      while ((m = tokenRe.exec(xml)) !== null) {
        if (m[5]) {
          const top = stack[stack.length - 1];
          if (top) top.textContent += m[5];
          continue;
        }
        const closing = m[1] === '/';
        const tag = m[2];
        const attrRaw = m[3] || '';
        const selfClose = m[4] === '/';
        if (closing) {
          if (stack.length > 1) stack.pop();
        } else {
          const attrs: Record<string, string> = {};
          const attrRe = /([a-zA-Z0-9:_-]+)\s*=\s*"([^"]*)"/g;
          let am: RegExpExecArray | null;
          while ((am = attrRe.exec(attrRaw)) !== null) {
            attrs[am[1]] = am[2];
          }
          const el = new MiniEl(tag, attrs);
          stack[stack.length - 1].children.push(el);
          if (!selfClose) stack.push(el);
        }
      }
      return {
        querySelector: (sel: string) => root.querySelector(sel),
      };
    }
  };
}

test('Document creation and .vmp schema validation', () => {
  const doc = createNewDocument({ name: 'Test Project', width: 800, height: 600, starterContent: true });
  assert.equal(doc.version, '1.0');
  assert.equal(doc.artboards.length, 1);
  assert.equal(doc.artboards[0].width, 800);
  assert.ok(Object.keys(doc.objects).length >= 5);

  const raw = JSON.stringify(doc);
  const reloaded = validateVmpProject(raw);
  assert.equal(reloaded.name, 'Test Project');
  assert.equal(reloaded.artboards[0].height, 600);
});

test('Color engine conversions (HEX <-> RGB <-> HSL <-> CMYK)', () => {
  assert.equal(normalizeHex('#0ea5e9'), '#0EA5E9');
  assert.equal(normalizeHex('#abc'), '#AABBCC');
  assert.equal(parseCssColorToHex('rgb(56, 189, 248)'), '#38BDF8');
  assert.equal(parseCssColorToHex('not-a-color'), '#38BDF8');
  const rgb = hexToRgb('#38BDF8');
  assert.equal(rgbToHex(rgb), '#38BDF8');
  const hsl = hexToHsl('#FF0000');
  assert.equal(hsl.h, 0);
  assert.equal(hslToHex(hsl), '#FF0000');
  const cmyk = hexToCmyk('#000000');
  assert.equal(cmyk.k, 100);
  assert.equal(cmykToHex(cmyk), '#000000');
});

test('SVG Path parsing, serialization, and anchor editing', () => {
  const pd = svgDToPathData('M 10 20 L 110 20 L 110 120 Z');
  assert.equal(pd.points.length, 3);
  assert.equal(pd.closed, true);

  const subdivided = addAnchorAtSegment(pd, 0, 0.5);
  assert.equal(subdivided.points.length, 4);
  assert.equal(subdivided.points[1].x, 60);

  const toggled = toggleAnchorPointType(subdivided.points[1]);
  assert.equal(toggled.pointType, 'smooth');
  assert.ok(toggled.inHandle && toggled.outHandle);

  const deleted = deleteAnchorAt(subdivided, 1);
  assert.equal(deleted.points.length, 3);

  const split = splitPathAtSegment({ closed: false, points: pd.points }, 0);
  assert.equal(split.length, 2);

  const dStr = pathDataToSvgD(pd);
  assert.ok(dStr.startsWith('M 10 20'));
});

test('Shape-to-path expansion and selection bounds', () => {
  const rect = createVectorObject('rect', 'lyr_1', { x: 50, y: 60, width: 200, height: 100 });
  const ellipse = createVectorObject('ellipse', 'lyr_1', { x: 300, y: 100, width: 100, height: 100 });
  const rectPath = shapeToPathData(rect);
  assert.equal(rectPath.points.length, 4);
  const ellipsePath = shapeToPathData(ellipse);
  assert.equal(ellipsePath.points.length, 4);

  const bounds = getSelectionBounds([rect, ellipse]);
  assert.deepEqual(bounds, { x: 50, y: 60, width: 350, height: 140 });
});

test('Alignment and Distribution geometry', () => {
  const a = createVectorObject('rect', 'l1', { x: 10, y: 20, width: 40, height: 40 });
  const b = createVectorObject('rect', 'l1', { x: 200, y: 60, width: 60, height: 40 });
  const c = createVectorObject('rect', 'l1', { x: 400, y: 10, width: 50, height: 40 });

  const aligned = computeAlignedPositions([a, b, c], 'center', { x: 0, y: 0, width: 500, height: 500 });
  assert.equal(aligned[a.id].x, 230);
  assert.equal(aligned[b.id].x, 220);

  const dist = computeDistributedPositions([a, b, c], 'horizontal');
  assert.ok(dist[b.id].x > dist[a.id].x && dist[c.id].x > dist[b.id].x);
});

test('Pathfinder Boolean Operations + Curve Fitting & Hollow Compound Holes', () => {
  const r1 = createVectorObject('rect', 'l1', { x: 100, y: 100, width: 120, height: 120 });
  const r2 = createVectorObject('rect', 'l1', { x: 160, y: 140, width: 120, height: 120 });

  const united = runPathfinderOperation([r1, r2], 'unite');
  assert.equal(united.length, 1);
  assert.ok(united[0].width > 160);

  const subtracted = runPathfinderOperation([r1, r2], 'minus-front');
  assert.equal(subtracted.length, 1);

  const intersected = runPathfinderOperation([r1, r2], 'intersect');
  assert.equal(intersected.length, 1);
  assert.ok(intersected[0].width < 80);

  const divided = runPathfinderOperation([r1, r2], 'divide');
  assert.equal(divided.length, 3);

  // Inner circle subtracted from outer rect must produce a hollow compound path with Bezier handles
  const outer = createVectorObject('rect', 'l1', { x: 50, y: 50, width: 200, height: 200 });
  const innerCircle = createVectorObject('ellipse', 'l1', { x: 110, y: 110, width: 80, height: 80 });
  const donut = runPathfinderOperation([outer, innerCircle], 'minus-front');
  assert.equal(donut.length, 1);
  assert.equal(donut[0].isCompoundPath, true);
  assert.equal(donut[0].compoundPaths?.length, 2);
  const holeHasCurves = donut[0].compoundPaths![1].points.some((p) => Boolean(p.inHandle || p.outHandle));
  assert.equal(holeHasCurves, true);
});

test('Real OpenType Glyph Outlining (English & Bangla)', async () => {
  const engText = createVectorObject('text', 'l1', {
    x: 40,
    y: 40,
    width: 300,
    height: 60,
    text: 'VECTOR',
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 48,
    fontWeight: 700,
  });
  const engOutlines = await convertTextObjectToGlyphOutlines(engText);
  assert.ok(engOutlines.compoundPaths.length >= 6, 'Should produce contours for all letters including holes');
  assert.ok(engOutlines.width > 50 && engOutlines.height > 20);

  const bnText = createVectorObject('text', 'l1', {
    x: 40,
    y: 120,
    width: 300,
    height: 60,
    text: 'বাংলা',
    fontFamily: 'Noto Sans Bengali',
    fontSize: 48,
    fontWeight: 400,
  });
  const bnOutlines = await convertTextObjectToGlyphOutlines(bnText);
  assert.ok(bnOutlines.compoundPaths.length >= 2, 'Should produce real Bangla glyph contours');
  assert.ok(bnOutlines.compoundPaths.some((sp) => sp.points.some((p) => Boolean(p.outHandle || p.inHandle))));
});

test('SVG <g> Group Preservation, <defs> Gradients & Inline CSS Parsing', () => {
  installNodeSvgDomShim();
  const svg = `<svg viewBox="0 0 400 300">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="100" y2="100">
        <stop offset="0%" stop-color="#38BDF8" />
        <stop offset="100%" stop-color="#6366F1" />
      </linearGradient>
    </defs>
    <g id="BadgeGroup" transform="translate(20, 30)">
      <rect id="Bg" x="0" y="0" width="120" height="80" style="fill: url(#sky); stroke: #0F172A; stroke-width: 2" />
      <circle cx="60" cy="40" r="20" fill="#FFFFFF" />
    </g>
  </svg>`;

  const pkg = importSvgPackage(svg, 'lyr_1');
  assert.ok(Object.keys(pkg.gradients).length === 1);
  const grp = pkg.objects.find((o) => o.type === 'group');
  assert.ok(grp, 'Expected real group object from <g>');
  assert.equal(grp!.childrenIds?.length, 2);
  assert.equal(grp!.x, 20);
  assert.equal(grp!.y, 30);
  const rect = pkg.objects.find((o) => o.type === 'rect');
  assert.equal(rect?.parentId, grp!.id);
  // Child coordinates are relative to parent group origin
  assert.equal(rect?.x, 0);
  assert.equal(rect?.y, 0);
  assert.equal((grp?.x ?? 0) + (rect?.x ?? 0), 20);
  assert.equal((grp?.y ?? 0) + (rect?.y ?? 0), 30);
  assert.equal(rect?.fill.type, 'gradient');
  assert.equal(rect?.stroke.width, 2);
});

test('Native Vector PDF Export & Compound SVG Serialization', () => {
  const doc = createNewDocument({ name: 'Vector PDF', width: 600, height: 400, starterContent: false });
  const rect = createVectorObject('rect', doc.layers[0].id, {
    x: 40,
    y: 40,
    width: 180,
    height: 120,
    fill: createDefaultFill({ color: '#0EA5E9' }),
    stroke: createDefaultStroke({ color: '#0F172A', width: 2 }),
  });
  doc.objects[rect.id] = rect;
  doc.layers[0].objectIds.push(rect.id);

  assert.equal(canExportNativePdfVectors(doc, [], false), true);
  const pdfBytes = buildNativePdfBytes(doc, [], false);
  const pdfHeader = Buffer.from(pdfBytes.slice(0, 8)).toString('ascii');
  assert.ok(pdfHeader.startsWith('%PDF-'), 'Native PDF output should start with %PDF-');
  assert.ok(pdfBytes.length > 500);
});

test('Ready-made Templates build valid editable documents', () => {
  for (const tpl of DESIGN_TEMPLATES) {
    const doc = tpl.build();
    assert.ok(doc.artboards.length >= 1, `Template ${tpl.id} has artboard`);
    assert.ok(Object.keys(doc.objects).length >= 3, `Template ${tpl.id} has objects`);
  }
});

test('SVG Sanitizer, SVG Filters/ClipPath Export, Grouped DXF Round-Trip, and Native Icons', () => {
  const dirty =
    '<svg><script>alert(1)</script><iframe src="https://bad.test"></iframe><a xlink:href="vbscript:msgbox(1)"><rect x="10" y="10" width="50" height="50" onclick="evil()"/></a></svg>';
  const clean = sanitizeSvgMarkup(dirty);
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('<iframe'), false);
  assert.equal(clean.includes('vbscript:'), false);
  assert.equal(clean.includes('onclick'), false);

  const doc = createNewDocument({ name: 'Export Test', width: 500, height: 400, starterContent: false });
  const layerId = doc.layers[0].id;
  const childShape = createVectorObject('rect', layerId, {
    x: 10,
    y: 15,
    width: 80,
    height: 60,
    effects: { dropShadow: { enabled: true, dx: 2, dy: 4, blur: 6, color: '#000000', opacity: 0.4 } },
  });
  const maskShape = createVectorObject('ellipse', layerId, {
    x: 0,
    y: 0,
    width: 100,
    height: 100,
  });
  const clipGrp = createVectorObject('group', layerId, {
    x: 120,
    y: 80,
    width: 100,
    height: 100,
    isClippingMask: true,
    childrenIds: [childShape.id, maskShape.id],
  });
  childShape.parentId = clipGrp.id;
  maskShape.parentId = clipGrp.id;
  doc.objects[childShape.id] = childShape;
  doc.objects[maskShape.id] = maskShape;
  doc.objects[clipGrp.id] = clipGrp;
  doc.layers[0].objectIds.push(clipGrp.id);

  const svgOut = serializeArtboardToSvg(doc, doc.artboards[0]);
  assert.ok(svgOut.includes('<svg') && svgOut.includes('viewBox="0 0 500 400"'));
  assert.ok(svgOut.includes(`id="fx_${childShape.id}"`), 'SVG export must include <filter> definitions');
  assert.ok(svgOut.includes(`id="clip_${clipGrp.id}"`), 'SVG export must include <clipPath> definitions');

  const dxfOut = serializeDocumentToDxf(doc);
  assert.ok(dxfOut.includes('ENTITIES'));
  // Child rect at local (10,15) inside group at (120,80) must serialize at world x=130, y=-95
  assert.ok(dxfOut.includes('130.00'), 'DXF export must flatten grouped child world X offset');

  const sampleDxf = '0\nLINE\n10\n0\n20\n0\n11\n100\n21\n50\n0\nENDSEC';
  const imported = importDxfToObjects(sampleDxf, 'l1');
  assert.equal(imported.length, 1);
  assert.equal(imported[0].width, 100);

  const icoPath = path.resolve(process.cwd(), 'desktop/icon.ico');
  assert.ok(fs.existsSync(icoPath), 'Windows desktop/icon.ico must exist');
  assert.ok(fs.statSync(icoPath).size > 1000, 'desktop/icon.ico must contain valid multi-res data');
});

test('Segment hit lookup, unit conversions, multi-artboards, and SVG thumbnails', () => {
  const pathSq = svgDToPathData('M 0 0 L 100 0 L 100 100 L 0 100 Z');
  const nearRightEdge = findClosestSegmentOnPath(pathSq, { x: 102, y: 50 });
  assert.equal(nearRightEdge.segmentIndex, 1);
  assert.ok(Math.abs(nearRightEdge.t - 0.5) < 0.08);
  assert.ok(nearRightEdge.distance <= 3);

  assert.equal(pxToUnit(96, 'in'), 1);
  assert.equal(unitToPx(1, 'in'), 96);
  assert.equal(pxToUnit(100, 'pt'), 75);
  assert.equal(unitToPx(75, 'pt'), 100);
  assert.ok(Math.abs(pxToUnit(96, 'mm') - 25.4) < 0.05);

  const multi = createNewDocument({ name: 'Multi Deck', width: 600, height: 400, artboardCount: 3 });
  assert.equal(multi.artboards.length, 3);
  assert.ok(multi.artboards[1].x > multi.artboards[0].x);
  assert.ok(multi.artboards[2].x > multi.artboards[1].x);

  const thumbSvg = renderDocumentThumbnailSvg(multi);
  assert.ok(thumbSvg.includes('<svg') && thumbSvg.includes('viewBox="0 0 600 400"'));
  assert.ok(thumbSvg.includes(`thumb_${multi.id}_`), 'Thumbnail must namespace gradient/clip defs IDs');
});

test('Magnetic Grid, Guide, OSNAP (End/Mid/Intersection/Perpendicular/Vertex), and Polar (30°/45°/60°/75°/90°)', () => {
  const doc = createNewDocument({ name: 'Snap Precision', width: 800, height: 600, starterContent: false });
  doc.gridSize = 20;
  const layerId = doc.layers[0].id;
  const artboard = doc.artboards[0];

  // Magnetic Grid Intersection relative to artboard origin
  const gridSnap = snapPointToGrid({ x: artboard.x + 27, y: artboard.y + 43 }, artboard, 20);
  assert.deepEqual(gridSnap, { x: artboard.x + 20, y: artboard.y + 40 });

  // Open line (0,0)->(200,0) and crossing diagonal line (100,-50)->(100,50), plus closed rect at (300,100)
  const lineA = createVectorObject('line', layerId, {
    x: 0,
    y: 0,
    width: 200,
    height: 1,
    pathData: {
      closed: false,
      points: [
        { id: 'p1', x: 0, y: 0, pointType: 'corner' },
        { id: 'p2', x: 200, y: 0, pointType: 'corner' },
      ],
    },
  });
  const lineB = createVectorObject('line', layerId, {
    x: 100,
    y: -50,
    width: 1,
    height: 100,
    pathData: {
      closed: false,
      points: [
        { id: 'p3', x: 0, y: 0, pointType: 'corner' },
        { id: 'p4', x: 0, y: 100, pointType: 'corner' },
      ],
    },
  });
  const rectVtx = createVectorObject('rect', layerId, {
    x: 300,
    y: 100,
    width: 80,
    height: 60,
  });

  doc.objects[lineA.id] = lineA;
  doc.objects[lineB.id] = lineB;
  doc.objects[rectVtx.id] = rectVtx;
  doc.layers[0].objectIds.push(lineA.id, lineB.id, rectVtx.id);
  doc.guides.push({ id: 'g_h', orientation: 'horizontal', position: 250 });
  doc.guides.push({ id: 'g_v', orientation: 'vertical', position: 420 });

  const hitInt = segmentIntersection({ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 100, y: -50 }, { x: 100, y: 50 });
  assert.deepEqual(hitInt, { x: 100, y: 0 });

  const perpFoot = projectPointToSegment({ x: 45, y: 30 }, { x: 0, y: 0 }, { x: 200, y: 0 });
  assert.deepEqual(perpFoot, { x: 45, y: 0 });

  const index = buildSnapGeometryIndex(doc, [], true);
  assert.ok(index.endpoints.length >= 4);
  assert.ok(index.intersections.some((p) => Math.abs(p.x - 100) < 0.1 && Math.abs(p.y - 0) < 0.1));
  assert.ok(index.intersections.some((p) => Math.abs(p.x - 420) < 0.1 && Math.abs(p.y - 250) < 0.1));

  const baseView: ViewSettings = {
    zoom: 1,
    panX: 0,
    panY: 0,
    showRulers: true,
    showGuides: true,
    lockGuides: false,
    showSmartGuides: true,
    showGrid: true,
    snapToGrid: true,
    snapToPoint: true,
    snapToObject: true,
    snapToGuides: true,
    snapEndpoints: true,
    snapMidpoints: true,
    snapIntersections: true,
    snapPerpendicular: true,
    snapVertices: true,
    polarEnabled: true,
    polarPreset: '30-45-60-75-90',
    showEdges: true,
    presentationMode: false,
  };

  // End Point snap
  const endRes = resolvePrecisionSnap({ cursor: { x: 198, y: 2 }, doc, artboard, view: baseView, index });
  assert.equal(endRes.candidate?.kind, 'endpoint');
  assert.deepEqual(endRes.point, { x: 200, y: 0 });

  // Intersection snap
  const intRes = resolvePrecisionSnap({ cursor: { x: 102, y: 3 }, doc, artboard, view: baseView, index });
  assert.equal(intRes.candidate?.kind, 'intersection');
  assert.deepEqual(intRes.point, { x: 100, y: 0 });

  // Vertex snap (corner of closed rectangle at 380,160)
  const vtxRes = resolvePrecisionSnap({ cursor: { x: 378, y: 158 }, doc, artboard, view: baseView, index });
  assert.equal(vtxRes.candidate?.kind, 'vertex');
  assert.deepEqual(vtxRes.point, { x: 380, y: 160 });

  // Midpoint snap on rectangle top edge (340, 100)
  const midRes = resolvePrecisionSnap({ cursor: { x: 342, y: 101 }, doc, artboard, view: baseView, index });
  assert.equal(midRes.candidate?.kind, 'midpoint');
  assert.deepEqual(midRes.point, { x: 340, y: 100 });

  // Perpendicular snap from origin (55, 60) onto horizontal segment y=0 -> foot at (55, 0)
  const perpRes = resolvePrecisionSnap({
    cursor: { x: 56, y: 2 },
    fromOrigin: { x: 55, y: 60 },
    doc,
    artboard,
    view: baseView,
    index,
  });
  assert.equal(perpRes.candidate?.kind, 'perpendicular');
  assert.deepEqual(perpRes.point, { x: 55, y: 0 });

  // Polar Tracking across 30°, 45°, 60°, 75°, 90°
  for (const deg of [30, 45, 60, 75, 90]) {
    const rad = (-(deg + 1.5) * Math.PI) / 180;
    const rawCursor = { x: 500 + Math.cos(rad) * 100, y: 500 + Math.sin(rad) * 100 };
    const ray = computePolarSnap({ x: 500, y: 500 }, rawCursor, '30-45-60-75-90', 4.5, false);
    assert.ok(ray, `Expected polar lock for ${deg}°`);
    assert.equal(ray!.angleDeg, deg);
  }
});

test('1-Point, 2-Point & 3-Point Perspective Grid Overlay, Plane Snapping & Quad Projection', () => {
  const doc = createNewDocument({ name: 'Persp', width: 1000, height: 800, starterContent: false });
  const artboard = doc.artboards[0];

  for (const mode of ['1-point', '2-point', '3-point'] as const) {
    const settings = { ...DEFAULT_PERSPECTIVE_SETTINGS, mode, activePlane: 'left' as const, snapToPlane: true };
    const geo = buildPerspectiveGridGeometry(artboard, settings);
    assert.equal(geo.mode, mode);
    assert.ok(geo.lines.length > 20, `Expected dense perspective rays for ${mode}`);
    assert.ok(geo.activePlaneIntersections.length > 10, `Expected plane intersections for ${mode}`);

    // Plane grid intersection snap
    const sampleIpt = geo.activePlaneIntersections[0];
    const snapped = snapPointToPerspectivePlane(
      { x: sampleIpt.x + 2, y: sampleIpt.y - 2 },
      null,
      artboard,
      settings,
      geo,
      14
    );
    assert.ok(snapped, `Expected snap hit near active plane intersection in ${mode}`);
    assert.ok(Math.hypot(snapped!.point.x - sampleIpt.x, snapped!.point.y - sampleIpt.y) < 0.01);

    // Projected 4-corner quad lying on locked perspective plane
    const quad = buildPerspectiveQuadFromDrag(
      { x: artboard.x + 220, y: artboard.y + 340 },
      { x: artboard.x + 420, y: artboard.y + 520 },
      artboard,
      settings
    );
    assert.ok(quad && quad.closed && quad.points.length === 4, `Expected 4-point quad in ${mode}`);
  }

  assert.ok(PERSPECTIVE_PRESETS.length >= 5);
});

test('Interactive Corner Radius Fillets & Anchor Smoothing Handles', () => {
  const sq = svgDToPathData('M 0 0 L 100 0 L 100 100 L 0 100 Z');
  const info = computeAnchorCornerInfo(sq, 0);
  assert.equal(info.eligible, true);
  assert.ok(info.maxRadius > 40);

  // Round single corner (index 0) -> 4 vertices become 5 vertices with Bezier fillet handles
  const roundedOne = applyCornerRadiusToPath(sq, [0], 20);
  assert.equal(roundedOne.points.length, 5);
  assert.ok(roundedOne.points[0].outHandle && roundedOne.points[1].inHandle);

  // Round all 4 corners -> 8 points with curved corners
  const roundedAll = applyCornerRadiusToPath(sq, [0, 1, 2, 3], 15);
  assert.equal(roundedAll.points.length, 8);

  // Smooth anchor point & custom Bezier handle dragging
  const smoothed = applySmoothToAnchor(sq, 1, 0.35);
  assert.equal(smoothed.points[1].pointType, 'smooth');
  assert.ok(smoothed.points[1].inHandle && smoothed.points[1].outHandle);

  const custom = applyCustomHandleToAnchor(sq, 2, 24, -12, true);
  assert.equal(custom.points[2].pointType, 'symmetric');
  assert.deepEqual(custom.points[2].outHandle, { dx: 24, dy: -12 });
  assert.deepEqual(custom.points[2].inHandle, { dx: -24, dy: 12 });
});

test('Expanded Preset Shape Library & Studio Design Presets', () => {
  assert.ok(SHAPE_LIBRARY.length >= 45);
  for (const item of SHAPE_LIBRARY) {
    const parsed = svgDToPathData(item.d);
    assert.ok(parsed.points.length >= 2, `Preset shape ${item.name} must parse to valid path points`);
  }
  assert.ok(STROKE_PRESETS.length >= 6);
  assert.ok(OBJECT_STYLE_PRESETS.length >= 5);
  assert.ok(CORNER_RADIUS_PRESETS.length >= 5);
  assert.ok(SMOOTH_TENSION_PRESETS.length >= 4);
  assert.ok(GRADIENT_PRESETS.length >= 10);
  assert.ok(EXPORT_PRESETS.length >= 5);
});

test('SpatialQuadtree O(log N) Hit-Testing & Range Queries', () => {
  const entries = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      entries.push({
        id: `cell_${row}_${col}`,
        bounds: { x: col * 100, y: row * 100, width: 60, height: 60 },
      });
    }
  }
  const tree = buildSpatialIndexFromBounds(entries);
  const ptHits = tree.queryPoint(325, 425, 4);
  assert.equal(ptHits.length, 1);
  assert.equal(ptHits[0].id, 'cell_4_3');

  const rectHits = tree.queryRect({ x: 95, y: 95, width: 170, height: 170 });
  const ids = new Set(rectHits.map((h) => h.id));
  assert.ok(ids.has('cell_1_1') && ids.has('cell_1_2') && ids.has('cell_2_1') && ids.has('cell_2_2'));
  assert.equal(ids.has('cell_7_7'), false);
});

test('Dynamic Smart Guides (Alignment + Equal-Spacing Gap Indicators)', () => {
  const doc = createNewDocument({ name: 'Smart Guides', width: 1000, height: 800, starterContent: false });
  const lyr = doc.layers[0].id;
  const b1 = createVectorObject('rect', lyr, { x: 100, y: 200, width: 80, height: 60 });
  const b2 = createVectorObject('rect', lyr, { x: 220, y: 200, width: 80, height: 60 });
  const moving = createVectorObject('rect', lyr, { x: 342, y: 202, width: 80, height: 60 });
  doc.objects[b1.id] = b1;
  doc.objects[b2.id] = b2;
  doc.objects[moving.id] = moving;
  doc.layers[0].objectIds.push(b1.id, b2.id, moving.id);

  const res = computeDynamicSmartGuides(
    { x: moving.x, y: moving.y, width: moving.width, height: moving.height },
    doc,
    doc.artboards[0],
    [moving.id],
    6
  );

  // Aligns top Y to 200 and snaps horizontal gap to 40px -> x = 340
  assert.equal(res.snappedY, 200);
  assert.equal(res.snappedX, 340);
  assert.ok(res.guides.some((g) => g.axis === 'y' && g.position === 200));
  assert.ok(res.spacing.some((s) => s.axis === 'x' && s.gap === 40));
});

test('Raster-to-Vector Image Trace (BW Logo, Line Art, Multi-Color)', () => {
  const w = 32;
  const h = 32;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const inLeftRed = x >= 3 && x <= 12 && y >= 5 && y <= 24;
      const inRightBlue = x >= 18 && x <= 28 && y >= 6 && y <= 25;
      if (inLeftRed) {
        rgba[idx] = 220;
        rgba[idx + 1] = 38;
        rgba[idx + 2] = 38;
        rgba[idx + 3] = 255;
      } else if (inRightBlue) {
        rgba[idx] = 14;
        rgba[idx + 1] = 116;
        rgba[idx + 2] = 230;
        rgba[idx + 3] = 255;
      } else {
        rgba[idx] = 255;
        rgba[idx + 1] = 255;
        rgba[idx + 2] = 255;
        rgba[idx + 3] = 255;
      }
    }
  }

  const bwRes = traceBitmapToVectorPaths({ width: w, height: h, data: rgba }, 10, 20, 160, 160, 'lyr_1', {
    mode: 'bw-logo',
  });
  assert.equal(bwRes.length, 1);
  assert.equal(bwRes[0].isCompoundPath, true);
  assert.ok((bwRes[0].compoundPaths?.length ?? 0) >= 2);

  const lineRes = traceBitmapToVectorPaths({ width: w, height: h, data: rgba }, 0, 0, 160, 160, 'lyr_1', {
    mode: 'line-art',
  });
  assert.equal(lineRes.length, 1);
  assert.equal(lineRes[0].fill.type, 'none');
  assert.equal(lineRes[0].stroke.type, 'solid');

  const colorRes = traceBitmapToVectorPaths({ width: w, height: h, data: rgba }, 0, 0, 160, 160, 'lyr_1', {
    mode: 'color-6',
    colorCount: 2,
  });
  assert.ok(colorRes.length >= 2, 'Expected distinct color vector paths for red and blue regions');
});

test('Variable Width Stroke Profiles & Ribbon Outline Expansion', () => {
  const taper = WIDTH_PROFILE_PRESETS.find((p) => p.id === 'taper-both');
  assert.ok(taper && taper.profile.length >= 3);
  const pd = svgDToPathData('M 0 50 C 40 0, 120 100, 180 50');
  const outline = buildVariableWidthOutlinePathData(pd, 16, taper!.profile);
  assert.ok(outline && outline.closed && outline.points.length >= 20);
});

test('HarfBuzz WASM OpenType Bangla Conjunct Shaping', async () => {
  const rawString = 'বাংলা যুক্তবর্ণ';
  const bnConjunct = createVectorObject('text', 'l1', {
    x: 20,
    y: 40,
    width: 400,
    height: 80,
    text: rawString,
    fontFamily: 'Noto Sans Bengali',
    fontSize: 48,
    fontWeight: 400,
  });
  const outlined = await convertTextObjectToGlyphOutlines(bnConjunct);
  assert.equal(outlined.shaper, 'harfbuzz', 'HarfBuzz WASM should shape Noto Sans Bengali');
  assert.ok(
    outlined.shapedGlyphCount < Array.from(rawString).length,
    'OpenType GSUB conjunct/ligature shaping should combine virama sequences into fewer glyphs'
  );
  assert.ok(outlined.compoundPaths.length >= 5);
});

test('Mesh Gradient Fills, Print Preflight & Crop/Bleed/Registration Export (SVG & PDF)', () => {
  const doc = createNewDocument({ name: 'Press Job', width: 600, height: 400, starterContent: false });
  doc.bleed = 12;
  const layerId = doc.layers[0].id;

  const meshBox = createVectorObject('rect', layerId, {
    x: 40,
    y: 40,
    width: 240,
    height: 180,
    fill: {
      type: 'mesh',
      color: '#38BDF8',
      mesh: {
        rows: 2,
        cols: 2,
        nodes: [
          { id: 'mn_00', row: 0, col: 0, xRatio: 0, yRatio: 0, color: '#38BDF8' },
          { id: 'mn_01', row: 0, col: 1, xRatio: 1, yRatio: 0, color: '#818CF8' },
          { id: 'mn_10', row: 1, col: 0, xRatio: 0, yRatio: 1, color: '#EC4899' },
          { id: 'mn_11', row: 1, col: 1, xRatio: 1, yRatio: 1, color: '#F59E0B' },
        ],
      },
    },
    stroke: {
      ...createDefaultStroke({ color: '#0F172A', width: 0.25 }),
    },
  });
  const liveTxt = createVectorObject('text', layerId, {
    x: 60,
    y: 260,
    width: 200,
    height: 40,
    text: 'Proof Text',
  });
  doc.objects[meshBox.id] = meshBox;
  doc.objects[liveTxt.id] = liveTxt;
  doc.layers[0].objectIds.push(meshBox.id, liveTxt.id);

  const preflight = runPrintPreflight(doc, [], false);
  assert.ok(preflight.some((i) => i.id === 'pf_live_text'));
  assert.ok(preflight.some((i) => i.id === 'pf_hairline'));
  assert.ok(preflight.some((i) => i.id === 'pf_color_mode'));

  const printMarks = { cropMarks: true, bleedBox: true, registrationMarks: true, colorBars: true };
  const svgPrint = serializeArtboardToSvg(doc, doc.artboards[0], [], false, undefined, printMarks);
  assert.ok(svgPrint.includes(`id="mesh_pat_${meshBox.id}"`));
  assert.ok(svgPrint.includes('id="__print_marks__"'));

  // Mesh gradients trigger high-res SVG->PDF raster path while flat vector docs export native PDF + print marks
  assert.equal(canExportNativePdfVectors(doc, [], false), false);
  const flatDoc = createNewDocument({ name: 'Flat Press', width: 600, height: 400, starterContent: false });
  const flatRect = createVectorObject('rect', flatDoc.layers[0].id, { x: 40, y: 40, width: 120, height: 90 });
  flatDoc.objects[flatRect.id] = flatRect;
  flatDoc.layers[0].objectIds.push(flatRect.id);
  assert.equal(canExportNativePdfVectors(flatDoc, [], false), true);
  const pdfPlain = buildNativePdfBytes(flatDoc, [], false);
  const pdfWithMarks = buildNativePdfBytes(flatDoc, [], false, printMarks);
  assert.ok(pdfWithMarks.length > pdfPlain.length, 'PDF with print marks should include crop/bleed/color bar streams');
});

test('Interactive Guide Lines, Resize Smart Guides & Ruler Units (px/mm/in) + CI APK/EXE Workflow', () => {
  const doc = createNewDocument({ name: 'Align Test', width: 1000, height: 800, units: 'mm', starterContent: false });
  const ab = doc.artboards[0];
  const layerId = doc.layers[0].id;
  doc.guides.push({ id: 'g_v1', orientation: 'vertical', position: 320 });
  doc.guides.push({ id: 'g_h1', orientation: 'horizontal', position: 260 });

  const sibling = createVectorObject('rect', layerId, {
    x: 100,
    y: 120,
    width: 140,
    height: 100,
  });
  doc.objects[sibling.id] = sibling;
  doc.layers[0].objectIds.push(sibling.id);

  // Moving box center aligns onto vertical guide line at x=320
  const moveToGuide = computeDynamicSmartGuides(
    { x: 277, y: 300, width: 80, height: 60 },
    doc,
    ab,
    [],
    6,
    null,
    true
  );
  assert.equal(moveToGuide.snappedX, 280); // 280 + 40 = 320 center match
  assert.ok(moveToGuide.guides.some((g) => g.isGuide && g.position === 320));

  // Resize right edge snaps onto sibling right edge (x = 240)
  const resizeRes = computeResizeSmartGuides(
    { x: 140, y: 120, width: 97, height: 96 },
    { left: false, right: true, top: false, bottom: true },
    doc,
    ab,
    [],
    6,
    null,
    true
  );
  assert.equal(resizeRes.snapped, true);
  assert.equal(resizeRes.snappedBox.width, 100); // 140 + 100 = 240
  assert.equal(resizeRes.snappedBox.height, 100); // 120 + 100 = 220

  // Ruler tick snapping in px, mm, in
  const snapInch = snapDraggedGuidePosition({
    rawWorldPos: ab.x + 98, // ~1.02 in -> snaps to 1.00 in (96 px)
    orientation: 'vertical',
    doc,
    activeArtboard: ab,
    units: 'in',
    zoom: 1,
    snapToObjects: false,
    snapToGrid: false,
    snapToRulerTicks: true,
  });
  assert.equal(snapInch.position, ab.x + 96);

  // Workflow & Electron Builder file checks for APK + EXE build
  const wfPath = path.resolve(process.cwd(), '.github/workflows/build-apk-and-exe.yml');
  assert.ok(fs.existsSync(wfPath), 'Unified APK & EXE workflow must exist');
  const wfText = fs.readFileSync(wfPath, 'utf8');
  assert.ok(wfText.includes('VECTOR-MASTER.apk'));
  assert.ok(wfText.includes('VECTOR-MASTER-Setup.exe'));
  assert.ok(wfText.includes('VECTOR-MASTER-Portable.exe'));
  assert.ok(wfText.includes('softprops/action-gh-release@v3'), 'Must use non-deprecated action-gh-release@v3');
  assert.ok(wfText.includes('platforms;android-35') && wfText.includes('build-tools;35.0.0'), 'Android SDK 35 and build-tools 35 must be configured');
  assert.ok(wfText.includes('--win nsis portable --x64'), 'Windows build must explicitly build NSIS and Portable x64');
  assert.ok(
    wfText.includes('--projectDir .win-stage --config electron-builder.yml'),
    'Windows build must pass --config relative to --projectDir .win-stage'
  );
  assert.ok(wfText.includes('"-xr!darwin*"'), 'Windows winCodeSign extraction must exclude darwin symlinks');
  assert.ok(wfText.includes('"$SDKMANAGER" --sdk_root="$SDK_DIR" --licenses'), 'Android build must accept SDK licenses cleanly');
  assert.ok(wfText.includes('publish-downloadable-release') && wfText.includes('SHA256SUMS.txt'), 'Workflow must publish downloadable APK/EXE release assets with SHA-256 checksums');

  const genAssetsText = fs.readFileSync(path.resolve(process.cwd(), 'scripts/generate-assets.mjs'), 'utf8');
  assert.ok(genAssetsText.includes("process.platform === 'win32' ? ['magick']"), 'Asset generator must avoid Windows System32 convert.exe');

  const cfgAndroidPath = path.resolve(process.cwd(), 'scripts/configure-android.mjs');
  const cfgAndroidText = fs.readFileSync(cfgAndroidPath, 'utf8');
  assert.ok(cfgAndroidText.includes('ic_launcher_background'), 'Android config script must deduplicate ic_launcher_background');

  const ebPath = path.resolve(process.cwd(), 'electron-builder.yml');
  assert.ok(fs.existsSync(ebPath), 'electron-builder.yml must exist');
  const ebText = fs.readFileSync(ebPath, 'utf8');
  assert.ok(ebText.includes('signAndEditExecutable: false'), 'signAndEditExecutable: false avoids winCodeSign symlink failure on Windows CI');
});

test('Studio Wiring Regression Checks: Style Presets, Shortcuts Modal, Panel Focus, Docking & Menu Controls', () => {
  const appText = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(!appText.includes('dropShadow: {\n                      enabled: true'), 'Drop shadow preset must nest inside effects.dropShadow');
  assert.ok(appText.includes('effects: {'), 'Style preset must update effects.dropShadow');
  assert.ok(appText.includes('editor.focusPanel('), 'Panel opens from menus/shortcuts must use focusPanel');
  assert.ok(appText.includes('panelDockSide'), 'App must support left/right panel docking');
  assert.ok(appText.includes('ribbonCollapsed'), 'App must support collapsible editing ribbon');

  const dockText = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/RightDockPanels.tsx'), 'utf8');
  assert.ok(dockText.includes('onToggleCollapse'), 'Panel dock must support collapse/expand toggle');
  assert.ok(dockText.includes('onChangeDockSide'), 'Panel dock must support left/right docking');
  assert.ok(dockText.includes('onToggleFloating'), 'Panel dock must support floating inspector window');
  assert.ok(dockText.includes('vm-dock-panel') && dockText.includes('transition-[flex-grow'), 'Panel dock must animate width, slide, and accordion collapse/expand transitions');

  const toolsText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ToolsSidebar.tsx'), 'utf8');
  assert.ok(toolsText.includes('PanelLeftClose') && toolsText.includes('PanelLeftOpen'), 'Tools dock must provide collapse and expand icons');
  assert.ok(toolsText.includes('vm-dock-panel'), 'Tools dock must animate collapse/expand width transition via vm-dock-panel');

  const menuText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(menuText.includes('obj:flip-h') && menuText.includes('pathfinder:unite'), 'Menu bar must include transform and pathfinder editing controls');
  assert.ok(menuText.includes('dock:toggle-panels') && menuText.includes('dock:toggle-tools'), 'Window menu must expose dock collapse/expand actions');
  assert.ok(menuText.includes('grid-rows-[0fr]') && menuText.includes('grid-rows-[1fr]'), 'Menu bar contextual ribbon must animate collapse/expand');
  assert.ok(menuText.includes('aria-label="Quick Stroke Weight"') && menuText.includes('0.5pt') && menuText.includes('16pt'), 'Menu bar must include quick stroke weight preset dropdown');

  const corePanelsText = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/CoreDesignPanels.tsx'), 'utf8');
  assert.ok(corePanelsText.includes('aria-label="Quick Stroke Weight"') && corePanelsText.includes('0.5pt') && corePanelsText.includes('16pt'), 'Properties panel must include quick stroke weight preset dropdown');

  const modalsText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StudioModals.tsx'), 'utf8');
  const regText = fs.readFileSync(path.resolve(process.cwd(), 'src/engine/shortcutRegistry.ts'), 'utf8');
  assert.ok(!modalsText.includes("['Shift+D', 'Measure & Dimension Tool']"), 'Shift+D shortcut label must match Cycle Draw Mode');
  assert.ok(modalsText.includes('SHORTCUT_DEFINITIONS') && regText.includes("label: 'Cycle Draw Mode', defaultKey: 'Shift+D'"), 'Shortcuts modal must read Cycle Draw Mode from shortcutRegistry');
});

test('Effects Angle Wheel Polar Math, Glow SVG Filters & Multi-Format Batch Export Plan', () => {
  // Polar angle/distance <-> Cartesian dx/dy round-trip
  assert.deepEqual(polarToOffset(0, 12), { dx: 12, dy: 0 });
  assert.deepEqual(polarToOffset(90, 10), { dx: 0, dy: 10 });
  assert.deepEqual(polarToOffset(180, 8), { dx: -8, dy: 0 });
  assert.deepEqual(polarToOffset(270, 6), { dx: 0, dy: -6 });
  const diag = polarToOffset(45, 10);
  assert.ok(Math.abs(diag.dx - 7.1) < 0.05 && Math.abs(diag.dy - 7.1) < 0.05);
  assert.deepEqual(offsetToPolar(diag.dx, diag.dy), { angleDeg: 45, distance: 10 });
  assert.deepEqual(offsetToPolar(0, 0, 135), { angleDeg: 135, distance: 0 });

  // Glow + DropShadow SVG filter generation & PDF raster fallback
  const doc = createNewDocument({ name: 'FX Batch Deck', width: 640, height: 480, artboardCount: 2, starterContent: false });
  const glowingRect = createVectorObject('rect', doc.layers[0].id, {
    x: 40,
    y: 40,
    width: 160,
    height: 100,
    effects: {
      dropShadow: { enabled: true, dx: 6, dy: 8, blur: 10, color: '#0F172A', opacity: 0.35 },
      glow: { enabled: true, dx: 3, dy: -3, radius: 14, color: '#A855F7', opacity: 0.85 },
    },
  });
  doc.objects[glowingRect.id] = glowingRect;
  doc.layers[0].objectIds.push(glowingRect.id);

  assert.equal(hasActiveObjectEffects(glowingRect.effects), true);
  assert.equal(canExportNativePdfVectors(doc, [], false), false, 'Glow effects require rasterized PDF filter output');

  const svgOut = serializeArtboardToSvg(doc, doc.artboards[0]);
  assert.ok(svgOut.includes(`id="fx_${glowingRect.id}"`));
  assert.ok(svgOut.includes('flood-color="#A855F7"'));
  assert.ok(svgOut.includes('<feMerge>'));

  // Multi-artboard batch export plan across SVG, PNG, PDF, VMP
  const plan = buildBatchExportPlan(doc, 'Campaign Deck', ['svg', 'png', 'pdf', 'vmp']);
  // 2 artboards -> 2 SVGs + 2 PNGs + 1 multi-page PDF + 1 VMP = 6 files
  assert.equal(plan.length, 6);
  assert.equal(plan.filter((i) => i.format === 'svg').length, 2);
  assert.equal(plan.filter((i) => i.format === 'png').length, 2);
  assert.equal(plan.filter((i) => i.format === 'pdf').length, 1);
  assert.equal(plan.filter((i) => i.format === 'vmp').length, 1);
  assert.ok(plan.some((i) => i.filename === 'campaign-deck-all-artboards.pdf'));
  assert.ok(plan.some((i) => i.filename === 'campaign-deck.vmp'));

  const advText = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/AdvancedPanels.tsx'), 'utf8');
  assert.ok(advText.includes('Shadow Angle Wheel') && advText.includes('Glow Angle Wheel'), 'AppearancePanel must render interactive angle wheels');
  assert.ok(advText.includes('Outer Glow') && advText.includes('Batch Export All Artboards'), 'AdvancedPanels must include Outer Glow and Batch Export controls');
});

test('Path Offset, Outline Stroke, Simplify, Blend Interpolation, Text Wrap, Spot/Overprint, Shortcuts & Artboard Quick Export', () => {
  // 1. Offset Path
  const sq = svgDToPathData('M 0 0 L 100 0 L 100 100 L 0 100 Z');
  const expanded = offsetPathData(sq, 10);
  const xs = expanded.points.map((p) => p.x);
  assert.ok(Math.max(...xs) - Math.min(...xs) >= 118, 'Positive offset must expand square bounds');

  // 2. Outline Stroke
  const stroked = createVectorObject('rect', 'l1', {
    x: 20,
    y: 20,
    width: 100,
    height: 60,
    stroke: createDefaultStroke({ color: '#0EA5E9', width: 12 }),
  });
  const outlined = outlineObjectStroke(stroked);
  assert.equal(outlined.length, 2, 'Closed shape outline stroke must produce outer & inner contours');
  assert.equal(outlined[0].closed && outlined[1].closed, true);

  // 3. Simplify Path (Ramer-Douglas-Peucker)
  const dense = svgDToPathData('M 0 0 L 25 0.2 L 50 0.1 L 75 0.3 L 100 0 L 100 100 L 0 100 Z');
  const simplified = simplifyPathData(dense, 2);
  assert.ok(simplified.points.length < dense.points.length, 'Collinear points should simplify');

  // 4. Live Blend Objects
  const blendA = createVectorObject('rect', 'l1', { x: 0, y: 0, width: 40, height: 40, fill: createDefaultFill({ color: '#000000' }) });
  const blendB = createVectorObject('rect', 'l1', { x: 100, y: 0, width: 80, height: 80, fill: createDefaultFill({ color: '#FFFFFF' }) });
  const steps = generateBlendObjects(blendA, blendB, 3, 'l1');
  assert.equal(steps.length, 3);
  assert.equal(steps[1].blendGroup?.sourceAId, blendA.id);
  assert.ok(steps[1].width > 55 && steps[1].width < 65);

  // 5. Area Text Line Wrapping & Custom Font Registry
  const lines = wrapTextLines('Vector Master precision typography wrapping test', 120, 20);
  assert.ok(lines.length >= 2, 'Long line must wrap within 120px width');
  const dummyFontBuf = new Uint8Array([0, 1, 0, 0]).buffer;
  registerCustomFontBuffer('TestDisplay', dummyFontBuf, 400);
  assert.ok(getRegisteredCustomFonts().some((f) => f.family === 'TestDisplay'));

  // 6. Overprint Fill, Spot Swatch & Text-on-Path Start Offset in SVG Export
  const doc = createNewDocument({ name: 'Print Spec', width: 500, height: 400, starterContent: false });
  doc.swatches.push({ id: 'sw_spot', name: 'Pantone 185 C', color: '#E4002B', isSpot: true });
  const spotRect = createVectorObject('rect', doc.layers[0].id, {
    x: 30,
    y: 30,
    width: 100,
    height: 80,
    fill: createDefaultFill({ color: '#E4002B' }),
    overprintFill: true,
  });
  const basePath = createVectorObject('line', doc.layers[0].id, {
    x: 40,
    y: 200,
    width: 300,
    height: 1,
  });
  const topText = createVectorObject('text', doc.layers[0].id, {
    x: 40,
    y: 200,
    width: 240,
    height: 40,
    text: 'Curved Label',
    textOnPathData: shapeToPathData(basePath),
    textPathStartOffset: 37,
  });
  doc.objects[spotRect.id] = spotRect;
  doc.objects[topText.id] = topText;
  doc.layers[0].objectIds.push(spotRect.id, topText.id);

  const printSvg = serializeArtboardToSvg(doc, doc.artboards[0]);
  assert.ok(printSvg.includes('Spot Inks: Pantone 185 C(#E4002B)'), 'SVG export must list spot inks');
  assert.ok(printSvg.includes('data-spot="true"') && printSvg.includes('data-overprint="true"'));
  assert.ok(printSvg.includes('startOffset="37%"'));

  // 7. Custom Keyboard Shortcut Remapping
  const customMatch = resolveShortcutMatch('k', true, { 'tool:pen': 'Shift+K' });
  assert.equal(customMatch?.toolId, 'pen');

  // 8. Artboard Quick-Export & Smooth Slide Transitions Checks
  const canvasText = fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(canvasText.includes('data-quick-export="png"') && canvasText.includes('data-quick-export="svg"'), 'Artboard header bar must include quick PNG & SVG export buttons');
  const exportText = fs.readFileSync(path.resolve(process.cwd(), 'src/export/exportEngine.ts'), 'utf8');
  assert.ok(exportText.includes('zipSync') && exportText.includes('bundleZip'), 'Export engine must support ZIP batch bundling');
});

test('UI/UX Wireframe & Isometric Branding Templates + Spring Physics Panel Transitions', () => {
  const uxTemplates = DESIGN_TEMPLATES.filter((t) => t.category === 'UI/UX Wireframe');
  const isoTemplates = DESIGN_TEMPLATES.filter((t) => t.category === 'Isometric Branding');
  assert.ok(uxTemplates.length >= 3, 'Expected at least 3 UI/UX Wireframe templates');
  assert.ok(isoTemplates.length >= 3, 'Expected at least 3 Isometric Branding templates');

  for (const tpl of [...uxTemplates, ...isoTemplates]) {
    const built = tpl.build();
    const objectList = Object.values(built.objects);
    assert.ok(objectList.length >= 10, `${tpl.name} should generate at least 10 editable objects`);
    for (const obj of objectList) {
      assert.ok(Number.isFinite(obj.x) && Number.isFinite(obj.y), `${tpl.name} object ${obj.name} must have finite coordinates`);
      assert.ok(obj.width >= 1 && obj.height >= 1, `${tpl.name} object ${obj.name} must have valid positive bounds`);
    }
    const thumbSvg = renderDocumentThumbnailSvg(built);
    assert.ok(thumbSvg.includes('<svg') && thumbSvg.includes('</svg>'), `${tpl.name} must render valid SVG thumbnail`);
  }

  // Spring physics CSS easing & component wiring checks
  const cssText = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.ok(cssText.includes('--vm-spring-ease:') && cssText.includes('--vm-spring-dock:'), 'index.css must define spring physics CSS custom properties');
  assert.ok(cssText.includes('transition-timing-function: linear(0, 1)') && cssText.includes('1.078 28%'), 'index.css must define damped linear() spring physics curve');
  assert.ok(cssText.includes('.vm-spring-drawer') && cssText.includes('.vm-spring-ribbon') && cssText.includes('.vm-spring-chevron'), 'index.css must define spring drawer, ribbon, and chevron transition classes');

  const toolsText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ToolsSidebar.tsx'), 'utf8');
  assert.ok(toolsText.includes('vm-spring-drawer') && toolsText.includes('vm-menu-pop'), 'ToolsSidebar must use spring drawer and menu animations');

  const dockText = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/RightDockPanels.tsx'), 'utf8');
  assert.ok(dockText.includes('var(--vm-spring-ease)') && dockText.includes('vm-spring-drawer') && dockText.includes('vm-spring-chevron'), 'RightDockPanels must use spring physics easing curves');

  const menuText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(menuText.includes('vm-spring-ribbon') && menuText.includes('vm-spring-ribbon-inner') && menuText.includes('vm-spring-chevron'), 'TitleMenuBar must use spring physics ribbon and chevron transitions');
});

test('Vector QR Code Engine, Multi-Style Compound SVG Paths & Tool Wiring', () => {
  assert.equal(buildQrPayload('url', { text: 'https://vectormaster.studio' }), 'https://vectormaster.studio');
  assert.equal(
    buildQrPayload('wifi', { wifiSsid: 'DesignLab', wifiPassword: 'secret', wifiSecurity: 'WPA' }),
    'WIFI:T:WPA;S:DesignLab;P:secret;;'
  );
  assert.equal(buildQrPayload('phone', { phone: '+1 555 0100' }), 'tel:+15550100');

  const doc = createNewDocument({ name: 'QR Packaging', width: 800, height: 800, starterContent: false });
  const layerId = doc.layers[0].id;

  const sqQr = generateVectorQrObjects({
    text: 'https://vectormaster.studio',
    errorCorrectionLevel: 'M',
    moduleStyle: 'square',
    marginModules: 2,
    fgColor: '#0F172A',
    bgColor: '#FFFFFF',
    transparentBg: false,
    x: 100,
    y: 120,
    size: 240,
    layerId,
  });
  assert.equal(sqQr.rootGroup.type, 'group');
  assert.equal(sqQr.objects.length, 3, 'Should contain root group, bg rect, and compound QR path');
  assert.ok(sqQr.moduleCount >= 21, 'QR matrix size must be at least 21x21');
  const sqPathObj = sqQr.objects[2];
  assert.equal(sqPathObj.isCompoundPath, true);
  assert.ok((sqPathObj.compoundPaths?.length ?? 0) > 20, 'Square QR must contain vector module paths');

  // Rounded & Dots transparent background variants
  const dotsQr = generateVectorQrObjects({
    text: 'VECTOR-MASTER-DOTS',
    errorCorrectionLevel: 'H',
    moduleStyle: 'dots',
    marginModules: 2,
    fgColor: '#0284C7',
    transparentBg: true,
    x: 400,
    y: 120,
    size: 200,
    layerId,
  });
  assert.equal(dotsQr.objects.length, 2, 'Transparent QR should omit background rect');
  assert.ok((dotsQr.objects[1].compoundPaths?.length ?? 0) > 30);

  const previewSvg = generateQrPreviewSvgData({ text: 'HELLO', errorCorrectionLevel: 'L', moduleStyle: 'rounded', size: 200 });
  assert.ok(previewSvg.d.startsWith('M ') && previewSvg.d.includes('C '), 'Rounded preview must emit cubic Bezier SVG path commands');

  // Verify SVG export preserves evenodd compound vector QR modules
  for (const obj of sqQr.objects) doc.objects[obj.id] = obj;
  doc.layers[0].objectIds.push(sqQr.rootGroup.id);
  const exportedSvg = serializeArtboardToSvg(doc, doc.artboards[0]);
  assert.ok(exportedSvg.includes('fill-rule="evenodd"'), 'Exported SVG must preserve evenodd compound QR paths');

  // Tool & UI wiring checks
  const toolDefs = fs.readFileSync(path.resolve(process.cwd(), 'src/tools/toolDefinitions.ts'), 'utf8');
  assert.ok(toolDefs.includes("id: 'qr-code'"), 'toolDefinitions must define qr-code tool');
  const toolIcons = fs.readFileSync(path.resolve(process.cwd(), 'src/components/toolIcons.tsx'), 'utf8');
  assert.ok(toolIcons.includes("'qr-code': <QrCode"), 'toolIcons must map qr-code to QrCode icon');
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'src/components/QrGeneratorModal.tsx')), 'QrGeneratorModal.tsx must exist');
  const menuText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(menuText.includes("activeTool === 'qr-code'") && menuText.includes('QR Studio...'), 'TitleMenuBar must expose contextual QR controls');
});

test('Rotation Angle Smart Snapping & Real-Time Clearance Distance Indicators', () => {
  const doc = createNewDocument({ name: 'Rotate Guides', width: 1000, height: 800, starterContent: false });
  const layerId = doc.layers[0].id;
  const targetObj = createVectorObject('rect', layerId, {
    name: 'Hero Card',
    x: 200,
    y: 200,
    width: 160,
    height: 100,
    rotation: 0,
  });
  const tiltedSibling = createVectorObject('rect', layerId, {
    name: 'Badge 2',
    x: 520,
    y: 200,
    width: 120,
    height: 80,
    rotation: 27,
  });
  doc.objects[targetObj.id] = targetObj;
  doc.objects[tiltedSibling.id] = tiltedSibling;
  doc.layers[0].objectIds.push(targetObj.id, tiltedSibling.id);

  const pivot = { x: targetObj.x + targetObj.width / 2, y: targetObj.y + targetObj.height / 2 };

  // 1. Shift held snaps strictly to 15-degree increments
  const shiftSnap = computeRotationSmartSnap({
    rawRotation: 22.4,
    origRotation: 0,
    pivot,
    cursorWorld: { x: pivot.x + 120, y: pivot.y - 40 },
    rotatingBox: targetObj,
    doc,
    activeArtboard: doc.artboards[0],
    excludeIds: [targetObj.id],
    units: 'px',
    shiftHeld: true,
  });
  assert.equal(shiftSnap.snapped, true);
  assert.equal(shiftSnap.snapKind, 'shift-15');
  assert.equal(shiftSnap.snappedRotation, 15);

  // 2. Magnetic snap to 45 deg cardinal/diagonal within tolerance
  const diagSnap = computeRotationSmartSnap({
    rawRotation: 43.2,
    origRotation: 0,
    pivot,
    cursorWorld: { x: pivot.x + 100, y: pivot.y + 100 },
    rotatingBox: targetObj,
    doc,
    activeArtboard: doc.artboards[0],
    excludeIds: [targetObj.id],
    units: 'px',
    shiftHeld: false,
    enableSmartSnap: true,
  });
  assert.equal(diagSnap.snapped, true);
  assert.equal(diagSnap.snapKind, 'cardinal');
  assert.equal(diagSnap.snappedRotation, 45);
  assert.equal(diagSnap.snapLabel, '45°');

  // 3. Magnetic snap matching sibling object rotation (27 deg)
  const siblingSnap = computeRotationSmartSnap({
    rawRotation: 26.1,
    origRotation: 0,
    pivot,
    cursorWorld: { x: pivot.x + 110, y: pivot.y + 55 },
    rotatingBox: targetObj,
    doc,
    activeArtboard: doc.artboards[0],
    excludeIds: [targetObj.id],
    units: 'px',
    shiftHeld: false,
    enableSmartSnap: true,
    polarEnabled: false,
  });
  assert.equal(siblingSnap.snapped, true);
  assert.equal(siblingSnap.snapKind, 'sibling-angle');
  assert.equal(siblingSnap.snappedRotation, 27);
  assert.ok(siblingSnap.snapLabel?.includes('Badge 2'));

  // 4. Distance indicators include radial radius and horizontal sibling clearance
  const radialInd = siblingSnap.distanceIndicators.find((d) => d.kind === 'radial');
  assert.ok(radialInd && radialInd.distancePx > 100, 'Must emit radial pivot-to-cursor distance indicator');
  const xClearance = siblingSnap.distanceIndicators.find((d) => d.kind === 'clearance-x');
  assert.ok(xClearance && xClearance.distancePx > 0, 'Must emit live horizontal clearance indicator');

  // 5. VectorCanvas SVG overlay wiring check
  const canvasText = fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(canvasText.includes('computeRotationSmartSnap') && canvasText.includes('data-rotation-smart-guides="true"'), 'VectorCanvas must compute and render rotation smart guides and distance overlays');
});

test('Universal System Printing Engine, Tiling, Prepress HTML/@page Sheets & Platform Wiring', () => {
  // 1. Artboard range parser
  assert.deepEqual(parseArtboardRange('1-2, 4', 5), [0, 1, 3]);
  assert.deepEqual(parseArtboardRange('4-2', 4), [1, 2, 3]);
  assert.deepEqual(parseArtboardRange('invalid', 3), [0]);

  // 2. Document with landscape & large oversized artboards
  const doc = createNewDocument({ name: 'Universal Print Job', width: 1200, height: 800, artboardCount: 2, starterContent: false });
  doc.bleed = 10;
  const posterAb = { id: 'ab_poster', name: 'Poster 18x24', x: 2600, y: 0, width: 1728, height: 2304, background: '#FFFFFF' };
  doc.artboards.push(posterAb);
  const rect = createVectorObject('rect', doc.layers[0].id, { x: 80, y: 80, width: 280, height: 160 });
  doc.objects[rect.id] = rect;
  doc.layers[0].objectIds.push(rect.id);

  // Paper resolution: A4 auto-orients landscape for 1200x800 artboard
  const baseSettings = createDefaultPrintSettings(doc);
  const a4Auto = resolvePaperSizeMm(baseSettings, doc.artboards[0], 0);
  assert.equal(a4Auto.orientation, 'landscape');
  assert.equal(a4Auto.widthMm, 297);
  assert.equal(a4Auto.heightMm, 210);

  // Forced portrait US Letter
  const letterPortrait = resolvePaperSizeMm(
    { ...baseSettings, paperSize: 'letter', orientation: 'portrait' },
    doc.artboards[0],
    0
  );
  assert.equal(letterPortrait.orientation, 'portrait');
  assert.equal(letterPortrait.widthMm, 215.9);
  assert.equal(letterPortrait.heightMm, 279.4);

  // Match artboard size maps px at 96 PPI to physical mm
  const matchAb = resolvePaperSizeMm({ ...baseSettings, paperSize: 'match-artboard' }, doc.artboards[0], 0);
  assert.ok(Math.abs(matchAb.widthMm - pxToMm(1200)) < 0.05);
  assert.ok(Math.abs(matchAb.heightMm - pxToMm(800)) < 0.05);

  // Custom dimensions
  const customPaper = resolvePaperSizeMm(
    { ...baseSettings, paperSize: 'custom', customWidthMm: 150, customHeightMm: 100, orientation: 'landscape' },
    doc.artboards[0],
    0
  );
  assert.equal(customPaper.widthMm, 150);
  assert.equal(customPaper.heightMm, 100);

  // 3. Sheet layout fit inside margins
  const fitSheets = computePrintSheetLayouts(doc, { ...baseSettings, scope: 'range', pageRange: '1-2', scalingMode: 'fit', marginPreset: 'standard' });
  assert.equal(fitSheets.length, 2);
  assert.equal(fitSheets[0].marginMm, 12.7);
  assert.ok(fitSheets[0].scaledWidthMm <= fitSheets[0].printableWidthMm + 0.05);
  assert.ok(fitSheets[0].scaledHeightMm <= fitSheets[0].printableHeightMm + 0.05);

  // 4. Oversized poster tiling at 100% scale on A4
  const tiledSheets = computePrintSheetLayouts(doc, {
    ...baseSettings,
    scope: 'range',
    pageRange: '3',
    paperSize: 'a4',
    orientation: 'portrait',
    scalingMode: 'actual',
    marginPreset: 'minimal',
    tileOversized: true,
  });
  assert.ok(tiledSheets.length >= 4, 'Oversized 18x24 poster at 100% on A4 must split into multi-sheet tile grid');
  assert.ok(tiledSheets[0].tileCols >= 2 && tiledSheets[0].tileRows >= 2);

  // 5. Printable SVG output with Grayscale filter & Crop/Registration Marks
  const graySheetSvg = buildPrintableSheetSvg(doc, fitSheets[0], [], {
    ...baseSettings,
    colorProfile: 'grayscale',
    printMarks: { cropMarks: true, bleedBox: true, registrationMarks: true, colorBars: false },
  });
  assert.ok(graySheetSvg.includes('feColorMatrix type="saturate" values="0"'), 'Grayscale print output must inject SVG saturate(0) filter');
  assert.ok(graySheetSvg.includes('id="__print_marks__"'), 'Printable SVG must preserve crop and registration marks');
  assert.ok(graySheetSvg.includes('fill="#FFFFFF"'), 'Printable SVG must ensure white paper base');

  // 6. Standalone @page HTML print spooler document with copies
  const printHtml = buildPrintableHtmlDocument(doc, [], { ...baseSettings, scope: 'active', copies: 3 });
  assert.ok(printHtml.includes('@page {') && printHtml.includes('size: 297mm 210mm;') && printHtml.includes('margin: 0;'));
  const sheetCount = (printHtml.match(/class="vm-print-sheet"/g) || []).length;
  assert.equal(sheetCount, 3, 'Copies=3 on 1 active sheet must produce 3 printable sheet sections');

  // 7. Cross-platform wiring checks (Desktop Electron IPC, Browser Studio Modal, Export Panel launcher)
  const mainCjsText = fs.readFileSync(path.resolve(process.cwd(), 'desktop/main.cjs'), 'utf8');
  assert.ok(mainCjsText.includes("ipcMain.handle('vm:get-printers'") && mainCjsText.includes("ipcMain.handle('vm:print-html'"), 'Electron main process must expose native printer enumeration and HTML print spooler');

  const preloadText = fs.readFileSync(path.resolve(process.cwd(), 'desktop/preload.cjs'), 'utf8');
  assert.ok(preloadText.includes('getPrinters:') && preloadText.includes('printHtml:'), 'Electron preload must bridge getPrinters and printHtml');

  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'src/components/PrintStudioModal.tsx')), 'PrintStudioModal.tsx must exist');
  const appText = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(!appText.includes('window.print()'), 'App.tsx must open PrintStudioModal instead of bare window.print()');
  assert.ok(appText.includes('<PrintStudioModal') && appText.includes('setPrintModalOpen(true)'), 'App.tsx must wire PrintStudioModal to Ctrl+P and File > Print');

  const advText = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/AdvancedPanels.tsx'), 'utf8');
  assert.ok(advText.includes('Open Universal Print Studio'), 'ExportPanel must expose Universal Print Setup launcher');
});

test('Copy-on-Write Document Mutation preserves structural sharing', () => {
  const doc = createNewDocument({ name: 'COW Doc', width: 800, height: 600, starterContent: false });
  const a = createVectorObject('rect', doc.layers[0].id, { x: 20, y: 20, width: 100, height: 80 });
  const b = createVectorObject('ellipse', doc.layers[0].id, { x: 200, y: 200, width: 80, height: 80 });
  doc.objects[a.id] = a;
  doc.objects[b.id] = b;
  doc.layers[0].objectIds.push(a.id, b.id);

  const nextDoc = mutateDocCopyOnWrite(doc, (draft) => {
    draft.objects[a.id].x = 140;
  });

  assert.equal(nextDoc.objects[a.id].x, 140);
  assert.equal(doc.objects[a.id].x, 20, 'Source document must remain unmutated');
  assert.notEqual(nextDoc.objects[a.id], doc.objects[a.id], 'Mutated object must be cloned');
  assert.equal(nextDoc.objects[b.id], doc.objects[b.id], 'Untouched object must preserve exact reference identity');
});

test('Upgraded Interactive Tools (Magic Wand, Lasso, Catmull-Rom Curvature, Knife Slice, Reflect Axis)', () => {
  const doc = createNewDocument({ name: 'Tools Doc', width: 1000, height: 800, starterContent: false });
  const r1 = createVectorObject('rect', doc.layers[0].id, {
    name: 'Blue 1',
    x: 50,
    y: 50,
    width: 100,
    height: 80,
    fill: createDefaultFill({ color: '#38BDF8' }),
    stroke: createDefaultStroke({ color: '#0F172A', width: 2 }),
  });
  const r2 = createVectorObject('rect', doc.layers[0].id, {
    name: 'Blue Near',
    x: 200,
    y: 60,
    width: 90,
    height: 80,
    fill: createDefaultFill({ color: '#3AC0F9' }),
    stroke: createDefaultStroke({ color: '#EF4444', width: 2 }),
  });
  const r3 = createVectorObject('rect', doc.layers[0].id, {
    name: 'Far Orange',
    x: 520,
    y: 300,
    width: 90,
    height: 80,
    fill: createDefaultFill({ color: '#F97316' }),
    stroke: createDefaultStroke({ color: '#0F172A', width: 2 }),
  });
  doc.objects[r1.id] = r1;
  doc.objects[r2.id] = r2;
  doc.objects[r3.id] = r3;
  doc.layers[0].objectIds.push(r1.id, r2.id, r3.id);

  // Magic wand without stroke matching selects both blues
  const fillMatches = findMagicWandMatches(doc, r1, { tolerance: 18, matchStroke: false });
  assert.deepEqual(fillMatches.sort(), [r1.id, r2.id].sort());

  // Magic wand with stroke matching isolates r1 only
  const strictMatches = findMagicWandMatches(doc, r1, { tolerance: 18, matchStroke: true });
  assert.deepEqual(strictMatches, [r1.id]);

  // Lasso ray-cast selection selects r1 & r2, excludes r3
  const lassoHits = findObjectsInsideLasso(doc, [
    { x: 20, y: 20 },
    { x: 340, y: 20 },
    { x: 340, y: 200 },
    { x: 20, y: 200 },
  ]);
  assert.deepEqual(lassoHits.sort(), [r1.id, r2.id].sort());

  // Catmull-Rom handles
  const curvePts = computeCatmullRomHandles(
    [
      { id: 'p1', x: 0, y: 0, pointType: 'smooth' },
      { id: 'p2', x: 100, y: 50, pointType: 'smooth' },
      { id: 'p3', x: 200, y: 0, pointType: 'smooth' },
    ],
    false
  );
  assert.ok(curvePts[1].inHandle && curvePts[1].outHandle, 'Interior curvature point must gain smooth tangent handles');

  // Knife geometric splitter slices r1 horizontally into 2 valid pieces
  const sliced = sliceObjectAlongWorldLine(r1, { x: 0, y: 90 }, { x: 200, y: 90 });
  assert.ok(sliced && sliced.length === 2, 'Knife slice must return 2 vector pieces');
  assert.ok((sliced[0].pathData?.points.length ?? 0) >= 4 && (sliced[1].pathData?.points.length ?? 0) >= 4);

  // Reflect across vertical axis x = 200
  const reflected = computeReflectedTransform(r1, { x: 200, y: 0 }, { x: 200, y: 400 });
  // r1 center was x=100, reflected across x=200 => center x=300 => x=250
  assert.equal(reflected.x, 250);
  assert.equal(reflected.y, 50);
  assert.equal(reflected.scaleX, -1);
});

test('Mesh Grid Subdivide, Warp Envelopes, Multi-Column Rich Text, Symbols, Charts & FX SVG Export', () => {
  const mesh3 = createMeshGridNodes(3, 3);
  assert.equal(mesh3.rows, 3);
  assert.equal(mesh3.cols, 3);
  assert.equal(mesh3.nodes.length, 9);

  const mesh4 = subdivideMeshGrid(mesh3, 4, 4);
  assert.equal(mesh4.nodes.length, 16);

  const rectObj = createVectorObject('rect', 'l1', { x: 0, y: 0, width: 200, height: 100 });
  const basePd = shapeToPathData(rectObj);
  for (const preset of ['arc', 'bulge', 'wave'] as const) {
    const warped = applyWarpEnvelopeToPath(basePd, preset, 0.4);
    assert.equal(warped.points.length, basePd.points.length);
  }

  const cols = layoutMultiColumnAreaText('Vector graphics precision multi column typography engine test string', 320, 14, 0, 2, 20);
  assert.equal(cols.length, 2);
  assert.equal(cols[0].xOffset, 0);
  assert.equal(cols[1].xOffset, 170);

  const stamp = createSymbolStampObject('sparkle', 'l1', { x: 150, y: 150 }, 64, '#38BDF8', '#0F172A');
  assert.equal(stamp.type, 'path');
  assert.ok((stamp.pathData?.points.length ?? 0) >= 8);

  const barChart = createGraphChartObjects('bar', [25, 80, 45, 95], 'l1', { x: 40, y: 40, width: 240, height: 140 });
  assert.equal(barChart[0].type, 'group');
  assert.equal(barChart.length, 5);

  const donutChart = createGraphChartObjects('donut', [30, 50, 20], 'l1', { x: 40, y: 40, width: 160, height: 160 });
  assert.equal(donutChart[0].type, 'group');
  assert.equal(donutChart.length, 4);

  // SVG Export of Inner Shadow, Extra Fills, Live Compound Boolean, Multi-Column & Inline Spans
  const doc = createNewDocument({ name: 'FX Export Doc', width: 800, height: 600, starterContent: false });
  const fxRect = createVectorObject('rect', doc.layers[0].id, {
    x: 40,
    y: 40,
    width: 180,
    height: 100,
    effects: {
      innerShadow: { enabled: true, dx: 3, dy: 4, blur: 6, color: '#000000', opacity: 0.45 },
    },
    extraFills: [{ id: 'ef_1', opacity: 0.5, fill: createDefaultFill({ color: '#EC4899' }) }],
  });
  const c1 = createVectorObject('rect', doc.layers[0].id, { x: 0, y: 0, width: 100, height: 100, fill: createDefaultFill({ color: '#38BDF8' }) });
  const c2 = createVectorObject('ellipse', doc.layers[0].id, { x: 40, y: 20, width: 80, height: 80 });
  const compoundGrp = createVectorObject('group', doc.layers[0].id, {
    x: 300,
    y: 50,
    width: 120,
    height: 100,
    compoundOp: 'subtract',
    childrenIds: [c1.id, c2.id],
    fill: createDefaultFill({ color: '#38BDF8' }),
  });
  c1.parentId = compoundGrp.id;
  c2.parentId = compoundGrp.id;

  const richText = createVectorObject('text', doc.layers[0].id, {
    x: 40,
    y: 220,
    width: 300,
    height: 140,
    text: 'Hello Vector World',
    textBoxMode: 'area',
    textColumns: 2,
    textColumnGap: 18,
    textSpans: [{ start: 0, end: 5, color: '#EF4444', fontWeight: 800 }],
  });

  doc.objects[fxRect.id] = fxRect;
  doc.objects[c1.id] = c1;
  doc.objects[c2.id] = c2;
  doc.objects[compoundGrp.id] = compoundGrp;
  doc.objects[richText.id] = richText;
  doc.layers[0].objectIds.push(fxRect.id, compoundGrp.id, richText.id);

  const svgOut = serializeArtboardToSvg(doc, doc.artboards[0]);
  assert.ok(svgOut.includes(`fx_${fxRect.id}`) && svgOut.includes('feComposite'), 'Export SVG must include innerShadow filter chain');
  assert.ok(svgOut.includes('#EC4899'), 'Export SVG must include extraFills appearance layer');
  assert.ok(svgOut.includes('fill-rule="evenodd"'), 'Export SVG must evaluate live compoundOp boolean group');
  assert.ok(svgOut.includes('<tspan') && svgOut.includes('#EF4444'), 'Export SVG must serialize inline textSpans');
});

test('Upgraded SVG Importer (<style>, <use>, affine matrix, evenodd compound subpaths, clipPath)', () => {
  installNodeSvgDomShim();
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="500" height="400">
      <defs>
        <style>
          .accent { fill: #FF00AA; }
          #heroRect { stroke: #112233; stroke-width: 3; }
        </style>
        <symbol id="badgeSym">
          <rect x="0" y="0" width="40" height="40" fill="#22C55E" />
        </symbol>
        <clipPath id="clipBox">
          <rect x="10" y="10" width="80" height="80" />
        </clipPath>
      </defs>
      <rect id="heroRect" class="accent" x="10" y="20" width="120" height="60" transform="matrix(0 1 -1 0 120 80)" />
      <use href="#badgeSym" x="200" y="50" />
      <path d="M 0 0 L 100 0 L 100 100 L 0 100 Z M 25 25 L 75 25 L 75 75 L 25 75 Z" fill="#0EA5E9" fill-rule="evenodd" />
      <rect x="0" y="0" width="140" height="140" fill="#6366F1" clip-path="url(#clipBox)" />
    </svg>
  `;
  const pkg = importSvgPackage(svg, 'lyr_1');
  const roots = pkg.rootIds.map((id) => pkg.objects.find((o) => o.id === id)).filter(Boolean);
  assert.equal(roots.length, 4, 'Must import 4 root items (styled rect, <use> symbol, compound path, clipped group)');

  const hero = roots[0]!;
  assert.equal(hero.fill.color, '#FF00AA');
  assert.equal(hero.stroke.color, '#112233');
  assert.equal(hero.stroke.width, 3);
  assert.equal(hero.rotation, 90);
  assert.equal(hero.x, 130); // 10 + matrix tx 120
  assert.equal(hero.y, 100); // 20 + matrix ty 80

  const useGrp = roots[1]!;
  assert.equal(useGrp.type, 'group');
  assert.equal(useGrp.x, 200);
  assert.equal(useGrp.y, 50);

  const compound = roots[2]!;
  assert.equal(compound.isCompoundPath, true);
  assert.equal(compound.compoundPaths?.length, 2);

  const clipped = roots[3]!;
  assert.equal(clipped.type, 'group');
  assert.equal(clipped.isClippingMask, true);
  assert.equal(clipped.childrenIds?.length, 2);
});

test('Color Harmony, WCAG Contrast, Print Ink TAC, Vector Brush Eraser, Path Distort Effects & Brand Logo Assets', () => {
  // 1. Color Harmony & Contrast Engine
  const triadic = generateColorHarmony('#38BDF8', 'triadic');
  assert.equal(triadic.length, 4);
  assert.equal(triadic[0], '#38BDF8');

  const comp = generateColorHarmony('#2563EB', 'complementary');
  assert.equal(comp.length, 4);

  const mono = generateColorHarmony('#38BDF8', 'monochromatic');
  assert.equal(mono.length, 5);

  const mixed = mixHexColors('#000000', '#FFFFFF', 0.5);
  assert.equal(mixed, '#808080');

  const bwContrast = evaluateWcagContrast('#000000', '#FFFFFF');
  assert.ok(bwContrast.ratio >= 20.9 && bwContrast.aaNormal && bwContrast.aaaNormal);

  const printCov = getPrintInkCoverage('#000000');
  assert.ok(printCov.totalInkPct >= 100 && printCov.totalInkPct <= 400);

  // 2. Vector Brush Eraser Engine (Geometric Carve, Split, Interior Hole & Open Path)
  const doc = createNewDocument({ name: 'Eraser Test', width: 600, height: 400, starterContent: false });
  const layerId = doc.layers[0].id;
  const targetRect = createVectorObject('rect', layerId, {
    x: 100,
    y: 100,
    width: 160,
    height: 160,
    fill: createDefaultFill({ color: '#38BDF8' }),
  });
  doc.objects[targetRect.id] = targetRect;
  doc.layers[0].objectIds.push(targetRect.id);

  // Horizontal stroke slicing right across middle of rect -> splits into 2 pieces
  const splitRes = eraseBrushStrokeFromObject(
    targetRect,
    [
      { x: 80, y: 180 },
      { x: 280, y: 180 },
    ],
    14
  );
  assert.equal(splitRes.touched, true);
  assert.equal(splitRes.replacements.length, 2, 'Horizontal eraser stroke across rect must split it into 2 pieces');

  // Interior stamp inside rect -> carves an interior compound hole
  const holeRes = eraseBrushStrokeFromObject(
    targetRect,
    [{ x: 180, y: 180 }],
    16
  );
  assert.equal(holeRes.touched, true);
  assert.equal(holeRes.replacements[0].isCompoundPath, true);
  assert.ok((holeRes.replacements[0].compoundPaths?.length ?? 0) >= 2, 'Interior erase must carve compound hole');

  // Whole-doc commit check
  const erasedSummary = applyEraserStrokeToDoc(
    doc,
    [
      { x: 80, y: 180 },
      { x: 280, y: 180 },
    ],
    14
  );
  assert.equal(erasedSummary.changedCount, 1);
  assert.equal(doc.layers[0].objectIds.length, 2);

  // Open path split check
  const openLine = createVectorObject('path', layerId, {
    x: 50,
    y: 50,
    width: 200,
    height: 10,
    pathData: {
      closed: false,
      points: [
        { id: 'p1', x: 0, y: 0, pointType: 'corner' },
        { id: 'p2', x: 100, y: 0, pointType: 'corner' },
        { id: 'p3', x: 200, y: 0, pointType: 'corner' },
      ],
    },
  });
  const lineSplit = eraseBrushStrokeFromObject(openLine, [{ x: 150, y: 50 }], 12);
  assert.equal(lineSplit.touched, true);
  assert.equal(lineSplit.replacements.length, 2, 'Eraser stroke through middle of open path must split into 2 open runs');

  // 3. Path Distort & Stylize Effects Engine
  const sqPd = shapeToPathData(targetRect);
  const zig = applyZigZagToPath(sqPd, 10, 4, false);
  assert.ok(zig.points.length >= 24);
  const wave = applyZigZagToPath(sqPd, 10, 4, true);
  assert.ok(wave.points.some((p) => Boolean(p.outHandle)));
  const rough = applyRoughenToPath(sqPd, 8, 4, 42);
  assert.ok(rough.points.length >= 16);
  const pucker = applyPuckerBloatToPath(sqPd, -0.4);
  assert.equal(pucker.points.length, 4);
  assert.ok(pucker.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  const bloat = applyPathDistortEffectToObject(targetRect, 'bloat', { amount: 0.4 });
  assert.ok(bloat.points[0].outHandle !== undefined);
  const twist = applyTwistToPath(sqPd, 65, 4);
  assert.ok(twist.points.length >= 16);

  // 4. Uploaded Brand Logo & Generated Platform Icons Check
  const requiredAssets = [
    'public/assets/aistudio/Vector_Master_Gradient_Icon_c79e809e.png',
    'public/icons/icon-192.png',
    'public/icons/icon-512.png',
    'public/icons/foreground-512.png',
    'public/manifest.webmanifest',
    'public/favicon.svg',
    'desktop/icon.png',
    'desktop/icon.ico',
  ];
  for (const rel of requiredAssets) {
    const abs = path.resolve(process.cwd(), rel);
    assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 100, `Expected brand asset ${rel} to exist`);
  }
});

test('Tools Sidebar Hover Tooltips & CSS Transitions + Automatic Canvas Alignment Guide Detection', () => {
  // 1. Tools Sidebar CSS animations & popover tooltip wiring
  const cssText = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.ok(cssText.includes('@keyframes vmTooltipPop') && cssText.includes('.vm-tooltip-pop'), 'index.css must define vmTooltipPop keyframes and class');
  assert.ok(cssText.includes('.vm-tool-btn'), 'index.css must define smooth .vm-tool-btn transition styles');

  const toolsText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ToolsSidebar.tsx'), 'utf8');
  assert.ok(toolsText.includes('vm-tool-btn') && toolsText.includes('vm-tooltip-pop'), 'ToolsSidebar must apply .vm-tool-btn and .vm-tooltip-pop');
  assert.ok(toolsText.includes('hoveredTooltip') && toolsText.includes('showHoverTooltip'), 'ToolsSidebar must track hoveredTooltip state with hover intent');

  // 2. Smart Guide merging, matchPoints, and matchedObjectIds
  const doc = createNewDocument({ name: 'Align Guides Doc', width: 1200, height: 900, starterContent: false });
  const lyr = doc.layers[0].id;
  const ref1 = createVectorObject('rect', lyr, { x: 120, y: 100, width: 100, height: 80 });
  const ref2 = createVectorObject('rect', lyr, { x: 120, y: 300, width: 100, height: 80 });
  const moving = createVectorObject('rect', lyr, { x: 123, y: 500, width: 100, height: 80 });
  doc.objects[ref1.id] = ref1;
  doc.objects[ref2.id] = ref2;
  doc.objects[moving.id] = moving;
  doc.layers[0].objectIds.push(ref1.id, ref2.id, moving.id);

  const moveSg = computeDynamicSmartGuides(
    { x: moving.x, y: moving.y, width: moving.width, height: moving.height },
    doc,
    doc.artboards[0],
    [moving.id],
    7
  );
  assert.equal(moveSg.snappedX, 120);
  assert.ok((moveSg.matchedObjectIds ?? []).includes(ref1.id) && (moveSg.matchedObjectIds ?? []).includes(ref2.id), 'Must report both aligned sibling object IDs');
  const leftGuides = moveSg.guides.filter((g) => g.axis === 'x' && g.position === 120);
  assert.equal(leftGuides.length, 1, 'Coincident Left alignment guides across multiple siblings must merge into one crisp line');
  assert.ok((leftGuides[0].matchPoints?.length ?? 0) >= 3, 'Merged guide must preserve intersection tick markers across moving and sibling objects');

  // 3. Resize smart guides matchedObjectIds & matchPoints
  const resizeSg = computeResizeSmartGuides(
    { x: 120, y: 200, width: 97, height: 177 },
    { left: false, right: true, top: false, bottom: true },
    doc,
    doc.artboards[0],
    [moving.id],
    7
  );
  assert.ok(resizeSg.snapped);
  assert.equal(resizeSg.snappedBox.width, 100);
  assert.equal(resizeSg.snappedBox.height, 180);
  assert.ok(resizeSg.guides.some((g) => (g.matchPoints?.length ?? 0) >= 1), 'Resize smart guide must expose matchPoints');

  // 4. Direct-select anchor alignment guides (same-path + sibling bounds/vertices)
  const anchorSg = computeAnchorAlignmentGuides({
    point: { x: 123, y: 203 },
    doc,
    activeArtboard: doc.artboards[0],
    excludeIds: [moving.id],
    toleranceWorld: 7,
    samePathAnchors: [{ x: 400, y: 200 }],
  });
  assert.equal(anchorSg.snappedX, true);
  assert.equal(anchorSg.snappedY, true);
  assert.equal(anchorSg.snappedPoint.x, 120);
  assert.equal(anchorSg.snappedPoint.y, 200);
  assert.ok(anchorSg.guides.some((g) => g.axis === 'x' && g.position === 120));
  assert.ok(anchorSg.guides.some((g) => g.axis === 'y' && g.position === 200));

  // 5. VectorCanvas wiring checks (no !movePolar suppression, anchor alignment wired, matchedObjectIds rendered)
  const canvasText = fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.equal(canvasText.includes('view.showSmartGuides && !movePolar'), false, 'Polar tracking must not suppress smart guide detection during move');
  assert.ok(canvasText.includes('computeAnchorAlignmentGuides'), 'VectorCanvas must wire computeAnchorAlignmentGuides during anchor-drag');
  assert.ok(canvasText.includes('smartGuides.matchedObjectIds'), 'VectorCanvas must render alignment highlights for matched sibling objects');
});

test('All Tools, Group Flyout System, Contextual Controls & Canvas Tool Handlers', () => {
  // 1. All 58 tools in TOOL_GROUPS / ALL_TOOLS exist cleanly & toolIcons gives distinct icons
  assert.equal(ALL_TOOLS.length, 58, 'Expected 58 studio tools across TOOL_GROUPS');
  const iconText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/toolIcons.tsx'), 'utf8');
  for (const tool of ALL_TOOLS) {
    const keyMatch = iconText.includes(`'${tool.id}':`) || iconText.includes(`${tool.id}:`);
    assert.ok(keyMatch, `TOOL_ICONS must map tool "${tool.id}"`);
  }
  assert.equal(
    (iconText.match(/<Type className=/g) ?? []).length,
    1,
    'Only primary text tool should use <Type /> icon; vertical-text, area-type, and type-on-path must have distinct SVG icons'
  );
  assert.equal(
    (iconText.match(/<Sparkles className=/g) ?? []).length,
    1,
    'Only symbol tool should use <Sparkles /> icon; spiral must have its own SVG icon'
  );
  assert.ok(TOOL_GROUPS.some((g) => g.tools.length > 1), 'TOOL_GROUPS must define multi-tool groups for flyouts');

  // 2. ToolsSidebar group flyouts, hold-to-open, active sync, scroll indicators & drawer search
  const sidebarText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ToolsSidebar.tsx'), 'utf8');
  for (const token of [
    'createPortal',
    'flyoutRef',
    'drawerRef',
    'holdTimerRef',
    'holdOpenedGroupRef',
    'holdActiveRef',
    'openGroupFlyout',
    'groupPrimaryTool',
    'scrollState',
    'updateScrollState',
    'ResizeObserver',
    'filteredDrawerGroups',
    'drawerQuery',
    'data-tool-flyout',
    'onContextMenu',
  ]) {
    assert.ok(sidebarText.includes(token), `ToolsSidebar.tsx missing "${token}"`);
  }

  // 3. TitleMenuBar valid preset enums & contextual toolbars + App.tsx action wiring
  const titleBarText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TitleMenuBar.tsx'), 'utf8');
  const symbolSelectMatch = titleBarText.match(/toolOptions\.symbolPreset[\s\S]*?<\/select>/);
  assert.ok(symbolSelectMatch, 'Expected symbolPreset <select> in TitleMenuBar.tsx');
  assert.equal(symbolSelectMatch[0].includes('value="leaf"'), false, 'Invalid symbolPreset "leaf" must not exist');
  assert.equal(symbolSelectMatch[0].includes('value="arrow"'), false, 'Invalid symbolPreset "arrow" must not exist');
  const taperSelectMatch = titleBarText.match(/toolOptions\.brushTaper[\s\S]*?<\/select>/);
  assert.ok(taperSelectMatch, 'Expected brushTaper <select> in TitleMenuBar.tsx');
  assert.equal(taperSelectMatch[0].includes('value="uniform"'), false, 'Invalid brushTaper "uniform" must be "none"');
  for (const expected of [
    'value="heart"',
    'value="hexagon"',
    'value="none"',
    "activeTool === 'gradient'",
    "activeTool === 'artboard'",
    "activeTool === 'width'",
    "activeTool === 'rotate'",
    "activeTool === 'shape-builder'",
    "activeTool === 'eyedropper'",
    "activeTool === 'type-on-path'",
  ]) {
    assert.ok(titleBarText.includes(expected), `TitleMenuBar.tsx missing "${expected}"`);
  }

  const appText = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  for (const action of [
    'prop:gradient:',
    "cmd === 'apply'",
    "cmd === 'toggle-type'",
    "cmd === 'reverse'",
    'prop:widthProfile:',
    'prop:textPathStartOffset:',
    'obj:scale:',
    'obj:rotate-45',
    'obj:reset-skew',
    'artboard:add:',
    'artboard:delete',
  ]) {
    assert.ok(appText.includes(action), `App.tsx missing handler "${action}"`);
  }

  // 4. VectorCanvas coordinate transforms, tool handlers, overlays & pointerUp snapshot commits
  const canvasText = fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/VectorCanvas.tsx'), 'utf8');
  for (const required of [
    'getParentWorldOffset',
    'objectLocalToWorld',
    'worldToObjectLocal',
    'worldDeltaToObjectLocal',
    'getObjectOverlayTransform',
    "drag.kind === 'gradient-draw'",
    "drag.kind === 'artboard-move'",
    "drag.kind === 'artboard-resize'",
    "drag.kind === 'gradient-gizmo'",
    "drag.kind === 'mesh-node'",
    "drag.kind === 'width-profile'",
    "drag.kind === 'live-rect-corner'",
    "drag.kind === 'text-path-offset'",
    "drag.kind === 'pen-handle'",
    "drag.kind === 'anchor-drag'",
    "activeTool === 'delete-anchor' || activeTool === 'convert-anchor'",
    "drag.tool === 'area-type'",
    '(orig.skewX || 0) + dSkewX',
    "activeTool === 'group-select' && selectedObjects.length === 1 && selectedObjects[0].parentId",
  ]) {
    assert.ok(canvasText.includes(required), `VectorCanvas.tsx missing "${required}"`);
  }
});

test('Spring-Physics Sidebar Tooltips, Vector Grid Generator & Always-On OSNAP Reference Lines', () => {
  // 1. Spring-physics tooltip CSS & shortcut keycap badges in ToolsSidebar
  const cssText = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.ok(cssText.includes('--vm-spring-tooltip'), 'index.css must define spring-physics tooltip curve');
  assert.ok(cssText.includes('vmTooltipBadgePop'), 'index.css must define vmTooltipBadgePop animation');
  const sidebarText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ToolsSidebar.tsx'), 'utf8');
  assert.ok(sidebarText.includes('vm-tooltip-pop'), 'ToolsSidebar must apply vm-tooltip-pop');
  assert.ok(sidebarText.includes('vm-tooltip-badge'), 'ToolsSidebar must apply vm-tooltip-badge');
  assert.ok(sidebarText.includes('hoveredTooltip.shortcut.split'), 'ToolsSidebar must split multi-key shortcut badges into keycaps');

  // 2. Vector Grid Generator Engine (lines, dots, crosshairs, isometric)
  const lineGrid = generateVectorGridObjects({
    x: 100,
    y: 120,
    width: 300,
    height: 300,
    pattern: 'lines',
    cols: 4,
    rows: 4,
    strokeColor: '#0F172A',
    strokeWidth: 1.5,
    dotRadius: 4,
    fillColor: '#38BDF8',
    includeBorder: true,
    layerId: 'layer_1',
  });
  assert.equal(lineGrid.rootGroup.type, 'group');
  assert.ok(lineGrid.elementCount >= 7, 'Line grid with border must include border rect + interior divider lines');

  const dotGrid = generateVectorGridObjects({
    x: 100,
    y: 120,
    width: 240,
    height: 240,
    pattern: 'dots',
    cols: 5,
    rows: 4,
    strokeColor: '#0F172A',
    strokeWidth: 1.5,
    dotRadius: 5,
    fillColor: '#38BDF8',
    includeBorder: false,
    layerId: 'layer_1',
  });
  const dotChildren = dotGrid.objects.filter((o) => o.type === 'ellipse');
  assert.equal(dotChildren.length, 20, '5x4 dot grid without border must generate 20 ellipse dots');

  const isoPreview = buildVectorGridPreviewPrimitives(300, 300, {
    pattern: 'isometric',
    cols: 6,
    rows: 6,
    dotRadius: 4,
    includeBorder: true,
  });
  assert.ok(isoPreview.lines.length > 12, 'Isometric pattern must emit clipped diagonal and horizontal lines');

  const crossPreview = buildVectorGridPreviewPrimitives(200, 200, {
    pattern: 'crosshairs',
    cols: 3,
    rows: 3,
    dotRadius: 4,
    includeBorder: true,
  });
  assert.equal(crossPreview.lines.length, 18, '3x3 crosshairs pattern must emit 18 perpendicular tick segments');

  // 3. Always-On Precision OSNAP + Dynamic Reference Lines
  const doc = createNewDocument({ name: 'RefSnap', width: 1000, height: 800, starterContent: false });
  const layerId = doc.layers[0].id;
  const rect = createVectorObject('rect', layerId, { x: 200, y: 150, width: 120, height: 80 });
  const line = createVectorObject('path', layerId, {
    x: 100,
    y: 300,
    width: 300,
    height: 1,
    pathData: {
      closed: false,
      points: [
        { id: 'p1', x: 0, y: 0, pointType: 'corner' },
        { id: 'p2', x: 300, y: 0, pointType: 'corner' },
      ],
    },
  });
  doc.objects[rect.id] = rect;
  doc.objects[line.id] = line;
  doc.layers[0].objectIds.push(rect.id, line.id);

  const artboard = doc.artboards[0];
  const view: ViewSettings = {
    zoom: 1,
    panX: 0,
    panY: 0,
    showRulers: true,
    showGuides: true,
    showSmartGuides: true,
    showGrid: false,
    snapToGrid: false,
    snapToPoint: true,
    snapToObject: true,
    snapEndpoints: true,
    snapMidpoints: true,
    snapCenters: true,
    snapIntersections: true,
    snapPerpendicular: true,
    snapVertices: true,
    polarEnabled: true,
    polarPreset: '30-45-60-75-90',
    showEdges: true,
    presentationMode: false,
  };
  const index = buildSnapGeometryIndex(doc, [], true);

  // Center OSNAP
  const centerRes = resolvePrecisionSnap({ cursor: { x: 262, y: 189 }, doc, artboard, view, index });
  assert.equal(centerRes.candidate?.kind, 'center');
  assert.deepEqual(centerRes.point, { x: 260, y: 190 });

  // Perpendicular OSNAP emits perpendicular normal & target-edge reference lines
  const perpRes = resolvePrecisionSnap({
    cursor: { x: 242, y: 302 },
    fromOrigin: { x: 240, y: 200 },
    doc,
    artboard,
    view,
    index,
  });
  assert.equal(perpRes.candidate?.kind, 'perpendicular');
  assert.ok(perpRes.referenceLines.some((r) => r.kind === 'perpendicular'));
  assert.ok(perpRes.referenceLines.some((r) => r.kind === 'extension'));

  // Object-Tracking Reference Line aligned vertically to rect left edge (x=200)
  const trackRes = resolvePrecisionSnap({ cursor: { x: 202, y: 420 }, doc, artboard, view, index });
  assert.equal(trackRes.snapped, true);
  assert.equal(trackRes.point.x, 200);
  assert.ok(trackRes.referenceLines.some((r) => r.kind === 'align-x'));

  // VectorCanvas wiring for freehand tools (pencil/paintbrush/blob-brush), hover OSNAP, reference lines, and vector-grid
  const canvasText = fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/VectorCanvas.tsx'), 'utf8');
  for (const token of [
    'snapRefLines',
    'data-snap-reference-lines="true"',
    'data-osnap-marker={kind}',
    "'vector-grid'",
    'generateVectorGridObjects',
    'buildVectorGridPreviewPrimitives',
    "drag.kind === 'freehand'",
    'freeSnap',
    "'paintbrush'",
    "'blob-brush'",
    "'pencil'",
  ]) {
    assert.ok(canvasText.includes(token), `VectorCanvas.tsx missing "${token}"`);
  }
});

test('Pillar 1 & 2: Non-Destructive Appearance Stack, 3D Extrude, Vector Brushes, Stroke Alignment & Seamless Patterns', () => {
  const baseRect = createVectorObject('rect', 'l1', {
    x: 40,
    y: 40,
    width: 120,
    height: 80,
    fill: createDefaultFill({ color: '#38BDF8' }),
    stroke: {
      ...createDefaultStroke({ color: '#0F172A', width: 4, align: 'outside' }),
      brush: { type: 'calligraphic', presetId: 'brush_calli_45', angle: 45, roundness: 0.35 },
    },
    liveEffects: [
      { id: 'fx1', enabled: true, type: 'offset-path', offset: 10 },
      { id: 'fx2', enabled: true, type: 'zigzag', amount: 4, detail: 3, smooth: true },
      { id: 'fx3', enabled: true, type: 'transform', copies: 2, dx: 20, dy: 15, scaleX: 1, scaleY: 1, rotate: 5 },
      { id: 'fx4', enabled: true, type: '3d-extrude', depth: 18, bevel: 2, angleDeg: 45, pitchDeg: 30, shadeIntensity: 0.8 },
    ],
  });

  const evaluated = evaluateObjectAppearanceStack(baseRect);
  assert.ok(evaluated.primaryPath.points.length >= 16, 'Zigzag + offset live effects must deform primaryPath');
  assert.equal(evaluated.transformCopies.length, 2, 'Transform live effect must emit 2 copies');
  assert.ok(evaluated.extrudeFacets.length >= 8, '3D Extrude live effect must generate shaded side facets');

  const expanded = expandAppearanceToVectorObjects(baseRect);
  assert.ok(expanded.length >= 10, 'Expand Appearance must convert extrude facets, brush ribbon, and transform copies');

  // Graphic Style extraction & builtins
  assert.ok(BUILTIN_GRAPHIC_STYLES.length >= 6);
  const extractedStyle = extractGraphicStyleFromObject(baseRect, 'My Custom Look');
  assert.equal(extractedStyle.name, 'My Custom Look');
  assert.equal(extractedStyle.liveEffects?.length, 4);

  // Vector Brushes (calligraphic, art, pattern, scatter)
  const pdLine = svgDToPathData('M 0 0 L 180 0');
  for (const preset of VECTOR_BRUSH_PRESETS.filter((p) => p.brush.type !== 'none')) {
    const shapes = buildBrushRenderPaths(pdLine, preset.brush, 8, 'seed_test');
    assert.ok(shapes.length >= 1, `Brush ${preset.id} must emit vector geometry`);
  }

  // Seamless Pattern Engine (brick-row, grid, hex, createPatternFromObjects)
  const brickPat = BUILTIN_PATTERNS.pat_polka_sky;
  const tileSize = resolvePatternTileSize(brickPat);
  assert.equal(tileSize.width, brickPat.width * 2);
  assert.equal(expandPatternPrimitivesForTileMode(brickPat).length, 5);
  const patSvg = renderPatternDefToSvg(brickPat, 'pat_test', 1.2, 15);
  assert.ok(patSvg.includes('<pattern id="pat_test"') && patSvg.includes('scale(1.2) rotate(15)'));

  const customPat = createPatternFromObjects([baseRect], 'Checker Tile', 'brick-col', 8);
  assert.ok(customPat && customPat.primitives.length === 1 && customPat.tileMode === 'brick-col');
});

test('Pillar 3 & 4: Live Paint Regions/Flood/Expand, Trim & Minus-Back, Path Precision Ops & Pro View Modes', () => {
  // Overlapping cross of two thin open paths / boxes forming closed Live Paint regions
  const boxA = createVectorObject('rect', 'l1', { x: 100, y: 100, width: 120, height: 120 });
  const boxB = createVectorObject('rect', 'l1', { x: 160, y: 100, width: 120, height: 120 });
  const lpData = buildLivePaintRegionsFromObjects([boxA, boxB], 'medium');
  assert.ok(lpData.regions.length >= 3, 'Intersecting rectangles must subdivide into 3 planar faces');

  const centerPt = { x: 190, y: 160 };
  const paintRes = paintLivePaintRegionAtPoint(lpData, centerPt, '#EC4899');
  assert.ok(paintRes.hitRegionId !== null, 'Flood fill should hit intersection region');
  const lpGroup = createVectorObject('group', 'l1', {
    x: 0,
    y: 0,
    width: 300,
    height: 300,
    livePaint: paintRes.updated,
  });
  const expandedLp = expandLivePaintGroupToObjects(lpGroup, [boxA, boxB]);
  assert.ok(expandedLp.some((o) => o.fill.color === '#EC4899'), 'Expanded Live Paint group must preserve painted face');

  // Pathfinder Trim & Minus Back
  const trimmed = runPathfinderOperation([boxA, boxB], 'trim');
  assert.ok(trimmed.length >= 1, 'Trim pathfinder must produce clipped non-overlapping results');
  const minusBack = runPathfinderOperation([boxA, boxB], 'minus-back');
  assert.equal(minusBack.length, 1, 'Minus-Back must subtract bottom shapes from frontmost shape');

  // Path Precision Ops: Join Open Objects, Average Anchors, Add Midpoints, Split Into Grid
  const seg1 = createVectorObject('path', 'l1', {
    x: 0,
    y: 0,
    width: 50,
    height: 10,
    pathData: {
      closed: false,
      points: [
        { id: 'a1', x: 0, y: 0, pointType: 'corner' },
        { id: 'a2', x: 50, y: 0, pointType: 'corner' },
      ],
    },
  });
  const seg2 = createVectorObject('path', 'l1', {
    x: 52,
    y: 0,
    width: 50,
    height: 10,
    pathData: {
      closed: false,
      points: [
        { id: 'b1', x: 0, y: 0, pointType: 'corner' },
        { id: 'b2', x: 50, y: 0, pointType: 'corner' },
      ],
    },
  });
  const joined = joinOpenObjects([seg1, seg2]);
  assert.ok(joined && joined.joinedPath.points.length === 4 && joined.width >= 100);

  const avgPd = averageAnchorPointsOnPath(
    {
      closed: false,
      points: [
        { id: 'p1', x: 10, y: 20, pointType: 'corner' },
        { id: 'p2', x: 30, y: 40, pointType: 'corner' },
      ],
    },
    [0, 1],
    'both'
  );
  assert.deepEqual(
    avgPd.points.map((p) => ({ x: p.x, y: p.y })),
    [
      { x: 20, y: 30 },
      { x: 20, y: 30 },
    ]
  );

  const sq = shapeToPathData(boxA);
  const midAdded = addMidpointAnchorsToPath(sq);
  assert.equal(midAdded.points.length, 8, 'Closed 4-point path with midpoints added must have 8 anchors');

  const gridSplit = splitObjectBoundsIntoGrid(boxA, 2, 3, 6);
  assert.equal(gridSplit.length, 6, '2x3 grid split must return 6 cells');

  // Pro View Modes + Multi-level Isolation UI wiring check
  const canvasText = fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(canvasText.includes("viewMode === 'outline'") && canvasText.includes("viewMode === 'overprint'"));
  assert.ok(canvasText.includes('Isolation Mode Breadcrumb Bar') && canvasText.includes('chain.unshift(cur)'));
  const menuText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(menuText.includes('Ctrl+Y') && menuText.includes('Outline Mode'));
});

test('Pillar 5, 6 & 7: Global Swatches, Recolor Artwork, ICC/Ink Plates, Editorial Text, Puppet Warp, Actions & EPS Round-Trip', () => {
  // 1. Global Swatch Live Propagation & Recolor Artwork
  const doc = createNewDocument({ name: 'Universal Pro', width: 800, height: 600, starterContent: false });
  const lyr = doc.layers[0].id;
  doc.swatches.push({ id: 'sw_brand', name: 'Brand Sky', color: '#38BDF8', isGlobal: true });
  const r1 = createVectorObject('rect', lyr, {
    x: 40,
    y: 40,
    width: 120,
    height: 80,
    fill: { ...createDefaultFill({ color: '#38BDF8' }), globalSwatchId: 'sw_brand' },
    overprintFill: true,
  });
  const r2 = createVectorObject('ellipse', lyr, {
    x: 200,
    y: 40,
    width: 100,
    height: 100,
    stroke: createDefaultStroke({ color: '#38BDF8', width: 3 }),
  });
  doc.objects[r1.id] = r1;
  doc.objects[r2.id] = r2;
  doc.layers[0].objectIds.push(r1.id, r2.id);

  const propCount = propagateGlobalSwatchToDoc(doc, 'sw_brand', '#38BDF8', '#EC4899');
  assert.ok(propCount >= 2, 'Global swatch update must propagate across all linked/matching objects');
  assert.equal(doc.objects[r1.id].fill.color, '#EC4899');
  assert.equal(doc.objects[r2.id].stroke.color, '#EC4899');

  const extracted = extractColorsFromTargets(doc, [r1.id, r2.id]);
  assert.ok(extracted.some((u) => u.hex === '#EC4899'));
  const rotatedMap = buildHueRotatedColorMap(['#EC4899'], 120, 0, 0);
  applyColorMapToDoc(doc, rotatedMap, [r1.id]);
  assert.notEqual(doc.objects[r1.id].fill.color, '#EC4899');

  // 2. ICC Profiles & Ink Separations
  assert.ok(ICC_PROFILES.length >= 4);
  const cmykSwop = hexToCmykWithProfile('#000000', 'swop-v2');
  assert.ok(cmykSwop.totalInk >= 90);
  const inkSep = analyzeDocumentInkSeparations(
    [
      { hex: '#EC4899' },
      { hex: '#E4002B', isSpot: true, spotName: 'Pantone 185 C' },
    ],
    'swop-v2'
  );
  assert.equal(inkSep.plates.length, 5, 'Should return CMYK + 1 Spot plate');

  // 3. Editorial Typography: Bullet formatting, Threaded Text Frames & Text Wrap Obstruction
  assert.equal(formatTextWithListStyle('Alpha\nBeta', 'bullet'), '• Alpha\n• Beta');
  assert.equal(formatTextWithListStyle('One\nTwo', 'numbered'), '1. One\n2. Two');

  const tf1 = createVectorObject('text', lyr, {
    x: 40,
    y: 220,
    width: 140,
    height: 45,
    fontSize: 16,
    lineHeight: 1.3,
    text: 'Editorial multi-frame threaded layout continues seamlessly into the second linked column frame.',
  });
  const tf2 = createVectorObject('text', lyr, {
    x: 200,
    y: 220,
    width: 140,
    height: 90,
    fontSize: 16,
    lineHeight: 1.3,
    threadedPrevId: tf1.id,
  });
  tf1.threadedNextId = tf2.id;
  doc.objects[tf1.id] = tf1;
  doc.objects[tf2.id] = tf2;
  const threaded = computeThreadedTextLayout(doc, tf1.id);
  assert.ok(threaded[tf1.id].lines.length >= 1 && threaded[tf2.id].lines.length >= 1, 'Overflow text must flow into second threaded frame');

  const wrapBlocker = createVectorObject('rect', lyr, {
    x: 40,
    y: 220,
    width: 60,
    height: 50,
    textWrap: { enabled: true, offset: 8 },
  });
  const wrappedLines = layoutTextWithWrapObstructions(tf1, [tf1, wrapBlocker]);
  assert.ok(wrappedLines[0].xOffset >= 60, 'Text Wrap obstruction must push line xOffset past blocker box');

  // 4. Puppet Warp Mesh Pin Deformation
  const warpSq = svgDToPathData('M 0 0 L 100 0 L 100 100 L 0 100 Z');
  const warped = deformPathWithPuppetPins(warpSq, [
    { id: 'pin_tl', origX: 0, origY: 0, x: 0, y: 0 },
    { id: 'pin_br', origX: 100, origY: 100, x: 145, y: 130 },
  ]);
  assert.ok(warped.points[2].x > 135 && warped.points[0].x < 5, 'Puppet pins must anchor pinned vertex while smoothly pulling dragged vertex');

  // 5. Actions Macro Recorder Playback
  const actionTarget = createVectorObject('rect', lyr, { x: 300, y: 300, width: 80, height: 80 });
  doc.objects[actionTarget.id] = actionTarget;
  const touched = executeActionMacroOnDoc(doc, BUILTIN_ACTIONS[0], [actionTarget.id]);
  assert.equal(touched, 1);
  assert.equal(doc.objects[actionTarget.id].stroke.color, '#FFFFFF');
  assert.equal(doc.objects[actionTarget.id].effects.dropShadow?.enabled, true);

  // 6. EPS / PostScript Export & Import Round-Trip
  const epsDoc = createNewDocument({ name: 'EPS Deck', width: 500, height: 400, starterContent: false });
  const epsRect = createVectorObject('rect', epsDoc.layers[0].id, {
    x: 50,
    y: 60,
    width: 140,
    height: 90,
    fill: createDefaultFill({ color: '#0EA5E9' }),
  });
  epsDoc.objects[epsRect.id] = epsRect;
  epsDoc.layers[0].objectIds.push(epsRect.id);
  const epsOut = serializeArtboardToEps(epsDoc, epsDoc.artboards[0]);
  assert.ok(epsOut.startsWith('%!PS-Adobe-3.0 EPSF-3.0') && epsOut.includes('moveto') && epsOut.includes('fill'));
  const epsImported = importEpsToObjects(epsOut, epsDoc.layers[0].id);
  assert.equal(epsImported.length, 1);
  assert.ok(Math.abs(epsImported[0].width - 140) < 2 && Math.abs(epsImported[0].height - 90) < 2);
});

test('Universal Studio Suite: Live Repeat, Intertwine, Spine Blend, 7-Type Graph, Liquify, Dimension, Press PDF/X-4 & AI Round-Trip, Scripts & Handoff', async () => {
  const doc = createNewDocument({ name: 'Universal Studio Deck', width: 1000, height: 800, starterContent: false });
  doc.colorMode = 'CMYK';
  doc.bleed = 9;
  const lyr = doc.layers[0].id;

  // 1. Live Repeat Radial & Expand
  const petal = createVectorObject('ellipse', lyr, { x: 200, y: 200, width: 30, height: 60, fill: createDefaultFill({ color: '#0EA5E9' }) });
  const repGroup = createVectorObject('group', lyr, {
    name: 'Radial Repeat',
    x: 200,
    y: 200,
    width: 30,
    height: 60,
    childrenIds: [petal.id],
    repeatMode: 'radial',
    repeatCount: 6,
    repeatRadius: 90,
  });
  petal.parentId = repGroup.id;
  doc.objects[petal.id] = petal;
  doc.objects[repGroup.id] = repGroup;
  const insts = computeRepeatInstanceTransforms(repGroup);
  assert.equal(insts.length, 6);
  const expandedRep = expandRepeatGroupToObjects(doc, repGroup);
  assert.equal(expandedRep.length, 6, 'Expand Repeat must materialize 6 standalone cloned copies');

  // 2. Intertwine Overlapping Paths
  const pathA = createVectorObject('path', lyr, {
    x: 100,
    y: 100,
    width: 120,
    height: 120,
    pathData: svgDToPathData('M 0 60 L 120 60'),
    stroke: createDefaultStroke({ color: '#EF4444', width: 12 }),
    fill: createDefaultFill({ type: 'none' }),
  });
  const pathB = createVectorObject('path', lyr, {
    x: 100,
    y: 100,
    width: 120,
    height: 120,
    pathData: svgDToPathData('M 60 0 L 60 120'),
    stroke: createDefaultStroke({ color: '#3B82F6', width: 12 }),
    fill: createDefaultFill({ type: 'none' }),
  });
  const itGroup = createVectorObject('group', lyr, {
    x: 100,
    y: 100,
    width: 120,
    height: 120,
    childrenIds: [pathA.id, pathB.id],
  });
  doc.objects[pathA.id] = pathA;
  doc.objects[pathB.id] = pathB;
  doc.objects[itGroup.id] = itGroup;
  const crossings = detectGroupPathCrossings(doc, itGroup);
  assert.ok(crossings.length >= 1 && Math.abs(crossings[0].x - 160) < 5 && Math.abs(crossings[0].y - 160) < 5);

  // 3. Live Blend along Spine
  const spine = createVectorObject('path', lyr, {
    x: 50,
    y: 350,
    width: 300,
    height: 80,
    pathData: svgDToPathData('M 0 40 C 100 -40 200 120 300 40'),
  });
  const blendSteps = generateBlendObjectsAlongSpine(petal, pathA, spine, 4, lyr, { alignToPath: true, reverseOrder: false });
  assert.equal(blendSteps.length, 4);
  assert.equal(blendSteps[0].blendGroup?.spinePathId, spine.id);

  // 4. 7-Type Data Graphing Engine & CSV/TSV Parser
  const parsedCsv = parseDelimitedGraphData('Month, Mobile, Web\nJan, 30, 50\nFeb, 45, 70\nMar, 60, 80');
  assert.equal(parsedCsv.labels.length, 3);
  assert.equal(parsedCsv.multiSeries.length, 2);
  for (const chartType of ['bar', 'stacked-bar', 'line', 'area', 'donut', 'pie', 'scatter'] as const) {
    const chartObjs = createRichDataGraphObjects(
      { chartType, labels: parsedCsv.labels, values: parsedCsv.values, multiSeries: parsedCsv.multiSeries, seriesNames: parsedCsv.seriesNames },
      lyr,
      { x: 40, y: 40, width: 240, height: 160 }
    );
    assert.ok(chartObjs.length >= 2 && chartObjs[0].graphData?.chartType === chartType);
  }

  // 5. Liquify Brush, Envelope Distort, 3D Revolve & 3D Inflate
  const sqPath = svgDToPathData('M 0 0 L 100 0 L 100 100 L 0 100 Z');
  const ellipsePath = shapeToPathData(createVectorObject('ellipse', lyr, { x: 0, y: 0, width: 100, height: 100 }));
  const liquified = applyLiquifyBrushToPath(ellipsePath, { x: 50, y: 50 }, 80, 'twirl', 0.6);
  assert.ok(liquified.points.length >= 16 && liquified.points.some((p) => Math.hypot(p.x - 50, p.y - 50) > 40), 'Liquify twirl must subdivide and deform contour');
  const enveloped = applyEnvelopeDistortToPath(sqPath, { enabled: true, mode: 'warp', preset: 'arc', bend: 0.4, horizontalDistort: 0.1, verticalDistort: -0.1 });
  assert.ok(enveloped.points.some((p) => p.y < -2 || p.y > 102), 'Envelope arc distort must curve horizontal bounds');
  const revolveFacets = compute3DRevolveFacets(sqPath, '#0EA5E9', 360, 12, 8, 0.75);
  assert.ok(revolveFacets.length >= 8);
  const inflateLayers = compute3DInflateLayers(sqPath, '#10B981', 16, 0.85, -45, 0.75);
  assert.equal(inflateLayers.length, 5);

  // 6. Live Dimension Annotations
  const dimObj = createLiveDimensionObject(lyr, 100, 100, 200, 100, 'mm');
  assert.equal(dimObj.dimensionData?.unit, 'mm');
  assert.ok(dimObj.name.includes('mm'));

  // 7. OpenType Feature Styles & Font Metadata
  const fontMeta = await inspectOpenTypeFontMetadata('Plus Jakarta Sans', 400, 24);
  assert.ok(fontMeta.totalGlyphs > 0 && fontMeta.glyphs.length > 0);
  const txtObj = createVectorObject('text', lyr, {
    text: 'OpenType',
    openTypeFeatures: { smallCaps: true, oldstyleNums: true, ligatures: true, stylisticSet: 2 },
    fontVariationAxes: { wght: 650 },
  });
  const styleStr = buildFontFeatureStyleStrings(txtObj);
  assert.equal(styleStr.fontVariantCaps, 'small-caps');
  assert.ok(styleStr.fontFeatureSettings?.includes('"ss02" 1'));
  assert.ok(styleStr.fontVariationSettings?.includes('"wght" 650'));

  // 8. JS Macro Scripting Sandbox & Developer Handoff Code
  const scriptRes = runVectorMasterScript(`setFill(allObjects()[0], '#EC4899'); log('done');`, doc, []);
  assert.ok(scriptRes.touchedCount >= 1 && scriptRes.logs.includes('done'));
  const tsxCode = generateDeveloperHandoffCode(doc, [petal.id], 'react-tsx');
  const cssTokens = generateDeveloperHandoffCode(doc, [petal.id], 'css-tokens');
  assert.ok(tsxCode.includes('export const VectorGraphic') && cssTokens.includes('--vm-color-'));

  // 9. PDF/X-4 CMYK + Spot Separation + Lossless .AI Round-Trip
  doc.swatches.push({ id: 'sw_spot_1', name: 'PANTONE 286 C', color: '#0032A0', isSpot: true });
  doc.objects[petal.id].opacityMask = { enabled: true, mode: 'luminance', invert: false, clip: true, gradientAngle: 45, startOpacity: 1, endOpacity: 0 };
  doc.layers[0].objectIds.push(petal.id);
  const pdfBytes = buildPressVectorPdfBytes(doc, [], false, { bleedBox: true }, { embedVmpRoundTrip: true });
  const pdfText = new TextDecoder().decode(pdfBytes);
  assert.ok(
    pdfText.startsWith('%PDF-1.5') &&
      pdfText.includes('/Separation') &&
      pdfText.includes('/DeviceCMYK') &&
      pdfText.includes('/TrimBox') &&
      pdfText.includes('/BleedBox') &&
      pdfText.includes('%VM_DOC_B64:')
  );
  const roundTrip = extractEmbeddedVmpFromAiBuffer(new Uint8Array(pdfBytes).buffer);
  assert.ok(roundTrip && roundTrip.name === 'Universal Studio Deck');
});

test('Vertex Editing Control: Point Type, Handles, Nudge, Align/Distribute, Topology & Batch Delete', () => {
  // 1. Base square path (4 vertices)
  let sq = svgDToPathData('M 0 0 L 100 0 L 100 100 L 0 100 Z');
  assert.equal(sq.points.length, 4);

  // Convert vertex 1 to smooth -> generates collinear tangent handles
  sq = setAnchorPointTypeOnPath(sq, 1, 'smooth');
  assert.equal(sq.points[1].pointType, 'smooth');
  assert.ok(sq.points[1].inHandle && sq.points[1].outHandle, 'Smooth conversion must synthesize handles if retracted');

  // Update vertex 1 outHandle under symmetric mode -> mirrors inHandle automatically
  sq = updateAnchorVertexOnPath(sq, 1, {
    pointType: 'symmetric',
    outHandle: { dx: 18, dy: 24 },
  });
  assert.equal(sq.points[1].pointType, 'symmetric');
  assert.deepEqual(sq.points[1].outHandle, { dx: 18, dy: 24 });
  assert.deepEqual(sq.points[1].inHandle, { dx: -18, dy: -24 });

  // Retract handles -> resets to corner with null handles
  sq = retractAnchorHandlesOnPath(sq, [1]);
  assert.equal(sq.points[1].pointType, 'corner');
  assert.equal(sq.points[1].inHandle, undefined);
  assert.equal(sq.points[1].outHandle, undefined);

  // 2. Nudge selected vertices
  const nudged = nudgeAnchorPointsOnPath(sq, [0, 1], 12, -8);
  assert.equal(nudged.points[0].x, 12);
  assert.equal(nudged.points[0].y, -8);
  assert.equal(nudged.points[1].x, 112);
  assert.equal(nudged.points[1].y, -8);
  assert.equal(nudged.points[2].x, 100); // untouched

  // 3. Multi-vertex Align & Distribute
  const poly5 = svgDToPathData('M 10 20 L 40 80 L 70 10 L 130 90 L 10 120 Z');
  const alignedLeft = alignAnchorPointsOnPath(poly5, [1, 2, 3], 'left');
  assert.equal(alignedLeft.points[1].x, 40);
  assert.equal(alignedLeft.points[2].x, 40);
  assert.equal(alignedLeft.points[3].x, 40);

  const distH = distributeAnchorPointsOnPath(poly5, [1, 2, 3], 'horizontal');
  // x values 40, 70, 130 sorted => 40, 85, 130
  assert.equal(distH.points[2].x, 85);

  // 4. Reverse, Set First Vertex, Open/Close, Split at Vertex, Batch Delete
  const withHandle = updateAnchorVertexOnPath(sq, 0, { outHandle: { dx: 15, dy: 5 } });
  const reversed = reversePathDirection(withHandle);
  assert.equal(reversed.points[0].x, withHandle.points[3].x);
  assert.deepEqual(reversed.points[3].inHandle, { dx: 15, dy: 5 });

  const rotatedStart = setFirstVertexOnPath(sq, 2);
  assert.equal(rotatedStart.points[0].x, 100);
  assert.equal(rotatedStart.points[0].y, 100);

  const opened = togglePathClosed(sq);
  assert.equal(opened.closed, false);
  const reclosed = togglePathClosed(opened);
  assert.equal(reclosed.closed, true);

  // Split closed path at vertex 1 -> 1 open contour starting & ending around vertex 1
  const splitClosed = splitPathAtVertex(sq, 1);
  assert.equal(splitClosed.length, 1);
  assert.equal(splitClosed[0].closed, false);
  assert.equal(splitClosed[0].points.length, 5);

  // Split open path at interior vertex -> 2 open contours
  const splitOpen = splitPathAtVertex(opened, 2);
  assert.equal(splitOpen.length, 2);
  assert.equal(splitOpen[0].points.length, 3);
  assert.equal(splitOpen[1].points.length, 2);

  // Batch delete preserves minimum 2 vertices
  const batchDel = deleteSelectedAnchorsOnPath(poly5, [1, 3]);
  assert.equal(batchDel.points.length, 3);

  // 5. UI & App Wiring Checks
  const canvasText = fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(canvasText.includes('Floating Vertex Editing Control HUD') && canvasText.includes('onUpdateSelectedVertex'), 'VectorCanvas must render Floating Vertex Editing HUD');

  const coreText = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/CoreDesignPanels.tsx'), 'utf8');
  assert.ok(coreText.includes('Vertex &amp; Anchor Control') && coreText.includes('onAlignSelectedAnchors'), 'PropertiesPanel must render Vertex & Anchor Control section');

  const menuText = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(menuText.includes("activeTool === 'direct-select'") && menuText.includes('vertex:symmetric'), 'TitleMenuBar must expose Direct Selection vertex quick actions');

  const appText = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(appText.includes('editor.nudgeSelectedAnchors') && appText.includes('editor.deleteSelectedAnchors'), 'App.tsx must wire vertex keyboard nudging and multi-vertex deletion');
});

test('Windows & Android Full Toolset (46 Tools) & Full 21-Panel Parity Verification', () => {
  const root = process.cwd();
  const canvasText = fs.readFileSync(path.resolve(root, 'src/canvas/VectorCanvas.tsx'), 'utf8');
  const appText = fs.readFileSync(path.resolve(root, 'src/App.tsx'), 'utf8');
  const rightDockText = fs.readFileSync(path.resolve(root, 'src/panels/RightDockPanels.tsx'), 'utf8');
  const mobileText = fs.readFileSync(path.resolve(root, 'src/components/MobileWorkspace.tsx'), 'utf8');

  // 1. Every leaf tool must have a concrete canvas handler
  assert.ok(ALL_TOOLS.length >= 46, 'Expected complete vector studio toolset');
  for (const tool of ALL_TOOLS) {
    assert.ok(
      canvasText.includes(`'${tool.id}'`),
      `VectorCanvas.tsx must handle tool "${tool.id}"`
    );
  }

  // Group drill-down includes sculptural & typography tools
  assert.ok(
    canvasText.includes("activeTool === 'touch-type'") &&
      canvasText.includes("activeTool === 'liquify'") &&
      canvasText.includes("activeTool === 'puppet-warp'"),
    'VectorCanvas hitTestWorld must target children inside groups for touch-type, liquify, and puppet-warp'
  );

  // Rulers overlay must not be blocked on touch/Android layouts when view.showRulers is enabled
  assert.equal(
    canvasText.includes('view.showRulers && !isTouchLayout'),
    false,
    'RulersOverlay must render on touch/Android devices whenever view.showRulers is enabled'
  );
  assert.ok(canvasText.includes('Undo Pt') && canvasText.includes('Finish Open'), 'Touch Pen finish HUD must expose Undo Pt and Finish Open');

  // 2. All 21 panels must exist in Desktop RightDockPanels, App renderMobilePanel, and MobileWorkspace
  const allPanels = [
    'properties',
    'layers',
    'color',
    'swatches',
    'stroke',
    'appearance',
    'graphic-styles',
    'align',
    'pathfinder',
    'gradient',
    'transform',
    'character',
    'paragraph',
    'artboards',
    'history',
    'assets',
    'actions',
    'links',
    'export',
    'doc-info',
    'ai-assistant',
  ];
  for (const pid of allPanels) {
    assert.ok(rightDockText.includes(`'${pid}'`), `RightDockPanels must support panel "${pid}"`);
    assert.ok(appText.includes(`'${pid}'`), `App renderMobilePanel must support panel "${pid}"`);
    if (pid !== 'paragraph') {
      assert.ok(mobileText.includes(`'${pid}'`), `MobileWorkspace must expose UI entry for panel "${pid}"`);
    }
  }
  assert.ok(mobileText.includes('Print PDF') && mobileText.includes('Save .VMP'), 'MobileWorkspace must provide Print PDF and Save .VMP actions');
});

test('Multi-Format Export (9 Formats) + Windows Electron & Android Native Save/Open Bridges', () => {
  const doc = createNewDocument({ name: 'Cross Platform Deck', width: 800, height: 600, artboardCount: 2 });
  const allFormats = ['svg', 'png', 'jpg', 'webp', 'pdf', 'eps', 'ai', 'dxf', 'vmp'] as const;

  const plan = buildBatchExportPlan(doc, 'brand-kit', [...allFormats]);
  // 2 artboards x 5 per-artboard formats (svg, png, jpg, webp, eps) + 4 doc-level (pdf, ai, dxf, vmp) = 14
  assert.equal(plan.length, 14);
  for (const fmt of allFormats) {
    assert.ok(
      plan.some((item) => item.format === fmt && item.filename.endsWith(`.${fmt}`)),
      `Batch export plan must generate .${fmt} files`
    );
  }

  // EPS, DXF, SVG, AI round-trip, & Developer Handoff outputs
  const eps = serializeArtboardToEps(doc, doc.artboards[0]);
  assert.ok(eps.startsWith('%!PS-Adobe-3.0 EPSF-3.0'));
  const dxf = serializeDocumentToDxf(doc);
  assert.ok(dxf.includes('ENTITIES') && dxf.includes('EOF'));
  const aiBytes = buildPressVectorPdfBytes(doc, [], false, undefined, { embedVmpRoundTrip: true });
  const aiAb = aiBytes.buffer.slice(aiBytes.byteOffset, aiBytes.byteOffset + aiBytes.byteLength) as ArrayBuffer;
  const aiRoundTrip = extractEmbeddedVmpFromAiBuffer(aiAb);
  assert.equal(aiRoundTrip?.name, 'Cross Platform Deck');
  assert.ok(generateDeveloperHandoffCode(doc, [], 'react-tsx').includes('export const VectorGraphic'));
  assert.ok(generateDeveloperHandoffCode(doc, [], 'css-tokens').includes(':root'));

  // Verify Windows Electron IPC & Android native Downloads/FileProvider bridge wiring
  const root = process.cwd();
  const mainCjs = fs.readFileSync(path.resolve(root, 'desktop/main.cjs'), 'utf8');
  const preloadCjs = fs.readFileSync(path.resolve(root, 'desktop/preload.cjs'), 'utf8');
  const androidCfg = fs.readFileSync(path.resolve(root, 'scripts/configure-android.mjs'), 'utf8');
  const exportEng = fs.readFileSync(path.resolve(root, 'src/export/exportEngine.ts'), 'utf8');

  assert.ok(mainCjs.includes('requestSingleInstanceLock') && mainCjs.includes("ipcMain.handle('vm:open-file-dialog'"));
  assert.ok(mainCjs.includes('silentIfKnown') && mainCjs.includes('canceled: true'));
  assert.ok(preloadCjs.includes('openFileDialog') && preloadCjs.includes('resetVmpPath'));
  assert.ok(androidCfg.includes('VectorMasterStorageBridge') && androidCfg.includes('MediaStore.Downloads') && androidCfg.includes('VectorMasterAndroid'));
  assert.ok(exportEng.includes('VectorMasterAndroid') && exportEng.includes('if (res.canceled)'));
});

test('React Effect Update-Loop Guards (RightDockPanels, App Tab Sync, Canvas ResizeObserver)', () => {
  const root = process.cwd();
  const rightDockText = fs.readFileSync(path.resolve(root, 'src/panels/RightDockPanels.tsx'), 'utf8');
  const appText = fs.readFileSync(path.resolve(root, 'src/App.tsx'), 'utf8');
  const canvasText = fs.readFileSync(path.resolve(root, 'src/canvas/VectorCanvas.tsx'), 'utf8');
  const advText = fs.readFileSync(path.resolve(root, 'src/panels/AdvancedPanels.tsx'), 'utf8');

  assert.ok(
    rightDockText.includes('lastHandledFocusNonceRef') &&
      rightDockText.includes('[props.panelFocusNonce, props.activeRightPanel]'),
    'RightDockPanels focus effect must gate on lastHandledFocusNonceRef and avoid depending on props.onToggleCollapse/props.collapsed'
  );
  assert.ok(
    appText.includes('current.doc === editor.doc') && appText.includes('return prev;'),
    'App tab sync effect must bail out without allocating when tab snapshot references are unchanged'
  );
  assert.ok(
    canvasText.includes('Math.abs(prev.width - nextW) < 0.01 && Math.abs(prev.height - nextH) < 0.01'),
    'VectorCanvas ResizeObserver must bail out when viewport dimensions have not changed'
  );
  assert.ok(
    advText.includes('prev.filename === nextName ? prev'),
    'ExportPanel filename sync effect must bail out when slug is unchanged'
  );

  const modalText = fs.readFileSync(path.resolve(root, 'src/components/PresetTemplateModal.tsx'), 'utf8');
  const earlyReturnIdx = modalText.indexOf('if (!isOpen) return null;');
  assert.ok(earlyReturnIdx > -1, 'PresetTemplateModal must have early return when closed');
  const afterReturn = modalText.slice(earlyReturnIdx);
  assert.ok(
    !/\b(useState|useEffect|useMemo|useCallback|useRef)\s*\(/.test(afterReturn),
    'PresetTemplateModal must not call any React hooks after if (!isOpen) return null;'
  );
});

test('100+ Offline Universal Editable Templates (>=10 Per Category, Multi-Artboard, Thumbnails)', () => {
  assert.ok(
    DESIGN_TEMPLATES.length >= 100,
    `Expected at least 100 offline templates, got ${DESIGN_TEMPLATES.length}`
  );
  assert.ok(DOCUMENT_PRESETS.length >= 30, `Expected expanded document presets, got ${DOCUMENT_PRESETS.length}`);

  const ids = new Set<string>();
  const categoryCounts = new Map<string, number>();

  for (const tpl of DESIGN_TEMPLATES) {
    assert.ok(!ids.has(tpl.id), `Duplicate template id detected: ${tpl.id}`);
    ids.add(tpl.id);
    categoryCounts.set(tpl.category, (categoryCounts.get(tpl.category) ?? 0) + 1);

    const doc = tpl.build();
    const objs = Object.values(doc.objects);
    assert.ok(doc.artboards.length >= 1, `${tpl.id} must create at least one artboard`);
    assert.ok(objs.length >= 4, `${tpl.id} must contain rich editable objects`);
    assert.ok(
      objs.some((o) => o.type === 'text' && (o.text ?? '').trim().length > 0),
      `${tpl.id} must include editable text objects`
    );
    for (const o of objs) {
      assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y) && o.width >= 1 && o.height >= 1);
    }
    const thumbUrl = getTemplateThumbnailUrl(tpl);
    assert.ok(thumbUrl.startsWith('data:image/svg+xml;charset=utf-8,'), `${tpl.id} must produce SVG thumbnail URL`);
  }

  const requiredTenPlusCategories = [
    'Visiting Card',
    'ID Card',
    'Leaflet & Flyer',
    'Brochure',
    'Booklet & Catalog',
    'Banner',
    'Certificate',
    'Invoice & Stationery',
    'Social Media & YouTube',
    'Poster & Invitation',
    'Logo, Packaging & Apparel',
  ];

  for (const cat of requiredTenPlusCategories) {
    const count = categoryCounts.get(cat) ?? 0;
    assert.ok(count >= 10, `Category "${cat}" expected >= 10 presets, got ${count}`);
  }

  const booklets = DESIGN_TEMPLATES.filter((t) => t.category === 'Booklet & Catalog');
  assert.ok(
    booklets.every((b) => b.build().artboards.length >= 2),
    'Booklet & Catalog templates must build multi-artboard cover + spread documents'
  );
  const brochures = DESIGN_TEMPLATES.filter((t) => t.category === 'Brochure');
  assert.ok(
    brochures.every((b) => b.build().artboards.length >= 2),
    'Brochure templates must build 2-artboard outside & inside spreads'
  );
});

test('PresetTemplateModal Interactive Preview, Use Template Action & Category Filter Tabs', () => {
  const root = process.cwd();
  const modalText = fs.readFileSync(path.resolve(root, 'src/components/PresetTemplateModal.tsx'), 'utf8');

  // Rules of Hooks safety
  const earlyReturnIdx = modalText.indexOf('if (!isOpen) return null;');
  assert.ok(earlyReturnIdx > -1);
  assert.ok(
    !/\b(useState|useEffect|useMemo|useCallback|useRef)\s*\(/.test(modalText.slice(earlyReturnIdx)),
    'No React hooks may be called after if (!isOpen) return null;'
  );

  // Exact button label & interactive preview features
  assert.ok(modalText.includes('Use Template'), 'Card and preview must expose a quick Use Template button');
  assert.ok(!modalText.includes('Use &amp; Edit Template'), 'Legacy button label should be replaced with Use Template');
  assert.ok(modalText.includes('Interactive preview for'), 'Modal must render an interactive template preview lightbox');
  assert.ok(modalText.includes('serializeArtboardToSvg'), 'Interactive preview must render real vector SVG per artboard');
  assert.ok(modalText.includes('previewArtboardIndex'), 'Preview lightbox must support multi-artboard page switching');
  assert.ok(modalText.includes('previewZoom'), 'Preview lightbox must support zoom controls');

  // Prioritized category filter tabs & search clear controls
  assert.ok(modalText.includes("'Visiting Card'"), 'Filter tabs must include Visiting Card');
  assert.ok(modalText.includes("'ID Card'"), 'Filter tabs must include ID Card');
  assert.ok(modalText.includes("'Booklet & Catalog'"), 'Filter tabs must include Booklet & Catalog');
  assert.ok(modalText.includes("'Banner'"), 'Filter tabs must include Banner');
  assert.ok(modalText.includes('role="tablist"'), 'Category filter bar must expose tablist semantics');
  assert.ok(modalText.includes('Clear template search'), 'Template search must expose a clear button');
  assert.ok(modalText.includes('Clear preset search'), 'Blank preset search must expose a clear button');
  assert.ok(modalText.includes('referrerPolicy="no-referrer"'), 'Preview images must include referrerPolicy="no-referrer"');
  assert.ok(modalText.includes('matchesTemplateQuery'), 'Search must support plural-aware multi-token matching');
  assert.ok(modalText.includes('getCardArtboardThumbUrl'), 'Multi-page cards must support inline page-flip thumbnail previews');
  assert.ok(modalText.includes('QUICK_TEMPLATE_LINKS'), 'Blank preset view must offer quick template category shortcuts');
});

test('CI APK/EXE Hardening, Offline Fonts, Template Fill, Brand Kit, Photo Crop, CSV Merge & Print Imposition', async () => {
  const root = process.cwd();
  const ebYml = fs.readFileSync(path.resolve(root, 'electron-builder.yml'), 'utf8');
  assert.ok(ebYml.includes('signAndEditExecutable: false'), 'electron-builder.yml must use valid signAndEditExecutable: false');
  assert.ok(!ebYml.includes('signExecutable:'), 'electron-builder.yml must not contain invalid win.signExecutable key');

  const wfText = fs.readFileSync(path.resolve(root, '.github/workflows/build-apk-and-exe.yml'), 'utf8');
  assert.ok(wfText.includes('softprops/action-gh-release@v3'), 'Workflow must use non-deprecated softprops/action-gh-release@v3');
  assert.ok(wfText.includes('@capacitor/core@7.1.0'), 'Capacitor Android version must be pinned');
  assert.ok(wfText.includes('electron@35.1.5'), 'Electron version must be pinned');
  assert.ok(wfText.includes('--warning-mode=summary'), 'Gradle builds must emit readable summary warnings');

  const cssText = fs.readFileSync(path.resolve(root, 'src/index.css'), 'utf8');
  for (const fam of ['DM Sans', 'Inter', 'Montserrat', 'Poppins', 'Space Grotesk', 'Playfair Display', 'Merriweather', 'Lora', 'Noto Sans Bengali', 'JetBrains Mono']) {
    assert.ok(cssText.includes(`font-family: "${fam}"`), `Offline @font-face must bind "${fam}" locally`);
  }
  for (const f of ['NotoSans-Regular.ttf', 'NotoSans-Bold.ttf', 'NotoSansBengali-Regular.ttf', 'NotoSansBengali-Bold.ttf', 'DejaVuSerif.ttf', 'JetBrainsMono-Regular.ttf']) {
    assert.ok(fs.existsSync(path.resolve(root, 'public/fonts', f)), `Bundled offline font missing: ${f}`);
  }

  const fillEng = await import('../src/engine/templateFillEngine');
  const impEng = await import('../src/engine/batchImpositionEngine');

  // 1. Visiting card Fill & Replace + Brand Kit
  const vc = DESIGN_TEMPLATES.find((t) => t.category === 'Visiting Card');
  assert.ok(vc, 'Expected at least one Visiting Card template');
  const vcDoc = vc!.build();
  const fields = fillEng.extractTemplateFields(vcDoc);
  assert.ok(fields.length >= 2, 'Visiting card must expose editable text fields');
  const updatedVc = fillEng.applyFieldUpdatesToDoc(vcDoc, { [fields[0].objectId]: 'REPLACED NAME' });
  assert.equal(updatedVc.objects[fields[0].objectId].text, 'REPLACED NAME');

  const kitRes = fillEng.applyBrandKitToDoc(
    vcDoc,
    {
      ...fillEng.DEFAULT_BRAND_KIT,
      companyName: 'Mosaddaq Labs',
      personName: 'Mosaddaq',
      phone: '+880 1700-000000',
      email: 'team@mosaddaq.dev',
      website: 'mosaddaq.dev',
    },
    { applyColors: true, applyLogo: false }
  );
  assert.ok(kitRes.updatedFields >= 1, 'Brand Kit must populate matching template fields');

  // 2. Photo slot crop/mask SVG wrapping
  const maskedUrl = fillEng.buildMaskedPhotoSvgDataUrl('data:image/png;base64,AA==', 200, 200, {
    fit: 'cover',
    mask: 'circle',
    zoom: 1.5,
    panX: 10,
    panY: -5,
  });
  assert.ok(maskedUrl.startsWith('data:image/svg+xml;charset=utf-8,'));
  assert.ok(decodeURIComponent(maskedUrl).includes('<ellipse'), 'Circle mask must produce an ellipse clipPath');
  const placedDoc = fillEng.insertNewPhotoObject(vcDoc, 'data:image/png;base64,AA==', 'Portrait', { mask: 'rounded' });
  assert.equal(Object.keys(placedDoc.objects).length, Object.keys(vcDoc.objects).length + 1);

  // 3. CSV Mail Merge (quoted fields + auto-mapping + multi-artboard generation)
  const parsed = impEng.parseCsvText('Name,Email,Note\n"Ada, Lovelace",ada@example.com,"First ""VIP"""\nGrace Hopper,grace@example.com,Keynote');
  assert.deepEqual(parsed.headers, ['Name', 'Email', 'Note']);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].Name, 'Ada, Lovelace');
  assert.equal(parsed.rows[0].Note, 'First "VIP"');

  const colMap = impEng.suggestCsvColumnMap(parsed.headers, fields);
  const firstMappedObjId = Object.keys(colMap)[0] ?? fields[0].objectId;
  const merged = impEng.generateBatchMultiArtboardDoc(vcDoc, parsed.rows, { [firstMappedObjId]: 'Name' });
  assert.equal(merged.artboards.length, 2, 'Mail merge must generate one artboard per CSV row');

  // 4. N-Up Print Sheet Imposition with crop marks & duplex back-page mirroring
  const imp = impEng.generateImpositionSheetDoc(vcDoc, {
    sheetId: 'a4',
    orientation: 'portrait',
    margin: 20,
    gap: 8,
    cropMarks: true,
    duplexMirrorBack: true,
  });
  assert.ok(imp.layout.perSheet >= 4, `Expected >=4 cards per A4 sheet, got ${imp.layout.perSheet}`);
  assert.ok(imp.doc.artboards.length >= 1 && imp.doc.layers.some((l) => l.name === 'Crop Marks'));

  // 5. TemplateStudioModal + App.tsx wiring + Backup/Recovery helpers
  const studioModal = fs.readFileSync(path.resolve(root, 'src/components/TemplateStudioModal.tsx'), 'utf8');
  const earlyReturn = studioModal.indexOf('if (!isOpen) return null;');
  assert.ok(earlyReturn > -1);
  assert.ok(!/\b(useState|useEffect|useMemo|useCallback|useRef)\s*\(/.test(studioModal.slice(earlyReturn)));

  const storageText = fs.readFileSync(path.resolve(root, 'src/storage/projectStorage.ts'), 'utf8');
  assert.ok(storageText.includes('loadAutosaveRecoveryAsync') && storageText.includes('exportStudioBackupJson') && storageText.includes('importStudioBackupJson'));

  const appText = fs.readFileSync(path.resolve(root, 'src/App.tsx'), 'utf8');
  assert.ok(appText.includes('TemplateStudioModal') && appText.includes('Restore Session'));
});

test('Key-object alignment and distribute spacing compute exact coordinates', async () => {
  const df = await import('../src/engine/documentFactory');
  const a = df.createVectorObject('rect', 'l1', { name: 'A', x: 10, y: 20, width: 40, height: 30 });
  const b = df.createVectorObject('rect', 'l1', { name: 'B', x: 120, y: 80, width: 60, height: 40 });
  const c = df.createVectorObject('rect', 'l1', { name: 'C', x: 300, y: 150, width: 50, height: 20 });

  // Key-object align pins key object B at its own left edge (x=120)
  const keyTarget = { x: b.x, y: b.y, width: b.width, height: b.height };
  const aligned = df.computeAlignedPositions([a, b, c], 'left', keyTarget, b.id);
  assert.deepEqual(aligned[b.id], { x: b.x, y: b.y }, 'Key object should stay pinned when aligning to key');
  assert.equal(aligned[a.id]?.x, 120);
  assert.equal(aligned[c.id]?.x, 120);

  // Horizontal exact distribute spacing (12px gap starting from leftmost x=10)
  const spacedH = df.computeDistributedSpacingPositions([a, b, c], 'horizontal', 12);
  assert.equal(spacedH[a.id]?.x, 10);
  assert.equal(spacedH[b.id]?.x, 10 + 40 + 12);
  assert.equal(spacedH[c.id]?.x, 10 + 40 + 12 + 60 + 12);

  // Vertical exact distribute spacing anchored to key object B (y=80)
  const spacedV = df.computeDistributedSpacingPositions([a, b, c], 'vertical', 10, b.id);
  assert.deepEqual(spacedV[b.id], { x: b.x, y: b.y }, 'Key object stays pinned during vertical spacing');
  assert.equal(spacedV[c.id]?.y, b.y + b.height + 10);
  assert.equal(spacedV[a.id]?.y, b.y - 10 - a.height);
});

test('Bilingual pack, templateMetaStore, and batch N-up imposition sheets work end-to-end', async () => {
  const fs = await import('fs');
  const path = await import('path');
  const root = process.cwd();

  const { DESIGN_TEMPLATES } = await import('../src/presets/templatesData');
  const { BILINGUAL_PACK } = await import('../src/presets/packs/bilingualPack');
  assert.equal(BILINGUAL_PACK.length, 4, 'Bilingual pack should include 4 EN/BN templates');
  assert.ok(DESIGN_TEMPLATES.length >= 134, `Expected >=134 templates, got ${DESIGN_TEMPLATES.length}`);

  for (const tpl of BILINGUAL_PACK) {
    const built = tpl.build();
    const texts = Object.values(built.objects).filter((o) => o.type === 'text');
    assert.ok(
      texts.some((t) => t.fontFamily === 'Noto Sans Bengali'),
      `Template ${tpl.id} must include Noto Sans Bengali text`
    );
  }

  const meta = await import('../src/engine/templateMetaStore');
  const subs = meta.deriveTemplateSubCategories(BILINGUAL_PACK[0]);
  assert.ok(subs.includes('Bilingual (EN/BN)'), 'Expected Bilingual (EN/BN) sub-category');
  assert.ok(subs.includes('Double-Sided') && subs.includes('Multi-Page'), 'Expected Double-Sided and Multi-Page');
  const uniqueTags = meta.getAllUniqueCustomTags({ t1: ['Client', 'Print'], t2: ['Print', 'Urgent'] });
  assert.deepEqual(uniqueTags, ['Client', 'Print', 'Urgent']);

  // Batch multi-artboard -> distinct N-up imposed print sheet
  const impEng = await import('../src/engine/batchImpositionEngine');
  const fillEng = await import('../src/engine/templateFillEngine');
  const vcDoc = BILINGUAL_PACK[0].build();
  const fields = fillEng.extractTemplateFields(vcDoc);
  const rows = Array.from({ length: 5 }, (_, i) => ({ Name: `Person ${i + 1}` }));
  const batchDoc = impEng.generateBatchMultiArtboardDoc(vcDoc, rows, { [fields[0].objectId]: 'Name' });
  const imposed = impEng.generateBatchImposedSheetDoc(batchDoc, {
    sheetId: 'a4',
    orientation: 'portrait',
    margin: 20,
    gap: 8,
    cropMarks: true,
    duplexMirrorBack: false,
  });
  assert.equal(imposed.totalItems, 5);
  assert.ok(imposed.sheets >= 1 && imposed.doc.layers.some((l) => l.name === 'Crop Marks'));

  // Verify UI wiring & Rules of Hooks across updated components
  const presetModal = fs.readFileSync(path.resolve(root, 'src/components/PresetTemplateModal.tsx'), 'utf8');
  assert.ok(presetModal.includes('hover:-translate-y-1') && presetModal.includes('hover:shadow-lg'));
  assert.ok(presetModal.includes('Sub-category:') && presetModal.includes('Tags:'));
  assert.ok(presetModal.includes('Favorites') && presetModal.includes('My Templates') && presetModal.includes('Quick Fill'));
  const pmEarlyReturn = presetModal.indexOf('if (!isOpen) return null;');
  assert.ok(pmEarlyReturn > -1);
  assert.ok(!/\b(useState|useEffect|useMemo|useCallback|useRef)\s*\(/.test(presetModal.slice(pmEarlyReturn)));

  const corePanels = fs.readFileSync(path.resolve(root, 'src/panels/CoreDesignPanels.tsx'), 'utf8');
  assert.ok(corePanels.includes('Key Object') && corePanels.includes('Space H'));

  const titleBar = fs.readFileSync(path.resolve(root, 'src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(titleBar.includes('onAlignKeyObject') && titleBar.includes('onDistributeSpacing'));

  const mobileWs = fs.readFileSync(path.resolve(root, 'src/components/MobileWorkspace.tsx'), 'utf8');
  assert.ok(mobileWs.includes('onOpenTemplateStudio') && mobileWs.includes('Fill &amp; Merge'));

  const studioModal = fs.readFileSync(path.resolve(root, 'src/components/TemplateStudioModal.tsx'), 'utf8');
  assert.ok(
    studioModal.includes('Live Preview') &&
      studioModal.includes('Insert vCard QR') &&
      studioModal.includes('Save as My Template') &&
      studioModal.includes('Prepress Safety Check') &&
      studioModal.includes('Merge &amp; Tile')
  );
  const smEarlyReturn = studioModal.indexOf('if (!isOpen) return null;');
  assert.ok(smEarlyReturn > -1);
  assert.ok(!/\b(useState|useEffect|useMemo|useCallback|useRef)\s*\(/.test(studioModal.slice(smEarlyReturn)));

  const storageText = fs.readFileSync(path.resolve(root, 'src/storage/projectStorage.ts'), 'utf8');
  assert.ok(storageText.includes('loadTemplateMetaSnapshot') && storageText.includes('restoreTemplateMetaSnapshot'));
});

test('Type tool uses in-place InlineTextEditor with floating formatting controls', async () => {
  const root = process.cwd();
  const inlineEditor = fs.readFileSync(path.resolve(root, 'src/components/InlineTextEditor.tsx'), 'utf8');
  assert.ok(inlineEditor.includes('role="toolbar"'), 'InlineTextEditor must render floating formatting toolbar');
  assert.ok(
    inlineEditor.includes('Font family') &&
      inlineEditor.includes('Font weight') &&
      inlineEditor.includes('Font size') &&
      inlineEditor.includes('Text color') &&
      inlineEditor.includes('Toggle bold') &&
      inlineEditor.includes('Toggle italic') &&
      inlineEditor.includes('Toggle underline') &&
      inlineEditor.includes('Cycle text case') &&
      inlineEditor.includes('Leading (Line Height)') &&
      inlineEditor.includes('Tracking (Letter Space)') &&
      inlineEditor.includes('Baseline Shift') &&
      inlineEditor.includes('Outline Stroke') &&
      inlineEditor.includes('Resize text box width') &&
      inlineEditor.includes('Resize text box height') &&
      inlineEditor.includes('Move text frame') &&
      inlineEditor.includes('Overset text') &&
      inlineEditor.includes('Done'),
    'InlineTextEditor must provide full Illustrator-style in-place typography controls'
  );

  const canvasText = fs.readFileSync(path.resolve(root, 'src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(canvasText.includes('<InlineTextEditor'), 'VectorCanvas must render InlineTextEditor instead of centered modal');
  assert.ok(canvasText.includes('worldToLocal'), 'VectorCanvas must project world coords to screen coords for in-place edit');
  assert.ok(canvasText.includes('opacity: editingTextId === obj.id ? 0 : 1'), 'SVG text must hide during non-path in-place edit');
  assert.ok(canvasText.includes("orig.textBoxMode !== 'area'"), 'Area Type resizing must reflow without scaling fontSize');
  assert.ok(canvasText.includes("'vertical-text'"), 'Vertical Type tool must show vertical-text cursor');
  assert.ok(canvasText.includes('Overset text — click to auto-fit frame height'), 'Canvas must display red overset [+] indicator');
  assert.ok(canvasText.includes('Convert to Area Type'), 'Canvas selection & context menu must support Point ↔ Area conversion');
  assert.ok(!canvasText.includes('Inline Text Editor Modal'), 'Legacy dark backdrop text modal must be removed');

  const helpers = await import('../src/engine/typeToolHelpers');
  assert.equal(helpers.applyTextCase('hello world', 'upper'), 'HELLO WORLD');
  assert.equal(helpers.applyTextCase('HELLO WORLD', 'title'), 'Hello World');
  assert.equal(helpers.cycleTextCase('hello'), 'Hello');
  assert.equal(helpers.cycleTextCase('Hello'), 'HELLO');
  assert.equal(helpers.cycleTextCase('HELLO'), 'hello');

  const sampleArea = createVectorObject('text', 'l1', {
    x: 20,
    y: 20,
    width: 140,
    height: 36,
    fontSize: 20,
    lineHeight: 1.3,
    textBoxMode: 'area',
    text: 'This is a long paragraph that definitely overflows a short area text frame box when wrapped cleanly across lines.',
  });
  const ov = helpers.measureTextFrameOverflow(sampleArea);
  assert.ok(ov.isOverset, 'Short area text box with long paragraph must report overset');
  assert.ok(helpers.computeAutoFitTextBoxHeight(sampleArea) > sampleArea.height, 'Auto-fit height must expand to fit wrapped lines');

  const toPoint = helpers.convertTextObjectMode(sampleArea, 'point');
  assert.equal(toPoint.textBoxMode, 'point');
  const toArea = helpers.convertTextObjectMode({ ...sampleArea, ...toPoint }, 'area');
  assert.equal(toArea.textBoxMode, 'area');

  helpers.rememberStickyTypeStyle(
    createVectorObject('text', 'l1', { fontFamily: 'Inter', fontSize: 42, fontWeight: 800, textAlign: 'center' })
  );
  const remembered = helpers.getStickyTypeStyle();
  assert.equal(remembered.fontFamily, 'Inter');
  assert.equal(remembered.fontSize, 42);
  assert.equal(remembered.fontWeight, 800);
  assert.equal(remembered.textAlign, 'center');
});

test('Universal Adobe Illustrator tool system (cursors, dialogs, Alt+Drag clone, live arrows & transforms)', async () => {
  const uts = await import('../src/tools/universalToolSystem');
  assert.equal(uts.getToolCursor('hand'), 'grab');
  assert.equal(uts.getToolCursor('hand', { isPanning: true }), 'grabbing');
  assert.equal(uts.getToolCursor('zoom'), 'zoom-in');
  assert.equal(uts.getToolCursor('zoom', { altHeld: true }), 'zoom-out');
  assert.equal(uts.getToolCursor('text'), 'text');
  assert.equal(uts.getToolCursor('vertical-text'), 'vertical-text');
  assert.equal(uts.getToolCursor('select'), 'default');
  assert.equal(uts.getToolCursor('select', { isCloning: true }), 'copy');
  assert.equal(uts.getToolCursor('eraser'), 'cell');
  assert.equal(uts.getToolCursor('eyedropper'), 'pointer');
  assert.equal(uts.getToolCursor('pen'), 'crosshair');

  assert.deepEqual(uts.getToolDoubleClickAction('hand'), { kind: 'fit-artboard' });
  assert.deepEqual(uts.getToolDoubleClickAction('zoom'), { kind: 'actual-size' });
  assert.deepEqual(uts.getToolDoubleClickAction('rotate'), { kind: 'transform', mode: 'rotate' });
  assert.deepEqual(uts.getToolDoubleClickAction('scale'), { kind: 'transform', mode: 'scale' });
  assert.deepEqual(uts.getToolDoubleClickAction('rect'), { kind: 'create-shape', tool: 'rect' });
  assert.ok(uts.isArrowAdjustableShapeTool('polygon') && uts.isArrowAdjustableShapeTool('star'));

  const box = createVectorObject('rect', 'l1', { x: 100, y: 100, width: 100, height: 60 });
  const center = { x: 150, y: 130 };
  uts.applyNumericTransformToObject(box, { mode: 'move', dx: 25, dy: -15 }, center);
  assert.equal(box.x, 125);
  assert.equal(box.y, 85);

  uts.applyNumericTransformToObject(box, { mode: 'rotate', angleDeg: 90 }, { x: 175, y: 115 });
  assert.equal(box.rotation, 90);

  uts.applyNumericTransformToObject(box, { mode: 'scale', scaleX: 150, scaleY: 150, scaleStrokes: true }, { x: 175, y: 115 });
  assert.equal(box.width, 150);
  assert.equal(box.height, 90);

  uts.applyNumericTransformToObject(box, { mode: 'reflect', reflectAxis: 'vertical' }, { x: 175, y: 115 });
  assert.equal(box.scaleX, -1);

  uts.applyNumericTransformToObject(box, { mode: 'shear', skewXDeg: 12, skewYDeg: 5 }, { x: 175, y: 115 });
  assert.equal(box.skewX, 12);
  assert.equal(box.skewY, 5);

  // Verify Area Type preserves fontSize during numeric scale transform
  const areaTxt = createVectorObject('text', 'l1', {
    x: 0,
    y: 0,
    width: 200,
    height: 80,
    fontSize: 22,
    textBoxMode: 'area',
  });
  uts.applyNumericTransformToObject(areaTxt, { mode: 'scale', scaleX: 150, scaleY: 100 }, { x: 100, y: 40 });
  assert.equal(areaTxt.fontSize, 22);
  assert.equal(areaTxt.width, 300);

  const root = process.cwd();
  const canvasText = fs.readFileSync(path.resolve(root, 'src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(canvasText.includes('getToolCursor('), 'VectorCanvas must use universal getToolCursor');
  assert.ok(canvasText.includes('Duplicate & Move (Alt+Drag)'), 'VectorCanvas must support Alt+Drag cloning');
  assert.ok(canvasText.includes('isArrowAdjustableShapeTool'), 'VectorCanvas must adjust shapes with ArrowUp/Down while dragging');
  assert.ok(canvasText.includes('Exited Isolation Mode'), 'Double-clicking empty canvas must exit isolation mode');

  const sidebarText = fs.readFileSync(path.resolve(root, 'src/components/ToolsSidebar.tsx'), 'utf8');
  assert.ok(sidebarText.includes('onDoubleClickTool') && sidebarText.includes('getToolDoubleClickLabel'));

  const appText = fs.readFileSync(path.resolve(root, 'src/App.tsx'), 'utf8');
  assert.ok(appText.includes('<UniversalToolDialog') && appText.includes("key === 'm'") && appText.includes("key === 'o'"));
});

test('All standard tools fit to screen by category (adaptive dock + balanced two-row bar)', async () => {
  const td = await import('../src/tools/toolDefinitions');
  const assigned = new Set<string>();
  const row1Count = td.TOOL_CATEGORY_SECTIONS.filter((s) => s.row === 1).reduce((n, s) => n + s.groupIds.length, 0);
  const row2Count = td.TOOL_CATEGORY_SECTIONS.filter((s) => s.row === 2).reduce((n, s) => n + s.groupIds.length, 0);
  for (const sec of td.TOOL_CATEGORY_SECTIONS) {
    for (const gid of sec.groupIds) {
      assert.ok(!assigned.has(gid), `Duplicate tool group in TOOL_CATEGORY_SECTIONS: ${gid}`);
      assigned.add(gid);
    }
  }
  for (const grp of td.TOOL_GROUPS) {
    assert.ok(assigned.has(grp.id), `Tool group missing from TOOL_CATEGORY_SECTIONS: ${grp.id}`);
  }
  assert.ok(row1Count >= 12 && row2Count >= 12, 'Two-row category layout must be balanced');

  const root = process.cwd();
  const sidebarText = fs.readFileSync(path.resolve(root, 'src/components/ToolsSidebar.tsx'), 'utf8');
  assert.ok(sidebarText.includes('TOOL_CATEGORY_SECTIONS'), 'ToolsSidebar must group tools by category');
  assert.ok(sidebarText.includes('horizontal-rows'), 'ToolsSidebar must support balanced 2-row horizontal category bar');
  assert.ok(sidebarText.includes("fitDensity === 'ultra'"), 'ToolsSidebar must auto-fit standard tools in 3-col ultra density on short screens');
});

test('Interactive Shape Builder regions & component editing controls (Line, Shape, Text, Group)', async () => {
  const sbe = await import('../src/engine/shapeBuilderEngine');

  // 1. Overlapping rectangles decompose into 3 distinct planar regions (left only, overlap, right only)
  const rectA = createVectorObject('rect', 'l1', {
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    fill: createDefaultFill({ color: '#38BDF8' }),
  });
  const rectB = createVectorObject('rect', 'l1', {
    x: 50,
    y: 0,
    width: 100,
    height: 100,
    fill: createDefaultFill({ color: '#F43F5E' }),
  });
  const regions = sbe.computeShapeBuilderRegions([rectA, rectB]);
  assert.equal(regions.length, 3, 'Two overlapping rectangles must decompose into 3 non-overlapping regions');

  const leftReg = sbe.findShapeBuilderRegionAtPoint(regions, { x: 25, y: 50 });
  const midReg = sbe.findShapeBuilderRegionAtPoint(regions, { x: 75, y: 50 });
  const rightReg = sbe.findShapeBuilderRegionAtPoint(regions, { x: 125, y: 50 });
  assert.ok(leftReg && midReg && rightReg, 'Each planar region must be hit-testable');
  assert.ok(leftReg.id !== midReg.id && midReg.id !== rightReg.id);

  // Merge left + overlap => 2 pieces remaining (merged + right)
  const merged = sbe.applyShapeBuilderAction(regions, [leftReg.id, midReg.id], 'merge', '#10B981');
  assert.equal(merged.length, 2, 'Merging 2 of 3 regions must leave 2 shapes');

  // Subtract middle => 2 untouched outer slices
  const subtracted = sbe.applyShapeBuilderAction(regions, [midReg.id], 'subtract');
  assert.equal(subtracted.length, 2, 'Subtracting overlap region must leave 2 outer slices');

  // Extract middle => 3 independent shapes with optional override fill
  const extracted = sbe.applyShapeBuilderAction(regions, [midReg.id], 'extract', '#A855F7');
  assert.equal(extracted.length, 3, 'Extracting 1 region must produce 3 shapes');
  assert.equal(extracted[2].sourceStyleObj.fill.color, '#A855F7');

  // Divide all => 3 independent pieces
  const divided = sbe.applyShapeBuilderAction(regions, [], 'divide-all');
  assert.equal(divided.length, 3, 'Divide all must output all 3 regions');

  // 2. Line geometry metrics & round-trip length/angle updates
  const ln = createVectorObject('line', 'l1', {
    x: 10,
    y: 20,
    width: 100,
    height: 0,
    pathData: {
      closed: false,
      points: [
        { id: 'p0', x: 0, y: 0, pointType: 'corner' },
        { id: 'p1', x: 100, y: 0, pointType: 'corner' },
      ],
    },
  });
  const m0 = sbe.getLineMetrics(ln);
  assert.equal(m0.length, 100);
  assert.equal(m0.angleDeg, 0);

  const patchRot = sbe.lineLengthAngleToObjectPatch(ln, 50, 90);
  const rotatedLine = { ...ln, ...patchRot };
  const m1 = sbe.getLineMetrics(rotatedLine);
  assert.ok(Math.abs(m1.length - 50) < 0.5);
  assert.ok(Math.abs(m1.angleDeg - 90) < 0.5);

  const patchSwap = sbe.lineEndpointsToObjectPatch(rotatedLine, m1.x2, m1.y2, m1.x1, m1.y1);
  const swapped = { ...rotatedLine, ...patchSwap };
  const m2 = sbe.getLineMetrics(swapped);
  assert.ok(Math.abs(m2.angleDeg - -90) < 0.5);

  // 3. ComponentEditControls wired into PropertiesPanel + TitleMenuBar + App
  const root = process.cwd();
  const compText = fs.readFileSync(path.resolve(root, 'src/components/ComponentEditControls.tsx'), 'utf8');
  assert.ok(compText.includes('Line Controls') && compText.includes('Polygon Controls') && compText.includes('Star Controls') && compText.includes('Text Controls'));
  const coreText = fs.readFileSync(path.resolve(root, 'src/panels/CoreDesignPanels.tsx'), 'utf8');
  assert.ok(coreText.includes('<ComponentEditControls'));
  const menuText = fs.readFileSync(path.resolve(root, 'src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(menuText.includes('prop:lineLen:') && menuText.includes('prop:polySides:') && menuText.includes('prop:starInner:') && menuText.includes('Divide All'));
});

async function runAll() {
  for (const t of queue) {
    try {
      await t.fn();
      passed += 1;
      console.log(`PASS  ${t.name}`);
    } catch (err) {
      console.error(`FAIL  ${t.name}`);
      console.error(err);
      process.exitCode = 1;
    }
  }
  console.log(`\nTotal passed: ${passed}/${queue.length}`);
}

runAll();
