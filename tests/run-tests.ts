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
import { analyzeDocumentHealth } from '../src/engine/documentHealthEngine';
import { formatMixedNumeric, resolveMixedValue } from '../src/app/multiSelectValues';
import { auditThemeContrast, hexContrastRatio, THEME_TOKEN_SETS } from '../src/engine/contrastAudit';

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
  assert.ok(ebText.includes('signAndEditExecutable: true'), 'signAndEditExecutable: true is required so rcedit embeds desktop/icon.ico into the installed Windows EXE');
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
  const menuRegText = fs.readFileSync(path.resolve(process.cwd(), 'src/engine/menuRegistry.ts'), 'utf8');
  assert.ok(menuText.includes('obj:flip-h') && menuText.includes('pathfinder:unite'), 'Menu bar must include transform and pathfinder editing controls');
  assert.ok(
    (menuText.includes('dock:toggle-panels') || menuRegText.includes('dock:toggle-panels')) &&
      (menuText.includes('dock:toggle-tools') || menuRegText.includes('dock:toggle-tools')),
    'Window menu must expose dock collapse/expand actions'
  );
  assert.ok(menuText.includes('grid-rows-[0fr]') && menuText.includes('grid-rows-[1fr]'), 'Menu bar contextual ribbon must animate collapse/expand');
  assert.ok(menuText.includes('aria-label="Quick Stroke Weight"') && menuText.includes('0.5pt') && menuText.includes('16pt'), 'Menu bar must include quick stroke weight preset dropdown');

  const corePanelsText = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/PropertiesPanel.tsx'), 'utf8');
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

  const appearanceText = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/AppearancePanel.tsx'), 'utf8');
  const exportPanelText = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/ExportPanel.tsx'), 'utf8');
  assert.ok(appearanceText.includes('Shadow Angle Wheel') && appearanceText.includes('Glow Angle Wheel'), 'AppearancePanel must render interactive angle wheels');
  assert.ok(appearanceText.includes('Outer Glow') && exportPanelText.includes('Batch Export All Artboards'), 'AppearancePanel/ExportPanel must include Outer Glow and Batch Export controls');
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
  const headerBarsText = fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/ArtboardHeaderBars.tsx'), 'utf8');
  const artboardUiText = `${canvasText}\n${headerBarsText}`;
  assert.ok(artboardUiText.includes('data-quick-export="png"') && artboardUiText.includes('data-quick-export="svg"'), 'Artboard header bar must include quick PNG & SVG export buttons');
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
  assert.ok(cssText.includes('transition-timing-function: linear(0, 1)') && cssText.includes('0.975 66%'), 'index.css must define smooth damped linear() easing curve');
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

  const exportPanelText = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/ExportPanel.tsx'), 'utf8');
  assert.ok(exportPanelText.includes('Open Universal Print Studio'), 'ExportPanel must expose Universal Print Setup launcher');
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
  // 1. All 97 universal tools in TOOL_GROUPS / ALL_TOOLS exist cleanly & toolIcons gives distinct icons
  assert.equal(ALL_TOOLS.length, 97, 'Expected 97 studio tools across TOOL_GROUPS');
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
  const memoObjText = fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/MemoVectorObject.tsx'), 'utf8');
  assert.ok(memoObjText.includes("viewMode === 'outline'") && memoObjText.includes("viewMode === 'overprint'"));
  const isolationText = fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/IsolationBreadcrumbBar.tsx'), 'utf8');
  assert.ok(
    canvasText.includes('Isolation Mode Breadcrumb Bar') &&
      (canvasText.includes('chain.unshift(cur)') || isolationText.includes('chain.unshift(cur)'))
  );
  const menuRegText = fs.readFileSync(path.resolve(process.cwd(), 'src/engine/menuRegistry.ts'), 'utf8');
  assert.ok(menuRegText.includes('Ctrl+Y') && menuRegText.includes('Outline'));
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

  const coreText = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/PropertiesPanel.tsx'), 'utf8');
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
  const penHudText = fs.readFileSync(path.resolve(root, 'src/canvas/PenFinishHud.tsx'), 'utf8');
  assert.ok(
    (canvasText + penHudText).includes('Undo Pt') && (canvasText + penHudText).includes('Finish Open'),
    'Touch Pen finish HUD must expose Undo Pt and Finish Open'
  );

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
  const exportPanelText = fs.readFileSync(path.resolve(root, 'src/panels/ExportPanel.tsx'), 'utf8');
  assert.ok(
    exportPanelText.includes('prev.filename === nextName ? prev'),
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

  const sidebarText = fs.readFileSync(path.resolve(root, 'src/components/ToolsSidebar.tsx'), 'utf8');
  assert.ok(
    sidebarText.includes('gridContainerRef') &&
      sidebarText.includes('requestAnimationFrame') &&
      sidebarText.includes('setVerticalDensity') &&
      sidebarText.includes('absolute top-0 inset-x-0') &&
      sidebarText.includes('absolute bottom-0 inset-x-0'),
    'ToolsSidebar must measure the outer container via rAF with hysteresis and non-reflowing scroll overlays'
  );

  const studioText = fs.readFileSync(path.resolve(root, 'src/components/TemplateStudioModal.tsx'), 'utf8');
  assert.ok(
    studioText.includes('autoMappedCsvKeyRef') && studioText.includes('Object.keys(suggested).length > 0'),
    'TemplateStudioModal CSV auto-mapping effect must guard against empty-object loops'
  );

  const textEditorText = fs.readFileSync(path.resolve(root, 'src/components/InlineTextEditor.tsx'), 'utf8');
  assert.ok(
    textEditorText.includes('prev.left === clampedLeft && prev.top === top ? prev'),
    'InlineTextEditor toolbarPos update must bail out when position is unchanged'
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
  assert.ok(ebYml.includes('signAndEditExecutable: true'), 'electron-builder.yml must enable signAndEditExecutable: true so the installed EXE keeps its custom icon');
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

  const corePanels =
    fs.readFileSync(path.resolve(root, 'src/panels/CoreDesignPanels.tsx'), 'utf8') +
    fs.readFileSync(path.resolve(root, 'src/panels/AlignPanel.tsx'), 'utf8');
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
  const memoObjText = fs.readFileSync(path.resolve(root, 'src/canvas/MemoVectorObject.tsx'), 'utf8');
  const selectionHandlesText = fs.readFileSync(path.resolve(root, 'src/canvas/SelectionHandlesOverlay.tsx'), 'utf8');
  const contextMenuText = fs.readFileSync(path.resolve(root, 'src/canvas/CanvasContextMenu.tsx'), 'utf8');
  const combinedCanvasText = `${canvasText}\n${selectionHandlesText}\n${contextMenuText}`;
  assert.ok(canvasText.includes('<InlineTextEditor'), 'VectorCanvas must render InlineTextEditor instead of centered modal');
  assert.ok(canvasText.includes('worldToLocal'), 'VectorCanvas must project world coords to screen coords for in-place edit');
  assert.ok(memoObjText.includes('opacity: editingTextId === obj.id ? 0 : 1'), 'SVG text must hide during non-path in-place edit');
  assert.ok(canvasText.includes("orig.textBoxMode !== 'area'"), 'Area Type resizing must reflow without scaling fontSize');
  assert.ok(canvasText.includes("'vertical-text'"), 'Vertical Type tool must show vertical-text cursor');
  assert.ok(combinedCanvasText.includes('Overset text — click to auto-fit frame height'), 'Canvas must display red overset [+] indicator');
  assert.ok(combinedCanvasText.includes('Convert to Area Type'), 'Canvas selection & context menu must support Point ↔ Area conversion');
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
  const coreText = fs.readFileSync(path.resolve(root, 'src/panels/PropertiesPanel.tsx'), 'utf8');
  assert.ok(coreText.includes('<ComponentEditControls'));
  const menuText = fs.readFileSync(path.resolve(root, 'src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(menuText.includes('prop:lineLen:') && menuText.includes('prop:polySides:') && menuText.includes('prop:starInner:') && menuText.includes('Divide All'));
});

test('Schema-Driven 9-Menu Illustrator Menu Bar & Editing Mode State Logic', async () => {
  const mr = await import('../src/engine/menuRegistry');
  assert.equal(mr.MENU_REGISTRY.length, 9, 'Must define all 9 Illustrator top menus');
  assert.deepEqual(
    mr.MENU_REGISTRY.map((m) => m.id),
    ['File', 'Edit', 'Object', 'Type', 'Select', 'Effect', 'View', 'Window', 'Help']
  );

  const flat = mr.flattenMenuRegistry();
  const outlinesCmd = flat.find((c) => c.id === 'type:create-outlines');
  assert.ok(outlinesCmd, 'Create Outlines command must exist in registry');
  const pathOutlineCmd = flat.find((c) => c.id === 'obj:outline-stroke');
  assert.ok(pathOutlineCmd, 'Outline Stroke command must exist in registry');

  const doc = createNewDocument({ name: 'MenuTest', width: 800, height: 600 });
  const layerId = doc.layers[0].id;
  const textObj = createVectorObject('text', layerId, { text: 'Hello', x: 10, y: 10, width: 100, height: 40 });
  const rectObj = createVectorObject('rect', layerId, { x: 20, y: 20, width: 80, height: 80 });
  doc.objects[textObj.id] = textObj;
  doc.objects[rectObj.id] = rectObj;

  const baseCtx = {
    activeMode: 'vector' as const,
    doc,
    selectedObjects: [],
    canUndo: false,
    canRedo: false,
    hasLastSelection: false,
    openPanels: ['properties' as const],
    view: {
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
      showEdges: true,
      presentationMode: false,
      viewMode: 'preview' as const,
      gpuPreview: true,
      snapToPixel: false,
    },
    toolsCollapsed: false,
    panelsCollapsed: false,
    ribbonCollapsed: false,
    panelDockSide: 'right' as const,
    panelFloating: false,
    openTabsCount: 1,
    recentProjects: [],
    customWorkspaces: [],
  };

  // No selection: Create Outlines disabled
  assert.equal(mr.evaluateMenuItem(outlinesCmd.schema, baseCtx).disabled, true);
  // Text selected in 'text' mode: Create Outlines enabled & highlighted
  const textState = mr.evaluateMenuItem(outlinesCmd.schema, {
    ...baseCtx,
    activeMode: 'text',
    selectedObjects: [textObj],
  });
  assert.equal(textState.disabled, false);
  assert.equal(textState.highlighted, true);
  // Rect selected in 'export_prep' mode: Outline Stroke mode-dimmed/disabled
  const expState = mr.evaluateMenuItem(pathOutlineCmd.schema, {
    ...baseCtx,
    activeMode: 'export_prep',
    selectedObjects: [rectObj],
  });
  assert.equal(expState.disabled, true);
  assert.equal(expState.modeDimmed, true);

  // Verify TitleMenuBar + StudioModals wiring
  const root = process.cwd();
  const titleBarText = fs.readFileSync(path.resolve(root, 'src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(titleBarText.includes('MENU_REGISTRY') && titleBarText.includes('openSubmenu') && titleBarText.includes('activeEditingMode'));
  const modalsText = fs.readFileSync(path.resolve(root, 'src/components/StudioModals.tsx'), 'utf8');
  assert.ok(modalsText.includes('find-replace') && modalsText.includes('color-settings') && modalsText.includes('raster-effects') && modalsText.includes('editing-modes') && modalsText.includes('diagnostics'));
});

test('Phase 3: Dockable Panels Schema, Swatches/Layers Upgrades & .vm/.vmpack/.vmase Package Engine', async () => {
  const vm = await import('../src/engine/vmPackage');
  const dl = await import('../src/engine/dockLayoutSchema');

  // 1. Dock Layout Schema presets for all 5 editing modes
  for (const mode of ['vector', 'text', 'pixel_trace', 'layout', 'export_prep'] as const) {
    const layout = dl.createDefaultDockLayout(mode);
    assert.equal(layout.activeMode, mode);
    assert.ok(layout.docks.right.length >= 2);
    assert.ok(Array.isArray(layout.floatingPanels));
    assert.equal(layout.workspaceId, dl.DEFAULT_MODE_PANEL_LAYOUTS[mode].workspaceId);
  }

  // 2. .vm / .vmpack round-trip + integrity hash
  const doc = createNewDocument({ name: 'VM Package Test', width: 800, height: 600, starterContent: false });
  const lyr = doc.layers[0].id;
  doc.swatches.push({ id: 'sw_brand_primary', name: 'Brand Blue', color: '#0284C7', isGlobal: true });
  const rect = createVectorObject('rect', lyr, {
    name: 'Hero Card',
    x: 40,
    y: 40,
    width: 240,
    height: 160,
    fill: createDefaultFill({ color: '#0284C7', globalSwatchId: 'sw_brand_primary' }),
  });
  doc.objects[rect.id] = rect;
  doc.layers[0].objectIds.push(rect.id);

  const vmJson = vm.serializeToVmString(doc, 'vmpack');
  const parsed = vm.parseVmPackage(vmJson);
  assert.equal(parsed.manifest.format, 'vmpack');
  assert.equal(parsed.manifest.schemaVersion, vm.VM_SCHEMA_VERSION);
  assert.equal(parsed.warnings.length, 0);
  assert.equal(parsed.doc.objects[rect.id].name, 'Hero Card');

  // 3. Tampered manifest hash emits warning without crashing
  const tamperedObj = JSON.parse(vmJson);
  tamperedObj.manifest.contentHash = 'vmh1-000000000000000000000000';
  const tamperedRes = vm.parseVmPackage(JSON.stringify(tamperedObj));
  assert.ok(tamperedRes.warnings.some((w) => w.toLowerCase().includes('hash mismatch')));

  // 4. Crash-safe fallback on unknown node type & broken swatchRef (without nativeSnapshot)
  const portablePayload = JSON.parse(vmJson);
  delete portablePayload.document.nativeSnapshot;
  portablePayload.document.layers[0].children.push({
    id: 'future_node_1',
    type: 'hologram_mesh_v9',
    name: 'Future Node',
    visible: true,
  });
  portablePayload.document.layers[0].children[0].appearance.fill = {
    type: 'swatchRef',
    refId: 'missing_swatch_id',
  };
  const fallbackRes = vm.parseVmPackage(JSON.stringify(portablePayload));
  assert.equal(fallbackRes.unsupportedNodes.length, 1);
  assert.equal(fallbackRes.unsupportedNodes[0].unsupported, true);
  assert.equal(fallbackRes.unsupportedNodes[0].id, 'future_node_1');
  assert.ok(fallbackRes.unsupportedNodes[0].rawPayload);
  assert.equal(fallbackRes.doc.objects[rect.id].fill.color, vm.FALLBACK_SWATCH_HEX);
  assert.ok(fallbackRes.warnings.some((w) => w.includes('missing_swatch_id')));

  // 5. .vmase swatch palette export/import round-trip
  const vmaseStr = vm.serializeVmase(doc.swatches, 'Brand Palette');
  const importedPalette = vm.parseVmaseOrPaletteJson(vmaseStr);
  assert.ok(importedPalette.some((p) => p.name === 'Brand Blue' && p.color === '#0284C7' && p.isGlobal));

  // 6. Verify UI wiring in CoreDesignPanels, RightDockPanels, menuRegistry, and App
  const root = process.cwd();
  const layersText = fs.readFileSync(path.resolve(root, 'src/panels/LayersPanel.tsx'), 'utf8');
  const swatchesText = fs.readFileSync(path.resolve(root, 'src/panels/SwatchesPanel.tsx'), 'utf8');
  assert.ok(layersText.includes('handleAddSublayer') && layersText.includes('onMakeClippingMask') && swatchesText.includes('serializeVmase') && swatchesText.includes('parseVmaseOrPaletteJson'));
  const dockText = fs.readFileSync(path.resolve(root, 'src/panels/RightDockPanels.tsx'), 'utf8');
  assert.ok(dockText.includes('DEFAULT_MODE_PANEL_LAYOUTS') && dockText.includes('saveDockLayoutState') && dockText.includes('max-[900px]:absolute'));
  assert.ok(dockText.includes('w-full h-[26px] shrink-0') && dockText.includes('h-[26px] px-1.5 border-b border-[var(--vm-border)]'));
  const menuText = fs.readFileSync(path.resolve(root, 'src/engine/menuRegistry.ts'), 'utf8');
  assert.ok(menuText.includes('file:save-vm') && menuText.includes('file:export-vmpack'));
  const appText = fs.readFileSync(path.resolve(root, 'src/App.tsx'), 'utf8');
  const saveHelpersText = fs.readFileSync(path.resolve(root, 'src/app/savePayloadHelpers.ts'), 'utf8');
  assert.ok(
    appText.includes('parseVmPackage') &&
      (appText.includes('serializeToVmString') || saveHelpersText.includes('serializeToVmString')) &&
      appText.includes('.vmp,.vm,.vmpack')
  );
});

test('Phase 4: Control Bar & Context-Aware Ribbon Schema, Slot Matrix, Mixed Values & Overflow Priority', async () => {
  const cb = await import('../src/engine/controlBarSchema');

  // 1. Config dimensions & auto-show behavior
  assert.equal(cb.CONTROL_BAR_CONFIG.controlBar.heightPx, 40);
  assert.equal(cb.CONTROL_BAR_CONFIG.contextRibbon.heightPx, 34);
  assert.equal(cb.CONTROL_BAR_CONFIG.contextRibbon.autoShowOnModeChange, true);
  assert.ok(cb.PROTECTED_PRIMARY_SLOTS.has('fill.picker') && cb.PROTECTED_PRIMARY_SLOTS.has('stroke.width'));
  assert.equal(cb.OVERFLOW_PRIORITY[0], 'transform');

  // 2. All 7 Slot Matrix combinations
  const doc = createNewDocument({ name: 'Ribbon Matrix', width: 800, height: 600, starterContent: false });
  const lyr = doc.layers[0].id;
  const r1 = createVectorObject('rect', lyr, { fill: createDefaultFill({ color: '#0EA5E9' }), stroke: createDefaultStroke({ width: 2 }) });
  const r2 = createVectorObject('rect', lyr, { fill: createDefaultFill({ color: '#F43F5E' }), stroke: createDefaultStroke({ width: 6 }) });
  const txt = createVectorObject('text', lyr, { text: 'Hello', fontSize: 32, fontFamily: 'Outfit' });
  const img = createVectorObject('image', lyr, { src: 'data:image/png;base64,AA==' });

  assert.equal(cb.classifySelection([], 'vector'), 'empty');
  assert.equal(cb.classifySelection([r1], 'vector'), 'vector');
  assert.equal(cb.classifySelection([r1, r2], 'vector'), 'multi');
  assert.equal(cb.classifySelection([txt], 'text'), 'text');
  assert.equal(cb.classifySelection([img], 'pixel_trace'), 'raster');
  assert.equal(cb.classifySelection([], 'layout'), 'artboard');

  assert.ok(cb.resolveControlBarRule('vector', 'vector').slots.left.includes('fill.picker'));
  assert.ok(cb.resolveControlBarRule('vector', 'multi').slots.left.includes('align.quick6'));
  assert.ok(cb.resolveControlBarRule('text', 'text').slots.left.includes('type.fontFamily'));
  assert.ok(cb.resolveControlBarRule('pixel_trace', 'raster').slots.left.includes('trace.preset'));
  assert.ok(cb.resolveControlBarRule('layout', 'artboard').slots.left.includes('layout.addArtboard'));
  assert.ok(cb.resolveControlBarRule('export_prep', 'empty').slots.left.includes('export.format'));
  assert.ok(cb.resolveControlBarRule('vector', 'empty').slots.left.includes('file.docSetup'));

  // 3. Mixed-Value Handling
  assert.equal(cb.getMixedColor([r1, r2], (o) => o.fill.color).mixed, true);
  assert.equal(cb.getMixedColor([r1, r1], (o) => o.fill.color).value, '#0EA5E9');
  assert.equal(cb.getMixedNumber([r1, r2], (o) => o.stroke.width).mixed, true);
  assert.equal(cb.getMixedNumber([], (o) => o.stroke.width).empty, true);
  assert.equal(cb.getMixedString([txt], (o) => o.fontFamily ?? '').value, 'Outfit');

  // 4. Wiring checks
  const root = process.cwd();
  const ribbonText = fs.readFileSync(path.resolve(root, 'src/components/ContextRibbon.tsx'), 'utf8');
  assert.ok(
    ribbonText.includes('onMutateDocSilent') &&
      ribbonText.includes('commitScrub') &&
      ribbonText.includes('Mixed') &&
      ribbonText.includes('sm:hidden')
  );
  const titleText = fs.readFileSync(path.resolve(root, 'src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(titleText.includes('h-10 px-2 bg-[var(--vm-bg-panel)]'));
  const appText = fs.readFileSync(path.resolve(root, 'src/App.tsx'), 'utf8');
  assert.ok(
    appText.includes('<ContextRibbon') &&
      appText.includes('traceImageObjectToVectors') &&
      appText.includes("case 'pf:unite'")
  );
});

test('Phase 5: Tool Rail, 9 Grouped Flyouts (350ms), Screen Mode & Pen/Shape/Selection Rules', async () => {
  const ts = await import('../src/engine/toolStateSchema');

  // 1. Canonical 9 flyout groups & 350ms long-press
  assert.equal(ts.LONG_PRESS_FLYOUT_MS, 350);
  const groupIds = ts.ILLUSTRATOR_FLYOUT_GROUPS.map((g) => g.id);
  for (const expected of [
    'grp_select',
    'grp_pen',
    'grp_type',
    'grp_shape',
    'grp_brush',
    'grp_transform',
    'grp_path_mod',
    'grp_eyedrop',
    'grp_view',
  ]) {
    assert.ok(groupIds.includes(expected), `Missing flyout group ${expected}`);
  }
  assert.equal(ts.resolveToolGroupId('direct-select'), 'grp_select');
  assert.equal(ts.resolveToolGroupId('convert-anchor'), 'grp_pen');
  assert.equal(ts.resolveToolGroupId('ellipse'), 'grp_shape');

  // 2. Tool State Schema & Screen Mode cycle
  const init = ts.createInitialToolState('pen');
  assert.equal(init.toolState.activeGroup, 'grp_pen');
  assert.equal(init.toolState.pen.snapAngleDeg, 45);
  assert.equal(init.toolState.shape.liveCorners, true);
  assert.equal(init.toolState.selection.marqueeMode, 'smart-direction');
  assert.equal(ts.nextScreenMode('normal'), 'fullscreen-menus');
  assert.equal(ts.nextScreenMode('fullscreen-menus'), 'fullscreen');
  assert.equal(ts.nextScreenMode('fullscreen'), 'normal');

  // 3. Pen Tool 45° angle snap & 180° mirrored cubic Bezier handle
  const snapped = ts.snapPenAngle({ x: 0, y: 0 }, { x: 100, y: 12 }, 45);
  assert.ok(Math.abs(snapped.y) < 0.01 && snapped.x > 99);
  const snapped45 = ts.snapPenAngle({ x: 0, y: 0 }, { x: 95, y: 105 }, 45);
  assert.ok(Math.abs(snapped45.x - snapped45.y) < 0.01);
  const mirror = ts.computeMirrorHandle({ x: 10, y: 20 }, { x: 40, y: 30 });
  assert.deepEqual(mirror.outHandle, { x: 30, y: 10 });
  assert.deepEqual(mirror.inHandle, { x: -30, y: -10 });

  // 4. Shape Tool Shift (1:1), Alt (from center), Shift+Alt (centered square)
  const sq = ts.computeConstrainedShapeBounds({ x: 10, y: 10 }, { x: 110, y: 60 }, { shift: true });
  assert.equal(sq.width, 100);
  assert.equal(sq.height, 100);
  const centered = ts.computeConstrainedShapeBounds({ x: 100, y: 100 }, { x: 140, y: 120 }, { alt: true });
  assert.deepEqual(centered, { x: 60, y: 80, width: 80, height: 40 });
  const centeredSq = ts.computeConstrainedShapeBounds({ x: 100, y: 100 }, { x: 140, y: 120 }, { shift: true, alt: true });
  assert.deepEqual(centeredSq, { x: 60, y: 60, width: 80, height: 80 });

  // 5. Smart-direction Marquee (left-to-right encloses, right-to-left intersects)
  const marquee = { x: 50, y: 50, width: 100, height: 100 };
  const inside = { x: 60, y: 60, width: 20, height: 20 };
  const crossing = { x: 130, y: 60, width: 40, height: 20 };
  assert.equal(ts.doesObjectMatchMarquee(inside, marquee, 'smart-direction', false), true);
  assert.equal(ts.doesObjectMatchMarquee(crossing, marquee, 'smart-direction', false), false);
  assert.equal(ts.doesObjectMatchMarquee(crossing, marquee, 'smart-direction', true), true);

  // 6. Draft-Commit History Boundary Guard (1 commit per draft)
  const guard = ts.createDraftHistoryGuard();
  let commits = 0;
  guard.beginDraft('Draw Path');
  assert.equal(guard.commitOnce(() => { commits += 1; }), true);
  assert.equal(guard.commitOnce(() => { commits += 1; }), false);
  assert.equal(commits, 1);

  // 7. Wiring assertions
  const root = process.cwd();
  const railText = fs.readFileSync(path.resolve(root, 'src/components/ToolsSidebar.tsx'), 'utf8');
  assert.ok(railText.includes('LONG_PRESS_FLYOUT_MS') && railText.includes('data-screen-mode') && railText.includes('data-tool-group'));
  const canvasText = fs.readFileSync(path.resolve(root, 'src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(canvasText.includes('doesObjectMatchMarquee'));
  const appText = fs.readFileSync(path.resolve(root, 'src/App.tsx'), 'utf8');
  assert.ok(appText.includes('cycleScreenMode') && appText.includes('onCycleScreenMode={cycleScreenMode}'));
});

test('Phase 6: Spatial Hit-Testing Engine, Cubic Bezier Math & Command-Based Undo/Redo Engine', async () => {
  const bz = await import('../src/engine/bezierMath');
  const sh = await import('../src/engine/spatialHitTest');
  const ce = await import('../src/engine/commandEngine');

  // 1. Cubic Bezier Math: evalCubic, splitCubic continuity, flattenCubic, tight cubicBounds, closestPointOnCubic
  const seg = {
    p0: { x: 0, y: 0 },
    p1: { x: 0, y: 120 },
    p2: { x: 100, y: 120 },
    p3: { x: 100, y: 0 },
  };
  const mid = bz.evalCubic(seg, 0.5);
  assert.ok(Math.abs(mid.x - 50) < 0.01 && Math.abs(mid.y - 90) < 0.01);

  const [left, right] = bz.splitCubic(seg, 0.35);
  const splitPt = bz.evalCubic(seg, 0.35);
  assert.ok(Math.abs(left.p3.x - splitPt.x) < 1e-6 && Math.abs(right.p0.y - splitPt.y) < 1e-6);
  const leftCheck = bz.evalCubic(left, 1);
  assert.ok(Math.abs(leftCheck.x - splitPt.x) < 1e-6);

  const flat = bz.flattenCubic(seg, 0.5);
  assert.ok(flat.length >= 8 && flat[0].x === 0 && flat[flat.length - 1].x === 100);

  const tight = bz.cubicBounds(seg);
  // Tight derivative maxY must be 90, NOT the control polygon's 120!
  assert.ok(Math.abs(tight.maxY - 90) < 0.1, `Expected tight maxY=90, got ${tight.maxY}`);
  assert.equal(tight.minX, 0);
  assert.equal(tight.maxX, 100);

  const closest = bz.closestPointOnCubic(seg, { x: 50, y: 95 });
  assert.ok(Math.abs(closest.t - 0.5) < 0.01 && Math.abs(closest.dist - 5) < 0.1);

  // 2. Spatial Hit-Testing Grid Index + DPI/Zoom-aware 4-tier priority
  assert.equal(sh.getWorldHitTolerance(2, { isTouch: false }), 3); // 6px / 2
  assert.equal(sh.getWorldHitTolerance(2, { isTouch: true }), 7);  // 14px / 2

  const doc = createNewDocument({ name: 'HitTest Doc', width: 1000, height: 1000, starterContent: false });
  const lyr = doc.layers[0].id;
  const pathObj = createVectorObject('path', lyr, {
    x: 100,
    y: 100,
    width: 100,
    height: 100,
    fill: createDefaultFill({ color: '#0EA5E9' }),
    stroke: createDefaultStroke({ color: '#0F172A', width: 6 }),
    pathData: {
      closed: true,
      points: [
        { id: 'pt_0', x: 0, y: 0, pointType: 'smooth', outHandle: { dx: 0, dy: 40 } },
        { id: 'pt_1', x: 100, y: 0, pointType: 'corner' },
        { id: 'pt_2', x: 100, y: 100, pointType: 'corner' },
        { id: 'pt_3', x: 0, y: 100, pointType: 'corner' },
      ],
    },
  });
  doc.objects[pathObj.id] = pathObj;
  doc.layers[0].objectIds.push(pathObj.id);

  const grid = sh.buildSpatialGridFromDocument(doc, 128);
  // Tier 1: handle hit beats anchor/stroke/fill
  const handleHit = sh.hitTestDocument(doc, grid, { x: 100, y: 140 }, {
    zoom: 1,
    directSelect: true,
    selectedIds: [pathObj.id],
  });
  assert.equal(handleHit?.part, 'handle');
  // Tier 1: anchor hit
  const anchorHit = sh.hitTestDocument(doc, grid, { x: 200, y: 100 }, {
    zoom: 1,
    directSelect: true,
    selectedIds: [pathObj.id],
  });
  assert.equal(anchorHit?.part, 'anchor');
  // Tier 2: stroke hit on straight bottom edge (y = 200)
  const strokeHit = sh.hitTestDocument(doc, grid, { x: 150, y: 201 }, { zoom: 1 });
  assert.equal(strokeHit?.part, 'stroke');
  // Tier 3: fill hit
  const fillHit = sh.hitTestDocument(doc, grid, { x: 160, y: 160 }, { zoom: 1 });
  assert.equal(fillHit?.part, 'fill');
  // Tier 4: marquee contain vs intersect
  const crossingBox = { minX: 150, minY: 150, maxX: 250, maxY: 250 };
  assert.deepEqual(sh.queryMarqueeCandidates(grid, doc, crossingBox, 'contain'), []);
  assert.deepEqual(sh.queryMarqueeCandidates(grid, doc, crossingBox, 'intersect'), [pathObj.id]);

  // 3. Command-Based Undo/Redo Engine: snapshot zero drift, coalescing, batch atomicity, branch truncation, post-commit hook
  const events: string[] = [];
  const engine = new ce.CommandHistoryEngine({
    maxEntries: 12,
    coalesceWindowMs: 300,
    onPostCommit: (ev) => events.push(`${ev.action}:${ev.command.label}`),
  });

  // Zero floating-point drift on Rotate -> Undo -> Redo
  const rotCmd = ce.createSnapshotTransformCommand(doc, { [pathObj.id]: { rotation: 33.3333 } }, 'Rotate');
  let curDoc = engine.execute(rotCmd, doc);
  assert.equal(curDoc.objects[pathObj.id].rotation, 33.3333);
  curDoc = engine.undo(curDoc).doc;
  assert.equal(curDoc.objects[pathObj.id].rotation, 0);
  curDoc = engine.redo(curDoc).doc;
  assert.equal(curDoc.objects[pathObj.id].rotation, 33.3333);

  // Coalescing within 300ms for same coalesceKey
  const now = Date.now();
  const c1 = { ...ce.createSnapshotTransformCommand(curDoc, { [pathObj.id]: { opacity: 0.8 } }, 'Opacity 80%', `opacity:${pathObj.id}`), timestamp: now };
  const c2 = { ...ce.createSnapshotTransformCommand(curDoc, { [pathObj.id]: { opacity: 0.5 } }, 'Opacity 50%', `opacity:${pathObj.id}`), timestamp: now + 100 };
  curDoc = engine.execute(c1, curDoc);
  curDoc = engine.execute(c2, curDoc);
  assert.equal(engine.getPastCount(), 2); // Rotate + 1 coalesced Opacity!
  curDoc = engine.undo(curDoc).doc;
  assert.equal(curDoc.objects[pathObj.id].opacity, 1);

  // Branch truncation: executing new command clears redo stack
  assert.equal(engine.canRedo(), true);
  const batch = ce.createBatchCommand('batch.move', 'Batch Nudge', [
    ce.createSnapshotTransformCommand(curDoc, { [pathObj.id]: { x: 120 } }, 'Move X'),
    ce.createSnapshotTransformCommand(curDoc, { [pathObj.id]: { y: 140 } }, 'Move Y'),
  ]);
  curDoc = engine.execute(batch, curDoc);
  assert.equal(engine.canRedo(), false);
  assert.equal(curDoc.objects[pathObj.id].x, 120);
  assert.equal(curDoc.objects[pathObj.id].y, 140);
  curDoc = engine.undo(curDoc).doc;
  assert.equal(curDoc.objects[pathObj.id].x, 100);
  assert.equal(curDoc.objects[pathObj.id].y, 100);

  // Selection reconciliation removes missing IDs
  assert.deepEqual(ce.reconcileSelection([pathObj.id, 'deleted_id'], curDoc), [pathObj.id]);
  assert.ok(events.length >= 6);
  assert.equal(engine.isDirty(), true);
  engine.markSaved();
  assert.equal(engine.isDirty(), false);
});

test('Phase 7: .vmpack TypeScript Spec, JSON Schema Draft 2020-12 Validator & Round-Trip Fixtures', async () => {
  const vp = await import('../src/engine/vmpackValidator');

  // 1. Validate committed JSON Schema file parses as Draft 2020-12
  const schemaPath = path.resolve(process.cwd(), 'schemas/vmpack.document.schema.json');
  const schemaJson = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  assert.equal(schemaJson.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.equal(schemaJson.additionalProperties, false);
  assert.ok(schemaJson.$defs.transform2D && schemaJson.$defs.pathCommand);

  // 2. Round-trip fixture: valid vector path + text + raster image
  const doc = createNewDocument({ name: 'Fixture Bundle', width: 1080, height: 1080, starterContent: false });
  const lyr = doc.layers[0].id;
  doc.swatches.push({ id: 'sw_v7', name: 'Sky Primary', color: '#0EA5E9', isGlobal: true });
  const pathObj = createVectorObject('path', lyr, {
    name: 'Curved Badge',
    x: 40,
    y: 40,
    width: 120,
    height: 80,
    fill: createDefaultFill({ color: '#0EA5E9', globalSwatchId: 'sw_v7' }),
    stroke: createDefaultStroke({ color: '#0F172A', width: 3 }),
    pathData: {
      closed: true,
      points: [
        { id: 'p0', x: 0, y: 0, pointType: 'smooth', outHandle: { dx: 40, dy: -20 } },
        { id: 'p1', x: 120, y: 0, pointType: 'smooth', inHandle: { dx: -40, dy: -20 } },
        { id: 'p2', x: 120, y: 80, pointType: 'corner' },
      ],
    },
  });
  const textObj = createVectorObject('text', lyr, {
    name: 'Headline',
    x: 60,
    y: 200,
    text: 'Vector Master ভেক্টর',
    fontFamily: 'Hind Siliguri',
    fontSize: 36,
    fill: createDefaultFill({ color: '#111827' }),
  });
  const imgObj = createVectorObject('image', lyr, {
    name: 'Photo Asset',
    x: 200,
    y: 200,
    width: 300,
    height: 200,
    src: 'data:image/png;base64,iVBORw0KGgo=',
  });
  doc.objects[pathObj.id] = pathObj;
  doc.objects[textObj.id] = textObj;
  doc.objects[imgObj.id] = imgObj;
  doc.layers[0].objectIds.push(pathObj.id, textObj.id, imgObj.id);

  const bundle = vp.vectorDocToVmPackBundle(doc);
  assert.equal(bundle.manifest.packageFormat, 'vmpack');
  assert.equal(bundle.manifest.assets.length, 1);

  const schemaRes = vp.validateVmPackDocument(bundle.document);
  assert.equal(schemaRes.valid, true, JSON.stringify(schemaRes.errors));

  const restored = vp.vmPackBundleToVectorDoc(bundle);
  assert.equal(restored.warnings.length, 0);
  assert.equal(restored.readOnlyFallback, false);
  assert.equal(restored.doc.objects[pathObj.id].name, 'Curved Badge');
  assert.equal(restored.doc.objects[textObj.id].text, 'Vector Master ভেক্টর');
  assert.equal(restored.doc.objects[imgObj.id].type, 'image');

  // 3. Geometry Guards reject invalid dpi, zero sx, non-finite path command, extra top-level prop
  const badDoc = structuredClone(bundle.document) as unknown as Record<string, unknown>;
  badDoc.unexpectedProp = true;
  (badDoc.document as Record<string, unknown>).dpi = 9999;
  const badLayers = badDoc.layers as Array<{ children: Array<{ transform: { sx: number }; geometry?: { commands: Array<Record<string, unknown>> } }> }>;
  badLayers[0].children[0].transform.sx = 0;
  badLayers[0].children[0].geometry?.commands.push({ op: 'L', x: Number.NaN, y: 10 });
  const badRes = vp.validateVmPackDocument(badDoc);
  assert.equal(badRes.valid, false);
  assert.ok(badRes.errors.length >= 4);

  // 4. Corrupted refs + forward-compat unknown effect + semver read-only fallback
  const futureManifest = structuredClone(bundle.manifest);
  futureManifest.app.minSupportedVersion = '9.0.0';
  const brokenDoc = structuredClone(bundle.document);
  const pNode = brokenDoc.layers[0].children[0];
  if (pNode.type === 'path') {
    pNode.appearance.fill = { type: 'swatchRef', refId: 'nonexistent_sw' };
    pNode.appearance.effects.push({
      id: 'ef_future',
      type: 'rayTraceGlow99' as unknown as 'unknown',
      enabled: true,
      params: { bounces: 8 },
    });
  }
  const rNode = brokenDoc.layers[0].children[2];
  if (rNode.type === 'raster') rNode.assetRefId = 'missing_asset_99';

  const check = vp.checkReferentialIntegrity(brokenDoc, bundle.swatches, futureManifest);
  assert.equal(check.readOnlyFallback, true);
  assert.ok(check.warnings.some((w) => w.includes('nonexistent_sw')));
  assert.ok(check.warnings.some((w) => w.includes('missing_asset_99')));
  assert.ok(check.warnings.some((w) => w.includes('rayTraceGlow99')));
  const checkedPath = check.doc.layers[0].children[0];
  if (checkedPath.type === 'path') {
    assert.equal(checkedPath.appearance.effects[0].unsupported, true);
    assert.ok(checkedPath.appearance.effects[0].rawPayload);
  }

  // 5. Legacy 0.x migration -> 1.0.0
  const legacyDoc = structuredClone(bundle.document);
  legacyDoc.schemaVersion = '0.9.0';
  const mig = vp.migrateVmPackDocument(legacyDoc);
  assert.equal(mig.migrated, true);
  assert.equal(mig.doc.schemaVersion, '1.0.0');
});

test('Phase 8: Unified Export Pipeline (SceneCompiler, SVG/PNG/WebP/PDF, Bleed/Clip, 36MP Guard & Batch ZIP)', async () => {
  const { BUILT_IN_EXPORT_PRESETS } = await import('../src/export/exportPipeline.types');
  const { compileSceneForExport, computeArtboardBoxes, computeSelectionWorldBounds } = await import('../src/export/sceneCompiler');
  const {
    checkRasterMemoryGuard,
    formatExportFileName,
    rasterizeCompiledScene,
    runExportBatchQueue,
    writeCompiledScenesToPdfBytes,
    writeCompiledSceneToSvg,
  } = await import('../src/export/exportWriters');

  // 1. Built-in presets cover all required formats & Print Ready bleed/clip rules
  assert.ok(BUILT_IN_EXPORT_PRESETS.some((p) => p.format === 'png' && p.scale === 1));
  assert.ok(BUILT_IN_EXPORT_PRESETS.some((p) => p.format === 'png' && p.scale === 2));
  assert.ok(BUILT_IN_EXPORT_PRESETS.some((p) => p.format === 'png' && p.scale === 3));
  assert.ok(BUILT_IN_EXPORT_PRESETS.some((p) => p.format === 'webp' && p.quality === 0.85));
  assert.ok(BUILT_IN_EXPORT_PRESETS.some((p) => p.format === 'svg' && p.outlineText));
  const printPreset = BUILT_IN_EXPORT_PRESETS.find((p) => p.id === 'print-ready-pdf')!;
  assert.equal(printPreset.dpi, 300);
  assert.equal(printPreset.includeBleed, true);
  assert.equal(printPreset.clipToArtboard, false);

  // 2. Sample VmPackDocument with duplicate artboard names, bleed, shared gradient swatch, text, raster, hidden node & dropShadow
  const ab1 = { id: 'ab_1', name: 'Card', x: 100, y: 50, width: 400, height: 250, bleed: { top: 10, right: 10, bottom: 10, left: 10 } };
  const ab2 = { id: 'ab_2', name: 'Card', x: 600, y: 50, width: 400, height: 250, bleed: { top: 0, right: 0, bottom: 0, left: 0 } };
  const boxes = computeArtboardBoxes(ab1);
  assert.deepEqual(boxes.trimBox, { x: 100, y: 50, width: 400, height: 250 });
  assert.deepEqual(boxes.bleedBox, { x: 90, y: 40, width: 420, height: 270 });

  const sampleDoc = {
    schemaVersion: '1.0.0' as const,
    document: { id: 'doc_p8', title: 'Brand Card', units: 'pt' as const, colorSpace: 'sRGB' as const, dpi: 300, artboards: [ab1, ab2] },
    layers: [
      {
        id: 'lyr_1',
        name: 'Main',
        visible: true,
        locked: false,
        opacity: 1,
        blendMode: 'normal' as const,
        children: [
          {
            id: 'p_1',
            type: 'path' as const,
            name: 'Rect A',
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal' as const,
            transform: { tx: 100, ty: 50, sx: 1, sy: 1, rotationDeg: 0 },
            geometry: {
              closed: true,
              commands: [
                { op: 'M' as const, x: 20, y: 20 },
                { op: 'L' as const, x: 120, y: 20 },
                { op: 'L' as const, x: 120, y: 80 },
                { op: 'L' as const, x: 20, y: 80 },
                { op: 'Z' as const },
              ],
            },
            appearance: {
              fill: { type: 'swatchRef' as const, refId: 'sw_grad' },
              stroke: { color: { type: 'color' as const, color: { space: 'hex' as const, hex: '#0F172A', alpha: 1 } }, width: 4, cap: 'butt' as const, join: 'miter' as const },
              effects: [{ id: 'fx_1', type: 'dropShadow' as const, enabled: true, params: { dx: 2, dy: 4, blur: 6 } }],
            },
          },
          {
            id: 'p_2',
            type: 'path' as const,
            name: 'Rect B (same gradient)',
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal' as const,
            transform: { tx: 100, ty: 50, sx: 1, sy: 1, rotationDeg: 0 },
            geometry: { closed: true, commands: [{ op: 'M' as const, x: 0, y: 0 }, { op: 'L' as const, x: 10, y: 0 }, { op: 'L' as const, x: 10, y: 10 }, { op: 'Z' as const }] },
            appearance: { fill: { type: 'swatchRef' as const, refId: 'sw_grad' }, effects: [] },
          },
          {
            id: 'p_hidden',
            type: 'path' as const,
            name: 'Hidden',
            visible: false,
            locked: false,
            opacity: 1,
            blendMode: 'normal' as const,
            transform: { tx: 0, ty: 0, sx: 1, sy: 1, rotationDeg: 0 },
            geometry: { closed: true, commands: [{ op: 'M' as const, x: 0, y: 0 }, { op: 'L' as const, x: 5, y: 5 }, { op: 'Z' as const }] },
            appearance: { fill: { type: 'none' as const }, effects: [] },
          },
          {
            id: 't_1',
            type: 'text' as const,
            name: 'Title',
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal' as const,
            transform: { tx: 130, ty: 120, sx: 1, sy: 1, rotationDeg: 0 },
            text: { content: 'Vector Master', fontFamily: 'Inter', fontStyle: 'normal', fontSize: 24, align: 'left' as const },
            appearance: { fill: { type: 'color' as const, color: { space: 'hex' as const, hex: '#111827', alpha: 1 } }, effects: [] },
          },
          {
            id: 'r_1',
            type: 'raster' as const,
            name: 'Logo',
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal' as const,
            transform: { tx: 200, ty: 100, sx: 1, sy: 1, rotationDeg: 0 },
            assetRefId: 'img_logo',
            naturalWidth: 64,
            naturalHeight: 64,
            appearance: { effects: [] },
          },
        ],
      },
    ],
  };
  const swatches = {
    schemaVersion: '1.0.0' as const,
    groups: [
      {
        id: 'sg_1',
        name: 'Brand',
        items: [
          {
            id: 'sw_grad',
            type: 'linearGradient' as const,
            name: 'Ocean',
            angleDeg: 90,
            stops: [
              { offset: 0, color: { space: 'hex' as const, hex: '#0EA5E9', alpha: 1 } },
              { offset: 1, color: { space: 'hex' as const, hex: '#6366F1', alpha: 1 } },
            ],
          },
        ],
      },
    ],
  };
  const assets = {
    img_logo: { id: 'img_logo', path: 'assets/logo.png', mimeType: 'image/png', dataUrl: 'data:image/png;base64,AA==' },
  };

  // 3. Selection tight world AABB includes stroke half-width (4 / 2 = 2)
  const selBox = computeSelectionWorldBounds(sampleDoc, ['p_1']);
  assert.deepEqual(selBox, { x: 118, y: 68, width: 104, height: 64 });

  // 4. SceneCompiler deduplicates gradient, shifts origin, skips hidden, outlines text
  const compiledOutlined = compileSceneForExport(sampleDoc, swatches, {
    scope: 'activeArtboard',
    artboard: ab1,
    includeBleed: true,
    clipToArtboard: true,
    outlineText: true,
    assets,
  });
  assert.equal(compiledOutlined.gradients.length, 1);
  assert.deepEqual(compiledOutlined.originShift, { tx: -90, ty: -40 });
  assert.equal(compiledOutlined.nodes.some((n) => n.id === 'p_hidden'), false);
  assert.equal(compiledOutlined.nodes.find((n) => n.id === 't_1')?.kind, 'path');

  const svgOutlined = writeCompiledSceneToSvg(compiledOutlined, { embedAssets: true });
  assert.ok(svgOutlined.includes('viewBox="0 0 420 270"'));
  assert.ok(svgOutlined.includes('<clipPath id="clip_ab_1">'));
  assert.ok(svgOutlined.includes('data-outlined-text="true"'));
  assert.ok(svgOutlined.includes('data:image/png;base64,AA=='));
  assert.equal((svgOutlined.match(/<linearGradient /g) || []).length, 1);

  const compiledLiveText = compileSceneForExport(sampleDoc, swatches, {
    scope: 'activeArtboard',
    artboard: ab1,
    includeBleed: false,
    clipToArtboard: false,
    outlineText: false,
    assets,
  });
  const svgExternal = writeCompiledSceneToSvg(compiledLiveText, { embedAssets: false, minify: true });
  assert.ok(svgExternal.includes('<text '));
  assert.ok(svgExternal.includes('href="assets/logo.png"'));
  assert.ok(!svgExternal.includes('\n'));

  // 5. Android 36MP memory guard + clamped rasterize
  const guard = checkRasterMemoryGuard(4000, 4000, 3);
  assert.equal(guard.exceedsGuard, true);
  assert.ok(guard.recommendedMaxScale < 3);
  assert.ok(guard.tileGrid && guard.tileGrid.cols >= 1);
  const rasClamped = await rasterizeCompiledScene(
    compiledLiveText,
    { id: 'big', label: 'Big', format: 'png', scale: 20, includeBleed: false, clipToArtboard: true, transparentBg: true, outlineText: false },
    {
      clampToMemoryGuard: true,
      customEncoder: async (_s, _p, w, h) => new Uint8Array([w & 0xff, h & 0xff]),
    }
  );
  assert.ok(rasClamped.warnings.length >= 1);
  assert.ok(rasClamped.width * rasClamped.height <= 36_000_000);

  // 6. PDF multi-page writer: MediaBox, TrimBox, 0.25pt Crop Marks & hybrid raster fallback
  const pdfOut = writeCompiledScenesToPdfBytes([compiledOutlined], { dpi: 300, includeCropMarks: true });
  const pdfText = new TextDecoder().decode(pdfOut.bytes);
  assert.ok(pdfText.startsWith('%PDF-1.4'));
  assert.ok(pdfText.includes('/MediaBox [0 0 420 270]'));
  assert.ok(pdfText.includes('/TrimBox [10 10 410 260]'));
  assert.ok(pdfText.includes('0.25 w'));
  assert.ok(pdfText.includes('%%EOF'));
  assert.ok(pdfOut.warnings.some((w) => w.includes('300 DPI')));

  // 7. Duplicate filename protection
  const used = new Set<string>();
  const f1 = formatExportFileName('{docName}_{artboardName}{suffix}.{ext}', { docName: 'My Doc', artboardName: 'Card', ext: 'png' }, used);
  const f2 = formatExportFileName('{docName}_{artboardName}{suffix}.{ext}', { docName: 'My Doc', artboardName: 'Card', ext: 'png' }, used);
  assert.equal(f1, 'My_Doc_Card.png');
  assert.equal(f2, 'My_Doc_Card-2.png');

  // 8. Non-blocking batch queue + progress + ZIP bundle + AbortSignal cancellation
  const progressEvents: number[] = [];
  const batch = await runExportBatchQueue(
    sampleDoc,
    swatches,
    {
      docId: sampleDoc.document.id,
      scope: 'allArtboards',
      presets: [BUILT_IN_EXPORT_PRESETS.find((p) => p.id === 'clean-vector-svg')!, printPreset],
      fileNameTemplate: '{docName}_{artboardName}{suffix}.{ext}',
    },
    {
      assets,
      bundleAsZip: true,
      onProgress: (p) => progressEvents.push(p.percent),
    }
  );
  assert.equal(batch.canceled, false);
  assert.equal(batch.artifacts.length, 3); // 2 SVGs + 1 multi-page PDF
  assert.equal(batch.artifacts[0].fileName, 'Brand_Card_Card.svg');
  assert.equal(batch.artifacts[1].fileName, 'Brand_Card_Card-2.svg');
  assert.equal(batch.artifacts[2].format, 'pdf');
  assert.ok(batch.zipBytes && batch.zipBytes.length > 0);
  assert.equal(progressEvents[progressEvents.length - 1], 100);

  const ac = new AbortController();
  ac.abort();
  const aborted = await runExportBatchQueue(
    sampleDoc,
    swatches,
    {
      docId: sampleDoc.document.id,
      scope: 'allArtboards',
      presets: [printPreset],
      fileNameTemplate: '{docName}.{ext}',
    },
    { signal: ac.signal }
  );
  assert.equal(aborted.canceled, true);
});

test('Phase 9: Windows Keymap Router, Remapping & Android Touch/Stylus Gesture Engine', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const {
    DEFAULT_KEYMAP_CONFIG,
    applyKeymapOverrides,
    detectKeymapConflicts,
    routeKeyShortcut,
  } = await import('../src/engine/keymapEngine');
  const {
    ZOOM_MAX,
    ZOOM_MIN,
    TouchStylusGestureEngine,
    resetCanvasRotation,
  } = await import('../src/engine/gestureEngine');

  // 1. JSON schema file is valid and matches priority & touch defaults
  const jsonRaw = fs.readFileSync(path.resolve('schemas/keymap.default.json'), 'utf8');
  const parsed = JSON.parse(jsonRaw);
  assert.equal(parsed.keymapVersion, '1.0.0');
  assert.deepEqual(parsed.contextPriority, ['textInput', 'modal', 'activeMode', 'global']);
  assert.equal(parsed.touch.stylusPalmRejection, true);
  assert.equal(parsed.touch.longPressMs, 350);
  assert.equal(parsed.touch.undoDebounceMs, 250);

  // 2. No accidental binding conflicts inside default Windows keymap
  assert.equal(detectKeymapConflicts(DEFAULT_KEYMAP_CONFIG).length, 0);

  // 3. Input focus guard blocks single-letter tools & allows native clipboard
  assert.equal(routeKeyShortcut({ code: 'KeyV', key: 'v' }, { activeMode: 'vector', isTextInputFocused: true }), null);
  assert.equal(routeKeyShortcut({ code: 'KeyP', key: 'p' }, { activeMode: 'vector', isTextInputFocused: true }), null);
  assert.equal(routeKeyShortcut({ code: 'KeyC', key: 'c', ctrlKey: true }, { activeMode: 'text', isTextEditingOnCanvas: true }), null);
  const exitText = routeKeyShortcut({ code: 'Escape', key: 'Escape' }, { activeMode: 'text', isTextEditingOnCanvas: true });
  assert.equal(exitText?.actionId, 'text.exitEditing');
  assert.equal(exitText?.targetMode, 'vector');

  // 4. Ctrl+Y conflict safety: Redo in text mode, Outline preview in vector mode
  const ctrlYText = routeKeyShortcut({ code: 'KeyY', key: 'y', ctrlKey: true }, { activeMode: 'text' });
  const ctrlYVector = routeKeyShortcut({ code: 'KeyY', key: 'y', ctrlKey: true }, { activeMode: 'vector' });
  assert.equal(ctrlYText?.actionId, 'edit.redo');
  assert.equal(ctrlYVector?.actionId, 'view.outline');

  // 5. Key Windows Illustrator actions & mode transitions
  assert.equal(routeKeyShortcut({ code: 'KeyE', key: 'e', ctrlKey: true, altKey: true }, { activeMode: 'vector' })?.actionId, 'file.exportScreens');
  assert.equal(routeKeyShortcut({ code: 'KeyO', key: 'o', ctrlKey: true, shiftKey: true }, { activeMode: 'text' })?.actionId, 'type.createOutlines');
  assert.equal(routeKeyShortcut({ code: 'KeyX', key: 'X', shiftKey: true }, { activeMode: 'vector' })?.actionId, 'colors.swapFillStroke');
  assert.equal(routeKeyShortcut({ code: 'KeyT', key: 't' }, { activeMode: 'vector' })?.targetMode, 'text');
  assert.equal(routeKeyShortcut({ code: 'Digit0', key: '0', ctrlKey: true }, { activeMode: 'vector' })?.actionId, 'view.fitArtboard');
  assert.equal(routeKeyShortcut({ code: 'BracketRight', key: ']', ctrlKey: true, shiftKey: true }, { activeMode: 'vector' })?.actionId, 'object.arrangeFront');

  // 6. Modal guard blocks background tools but allows Escape
  assert.equal(routeKeyShortcut({ code: 'KeyM', key: 'm' }, { activeMode: 'vector', isModalOpen: true }), null);
  assert.equal(routeKeyShortcut({ code: 'Escape', key: 'Escape' }, { activeMode: 'vector', isModalOpen: true })?.actionId, 'ui.closeModal');

  // 7. User remap JSON override + conflict detection
  const remapped = applyKeymapOverrides(DEFAULT_KEYMAP_CONFIG, { 'tool.pen': ['KeyQ'] });
  assert.equal(routeKeyShortcut({ code: 'KeyQ', key: 'q' }, { activeMode: 'vector' }, remapped)?.actionId, 'tool.pen');
  const conflicting = applyKeymapOverrides(DEFAULT_KEYMAP_CONFIG, { 'tool.pen': ['KeyV'] });
  assert.ok(detectKeymapConflicts(conflicting).length >= 1);

  // 8. Android Stylus Palm Rejection & Barrel Button
  const gest = new TouchStylusGestureEngine({ twoFingerRotate: true });
  const baseView = { zoom: 1, panX: 0, panY: 0, rotationDeg: 0 };
  const penBarrel = gest.onPointerDown({ pointerId: 10, pointerType: 'pen', x: 50, y: 50, timestampMs: 100, button: 2 }, baseView);
  assert.equal(penBarrel.type, 'barrel-action');
  const palmTouch = gest.onPointerDown({ pointerId: 11, pointerType: 'touch', x: 200, y: 200, timestampMs: 110 }, baseView);
  assert.equal(palmTouch.type, 'rejected-palm');
  gest.onPointerUp({ pointerId: 10, pointerType: 'pen', x: 50, y: 50, timestampMs: 120 });
  gest.onPointerUp({ pointerId: 11, pointerType: 'touch', x: 200, y: 200, timestampMs: 125 });

  // 9. 2-finger pinch zoom clamp (3% - 6400%) & rotation reset
  gest.onPointerDown({ pointerId: 1, pointerType: 'touch', x: 100, y: 100, timestampMs: 500 }, baseView);
  gest.onPointerDown({ pointerId: 2, pointerType: 'touch', x: 200, y: 100, timestampMs: 505 }, baseView);
  const zoomedHigh = gest.onPointerMove({ pointerId: 2, pointerType: 'touch', x: 9000, y: 100, timestampMs: 520 }, baseView);
  assert.equal(zoomedHigh.type, 'pinch-zoom-pan');
  if (zoomedHigh.type === 'pinch-zoom-pan') assert.equal(zoomedHigh.zoom, ZOOM_MAX);
  const zoomedLow = gest.onPointerMove({ pointerId: 2, pointerType: 'touch', x: 101, y: 100, timestampMs: 530 }, baseView);
  if (zoomedLow.type === 'pinch-zoom-pan') assert.equal(zoomedLow.zoom, ZOOM_MIN);
  assert.equal(resetCanvasRotation({ zoom: 2, panX: 10, panY: 5, rotationDeg: 35 }).rotationDeg, 0);

  // Cancel 2-finger pan/zoom while drawing stroke
  const canceled = gest.onPointerMove({ pointerId: 2, pointerType: 'touch', x: 250, y: 120, timestampMs: 540, isDrawingStroke: true }, baseView);
  assert.equal(canceled.type, 'none');
  gest.reset();

  // 10. 2-finger tap Undo (250ms debounce) & 3-finger tap Redo
  gest.onPointerDown({ pointerId: 1, pointerType: 'touch', x: 100, y: 100, timestampMs: 1000 }, baseView);
  gest.onPointerDown({ pointerId: 2, pointerType: 'touch', x: 140, y: 100, timestampMs: 1005 }, baseView);
  gest.onPointerUp({ pointerId: 1, pointerType: 'touch', x: 100, y: 100, timestampMs: 1080 });
  const undo1 = gest.onPointerUp({ pointerId: 2, pointerType: 'touch', x: 140, y: 100, timestampMs: 1085 });
  assert.equal(undo1.type, 'undo');
  // Immediate second tap within 250ms is debounced
  gest.onPointerDown({ pointerId: 1, pointerType: 'touch', x: 100, y: 100, timestampMs: 1150 }, baseView);
  gest.onPointerDown({ pointerId: 2, pointerType: 'touch', x: 140, y: 100, timestampMs: 1155 }, baseView);
  gest.onPointerUp({ pointerId: 1, pointerType: 'touch', x: 100, y: 100, timestampMs: 1200 });
  const undoDebounced = gest.onPointerUp({ pointerId: 2, pointerType: 'touch', x: 140, y: 100, timestampMs: 1205 });
  assert.equal(undoDebounced.type, 'none');

  // 3-finger tap Redo
  gest.onPointerDown({ pointerId: 1, pointerType: 'touch', x: 100, y: 100, timestampMs: 2000 }, baseView);
  gest.onPointerDown({ pointerId: 2, pointerType: 'touch', x: 140, y: 100, timestampMs: 2002 }, baseView);
  gest.onPointerDown({ pointerId: 3, pointerType: 'touch', x: 180, y: 100, timestampMs: 2004 }, baseView);
  gest.onPointerUp({ pointerId: 1, pointerType: 'touch', x: 100, y: 100, timestampMs: 2060 });
  gest.onPointerUp({ pointerId: 2, pointerType: 'touch', x: 140, y: 100, timestampMs: 2062 });
  const redo1 = gest.onPointerUp({ pointerId: 3, pointerType: 'touch', x: 180, y: 100, timestampMs: 2065 });
  assert.equal(redo1.type, 'redo');

  // 11. Long-press 350ms on toolRail vs canvas & pointer diagnostic log
  gest.onPointerDown({ pointerId: 5, pointerType: 'touch', x: 20, y: 200, timestampMs: 3000, region: 'toolRail' }, baseView);
  assert.equal(gest.evaluateLongPress(5, 3400).type, 'long-press-flyout');
  gest.reset();
  gest.onPointerDown({ pointerId: 6, pointerType: 'touch', x: 250, y: 250, timestampMs: 4000, region: 'canvas' }, baseView);
  const lpCanvas = gest.evaluateLongPress(6, 4400);
  assert.equal(lpCanvas.type, 'long-press-context-menu');
  assert.ok(gest.getPointerDiagnostics().length > 0);
});

test('Phase 10: Preferences Migration, Workspace Safe Hydration & Crash Recovery Auto-Save', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { PREFERENCE_CATEGORIES, createDefaultStudioPreferences, migrateStudioPreferences } =
    await import('../src/engine/preferencesSchema');
  const {
    BUILT_IN_WORKSPACE_PRESETS,
    hydrateWorkspacePreset,
    resetBuiltInWorkspace,
    saveUserWorkspacePreset,
  } = await import('../src/engine/workspacePresetEngine');
  const { CrashRecoveryEngine, InMemoryRecoveryStorage } =
    await import('../src/engine/crashRecoveryEngine');

  // 1. All 7 Preferences categories present & Android defaults use 14px touch hit-radius
  assert.equal(PREFERENCE_CATEGORIES.length, 7);
  const androidPrefs = createDefaultStudioPreferences('android');
  assert.equal(androidPrefs.selection.tolerancePx, 14);
  assert.equal(androidPrefs.general.compactTouchHud, true);

  // 2. Legacy 0.x preferences migration keeps valid choices and fills missing defaults
  const migPrefs = migrateStudioPreferences({
    preferencesVersion: '0.8.0',
    units: { rulerUnits: 'mm', gridSpacing: 10 },
    selection: { marqueeMode: 'contain' },
    performance: { maxUndoSteps: 9999 }, // clamped safely
  });
  assert.equal(migPrefs.migrated, true);
  assert.equal(migPrefs.preferences.preferencesVersion, '1.0.0');
  assert.equal(migPrefs.preferences.units.rulerUnits, 'mm');
  assert.equal(migPrefs.preferences.selection.marqueeMode, 'contain');
  assert.equal(migPrefs.preferences.performance.maxUndoSteps, 500);
  assert.ok(migPrefs.warnings.length >= 1);

  // 3. Workspace JSON matches schema & Safe Panel Hydration filters unknown tabs
  const rawWs = fs.readFileSync(path.resolve('schemas/workspace-essentials-classic.json'), 'utf8');
  const wsJson = JSON.parse(rawWs);
  assert.equal(wsJson.id, 'ws_essentials_classic');
  assert.equal(wsJson.builtIn, true);
  const legacyWs = structuredClone(wsJson);
  legacyWs.presetVersion = '0.9.0';
  legacyWs.docks.right[0].activeTab = 'removed_legacy_panel';
  legacyWs.docks.right[0].tabs = ['removed_legacy_panel', 'properties', 'ghost_panel'];
  legacyWs.floatingPanels = [{ panelId: 'unknown_float', x: 10, y: 10, widthPx: 200, heightPx: 200 }];
  const hydrated = hydrateWorkspacePreset(legacyWs);
  assert.equal(hydrated.migrated, true);
  assert.equal(hydrated.preset.docks.right[0].activeTab, 'properties');
  assert.deepEqual(hydrated.preset.docks.right[0].tabs, ['properties']);
  assert.equal(hydrated.preset.floatingPanels.length, 0);
  assert.ok(hydrated.droppedTabs.includes('removed_legacy_panel'));
  assert.ok(hydrated.droppedTabs.includes('ghost_panel'));
  assert.ok(hydrated.droppedTabs.includes('unknown_float'));

  // Built-in presets cannot be overwritten; reset returns clean clone
  assert.throws(() => saveUserWorkspacePreset(BUILT_IN_WORKSPACE_PRESETS[0]));
  assert.equal(resetBuiltInWorkspace('ws_essentials_classic').id, 'ws_essentials_classic');

  // 4. Crash Recovery Engine: atomic snapshot, debounced journal, upgrade warning & corrupt tail safety
  const storage = new InMemoryRecoveryStorage();
  const recovery = new CrashRecoveryEngine(storage, {
    debounceMs: 2000,
    intervalSec: 60,
    maxAgeDays: 7,
  });
  const t0 = 1_700_000_000_000;
  const snap1 = JSON.stringify({ docId: 'doc_r1', version: 1, shapes: ['rect'] });
  recovery.startSession(
    { sessionId: 'sess_1', docId: 'doc_r1', title: 'Poster', appVersion: '0.9.5', schemaVersion: '1.0.0', nowMs: t0 },
    snap1
  );
  assert.ok(storage.read('sessions/sess_1/state.lock'));
  assert.equal(storage.read('sessions/sess_1/base-snapshot.vm.tmp'), null); // renamed atomically

  recovery.recordCommittedCommand('sess_1', 'cmd_1', 'Move Rect', { dx: 10 }, t0 + 1000);
  // Before debounce window (500ms after cmd) -> nothing written
  assert.deepEqual(recovery.flushIfDue('sess_1', () => snap1, t0 + 1500), {
    wroteJournal: false,
    wroteSnapshot: false,
  });
  // After debounce window (2100ms after cmd) -> journal flushed
  assert.deepEqual(recovery.flushIfDue('sess_1', () => snap1, t0 + 3100), {
    wroteJournal: true,
    wroteSnapshot: false,
  });
  // After 60s interval -> fresh atomic snapshot
  const snap2 = JSON.stringify({ docId: 'doc_r1', version: 2, shapes: ['rect', 'circle'] });
  assert.deepEqual(recovery.flushIfDue('sess_1', () => snap2, t0 + 61_000), {
    wroteJournal: false,
    wroteSnapshot: true,
  });

  // Simulate hard crash with truncated trailing NDJSON line
  const curJournal = storage.read('sessions/sess_1/journal.ndjson') ?? '';
  storage.write('sessions/sess_1/journal.ndjson', `${curJournal}{"seq":2,"commandId":"broken`);

  // Startup detection preserves session non-destructively across version bump (0.9.5 -> 1.0.0)
  const pending = recovery.detectPendingRecoveries('1.0.0');
  assert.equal(pending.length, 1);
  assert.equal(pending[0].hasValidSnapshot, true);
  assert.equal(pending[0].journalCount, 1);
  assert.ok(pending[0].warnings.some((w) => w.includes('0.9.5')));
  assert.deepEqual(pending[0].actions, ['restore', 'openOriginal', 'discard']);

  const restored = recovery.restoreSession('sess_1');
  assert.equal(restored.snapshotJson, snap2);
  assert.equal(restored.journal.length, 1);

  // Clean exit removes lock and creates .bak backup
  const exitRes = recovery.cleanExit('sess_1', true);
  assert.equal(storage.read('sessions/sess_1/state.lock'), null);
  assert.ok(exitRes.backupKey && storage.read(exitRes.backupKey) === snap2);

  // Storage hygiene removes unlocked sessions older than 7 days
  const hygiene = recovery.runStorageHygiene(t0 + 9 * 86_400_000);
  assert.deepEqual(hygiene.removedSessionIds, ['sess_1']);
});

test('Phase 11: Crash Recovery Session Manager State Machine, AtomicSaver & Storage Adapters', async () => {
  const { getDefaultRecoveryRoot } = await import('../src/recovery/recovery.types');
  const { AtomicSaver } = await import('../src/recovery/atomicSaver');
  const { InMemoryRecoveryStorageAdapter } = await import('../src/recovery/storageAdapters');
  const { CrashRecoverySessionManager, parseJournalSafe } =
    await import('../src/recovery/recoverySessionManager');

  // 1. Platform-specific private roots
  assert.equal(getDefaultRecoveryRoot('windows'), 'appData/VectorMaster/recovery/sessions');
  assert.equal(getDefaultRecoveryRoot('android'), 'filesDir/recovery/sessions');

  // 2. AtomicSaver writes .tmp -> sha256 -> atomic rename, and cleans .tmp on failure
  const root = getDefaultRecoveryRoot('android');
  const adapter = new InMemoryRecoveryStorageAdapter(root);
  const saver = new AtomicSaver(adapter);
  const written = await saver.writeAtomicText(`${root}/test.vm`, '{"ok":true}');
  assert.equal(written.sha256.length >= 8, true);
  assert.equal(await adapter.readText(`${root}/test.vm`), '{"ok":true}');
  assert.equal(Array.from(adapter.files.keys()).some((k) => k.endsWith('.tmp')), false);

  const failingAdapter = new InMemoryRecoveryStorageAdapter(root);
  failingAdapter.computeSha256 = async () => '';
  const failingSaver = new AtomicSaver(failingAdapter);
  await assert.rejects(() => failingSaver.writeAtomicText(`${root}/bad.vm`, 'x'));
  assert.equal(failingAdapter.files.size, 0); // .tmp cleaned up on checksum failure

  // 3. Full state-machine transitions + non-reentrant snapshot guard (mid-snapshot command preserved!)
  const states: string[] = [];
  let snapCount = 0;
  let shouldFailSnap = false;
  let releaseSnap!: () => void;
  let snapGate: Promise<void> | null = null;

  const mgr = new CrashRecoverySessionManager(
    adapter,
    {
      sessionsRootDir: root,
      debounceMs: 60_000,
      snapshotIntervalMs: 3_600_000,
      maxJournalLinesBeforeSnapshot: 2,
      keepBackupOnCleanClose: true,
    },
    'android',
    async () => {
      snapCount += 1;
      if (snapGate) await snapGate;
      if (shouldFailSnap) throw new Error('disk full');
      return { snapshotJson: `{"snap":${snapCount}}`, docId: 'doc_11', title: 'Flyer' };
    },
    (ctx) => states.push(ctx.state)
  );

  await mgr.dispatch({
    type: 'SESSION_OPEN',
    docId: 'doc_11',
    title: 'Flyer',
    appVersion: '1.0.0',
    schemaVersion: '1.0.0',
  });
  assert.equal(mgr.ctx.state, 'active');
  const sid = mgr.ctx.sessionId!;

  await mgr.dispatch({
    type: 'COMMAND_COMMITTED',
    commandId: 'c1',
    commandType: 'addRect',
    summary: { id: 'r1' },
    timestamp: Date.now(),
  });
  assert.equal(mgr.ctx.state, 'dirty_debounced');

  // Gate snapshot so we can test mid-snapshot COMMAND_COMMITTED (no parallel snapshot!)
  snapGate = new Promise<void>((res) => { releaseSnap = res; });
  const snapPromise = mgr.dispatch({ type: 'DEBOUNCE_ELAPSED' });
  await Promise.resolve();
  assert.equal(mgr.ctx.state, 'snapshotting');

  // Command committed during snapshot MUST append to journal without triggering a 2nd parallel snapshot
  await mgr.dispatch({
    type: 'COMMAND_COMMITTED',
    commandId: 'c_mid',
    commandType: 'moveRect',
    summary: { dx: 12 },
    timestamp: Date.now(),
  });
  assert.equal(snapCount, 1);

  releaseSnap();
  snapGate = null;
  await snapPromise;

  // Mid-snapshot command was preserved after journal reset!
  assert.equal(mgr.ctx.state, 'dirty_debounced');
  assert.equal(mgr.ctx.journalSeq, 1);
  const keptJournal = await adapter.readText(`${root}/${sid}/journal.ndjson`);
  assert.ok(keptJournal?.includes('c_mid'));

  // Inject truncated corrupt tail line and verify replay-safe parser skips only the tail
  await adapter.appendLine(`${root}/${sid}/journal.ndjson`, '{"seq":2,"commandId":"broken');
  const safeParsed = parseJournalSafe(await adapter.readText(`${root}/${sid}/journal.ndjson`));
  assert.equal(safeParsed.entries.length, 1);
  assert.equal(safeParsed.droppedCorruptLines, 1);

  // Error & RETRY_SAVE transitions
  shouldFailSnap = true;
  await mgr.dispatch({ type: 'INTERVAL_TICK' });
  assert.equal(mgr.ctx.state, 'error');
  assert.equal(mgr.ctx.lastError, 'disk full');
  shouldFailSnap = false;
  await mgr.dispatch({ type: 'RETRY_SAVE' });
  assert.equal(mgr.ctx.state, 'active');

  // Simulate crash (leave state.lock intact) and detect on a fresh manager instance
  mgr.dispose();
  const rebootMgr = new CrashRecoverySessionManager(
    adapter,
    {
      sessionsRootDir: root,
      debounceMs: 2000,
      snapshotIntervalMs: 60_000,
      maxJournalLinesBeforeSnapshot: 250,
      keepBackupOnCleanClose: false,
    },
    'android',
    async () => ({ snapshotJson: '{}', docId: 'doc_11', title: 'Flyer' })
  );
  const found = await rebootMgr.detectUnclosedSessions();
  assert.equal(rebootMgr.ctx.state, 'crashed_pending_recovery');
  assert.equal(found.length, 1);
  assert.equal(found[0].sessionId, sid);

  await rebootMgr.dispatch({ type: 'RECOVERY_START', sessionId: sid });
  assert.equal(rebootMgr.ctx.state, 'recovering');
  await rebootMgr.dispatch({ type: 'RECOVERY_SUCCEEDED' });
  assert.equal(rebootMgr.ctx.state, 'active');
  await rebootMgr.dispatch({ type: 'CLEAN_CLOSE' });
  assert.equal(rebootMgr.ctx.state, 'clean_closed');
  assert.equal(await adapter.exists(`${root}/${sid}/state.lock`), false);
  assert.ok(states.includes('snapshotting'));
  rebootMgr.dispose();
});

test('Phase 12: .vmpack Validation & Deterministic Migration Helpers (CI Gate)', async () => {
  const { compareSemver, migrateVmPack, validateVmPack } =
    await import('../src/engine/vmpack.migration');
  type VmPackManifest = import('../src/engine/vmpack.types').VmPackManifest;
  type SwatchesFile = import('../src/engine/vmpack.types').SwatchesFile;
  type VmPackDocument = import('../src/engine/vmpack.types').VmPackDocument;

  const makeFixtures = () => {
    const manifest: VmPackManifest = {
      packageFormat: 'vmpack',
      schemaVersion: '1.0.0',
      createdAt: '2026-12-19T00:00:00.000Z',
      updatedAt: '2026-12-19T00:00:00.000Z',
      app: { name: 'Vector Master', version: '0.1.0', minSupportedVersion: '0.1.0' },
      entries: { document: 'document.json', swatches: 'swatches.json' },
      assets: [{ id: 'img_1', path: 'assets/img_1.png', mimeType: 'image/png', sha256: 'abc', byteSize: 120 }],
    };
    const swatches: SwatchesFile = {
      schemaVersion: '1.0.0',
      groups: [
        {
          id: 'g1',
          name: 'Default',
          items: [{ id: 'sw_blue', type: 'solid', name: 'Blue', color: { space: 'hex', hex: '#1A73E8', alpha: 1 } }],
        },
      ],
    };
    const document: VmPackDocument = {
      schemaVersion: '1.0.0',
      document: {
        id: 'doc_1',
        title: 'Logo',
        units: 'px',
        colorSpace: 'sRGB',
        dpi: 72,
        artboards: [{ id: 'ab_1', name: 'Artboard 1', x: 0, y: 0, width: 1080, height: 1080, bleed: { top: 0, right: 0, bottom: 0, left: 0 } }],
      },
      layers: [
        {
          id: 'lyr_1',
          name: 'Layer 1',
          colorTag: '#1A73E8',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          children: [
            {
              id: 'path_1',
              type: 'path',
              name: 'Rect',
              visible: true,
              locked: false,
              opacity: 1,
              blendMode: 'normal',
              transform: { tx: 0, ty: 0, sx: 1, sy: 1, rotationDeg: 0 },
              geometry: { closed: true, commands: [{ op: 'M', x: 0, y: 0 }, { op: 'Z' }] },
              appearance: { fill: { type: 'swatchRef', refId: 'sw_blue' }, effects: [] },
            },
          ],
        },
      ],
    };
    return { manifest, swatches, document };
  };

  // 1. Passes validation for a well-formed document
  {
    const { manifest, swatches, document } = makeFixtures();
    const res = validateVmPack(manifest, document, swatches);
    assert.equal(res.valid, true);
    assert.equal(res.errors.length, 0);
  }

  // 2. Flags missing raster asset as error and broken swatchRef as warning
  {
    const { manifest, swatches, document } = makeFixtures();
    const pathNode = document.layers[0].children[0];
    if (pathNode.type === 'path') {
      pathNode.appearance.fill = { type: 'swatchRef', refId: 'sw_missing' };
    }
    document.layers[0].children.push({
      id: 'rast_missing',
      type: 'raster',
      name: 'Photo',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'normal',
      transform: { tx: 0, ty: 0, sx: 1, sy: 1, rotationDeg: 0 },
      assetRefId: 'img_does_not_exist',
      naturalWidth: 100,
      naturalHeight: 100,
      appearance: { effects: [] },
    });
    const res = validateVmPack(manifest, document, swatches);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.path.includes('assetRefId')));
    assert.ok(res.warnings.some((w) => w.path.includes('refId')));
  }

  // 3. Rejects zero scale transform matrices
  {
    const { manifest, swatches, document } = makeFixtures();
    document.layers[0].children[0].transform.sx = 0;
    const res = validateVmPack(manifest, document, swatches);
    assert.equal(res.valid, false);
  }

  // 4. Migrates older schema and repairs broken swatchRef, zero scale & unknown effect
  {
    const { manifest, swatches, document } = makeFixtures();
    manifest.schemaVersion = '0.9.0';
    document.schemaVersion = '0.9.0';
    document.layers[0].children[0].transform.sx = 0;
    const pathNode = document.layers[0].children[0];
    if (pathNode.type === 'path') {
      pathNode.appearance.fill = { type: 'swatchRef', refId: 'sw_missing' };
      pathNode.appearance.effects = [{ id: 'fx_u', type: 'unknown', enabled: true, params: { x: 1 } }];
    }
    const migrated = migrateVmPack(manifest, document, swatches, '1.0.0');
    assert.equal(migrated.migrated, true);
    assert.equal(migrated.document.schemaVersion, '1.0.0');
    assert.equal(migrated.document.layers[0].children[0].transform.sx, 1);
    const repairedPath = migrated.document.layers[0].children[0];
    if (repairedPath.type === 'path') {
      assert.equal(repairedPath.appearance.effects[0].enabled, false);
      assert.equal(repairedPath.appearance.effects[0].unsupported, true);
      assert.equal(repairedPath.appearance.fill.type, 'color');
    }
    assert.equal(validateVmPack(migrated.manifest, migrated.document, migrated.swatches).valid, true);
  }

  // 5. Forward-compat warning when opening newer schema version (2.0.0 -> 1.0.0)
  {
    const { manifest, swatches, document } = makeFixtures();
    manifest.schemaVersion = '2.0.0';
    document.schemaVersion = '2.0.0';
    const fwd = migrateVmPack(manifest, document, swatches, '1.0.0');
    assert.equal(fwd.migrated, false);
    assert.ok(fwd.warnings.some((w) => w.includes('forward-compat')));
  }

  // 6. Compares semver accurately
  assert.ok(compareSemver('0.9.0', '1.0.0') < 0);
  assert.ok(compareSemver('1.2.0', '1.0.0') > 0);
  assert.equal(compareSemver('1.0.0', '1.0.0'), 0);
});

test('Phase 13: Standalone svgExporter (ClipPath, Bleed Box, <defs> Dedup & Linear/Radial Gradients)', async () => {
  const { exportArtboardToSvg } = await import('../src/export/svgExporter');
  type VmPackDocument = import('../src/engine/vmpack.types').VmPackDocument;
  type SwatchesFile = import('../src/engine/vmpack.types').SwatchesFile;

  const swatches: SwatchesFile = {
    schemaVersion: '1.0.0',
    groups: [
      {
        id: 'grp_sw',
        name: 'Brand',
        items: [
          {
            id: 'sw_lin',
            type: 'linearGradient',
            name: 'Sky',
            angleDeg: 0,
            stops: [
              { offset: 0, color: { space: 'hex', hex: '#0EA5E9', alpha: 1 } },
              { offset: 1, color: { space: 'rgba' as 'srgb', rgba: [0.39, 0.4, 0.95, 0.5], alpha: 1 } },
            ],
          },
          {
            id: 'sw_rad',
            type: 'radialGradient',
            name: 'Glow',
            stops: [
              { offset: 0, color: { space: 'cmyk', cmyk: [0, 100, 100, 0], alpha: 0.8 } },
              { offset: 1, color: { space: 'hex', hex: '#FFFFFF', alpha: 0 } },
            ],
          },
          {
            id: 'sw_solid',
            type: 'solid',
            name: 'Ink',
            color: { space: 'cmyk', cmyk: [100, 0, 0, 0], alpha: 1 },
          },
        ],
      },
    ],
  };

  const doc: VmPackDocument = {
    schemaVersion: '1.0.0',
    document: {
      id: 'doc_svg13',
      title: 'SVG Export Test',
      units: 'px',
      colorSpace: 'sRGB',
      dpi: 72,
      artboards: [
        {
          id: 'ab_1',
          name: 'Main',
          x: 100,
          y: 50,
          width: 400,
          height: 250,
          bleed: { top: 10, right: 10, bottom: 10, left: 10 },
        },
      ],
    },
    layers: [
      {
        id: 'lyr_vis',
        name: 'Artwork',
        visible: true,
        locked: false,
        opacity: 1,
        blendMode: 'normal',
        children: [
          {
            id: 'path_a',
            type: 'path',
            name: 'Box A',
            visible: true,
            locked: false,
            opacity: 0.9,
            blendMode: 'multiply',
            transform: { tx: 10.126, ty: 20, sx: 1, sy: 1, rotationDeg: 15 },
            geometry: {
              closed: true,
              fillRule: 'evenodd',
              commands: [
                { op: 'M', x: 12.3456, y: 0 },
                { op: 'L', x: 100, y: 0 },
                { op: 'C', x1: 110, y1: 10, x2: 110, y2: 40, x: 100, y: 50 },
                { op: 'Z' },
              ],
            },
            appearance: {
              fill: { type: 'swatchRef', refId: 'sw_lin' },
              stroke: {
                color: { type: 'swatchRef', refId: 'sw_solid' },
                width: 2.5,
                cap: 'round',
                join: 'bevel',
                miterLimit: 4,
                dashArray: [6, 3],
                dashOffset: 1,
              },
              effects: [],
            },
          },
          {
            id: 'path_b',
            type: 'path',
            name: 'Box B',
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal',
            transform: { tx: 0, ty: 0, sx: 1, sy: 1, rotationDeg: 0 },
            geometry: {
              closed: true,
              commands: [{ op: 'M', x: 0, y: 0 }, { op: 'L', x: 40, y: 40 }, { op: 'Z' }],
            },
            appearance: {
              fill: { type: 'swatchRef', refId: 'sw_lin' }, // duplicate ref -> must dedup
              effects: [],
            },
          },
          {
            id: 'path_c',
            type: 'path',
            name: 'Orb',
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal',
            transform: { tx: 0, ty: 0, sx: 1, sy: 1, rotationDeg: 0 },
            geometry: {
              closed: true,
              commands: [{ op: 'M', x: 50, y: 50 }, { op: 'L', x: 80, y: 80 }, { op: 'Z' }],
            },
            appearance: {
              fill: { type: 'swatchRef', refId: 'sw_rad' },
              effects: [],
            },
          },
          {
            id: 'txt_1',
            type: 'text',
            name: 'Label',
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal',
            transform: { tx: 20, ty: 40, sx: 1, sy: 1, rotationDeg: 0 },
            text: {
              content: 'A & B <C>',
              fontFamily: 'Inter',
              fontStyle: 'normal',
              fontSize: 16,
              letterSpacing: 1.5,
              align: 'center',
            },
            appearance: {
              fill: { type: 'color', color: { space: 'hex', hex: '#111827', alpha: 0.5 } },
              effects: [],
            },
          },
          {
            id: 'grp_1',
            type: 'group',
            name: 'Group',
            visible: true,
            locked: false,
            opacity: 0.8,
            blendMode: 'normal',
            transform: { tx: 5, ty: 5, sx: 1, sy: 1, rotationDeg: 0 },
            children: [],
          },
        ],
      },
      {
        id: 'lyr_hid',
        name: 'Guides',
        visible: false,
        locked: false,
        opacity: 1,
        blendMode: 'normal',
        children: [],
      },
    ],
  };

  // 1. Bleed + Clip + Dedup + Precision + Minify + Background
  const svgBleed = exportArtboardToSvg(doc, swatches, {
    artboardId: 'ab_1',
    includeBleed: true,
    clipToArtboard: true,
    precision: 2,
    minify: true,
    backgroundColor: '#FFFFFF',
  });
  assert.ok(svgBleed.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(svgBleed.includes('viewBox="0 0 420 270"'));
  assert.ok(svgBleed.includes('translate(-90 -40)'));
  assert.ok(svgBleed.includes('<clipPath id="vm_clip_ab_1">'));
  assert.ok(svgBleed.includes('clip-path="url(#vm_clip_ab_1)"'));
  assert.equal((svgBleed.match(/<linearGradient /g) || []).length, 1);
  assert.equal((svgBleed.match(/<radialGradient /g) || []).length, 1);
  assert.ok(svgBleed.includes('M12.35 0')); // rounded to 2 decimals
  assert.ok(svgBleed.includes('stroke-dasharray="6 3"'));
  assert.ok(svgBleed.includes('stroke="rgb(0,255,255)"')); // CMYK cyan -> rgb
  assert.ok(svgBleed.includes('A &amp; B &lt;C&gt;')); // XML escaped
  assert.ok(svgBleed.includes('fill="#FFFFFF"'));
  assert.ok(!svgBleed.includes('layer_lyr_hid')); // hidden excluded by default

  // 2. Trim box without clip + include hidden layers
  const svgTrim = exportArtboardToSvg(doc, swatches, {
    includeBleed: false,
    clipToArtboard: false,
    includeHiddenLayers: true,
  });
  assert.ok(svgTrim.includes('viewBox="0 0 400 250"'));
  assert.ok(svgTrim.includes('translate(-100 -50)'));
  assert.ok(!svgTrim.includes('<clipPath '));
  assert.ok(svgTrim.includes('id="layer_lyr_hid" data-name="Guides" display="none"'));

  // 3. Invalid artboardId throws clear error
  assert.throws(() =>
    exportArtboardToSvg(doc, swatches, {
      artboardId: 'missing_ab',
      includeBleed: false,
      clipToArtboard: false,
    })
  );
});

test('Phase 14: SVG Exporter Base64 Raster Asset Embedding & Warnings (CI Gate)', async () => {
  const { exportArtboardToSvg } = await import('../src/export/svgExporter');
  type VmPackDocument = import('../src/engine/vmpack.types').VmPackDocument;
  type SwatchesFile = import('../src/engine/vmpack.types').SwatchesFile;
  type VmPackManifest = import('../src/engine/vmpack.types').VmPackManifest;

  const makeSvgFixtures = () => {
    const manifest: VmPackManifest = {
      packageFormat: 'vmpack',
      schemaVersion: '1.0.0',
      createdAt: '2026-12-19T00:00:00.000Z',
      updatedAt: '2026-12-19T00:00:00.000Z',
      app: { name: 'Vector Master', version: '0.1.0', minSupportedVersion: '0.1.0' },
      entries: { document: 'document.json', swatches: 'swatches.json' },
      assets: [
        { id: 'img_dot', path: 'assets/dot.png', mimeType: 'image/png', sha256: 'hash1', byteSize: 68 },
      ],
    };
    const swatches: SwatchesFile = {
      schemaVersion: '1.0.0',
      groups: [
        {
          id: 'g_main',
          name: 'Brand',
          items: [
            {
              id: 'grad_sunset',
              type: 'linearGradient',
              name: 'Sunset',
              angleDeg: 90,
              stops: [
                { offset: 0, color: { space: 'hex', hex: '#FF6B35', alpha: 1 } },
                { offset: 1, color: { space: 'hex', hex: '#FFD166', alpha: 0.8 } },
              ],
            },
          ],
        },
      ],
    };
    const doc: VmPackDocument = {
      schemaVersion: '1.0.0',
      document: {
        id: 'doc_svg',
        title: 'Poster',
        units: 'px',
        colorSpace: 'sRGB',
        dpi: 72,
        artboards: [
          {
            id: 'ab_main',
            name: 'Artboard 1',
            x: 100,
            y: 200,
            width: 400,
            height: 300,
            bleed: { top: 10, right: 20, bottom: 30, left: 40 },
          },
        ],
      },
      layers: [
        {
          id: 'lyr_1',
          name: 'Artwork',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          children: [
            {
              id: 'path_grad',
              type: 'path',
              name: 'Gradient Box',
              visible: true,
              locked: false,
              opacity: 1,
              blendMode: 'normal',
              transform: { tx: 100, ty: 200, sx: 1, sy: 1, rotationDeg: 0 },
              geometry: {
                closed: true,
                commands: [
                  { op: 'M', x: 0, y: 0 },
                  { op: 'L', x: 200, y: 0 },
                  { op: 'L', x: 200, y: 100 },
                  { op: 'Z' },
                ],
              },
              appearance: {
                fill: { type: 'swatchRef', refId: 'grad_sunset' },
                effects: [],
              },
            },
            {
              id: 'raster_1',
              type: 'raster',
              name: 'Embedded Logo',
              visible: true,
              locked: false,
              opacity: 0.9,
              blendMode: 'normal',
              transform: { tx: 120, ty: 220, sx: 1, sy: 1, rotationDeg: 0 },
              assetRefId: 'img_dot',
              naturalWidth: 64,
              naturalHeight: 64,
              appearance: { effects: [] },
            },
          ],
        },
      ],
    };
    return { manifest, swatches, doc };
  };

  // 1. Asymmetric bleed dimensions, clipPath, deduplicated gradient & shift
  {
    const { swatches, doc } = makeSvgFixtures();
    const svg = exportArtboardToSvg(doc, swatches, {
      artboardId: 'ab_main',
      includeBleed: true,
      clipToArtboard: true,
    });
    assert.ok(svg.includes('viewBox="0 0 460 340"'));
    assert.ok(svg.includes('<clipPath id="vm_clip_ab_main">'));
    assert.ok(svg.includes('clip-path="url(#vm_clip_ab_main)"'));
    assert.ok(svg.includes('<linearGradient id="vm_grad_grad_sunset"'));
    assert.ok(svg.includes('fill="url(#vm_grad_grad_sunset)"'));
    assert.ok(svg.includes('translate(-60 -190)'));
  }

  // 2. Embeds base64 raster asset as data URI (and strips redundant data: prefix)
  {
    const { manifest, swatches, doc } = makeSvgFixtures();
    const fakeBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const svg = exportArtboardToSvg(doc, swatches, {
      artboardId: 'ab_main',
      includeBleed: false,
      clipToArtboard: false,
      manifest,
      resolveRasterAsset: (id) =>
        id === 'img_dot'
          ? { mimeType: 'image/png', base64: `data:image/png;base64,${fakeBase64}` }
          : undefined,
    });
    assert.ok(svg.includes('<image id="raster_1"'));
    assert.ok(svg.includes(`href="data:image/png;base64,${fakeBase64}"`));
    assert.ok(svg.includes('width="64" height="64"'));
    assert.ok(svg.includes('opacity="0.9"'));
  }

  // 3. External asset link mode when embedRasterAsBase64 is false (Android memory guard)
  {
    const { manifest, swatches, doc } = makeSvgFixtures();
    const svg = exportArtboardToSvg(doc, swatches, {
      artboardId: 'ab_main',
      includeBleed: false,
      clipToArtboard: false,
      manifest,
      embedRasterAsBase64: false,
    });
    assert.ok(svg.includes('<image id="raster_1"'));
    assert.ok(svg.includes('href="assets/dot.png"'));
  }

  // 4. Emits warning and omits <image> when raster payload is missing
  {
    const { manifest, swatches, doc } = makeSvgFixtures();
    const warnings: string[] = [];
    const svg = exportArtboardToSvg(doc, swatches, {
      artboardId: 'ab_main',
      includeBleed: false,
      clipToArtboard: false,
      manifest,
      resolveRasterAsset: () => undefined,
      onWarning: (w) => warnings.push(w),
    });
    assert.equal(warnings.length, 1);
    assert.ok(warnings[0].includes('img_dot'));
    assert.ok(!svg.includes('<image '));
  }

  // 5. Throws when artboardId does not exist
  {
    const { swatches, doc } = makeSvgFixtures();
    assert.throws(
      () =>
        exportArtboardToSvg(doc, swatches, {
          artboardId: 'non_existent',
          includeBleed: false,
          clipToArtboard: false,
        }),
      /No matching artboard found/
    );
  }
});

test('Phase 15: OffscreenCanvas PNG & WebP Raster Exporter, Presets & Memory Guard', async () => {
  const {
    RASTER_SCALE_PRESETS,
    computeClampedRasterDimensions,
    exportArtboardToRaster,
  } = await import('../src/export/rasterExporter');
  type VmPackDocument = import('../src/engine/vmpack.types').VmPackDocument;
  type SwatchesFile = import('../src/engine/vmpack.types').SwatchesFile;

  // 1. Scale presets 1x..4x
  assert.equal(RASTER_SCALE_PRESETS['1x'].scale, 1);
  assert.equal(RASTER_SCALE_PRESETS['2x'].scale, 2);
  assert.equal(RASTER_SCALE_PRESETS['3x'].scale, 3);
  assert.equal(RASTER_SCALE_PRESETS['4x'].scale, 4);

  // 2. Memory guard clamping math (36MP & Android 16MP)
  const ok = computeClampedRasterDimensions(1000, 1000, 2, 36_000_000);
  assert.equal(ok.clamped, false);
  assert.equal(ok.width, 2000);
  assert.equal(ok.height, 2000);

  const clamped = computeClampedRasterDimensions(4000, 4000, 4, 16_000_000);
  assert.equal(clamped.clamped, true);
  assert.ok(clamped.width * clamped.height <= 16_000_000);
  assert.ok(clamped.warning?.includes('16000000'));

  // 3. Mock OffscreenCanvas to test full rendering pipeline in headless Node CI
  const calls: Array<{ op: string; args: unknown[] }> = [];
  let lastBlobOpts: { type?: string; quality?: number } | undefined;
  const origOffscreen = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas;

  class MockOffscreenCanvas {
    public width: number;
    public height: number;
    constructor(w: number, h: number) {
      this.width = w;
      this.height = h;
      calls.push({ op: 'canvas', args: [w, h] });
    }
    getContext() {
      const gradStub = { addColorStop: (...a: unknown[]) => calls.push({ op: 'stop', args: a }) };
      return {
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: 'butt',
        lineJoin: 'miter',
        miterLimit: 10,
        lineDashOffset: 0,
        font: '',
        textAlign: 'left',
        save: () => calls.push({ op: 'save', args: [] }),
        restore: () => calls.push({ op: 'restore', args: [] }),
        scale: (x: number, y: number) => calls.push({ op: 'scale', args: [x, y] }),
        translate: (x: number, y: number) => calls.push({ op: 'translate', args: [x, y] }),
        rotate: (r: number) => calls.push({ op: 'rotate', args: [r] }),
        beginPath: () => calls.push({ op: 'beginPath', args: [] }),
        rect: (...a: number[]) => calls.push({ op: 'rect', args: a }),
        clip: () => calls.push({ op: 'clip', args: [] }),
        fillRect: (...a: number[]) => calls.push({ op: 'fillRect', args: a }),
        moveTo: (...a: number[]) => calls.push({ op: 'moveTo', args: a }),
        lineTo: (...a: number[]) => calls.push({ op: 'lineTo', args: a }),
        bezierCurveTo: (...a: number[]) => calls.push({ op: 'bezierCurveTo', args: a }),
        closePath: () => calls.push({ op: 'closePath', args: [] }),
        fill: (...a: unknown[]) => calls.push({ op: 'fill', args: a }),
        stroke: () => calls.push({ op: 'stroke', args: [] }),
        setLineDash: (...a: unknown[]) => calls.push({ op: 'setLineDash', args: a }),
        fillText: (...a: unknown[]) => calls.push({ op: 'fillText', args: a }),
        drawImage: (...a: unknown[]) => calls.push({ op: 'drawImage', args: a }),
        createLinearGradient: () => {
          calls.push({ op: 'linearGrad', args: [] });
          return gradStub;
        },
        createRadialGradient: () => {
          calls.push({ op: 'radialGrad', args: [] });
          return gradStub;
        },
      };
    }
    async convertToBlob(opts: { type?: string; quality?: number }) {
      lastBlobOpts = opts;
      return new Blob(['mock'], { type: opts.type ?? 'image/png' });
    }
  }

  (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = MockOffscreenCanvas;
  try {
    const swatches: SwatchesFile = {
      schemaVersion: '1.0.0',
      groups: [
        {
          id: 'sg',
          name: 'G',
          items: [
            {
              id: 'sw_lin',
              type: 'linearGradient',
              name: 'Lin',
              angleDeg: 45,
              stops: [
                { offset: 0, color: { space: 'hex', hex: '#0EA5E9', alpha: 1 } },
                { offset: 1, color: { space: 'hex', hex: '#6366F1', alpha: 0.8 } },
              ],
            },
            {
              id: 'sw_rad',
              type: 'radialGradient',
              name: 'Rad',
              stops: [
                { offset: 0, color: { space: 'cmyk', cmyk: [0, 100, 100, 0], alpha: 1 } },
                { offset: 1, color: { space: 'hex', hex: '#FFFFFF', alpha: 0 } },
              ],
            },
          ],
        },
      ],
    };
    const doc: VmPackDocument = {
      schemaVersion: '1.0.0',
      document: {
        id: 'd15',
        title: 'Raster',
        units: 'px',
        colorSpace: 'sRGB',
        dpi: 72,
        artboards: [
          {
            id: 'ab_1',
            name: 'Main',
            x: 50,
            y: 40,
            width: 300,
            height: 200,
            bleed: { top: 10, right: 10, bottom: 10, left: 10 },
          },
        ],
      },
      layers: [
        {
          id: 'l1',
          name: 'L1',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          children: [
            {
              id: 'p1',
              type: 'path',
              name: 'LinBox',
              visible: true,
              locked: false,
              opacity: 1,
              blendMode: 'multiply',
              transform: { tx: 10, ty: 10, sx: 1, sy: 1, rotationDeg: 5 },
              geometry: {
                closed: true,
                fillRule: 'evenodd',
                commands: [
                  { op: 'M', x: 0, y: 0 },
                  { op: 'L', x: 100, y: 0 },
                  { op: 'C', x1: 110, y1: 10, x2: 110, y2: 30, x: 100, y: 40 },
                  { op: 'Z' },
                ],
              },
              appearance: {
                fill: { type: 'swatchRef', refId: 'sw_lin' },
                stroke: {
                  color: { type: 'swatchRef', refId: 'sw_rad' },
                  width: 2,
                  cap: 'round',
                  join: 'bevel',
                  dashArray: [4, 2],
                  dashOffset: 1,
                },
                effects: [],
              },
            },
            {
              id: 't1',
              type: 'text',
              name: 'Txt',
              visible: true,
              locked: false,
              opacity: 1,
              blendMode: 'normal',
              transform: { tx: 20, ty: 30, sx: 1, sy: 1, rotationDeg: 0 },
              text: { content: 'Hello', fontFamily: 'Inter', fontStyle: 'normal', fontSize: 18, align: 'center' },
              appearance: { fill: { type: 'color', color: { space: 'hex', hex: '#111111', alpha: 1 } }, effects: [] },
            },
            {
              id: 'r_ok',
              type: 'raster',
              name: 'Logo',
              visible: true,
              locked: false,
              opacity: 1,
              blendMode: 'normal',
              transform: { tx: 0, ty: 0, sx: 1, sy: 1, rotationDeg: 0 },
              assetRefId: 'img_ok',
              naturalWidth: 32,
              naturalHeight: 32,
              appearance: { effects: [] },
            },
            {
              id: 'r_miss',
              type: 'raster',
              name: 'Missing',
              visible: true,
              locked: false,
              opacity: 1,
              blendMode: 'normal',
              transform: { tx: 0, ty: 0, sx: 1, sy: 1, rotationDeg: 0 },
              assetRefId: 'img_missing',
              naturalWidth: 32,
              naturalHeight: 32,
              appearance: { effects: [] },
            },
          ],
        },
      ],
    };

    const warnings: string[] = [];
    const res = await exportArtboardToRaster(doc, swatches, {
      ...RASTER_SCALE_PRESETS['2x'],
      format: 'webp',
      quality: 0.85,
      includeBleed: true,
      clipToArtboard: true,
      transparentBg: false,
      backgroundColor: '#FFFFFF',
      resolveImageBitmap: async (id) =>
        id === 'img_ok' ? ({} as ImageBitmap) : null,
      onWarning: (w) => warnings.push(w),
    });

    // Bleed box: (300+20)x(200+20) = 320x220 at 2x = 640x440
    assert.equal(res.width, 640);
    assert.equal(res.height, 440);
    assert.equal(res.scaleUsed, 2);
    assert.equal(res.format, 'webp');
    assert.deepEqual(lastBlobOpts, { type: 'image/webp', quality: 0.85 });
    assert.equal(warnings.length, 1);
    assert.ok(warnings[0].includes('img_missing'));
    assert.ok(calls.some((c) => c.op === 'fillRect' && c.args[2] === 320 && c.args[3] === 220));
    assert.ok(calls.some((c) => c.op === 'clip'));
    assert.ok(calls.some((c) => c.op === 'translate' && c.args[0] === -40 && c.args[1] === -30));
    assert.ok(calls.some((c) => c.op === 'linearGrad'));
    assert.ok(calls.some((c) => c.op === 'radialGrad'));
    assert.ok(calls.some((c) => c.op === 'fillText'));
    assert.ok(calls.some((c) => c.op === 'drawImage'));

    // Missing artboard throws clear error
    await assert.rejects(
      () =>
        exportArtboardToRaster(doc, swatches, {
          artboardId: 'nope',
          format: 'png',
          scale: 1,
          includeBleed: false,
          clipToArtboard: false,
          transparentBg: true,
        }),
      /No matching artboard found/
    );
  } finally {
    (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = origOffscreen;
  }
});

test('Phase 17 & 18: Multi-Page PDF Compiler & PdfLibWriterAdapter (CI Gate)', async () => {
  const {
    toPoints,
    compilePdfPageSpecs,
    exportDocumentToPdf,
  } = await import('../src/export/pdfExporter');
  const { PdfLibWriterAdapter } = await import('../src/export/pdfLibWriter');
  type VmPackDocument = import('../src/engine/vmpack.types').VmPackDocument;
  type SwatchesFile = import('../src/engine/vmpack.types').SwatchesFile;
  type PdfPageSpec = import('../src/export/pdfExporter').PdfPageSpec;
  type PdfWriterAdapter = import('../src/export/pdfExporter').PdfWriterAdapter;

  // 1. Unit conversion to PDF points (1pt = 1/72 in)
  assert.equal(toPoints(72, 'pt'), 72);
  assert.ok(Math.abs(toPoints(25.4, 'mm') - 72) < 1e-6);
  assert.ok(Math.abs(toPoints(2.54, 'cm') - 72) < 1e-6);
  assert.ok(Math.abs(toPoints(96, 'px', 96) - 72) < 1e-6);
  assert.ok(Math.abs(toPoints(300, 'px', 300) - 72) < 1e-6);

  const makePdfFixtures = (opts?: { withActiveEffect?: boolean; onlyUnsupportedEffect?: boolean }) => {
    const swatches: SwatchesFile = {
      schemaVersion: '1.0.0',
      groups: [
        {
          id: 'g1',
          name: 'Brand',
          items: [
            {
              id: 'sw_primary',
              type: 'solid',
              name: 'Primary',
              color: { space: 'hex', hex: '#0EA5E9', alpha: 1 },
            },
            {
              id: 'sw_grad',
              type: 'linearGradient',
              name: 'Grad',
              angleDeg: 0,
              stops: [
                { offset: 0, color: { space: 'cmyk', cmyk: [0, 80, 100, 0], alpha: 1 } },
                { offset: 1, color: { space: 'srgb', rgba: [0.1, 0.2, 0.8, 1], alpha: 1 } },
              ],
            },
          ],
        },
      ],
    };

    const doc: VmPackDocument = {
      schemaVersion: '1.0.0',
      document: {
        id: 'doc_pdf',
        title: 'Print Deck',
        units: 'mm',
        colorSpace: 'CMYK',
        dpi: 300,
        artboards: [
          {
            id: 'ab1',
            name: 'Page 1',
            x: 10,
            y: 20,
            width: 100,
            height: 50,
            bleed: { top: 3, right: 3, bottom: 3, left: 3 },
          },
          {
            id: 'ab2',
            name: 'Page 2',
            x: 150,
            y: 20,
            width: 80,
            height: 60,
            bleed: { top: 5, right: 5, bottom: 5, left: 5 },
          },
        ],
      },
      layers: [
        {
          id: 'layer_vis',
          name: 'Artwork',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          children: [
            {
              id: 'p1',
              name: 'Card',
              type: 'path',
              visible: true,
              locked: false,
              opacity: 0.9,
              blendMode: 'normal',
              transform: { tx: 5, ty: 5, sx: 1, sy: 1, rotationDeg: 0 },
              geometry: {
                closed: true,
                commands: [
                  { op: 'M', x: 0, y: 0 },
                  { op: 'L', x: 40, y: 0 },
                  { op: 'C', x1: 50, y1: 10, x2: 50, y2: 20, x: 40, y: 30 },
                  { op: 'L', x: 0, y: 30 },
                  { op: 'Z' },
                ],
              },
              appearance: {
                fill: { type: 'swatchRef', refId: 'sw_primary' },
                stroke: {
                  color: { type: 'swatchRef', refId: 'sw_grad' },
                  width: 1.5,
                  cap: 'round',
                  join: 'round',
                },
                effects: opts?.withActiveEffect
                  ? [
                      {
                        id: 'fx1',
                        type: 'dropShadow',
                        enabled: true,
                        params: { blur: 4 },
                      },
                    ]
                  : opts?.onlyUnsupportedEffect
                    ? [
                        {
                          id: 'fx2',
                          type: 'unknown',
                          enabled: true,
                          unsupported: true,
                          params: {},
                        },
                        {
                          id: 'fx3',
                          type: 'gaussianBlur',
                          enabled: false,
                          params: { radius: 2 },
                        },
                      ]
                    : [],
              },
            },
            {
              id: 'p_hidden',
              name: 'Hidden',
              type: 'path',
              visible: false,
              locked: false,
              opacity: 1,
              blendMode: 'normal',
              transform: { tx: 0, ty: 0, sx: 1, sy: 1, rotationDeg: 0 },
              geometry: {
                closed: true,
                commands: [
                  { op: 'M', x: 0, y: 0 },
                  { op: 'L', x: 10, y: 10 },
                  { op: 'Z' },
                ],
              },
              appearance: {
                fill: { type: 'color', color: { space: 'hex', hex: '#000000', alpha: 1 } },
                effects: [],
              },
            },
          ],
        },
        {
          id: 'layer_hidden',
          name: 'Guides',
          visible: false,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          children: [],
        },
      ],
    };

    return { swatches, doc };
  };

  // 2. Multi-artboard boxes, crop marks, contentShift, hidden layer filtering
  {
    const { doc } = makePdfFixtures({ onlyUnsupportedEffect: true });
    const specs = compilePdfPageSpecs(doc, {
      scope: 'allArtboards',
      includeBleed: true,
      cropMarks: true,
      cropMarkLengthPt: 18,
      cropMarkOffsetPt: 6,
    });
    assert.equal(specs.length, 2);

    const p0 = specs[0];
    const margin = 18 + 6 + 4; // 28pt
    const bleed3 = toPoints(3, 'mm');
    const w1 = toPoints(100, 'mm');
    const h1 = toPoints(50, 'mm');

    assert.ok(Math.abs(p0.trimBox.x - (margin + bleed3)) < 1e-6);
    assert.ok(Math.abs(p0.trimBox.y - (margin + bleed3)) < 1e-6);
    assert.ok(Math.abs(p0.trimBox.width - w1) < 1e-6);
    assert.ok(Math.abs(p0.trimBox.height - h1) < 1e-6);
    assert.ok(Math.abs(p0.bleedBox.width - (w1 + bleed3 * 2)) < 1e-6);
    assert.ok(Math.abs(p0.mediaBox.width - (p0.bleedBox.width + margin * 2)) < 1e-6);
    assert.equal(p0.cropMarks.length, 8);
    assert.ok(Math.abs(p0.contentShift.tx - (p0.trimBox.x - toPoints(10, 'mm'))) < 1e-6);
    assert.ok(Math.abs(p0.contentShift.ty - (p0.trimBox.y - toPoints(20, 'mm'))) < 1e-6);
    assert.equal(p0.layers.length, 1);
    assert.equal(p0.rasterizeEffects, false);
  }

  // 3. includeBleed: false, cropMarks: false, includeHiddenLayers: true, active effect flag
  {
    const { doc } = makePdfFixtures({ withActiveEffect: true });
    const specs = compilePdfPageSpecs(doc, {
      scope: 'activeArtboard',
      activeArtboardId: 'ab2',
      includeBleed: false,
      cropMarks: false,
      includeHiddenLayers: true,
    });
    assert.equal(specs.length, 1);
    const p = specs[0];
    assert.equal(p.artboardId, 'ab2');
    assert.equal(p.cropMarks.length, 0);
    assert.deepEqual(p.trimBox, p.bleedBox);
    assert.deepEqual(p.trimBox, p.mediaBox);
    assert.equal(p.layers.length, 2);
    assert.equal(p.rasterizeEffects, true);
  }

  // 4. selectedArtboards filter & PdfWriterAdapter delegation
  {
    const { doc, swatches } = makePdfFixtures();
    const addedIds: string[] = [];
    let createdMeta: { title: string; colorSpaceHint: string } | null = null;
    const mockWriter: PdfWriterAdapter = {
      async createDocument(meta) {
        createdMeta = meta;
      },
      async addPage(spec: PdfPageSpec) {
        addedIds.push(spec.artboardId);
      },
      async finalize() {
        return new Uint8Array([37, 80, 68, 70]);
      },
    };
    const out = await exportDocumentToPdf(
      doc,
      swatches,
      { scope: 'selectedArtboards', artboardIds: ['ab2'], includeBleed: true, cropMarks: false },
      mockWriter
    );
    assert.deepEqual(createdMeta, { title: 'Print Deck', colorSpaceHint: 'CMYK' });
    assert.deepEqual(addedIds, ['ab2']);
    assert.equal(out.byteLength, 4);

    assert.throws(
      () =>
        compilePdfPageSpecs(doc, {
          scope: 'selectedArtboards',
          artboardIds: ['missing_id'],
          includeBleed: false,
          cropMarks: false,
        }),
      /No artboards selected/
    );
  }

  // 5. Real PdfLibWriterAdapter end-to-end (vector pass + TrimBox/BleedBox + raster fallback + finalize cleanup)
  {
    const { doc, swatches } = makePdfFixtures();
    const writer = new PdfLibWriterAdapter({ producer: 'Vector Master Test' });
    const bytes = await exportDocumentToPdf(
      doc,
      swatches,
      { scope: 'allArtboards', includeBleed: true, cropMarks: true },
      writer
    );
    // Valid PDF magic header "%PDF"
    assert.deepEqual(Array.from(bytes.slice(0, 4)), [37, 80, 68, 70]);
    // Reload serialized PDF (handles object-stream compression) and verify TrimBox/BleedBox/MediaBox
    const { PDFDocument } = await import('pdf-lib');
    const loadedPdf = await PDFDocument.load(bytes);
    assert.equal(loadedPdf.getPageCount(), 2);
    const p0 = loadedPdf.getPage(0);
    const p0Trim = p0.getTrimBox();
    const p0Bleed = p0.getBleedBox();
    const p0Media = p0.getMediaBox();
    const bleed3 = toPoints(3, 'mm');
    assert.ok(Math.abs(p0Trim.width - toPoints(100, 'mm')) < 1e-2);
    assert.ok(Math.abs(p0Trim.height - toPoints(50, 'mm')) < 1e-2);
    assert.ok(Math.abs(p0Bleed.width - (toPoints(100, 'mm') + bleed3 * 2)) < 1e-2);
    assert.ok(p0Media.width > p0Bleed.width);
    // finalize() releases internal doc
    await assert.rejects(() => writer.finalize(), /no initialized document/);

    // Hybrid raster fallback hook invoked when rasterizeEffects === true
    const fxFixture = makePdfFixtures({ withActiveEffect: true });
    let fallbackCalled = 0;
    const onePxPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    );
    const rasterWriter = new PdfLibWriterAdapter({
      async renderPageRasterFallback() {
        fallbackCalled += 1;
        return { pngBytes: new Uint8Array(onePxPng), width: 1, height: 1 };
      },
    });
    const fxBytes = await exportDocumentToPdf(
      fxFixture.doc,
      fxFixture.swatches,
      { scope: 'activeArtboard', activeArtboardId: 'ab1', includeBleed: true, cropMarks: true },
      rasterWriter
    );
    assert.equal(fallbackCalled, 1);
    assert.deepEqual(Array.from(fxBytes.slice(0, 4)), [37, 80, 68, 70]);
  }
});

test('Phase 19: Journal Replay Utility & Recovery State Machine Integration (CI Gate)', async () => {
  const { replayRecoverySession } = await import('../src/recovery/journalReplay');
  const { CrashRecoverySessionManager } = await import('../src/recovery/recoverySessionManager');
  const { InMemoryRecoveryStorageAdapter } = await import('../src/recovery/storageAdapters');
  type RecoverySessionMeta = import('../src/recovery/recovery.types').RecoverySessionMeta;

  interface TestDoc {
    ops: string[];
  }

  const root = 'recovery/sessions';

  // 1. maxJournalLinesBeforeSnapshot triggers automatic snapshot & resets journal
  {
    const storage = new InMemoryRecoveryStorageAdapter(root);
    const docState: TestDoc = { ops: ['init'] };
    const manager = new CrashRecoverySessionManager(
      storage,
      {
        sessionsRootDir: root,
        debounceMs: 60_000,
        snapshotIntervalMs: 60_000,
        maxJournalLinesBeforeSnapshot: 3,
        keepBackupOnCleanClose: false,
      },
      'web',
      async () => ({ snapshotJson: JSON.stringify(docState), docId: 'd1', title: 'Doc 1' })
    );
    try {
      await manager.dispatch({
        type: 'SESSION_OPEN',
        docId: 'd1',
        title: 'Doc 1',
        appVersion: '1.0.0',
        schemaVersion: '1.0.0',
      });
      const sid = manager.ctx.sessionId!;
      for (let i = 1; i <= 3; i += 1) {
        docState.ops.push(`cmd_${i}`);
        await manager.dispatch({
          type: 'COMMAND_COMMITTED',
          commandId: `c_${i}`,
          commandType: 'ADD_OP',
          summary: { label: `cmd_${i}` },
          timestamp: 1000 + i,
        });
      }
      assert.equal(manager.ctx.state, 'active');
      assert.equal(manager.ctx.journalSeq, 0);
      assert.equal(await storage.exists(`${root}/${sid}/journal.ndjson`), false);
      assert.ok(manager.ctx.meta?.snapshotSha256);

      // Clean close removes state.lock & session directory
      await manager.dispatch({ type: 'CLEAN_CLOSE' });
      assert.equal(manager.ctx.state, 'clean_closed');
      assert.equal(await storage.exists(`${root}/${sid}/state.lock`), false);
    } finally {
      manager.dispose();
    }
  }

  // 2. Crash detection + replay with valid entry, truncated JSON tail & duplicate seq
  {
    const storage = new InMemoryRecoveryStorageAdapter(root);
    const manager = new CrashRecoverySessionManager(
      storage,
      {
        sessionsRootDir: root,
        debounceMs: 60_000,
        snapshotIntervalMs: 60_000,
        maxJournalLinesBeforeSnapshot: 100,
        keepBackupOnCleanClose: true,
      },
      'windows',
      async () => ({
        snapshotJson: JSON.stringify({ ops: ['base'] } satisfies TestDoc),
        docId: 'd2',
        title: 'Crashed Doc',
      })
    );
    try {
      const sid = 'ses_crash_test';
      const dir = `${root}/${sid}`;
      const snapJson = JSON.stringify({ ops: ['base'] } satisfies TestDoc);
      storage.files.set(`${dir}/base-snapshot.vm`, snapJson);
      const validSha = await storage.computeSha256(`${dir}/base-snapshot.vm`);
      const meta: RecoverySessionMeta = {
        sessionId: sid,
        docId: 'd2',
        title: 'Crashed Doc',
        appVersion: '1.0.0',
        schemaVersion: '1.0.0',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        snapshotSha256: validSha,
        journalLineCount: 3,
        warnings: [],
      };
      storage.files.set(`${dir}/meta.json`, JSON.stringify(meta));
      storage.files.set(`${dir}/state.lock`, JSON.stringify({ sessionId: sid, platform: 'windows' }));
      storage.files.set(
        `${dir}/journal.ndjson`,
        [
          JSON.stringify({
            seq: 1,
            commandId: 'c1',
            commandType: 'ADD_OP',
            timestamp: 10,
            summary: { label: 'draw_rect' },
          }),
          JSON.stringify({
            seq: 1,
            commandId: 'c1_dup',
            commandType: 'ADD_OP',
            timestamp: 11,
            summary: { label: 'dup_rect' },
          }),
          '{"seq":2,"commandId":"c2","comm', // truncated crash tail
        ].join('\n')
      );

      const unclosed = await manager.detectUnclosedSessions();
      assert.equal(unclosed.length, 1);
      assert.equal(unclosed[0].sessionId, sid);
      assert.equal(manager.ctx.state, 'crashed_pending_recovery');

      const report = await replayRecoverySession<TestDoc>({
        sessionDir: dir,
        storage,
        parseSnapshot: (raw) => JSON.parse(raw) as TestDoc,
        applyEntry: (doc, entry) => ({
          ops: [...doc.ops, String((entry.summary as { label?: string }).label ?? entry.commandType)],
        }),
      });
      assert.equal(report.baseSnapshotFound, true);
      assert.equal(report.snapshotSha256Matched, true);
      assert.equal(report.totalLinesRead, 3);
      assert.equal(report.replayedCount, 1);
      assert.equal(report.outOfOrderEntries, 1);
      assert.equal(report.corruptTailLines, 1);
      assert.deepEqual(report.recoveredDoc?.ops, ['base', 'draw_rect']);

      // SHA-256 mismatch warning when snapshot altered
      storage.files.set(`${dir}/base-snapshot.vm`, JSON.stringify({ ops: ['tampered'] }));
      const tamperedReport = await replayRecoverySession<TestDoc>({
        sessionDir: dir,
        storage,
        parseSnapshot: (raw) => JSON.parse(raw) as TestDoc,
        applyEntry: (doc, entry) => ({
          ops: [...doc.ops, String((entry.summary as { label?: string }).label ?? '')],
        }),
      });
      assert.equal(tamperedReport.snapshotSha256Matched, false);
      assert.ok(tamperedReport.warnings.some((w) => w.includes('SHA-256 mismatch')));

      // Missing snapshot returns null doc gracefully
      const missingReport = await replayRecoverySession<TestDoc>({
        sessionDir: `${root}/does_not_exist`,
        storage,
        parseSnapshot: (raw) => JSON.parse(raw) as TestDoc,
        applyEntry: (doc) => doc,
      });
      assert.equal(missingReport.baseSnapshotFound, false);
      assert.equal(missingReport.recoveredDoc, null);
    } finally {
      manager.dispose();
    }
  }

  // 3. Corrupt meta.json still allows best-effort replay & atomicRename failure sets error state
  {
    const storage = new InMemoryRecoveryStorageAdapter(root);
    const dir = `${root}/ses_bad_meta`;
    storage.files.set(`${dir}/meta.json`, '{broken-json');
    storage.files.set(`${dir}/base-snapshot.vm`, JSON.stringify({ ops: ['ok'] }));
    const metaReport = await replayRecoverySession<TestDoc>({
      sessionDir: dir,
      storage,
      parseSnapshot: (raw) => JSON.parse(raw) as TestDoc,
      applyEntry: (doc) => doc,
    });
    assert.equal(metaReport.baseSnapshotFound, true);
    assert.equal(metaReport.snapshotSha256Matched, null);
    assert.ok(metaReport.warnings.some((w) => w.includes('meta.json')));

    const failStorage = new InMemoryRecoveryStorageAdapter(root);
    const manager = new CrashRecoverySessionManager(
      failStorage,
      {
        sessionsRootDir: root,
        debounceMs: 60_000,
        snapshotIntervalMs: 60_000,
        maxJournalLinesBeforeSnapshot: 10,
        keepBackupOnCleanClose: true,
      },
      'android',
      async () => ({ snapshotJson: '{"ops":[]}', docId: 'd3', title: 'Doc 3' })
    );
    try {
      await manager.dispatch({
        type: 'SESSION_OPEN',
        docId: 'd3',
        title: 'Doc 3',
        appVersion: '1.0.0',
        schemaVersion: '1.0.0',
      });
      const origRename = failStorage.atomicRename.bind(failStorage);
      let failOnce = true;
      failStorage.atomicRename = async (tmp, target) => {
        if (failOnce) {
          failOnce = false;
          throw new Error('Disk full during rename');
        }
        return origRename(tmp, target);
      };
      await manager.dispatch({ type: 'DEBOUNCE_ELAPSED' });
      assert.equal(manager.ctx.state, 'error');
      assert.ok(manager.ctx.lastError?.includes('Disk full'));
    } finally {
      manager.dispose();
    }
  }
});

test('Phase 20: Live .vmpack ZIP Archive Bridge (Round-Trip, Deduplication & Migration)', async () => {
  const { packVectorDocToVmPackZip, unpackVmPackZipToVectorDoc } = await import(
    '../src/engine/vmpackZipBridge'
  );
  const { unzipSync } = await import('fflate');

  const doc = createNewDocument({ name: 'ZIP RoundTrip', width: 600, height: 400, starterContent: true });
  const layer = doc.layers[0];
  const onePxDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  // Two image nodes sharing the same data URL should be deduplicated to one asset entry
  const img1 = createVectorObject('image', layer.id, {
    x: 10,
    y: 10,
    width: 64,
    height: 64,
    src: onePxDataUrl,
  });
  const img2 = createVectorObject('image', layer.id, {
    x: 100,
    y: 10,
    width: 64,
    height: 64,
    src: onePxDataUrl,
  });
  doc.objects[img1.id] = img1;
  doc.objects[img2.id] = img2;
  layer.objectIds.push(img1.id, img2.id);

  const packed = packVectorDocToVmPackZip(doc);
  assert.equal(packed.zipBytes[0], 0x50); // 'P'
  assert.equal(packed.zipBytes[1], 0x4b); // 'K'
  assert.equal(packed.manifest.assets.length, 1);

  const rawEntries = unzipSync(packed.zipBytes);
  assert.ok(rawEntries['manifest.json']);
  assert.ok(rawEntries['document.json']);
  assert.ok(rawEntries['swatches.json']);
  assert.ok(rawEntries[packed.manifest.assets[0].path]);

  const unpacked = unpackVmPackZipToVectorDoc(packed.zipBytes);
  assert.equal(unpacked.doc.name, 'ZIP RoundTrip');
  assert.equal(unpacked.errors.length, 0);
  assert.equal(unpacked.embeddedAssets['asset_1']?.mimeType, 'image/png');
  assert.ok(unpacked.doc.objects[img1.id]?.src?.startsWith('data:image/png;base64,'));
  assert.ok(unpacked.doc.objects[img2.id]?.src?.startsWith('data:image/png;base64,'));

  // Missing required entry fails cleanly
  assert.throws(() => unpackVmPackZipToVectorDoc(new Uint8Array([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])));
});

test('Phase 21: Upgraded PdfLibWriterAdapter (Clip, Text, Outlines, Raster & Multi-Stop Gradients)', async () => {
  const { exportDocumentToPdf } = await import('../src/export/pdfExporter');
  const { PdfLibWriterAdapter } = await import('../src/export/pdfLibWriter');
  const { PDFDocument } = await import('pdf-lib');
  type VmPackDocument = import('../src/engine/vmpack.types').VmPackDocument;
  type SwatchesFile = import('../src/engine/vmpack.types').SwatchesFile;

  const onePxPngB64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  const swatches: SwatchesFile = {
    schemaVersion: '1.0.0',
    groups: [
      {
        id: 'g',
        name: 'Gradients',
        items: [
          {
            id: 'lin_grad',
            type: 'linearGradient',
            name: 'Sky',
            angleDeg: 0,
            stops: [
              { offset: 0, color: { space: 'hex', hex: '#0EA5E9', alpha: 1 } },
              { offset: 1, color: { space: 'hex', hex: '#6366F1', alpha: 1 } },
            ],
          },
          {
            id: 'rad_grad',
            type: 'radialGradient',
            name: 'Glow',
            stops: [
              { offset: 0, color: { space: 'hex', hex: '#FDE047', alpha: 1 } },
              { offset: 1, color: { space: 'hex', hex: '#EF4444', alpha: 0.8 } },
            ],
          },
        ],
      },
    ],
  };

  const doc: VmPackDocument = {
    schemaVersion: '1.0.0',
    document: {
      id: 'pdf_rich',
      title: 'Rich Vector Print',
      units: 'pt',
      colorSpace: 'sRGB',
      dpi: 72,
      artboards: [
        {
          id: 'ab1',
          name: 'Main',
          x: 0,
          y: 0,
          width: 400,
          height: 300,
          bleed: { top: 9, right: 9, bottom: 9, left: 9 },
        },
      ],
    },
    layers: [
      {
        id: 'l1',
        name: 'Content',
        visible: true,
        locked: false,
        opacity: 1,
        blendMode: 'normal',
        children: [
          {
            id: 'p_lin',
            name: 'Linear Box',
            type: 'path',
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal',
            transform: { tx: 10, ty: 10, sx: 1, sy: 1, rotationDeg: 0 },
            geometry: {
              closed: true,
              commands: [
                { op: 'M', x: 0, y: 0 },
                { op: 'L', x: 120, y: 0 },
                { op: 'L', x: 120, y: 60 },
                { op: 'L', x: 0, y: 60 },
                { op: 'Z' },
              ],
            },
            appearance: { fill: { type: 'swatchRef', refId: 'lin_grad' }, effects: [] },
          },
          {
            id: 'p_rad',
            name: 'Radial Badge',
            type: 'path',
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal',
            transform: { tx: 160, ty: 10, sx: 1, sy: 1, rotationDeg: 0 },
            geometry: {
              closed: true,
              commands: [
                { op: 'M', x: 0, y: 0 },
                { op: 'L', x: 80, y: 0 },
                { op: 'L', x: 80, y: 80 },
                { op: 'L', x: 0, y: 80 },
                { op: 'Z' },
              ],
            },
            appearance: { fill: { type: 'swatchRef', refId: 'rad_grad' }, effects: [] },
          },
          {
            id: 't1',
            name: 'Headline',
            type: 'text',
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal',
            transform: { tx: 20, ty: 120, sx: 1, sy: 1, rotationDeg: 0 },
            text: {
              content: 'Vector Master Print\nLine 2 বাংলা fallback',
              fontFamily: 'Helvetica',
              fontStyle: 'bold',
              fontSize: 18,
              align: 'left',
            },
            appearance: { fill: { type: 'color', color: { space: 'hex', hex: '#111827', alpha: 1 } }, effects: [] },
          },
          {
            id: 'r1',
            name: 'Embedded Photo',
            type: 'raster',
            visible: true,
            locked: false,
            opacity: 0.9,
            blendMode: 'normal',
            transform: { tx: 260, ty: 100, sx: 1, sy: 1, rotationDeg: 0 },
            assetRefId: 'img_1',
            naturalWidth: 40,
            naturalHeight: 40,
            appearance: { effects: [] },
          },
        ],
      },
    ],
  };

  let outlineCalled = 0;
  const writer = new PdfLibWriterAdapter({
    clipToBleedBox: true,
    resolveRasterAsset: (id) =>
      id === 'img_1' ? { mimeType: 'image/png', base64: onePxPngB64 } : undefined,
    outlineTextToSvgPaths: () => {
      outlineCalled += 1;
      return null; // fall through to StandardFonts rendering
    },
  });

  const bytes = await exportDocumentToPdf(
    doc,
    swatches,
    { scope: 'allArtboards', includeBleed: true, cropMarks: true },
    writer
  );
  assert.equal(outlineCalled, 1);
  const loaded = await PDFDocument.load(bytes);
  assert.equal(loaded.getPageCount(), 1);
  assert.ok(Math.abs(loaded.getPage(0).getBleedBox().width - 418) < 1e-2);
});

test('Phase 22: Native Electron & Android Recovery Adapters, Security Guards & Export Worker Fallback', async () => {
  const {
    ElectronRecoveryStorageAdapter,
    AndroidRecoveryStorageAdapter,
    createPlatformRecoveryStorageAdapter,
  } = await import('../src/recovery/storageAdapters');
  const { runExportJob } = await import('../src/export/exportWorkerClient');
  const { vectorDocToVmPackBundle } = await import('../src/engine/vmpackValidator');

  // 1. Electron adapter + path traversal rejection
  const store = new Map<string, string>();
  const electronAdapter = new ElectronRecoveryStorageAdapter({
    ensureDir: async () => undefined,
    writeTempFile: async (t, c) => {
      const tmp = `${t}.tmp`;
      store.set(tmp, c);
      return tmp;
    },
    computeSha256: async (p) => `sha_${(store.get(p) ?? '').length}`,
    atomicRename: async (tmp, t) => {
      const v = store.get(tmp);
      if (v === undefined) throw new Error('missing tmp');
      store.set(t, v);
      store.delete(tmp);
    },
    appendLine: async (p, line) => {
      store.set(p, (store.get(p) ?? '') + line + '\n');
    },
    readText: async (p) => store.get(p) ?? null,
    exists: async (p) => store.has(p),
    removeFile: async (p) => {
      store.delete(p);
    },
    removeDirRecursive: async (d) => {
      for (const k of Array.from(store.keys())) {
        if (k.startsWith(d)) store.delete(k);
      }
    },
    listSessions: async () => ['ses_win_1'],
  });

  const tmp = await electronAdapter.writeTempFile('recovery/sessions/ses_win_1/meta.json', '{"ok":true}');
  await electronAdapter.atomicRename(tmp, 'recovery/sessions/ses_win_1/meta.json');
  assert.equal(await electronAdapter.readText('recovery/sessions/ses_win_1/meta.json'), '{"ok":true}');
  assert.deepEqual(await electronAdapter.listSessions(), ['ses_win_1']);
  await assert.rejects(() => electronAdapter.readText('recovery/sessions/../../secret.txt'), /traversal rejected/);

  // 2. Android adapter contract + traversal guard
  const aStore = new Map<string, string>();
  const androidAdapter = new AndroidRecoveryStorageAdapter({
    recoveryEnsureDir: () => true,
    recoveryWriteTemp: (t, c) => {
      const p = `${t}.tmp`;
      aStore.set(p, c);
      return p;
    },
    recoverySha256: (p) => `asha_${(aStore.get(p) ?? '').length}`,
    recoveryAtomicRename: (tmp, t) => {
      const v = aStore.get(tmp);
      if (v === undefined) return false;
      aStore.set(t, v);
      aStore.delete(tmp);
      return true;
    },
    recoveryAppendLine: (p, l) => {
      aStore.set(p, (aStore.get(p) ?? '') + l + '\n');
      return true;
    },
    recoveryReadText: (p) => aStore.get(p) ?? null,
    recoveryExists: (p) => aStore.has(p),
    recoveryRemoveFile: (p) => {
      aStore.delete(p);
      return true;
    },
    recoveryRemoveDir: (d) => {
      for (const k of Array.from(aStore.keys())) if (k.startsWith(d)) aStore.delete(k);
      return true;
    },
    recoveryListSessions: () => '["ses_and_1"]',
  });
  const atmp = await androidAdapter.writeTempFile('recovery/sessions/ses_and_1/base-snapshot.vm', '{}');
  await androidAdapter.atomicRename(atmp, 'recovery/sessions/ses_and_1/base-snapshot.vm');
  assert.equal(await androidAdapter.exists('recovery/sessions/ses_and_1/base-snapshot.vm'), true);
  assert.deepEqual(await androidAdapter.listSessions(), ['ses_and_1']);
  await assert.rejects(() => androidAdapter.exists('../outside'), /traversal rejected/);

  // 3. Factory falls back cleanly in Node
  const created = createPlatformRecoveryStorageAdapter('recovery/sessions');
  assert.equal(created.platform, 'web');

  // 4. exportWorkerClient gracefully executes SVG & PDF jobs in headless Node
  const doc = createNewDocument({ name: 'Worker Fallback', width: 300, height: 200, starterContent: true });
  const bundle = vectorDocToVmPackBundle(doc);
  const svgRes = await runExportJob({
    kind: 'svg',
    doc: bundle.document,
    swatches: bundle.swatches,
    assets: {},
    includeBleed: true,
    clipToArtboard: true,
  });
  assert.equal(svgRes.ok, true);
  if (svgRes.ok && svgRes.kind === 'svg') {
    assert.ok(svgRes.svg.includes('<svg'));
  }

  const pdfRes = await runExportJob({
    kind: 'pdf',
    doc: bundle.document,
    swatches: bundle.swatches,
    assets: {},
    options: { scope: 'allArtboards', includeBleed: true, cropMarks: true },
  });
  assert.equal(pdfRes.ok, true);
  if (pdfRes.ok && pdfRes.kind === 'pdf') {
    assert.deepEqual(Array.from(pdfRes.bytes.slice(0, 4)), [37, 80, 68, 70]);
  }
});

test('Phase 23: Live App Wiring Verification (Dialogs, Native Bridges & File Associations)', () => {
  const appSrc = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
  const mobileSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/MobileWorkspace.tsx'), 'utf8');
  const mainCjs = fs.readFileSync(path.join(process.cwd(), 'desktop/main.cjs'), 'utf8');
  const preloadCjs = fs.readFileSync(path.join(process.cwd(), 'desktop/preload.cjs'), 'utf8');
  const builderYml = fs.readFileSync(path.join(process.cwd(), 'electron-builder.yml'), 'utf8');
  const androidScript = fs.readFileSync(path.join(process.cwd(), 'scripts/configure-android.mjs'), 'utf8');

  assert.ok(appSrc.includes('<PreferencesDialog'));
  assert.ok(appSrc.includes('<UnifiedExportDialog'));
  assert.ok(appSrc.includes('<CrashRecoveryDialog'));
  assert.ok(appSrc.includes('routeKeyShortcut'));
  const saveHelpersSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/savePayloadHelpers.ts'), 'utf8');
  assert.ok(appSrc.includes('packVectorDocToVmPackZip') || saveHelpersSrc.includes('packVectorDocToVmPackZip'));
  assert.ok(appSrc.includes('unpackVmPackZipToVectorDoc'));
  assert.ok(mobileSrc.includes('<MobileModifierHud'));
  assert.ok(mobileSrc.includes('TouchStylusGestureEngine'));
  assert.ok(mainCjs.includes('vm:recovery-atomic-rename'));
  assert.ok(mainCjs.includes('vmpack'));
  assert.ok(preloadCjs.includes('recovery:'));
  assert.ok(builderYml.includes('ext: vmpack'));
  assert.ok(androidScript.includes('recoveryAtomicRename'));
  assert.ok(androidScript.includes('.vmpack') && androidScript.includes('pathPattern='));
});

test('Phase 24: Tool Grid Accessibility, Keyboard Navigation & Complete Tool Double-Click Coverage', async () => {
  const sidebarSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/ToolsSidebar.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
  const uts = await import('../src/tools/universalToolSystem');
  const iconSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/toolIcons.tsx'), 'utf8');

  // 1. Focus-mode toolGridRef semantics, keyboard navigation & accessible flyout triggers
  for (const token of [
    'role="toolbar"',
    'aria-label="Vector Tools"',
    'aria-orientation="vertical"',
    'handleToolGridKeyDown',
    'aria-pressed={isGroupActive}',
    'data-active={isGroupActive ? \'true\' : undefined}',
    'focus-visible:ring-1',
    'role="menuitem"',
  ]) {
    assert.ok(sidebarSrc.includes(token), `ToolsSidebar.tsx missing "${token}"`);
  }
  assert.ok(
    sidebarSrc.includes('tabIndex={0}') && sidebarSrc.includes("Variants (${group.tools.length})"),
    'ToolsSidebar flyout caret must be keyboard-focusable with variant count label'
  );

  // 2. Complete double-click action & icon coverage for all 97 tools
  assert.equal(ALL_TOOLS.length, 97);
  for (const tool of ALL_TOOLS) {
    const act = uts.getToolDoubleClickAction(tool.id);
    const label = uts.getToolDoubleClickLabel(tool.id);
    assert.ok(act !== null, `Tool "${tool.id}" must provide a double-click action`);
    assert.ok(typeof label === 'string' && label.length > 0, `Tool "${tool.id}" must provide a double-click tooltip label`);
    assert.ok(
      iconSrc.includes(`'${tool.id}':`) || iconSrc.includes(`${tool.id}:`),
      `TOOL_ICONS must map tool "${tool.id}"`
    );
  }

  // 3. App.tsx routes tool-info double-click actions to status bar feedback
  assert.ok(appSrc.includes("act.kind === 'tool-info'"), 'App.tsx must handle tool-info double-click actions');
});

test('Phase 25: Full Illustrator Video Parity (86 Tools, Shaper, Flare, Grids, Path Repair, Liquify Suite, Symbolism, Slices, Rotate View & Shortcuts)', async () => {
  const ite = await import('../src/engine/illustratorToolsEngine');
  const { createNewDocument, createVectorObject } = await import('../src/engine/documentFactory');

  // 1. Video-aligned shortcuts
  assert.equal(resolveShortcutMatch('n', true)?.toolId, 'shaper');
  assert.equal(resolveShortcutMatch('k', false)?.toolId, 'live-paint');
  assert.equal(resolveShortcutMatch('l', true)?.toolId, 'live-paint-select');
  assert.equal(resolveShortcutMatch('v', true)?.toolId, 'perspective-select');
  assert.equal(resolveShortcutMatch('k', true)?.toolId, 'slice');
  assert.equal(resolveShortcutMatch('h', true)?.toolId, 'rotate-view');

  // 2. Rotate view snap (free vs Shift 15-degree snap) & slice normalization
  assert.equal(ite.snapRotateViewAngle(22.34, false), 22.3);
  assert.equal(ite.snapRotateViewAngle(22.34, true), 15);
  assert.equal(ite.snapRotateViewAngle(38, true), 45);
  const sl = ite.normalizeSliceRect({ x: 300, y: 200 }, { x: 100, y: 50 }, 3);
  assert.equal(sl.x, 100);
  assert.equal(sl.y, 50);
  assert.equal(sl.width, 200);
  assert.equal(sl.height, 150);
  assert.equal(sl.name, 'Slice 03');

  // 3. Shaper gesture recognition (line, ellipse, rect)
  const lineRec = ite.recognizeShaperGesture([
    { x: 0, y: 0 },
    { x: 50, y: 0 },
    { x: 100, y: 0 },
  ]);
  assert.equal(lineRec?.kind, 'line');

  const circlePts = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return { x: 100 + Math.cos(a) * 50, y: 100 + Math.sin(a) * 50 };
  });
  const ellipseRec = ite.recognizeShaperGesture(circlePts);
  assert.equal(ellipseRec?.kind, 'ellipse');

  // 4. Flare, Rectangular Grid & Polar Grid generators
  const flare = ite.createFlareObjects('layer_1', { x: 200, y: 200 }, 80, 12, 3);
  assert.equal(flare[0].type, 'group');
  assert.equal(flare.length, 1 + 2 + 12 + 3);

  const rGrid = ite.createRectangularGridObjects('layer_1', 10, 20, 200, 120, 3, 4);
  assert.equal(rGrid[0].type, 'group');
  assert.equal(rGrid.length, 1 + 1 + 2 + 3); // group + frame + (rows-1) + (cols-1)

  const pGrid = ite.createPolarGridObjects('layer_1', 10, 20, 200, 200, 4, 8);
  assert.equal(pGrid[0].type, 'group');
  assert.equal(pGrid.length, 1 + 4 + 8);

  // 5. Path Eraser, Join & Reshape
  const pathPd = {
    closed: false,
    points: [
      { id: 'p0', x: 0, y: 0, pointType: 'corner' as const },
      { id: 'p1', x: 50, y: 0, pointType: 'corner' as const },
      { id: 'p2', x: 100, y: 0, pointType: 'corner' as const },
    ],
  };
  const erased = ite.applyPathEraserToPathData(pathPd, { x: 10, y: 10 }, [{ x: 60, y: 10 }], 15);
  assert.ok(erased && erased.points.length === 2, 'Path eraser should remove vertex inside brush stroke');

  const pathA = createVectorObject('path', 'layer_1', {
    x: 0,
    y: 0,
    width: 50,
    height: 2,
    pathData: {
      closed: false,
      points: [
        { id: 'a0', x: 0, y: 0, pointType: 'corner' },
        { id: 'a1', x: 50, y: 0, pointType: 'corner' },
      ],
    },
  });
  const pathB = createVectorObject('path', 'layer_1', {
    x: 60,
    y: 0,
    width: 50,
    height: 2,
    pathData: {
      closed: false,
      points: [
        { id: 'b0', x: 0, y: 0, pointType: 'corner' },
        { id: 'b1', x: 50, y: 0, pointType: 'corner' },
      ],
    },
  });
  const joined = ite.joinTwoOpenPaths(pathA, pathB);
  assert.ok(joined && joined.pathData.points.length === 4, 'Join must combine endpoints into one open path');

  const reshaped = ite.reshapePathWithDrag(pathPd, { x: 50, y: 0 }, 0, 20, 40);
  assert.ok(reshaped.points[1].y > 15, 'Reshape must move nearby vertex smoothly');

  // 6. All 6 Liquify mode mappings & all 7 Symbolism tools (including Alt reverse)
  for (const [toolId, mode] of [
    ['twirl', 'twirl'],
    ['pucker', 'pucker'],
    ['bloat', 'bloat'],
    ['scallop', 'scallop'],
    ['crystallize', 'crystallize'],
    ['wrinkle', 'wrinkle'],
  ] as const) {
    assert.equal(ite.isLiquifyVariantTool(toolId), true);
    assert.equal(ite.TOOL_ID_TO_LIQUIFY_MODE[toolId], mode);
  }

  const doc = createNewDocument();
  const symObj = createVectorObject('ellipse', doc.activeLayerId, {
    x: 100,
    y: 100,
    width: 40,
    height: 40,
    opacity: 0.8,
  });
  doc.objects[symObj.id] = symObj;
  doc.layers[0].objectIds.push(symObj.id);
  const center = { x: 120, y: 120 };
  const origW = symObj.width;
  assert.equal(ite.applySymbolismBrushToDoc(doc, 'symbol-sizer', center, center, 80, {}), 1);
  assert.ok(symObj.width > origW, 'Symbol sizer should grow object');
  const grownW = symObj.width;
  assert.equal(ite.applySymbolismBrushToDoc(doc, 'symbol-sizer', center, center, 80, { altKey: true }), 1);
  assert.ok(symObj.width < grownW, 'Symbol sizer with Alt should shrink object');
  assert.equal(ite.applySymbolismBrushToDoc(doc, 'symbol-spinner', { x: 135, y: 120 }, center, 80, {}), 1);
  assert.ok((symObj.rotation || 0) !== 0, 'Symbol spinner should rotate object');
  const opBefore = symObj.opacity;
  assert.equal(ite.applySymbolismBrushToDoc(doc, 'symbol-screener', center, center, 80, {}), 1);
  assert.ok(symObj.opacity < opBefore, 'Symbol screener should lower opacity');
  assert.equal(ite.applySymbolismBrushToDoc(doc, 'symbol-styler', center, center, 80, { activeFill: '#EF4444', activeStroke: '#111827' }), 1);
  assert.equal(symObj.fill.color, '#EF4444');

  // 7. VectorCanvas & App.tsx live wiring tokens
  const canvasSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/VectorCanvas.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/CanvasPrepressOverlays.tsx'), 'utf8');
  for (const token of [
    'recognizeShaperGesture',
    'createFlareObjects',
    'createRectangularGridObjects',
    'createPolarGridObjects',
    'applyPathEraserToPathData',
    'joinTwoOpenPaths',
    'reshapePathWithDrag',
    'applySymbolismBrushToDoc',
    'view.viewRotation',
    'view.showPrintTiling',
    'doc.slices',
    "kind: 'scrub-zoom'",
    "kind: 'rotate-view'",
    "kind: 'print-tiling'",
    "kind: 'slice-move'",
  ]) {
    assert.ok(canvasSrc.includes(token), `VectorCanvas.tsx missing "${token}"`);
  }
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes("e.key === 'Enter' && !e.shiftKey && !e.altKey"), 'App.tsx must open active tool options on Enter');
  assert.ok(appSrc.includes("e.key === '[' || e.key === ']'"), 'App.tsx must resize brush/eraser/liquify/symbolism with [ and ]');
});

test('Phase 26: 43-Panel Illustrator Video Parity, Window > Type Submenu & Panel Engines', async () => {
  const {
    ALL_VIDEO_PANEL_IDS,
    DEFAULT_MAGIC_WAND_SETTINGS,
    UNICODE_GLYPH_BLOCKS,
    analyzeDocumentFlattening,
    applyVariableDataSet,
    buildDocumentInfoReport,
    computeSeparationsColorFilter,
    createCustomBrushFromPreset,
    formatCommentsShareSummary,
    generateCssForSelection,
    parseVariablesCsv,
    selectMatchingMagicWandObjects,
  } = await import('../src/engine/studioPanelsEngine');
  const { MENU_REGISTRY } = await import('../src/engine/menuRegistry');

  assert.equal(ALL_VIDEO_PANEL_IDS.length, 43, 'Must define all 43 Illustrator video panels');

  const rightDockSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/RightDockPanels.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const canvasSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/VectorCanvas.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/CanvasPrepressOverlays.tsx'), 'utf8');
  const windowMenu = MENU_REGISTRY.find((m) => m.id === 'Window');
  assert.ok(windowMenu, 'Window menu must exist');
  const menuPanelIds = new Set<string>();
  const collectPanels = (items: typeof windowMenu.items) => {
    for (const item of items) {
      if (item.panelId) menuPanelIds.add(item.panelId);
      if (item.children) collectPanels(item.children);
    }
  };
  collectPanels(windowMenu.items);

  for (const pid of ALL_VIDEO_PANEL_IDS) {
    assert.ok(rightDockSrc.includes(`case '${pid}':`), `RightDockPanels must render "${pid}"`);
    assert.ok(appSrc.includes(`case '${pid}':`), `App renderMobilePanel must render "${pid}"`);
    assert.ok(menuPanelIds.has(pid), `Window menu must expose "${pid}"`);
  }

  const typeSubmenu = windowMenu.items.find((it) => it.id === 'window:type-group');
  assert.ok(typeSubmenu && (typeSubmenu.children?.length ?? 0) === 7, 'Window > Type submenu must contain 7 panels');
  assert.ok(canvasSrc.includes('view.flattenerPreview?.enabled'), 'VectorCanvas must render Flattener Preview overlay');

  // Engine unit tests
  const doc = createNewDocument({ name: 'Panels Test', width: 800, height: 600 });
  const r1 = createVectorObject('rect', doc.layers[0].id, {
    x: 20,
    y: 30,
    width: 120,
    height: 80,
    name: 'HeroCard',
    fill: { type: 'solid', color: '#0EA5E9' },
    opacity: 0.75,
    overprintFill: true,
  });
  const r2 = createVectorObject('rect', doc.layers[0].id, {
    x: 200,
    y: 30,
    width: 100,
    height: 80,
    name: 'Rectangle 2',
    fill: { type: 'solid', color: '#0EA5E9' },
    opacity: 1,
  });
  const t1 = createVectorObject('text', doc.layers[0].id, {
    x: 20,
    y: 140,
    width: 200,
    height: 40,
    name: 'Headline',
    text: 'Hello',
    fontFamily: 'Inter',
    fontSize: 28,
    fill: { type: 'solid', color: '#0F172A' },
  });
  doc.objects[r1.id] = r1;
  doc.objects[r2.id] = r2;
  doc.objects[t1.id] = t1;

  // CSS generation respects unnamed toggle
  const cssNamedOnly = generateCssForSelection([r1, r2], false, doc.gradients);
  assert.ok(cssNamedOnly.includes('.herocard') && cssNamedOnly.includes('is unnamed'));
  const cssAll = generateCssForSelection([r1, r2], true, doc.gradients);
  assert.ok(cssAll.includes('.rectangle-2'));

  // Flattener analysis
  const flat = analyzeDocumentFlattening(doc);
  assert.ok(flat.transparentIds.includes(r1.id) && flat.overprintIds.includes(r1.id));

  // Document Info report supports selectionOnly & fonts category
  const fontsAll = buildDocumentInfoReport(doc, doc.artboards[0], 'fonts', [], false);
  assert.ok(fontsAll.some((r) => r.label.includes('Inter')));
  const objsSel = buildDocumentInfoReport(doc, doc.artboards[0], 'objects', [r1], true);
  assert.equal(objsSel[0].value, '1');

  // Magic Wand matching
  const matched = selectMatchingMagicWandObjects(doc, r1, { ...DEFAULT_MAGIC_WAND_SETTINGS, matchFillColor: true, fillTolerance: 5 });
  assert.ok(matched.includes(r1.id) && matched.includes(r2.id));

  // Separations plate filter
  const noCyan = computeSeparationsColorFilter('#00FFFF', { cyan: false, magenta: true, yellow: true, black: true });
  assert.equal(noCyan.toLowerCase(), '#ffffff');

  // Variables CSV import + apply
  doc.variables = [{ id: 'v1', name: 'Title', kind: 'text', objectId: t1.id }];
  const parsed = parseVariablesCsv('Title\n"Launch Day"\n"Big Sale"', doc.variables);
  assert.equal(parsed.dataSets.length, 2);
  applyVariableDataSet(doc, parsed.dataSets[1]);
  assert.equal(doc.objects[t1.id].text, 'Big Sale');

  // Glyphs include Bangla/Bengali block
  assert.ok(UNICODE_GLYPH_BLOCKS.some((b) => b.id === 'bangla' && b.glyphs.includes('৳')));

  // Comments summary & custom brush
  const summary = formatCommentsShareSummary(
    [{ id: 'c1', author: 'A', text: 'Adjust spacing', resolved: false, createdAt: '', replies: [] }],
    doc.name
  );
  assert.ok(summary.includes('Adjust spacing'));
  const brush = createCustomBrushFromPreset('Nib 1', { type: 'calligraphic', size: 16 });
  assert.equal(brush.size, 16);
});

test('Top-right Window Close (X) Button Closes Application Across Desktop, Android & Web', () => {
  const titleBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TitleMenuBar.tsx'), 'utf8');
  const mainCjsSrc = fs.readFileSync(path.resolve(process.cwd(), 'desktop/main.cjs'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

  assert.ok(
    titleBarSrc.includes('title="Close Application"') &&
      titleBarSrc.includes("onClick={() => onAction('file:exit')}") &&
      !titleBarSrc.includes('title="Close Document"'),
    'TitleMenuBar top-right (X) button must dispatch file:exit instead of file:close'
  );
  assert.ok(
    mainCjsSrc.includes("ipcMain.on('vm:close'") &&
      mainCjsSrc.includes('mainWindow.close()') &&
      mainCjsSrc.includes('app.quit()'),
    'Electron main process must safely close mainWindow or quit on vm:close'
  );
  assert.ok(
    appSrc.includes('window.electronAPI?.close') &&
      appSrc.includes('window.VectorMasterAndroid?.closeApp') &&
      appSrc.includes('window.close()') &&
      appSrc.includes('vm-exit-dialog-title'),
    'App file:exit handler must support Electron, Android WebView, window.close(), and an in-app exit dialog fallback'
  );
});

test('Local Save Dialogs Support 12 Universal Formats Across Desktop, Android & Web', async () => {
  const {
    UNIVERSAL_SAVE_FORMATS,
    sanitizeSaveFilename,
    getProjectFormatMeta,
    inferSaveFormatFromFilename,
    getAllUniversalPickerTypes,
    getAllUniversalElectronFilters,
  } = await import('../src/storage/localFileSaver');
  const { buildUniversalExportBlob } = await import('../src/export/exportEngine');

  assert.ok(UNIVERSAL_SAVE_FORMATS.length >= 10, 'Must expose at least 10 universal save formats');
  for (const required of ['vmp', 'vm', 'vmpack', 'pdf', 'ai', 'svg', 'eps', 'dxf', 'png', 'jpg', 'webp', 'json'] as const) {
    assert.ok(UNIVERSAL_SAVE_FORMATS.includes(required), `Missing required universal format: ${required}`);
  }
  assert.equal(sanitizeSaveFilename('My:Logo/v1*?', 'vmp'), 'My_Logo_v1_.vmp');
  assert.equal(sanitizeSaveFilename('BrandKit.vmp', 'pdf'), 'BrandKit.pdf');
  assert.equal(sanitizeSaveFilename('Poster.jpeg', 'jpg'), 'Poster.jpg');
  assert.equal(inferSaveFormatFromFilename('poster.jpeg'), 'jpg');
  assert.equal(inferSaveFormatFromFilename('brochure.pdf'), 'pdf');
  assert.equal(inferSaveFormatFromFilename('logo.ai'), 'ai');
  assert.equal(inferSaveFormatFromFilename('banner.png'), 'png');
  assert.equal(getProjectFormatMeta('pdf').mimeType, 'application/pdf');
  assert.equal(getProjectFormatMeta('vmpack').mimeType, 'application/zip');
  assert.equal(getAllUniversalPickerTypes('pdf').length, UNIVERSAL_SAVE_FORMATS.length);
  assert.equal(getAllUniversalElectronFilters('pdf').length, UNIVERSAL_SAVE_FORMATS.length + 1);

  // Verify real encoding for vector/print/data formats
  const doc = createNewDocument({ name: 'Universal Save Test', width: 400, height: 300 });
  const rect = createVectorObject('rect', doc.layers[0].id, { x: 20, y: 20, width: 120, height: 80 });
  doc.objects[rect.id] = rect;
  doc.layers[0].objectIds.push(rect.id);
  for (const fmt of ['vmp', 'json', 'svg', 'eps', 'dxf', 'ai', 'pdf'] as const) {
    const out = await buildUniversalExportBlob(doc, fmt);
    assert.ok(out.blob.size > 0, `buildUniversalExportBlob(${fmt}) must produce non-empty output`);
  }

  const root = process.cwd();
  const saverSrc = fs.readFileSync(path.resolve(root, 'src/storage/localFileSaver.ts'), 'utf8');
  const dialogSrc = fs.readFileSync(path.resolve(root, 'src/components/SaveFileDialog.tsx'), 'utf8');
  const mainCjsSrc = fs.readFileSync(path.resolve(root, 'desktop/main.cjs'), 'utf8');
  const preloadSrc = fs.readFileSync(path.resolve(root, 'desktop/preload.cjs'), 'utf8');
  const exportSrc = fs.readFileSync(path.resolve(root, 'src/export/exportEngine.ts'), 'utf8');
  const studioSrc = fs.readFileSync(path.resolve(root, 'src/components/TemplateStudioModal.tsx'), 'utf8');
  const coreSrc = fs.readFileSync(path.resolve(root, 'src/panels/SwatchesPanel.tsx'), 'utf8');
  const illusSrc = fs.readFileSync(path.resolve(root, 'src/panels/IllustratorWorkflowPanels.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(root, 'src/App.tsx'), 'utf8');

  assert.ok(
    saverSrc.includes('saveWithUniversalNativeDialog') &&
      saverSrc.includes('showSaveFilePicker') &&
      saverSrc.includes('excludeAcceptAllOption: false') &&
      saverSrc.includes('innerErr instanceof TypeError') &&
      saverSrc.includes('pickerErr') &&
      saverSrc.includes('writeErr') &&
      saverSrc.includes('VectorMasterAndroid?.saveFile'),
    'localFileSaver must support universal native dialogs with separated picker vs write error handling'
  );
  assert.ok(
    dialogSrc.includes('Project & Package Formats') &&
      dialogSrc.includes('Vector & Print Formats') &&
      dialogSrc.includes('Raster Image Formats') &&
      dialogSrc.includes('vm-save-format-select') &&
      dialogSrc.includes('File name:') &&
      dialogSrc.includes('Save as type:') &&
      dialogSrc.includes('Open in New Tab') &&
      dialogSrc.includes('Saved Projects in Browser') &&
      !dialogSrc.includes('Local Disk (C:)') &&
      dialogSrc.includes('Cancel'),
    'SaveFileDialog must render a clean, honest universal Save As dialog with 12 grouped formats and Open in New Tab link'
  );
  assert.ok(
    mainCjsSrc.includes("ipcMain.handle('vm:pick-save-path'") &&
      mainCjsSrc.includes("ipcMain.handle('vm:write-saved-file'") &&
      mainCjsSrc.includes('approvedSavePaths') &&
      preloadSrc.includes('pickSavePath') &&
      preloadSrc.includes('writeSavedFile'),
    'Electron must expose allowlisted pickSavePath/writeSavedFile IPC handlers with all 12 formats'
  );
  assert.ok(
    exportSrc.includes('showSaveFilePicker') && exportSrc.includes('buildUniversalExportBlob'),
    'exportEngine must provide buildUniversalExportBlob and showSaveFilePicker support'
  );
  assert.ok(
    studioSrc.includes('saveLocalFileWithDialog') &&
      coreSrc.includes('saveLocalFileWithDialog') &&
      illusSrc.includes('saveLocalFileWithDialog'),
    'Backup JSON, .vmase palette, and CSS exports must all route through saveLocalFileWithDialog'
  );
  assert.ok(
    appSrc.includes('saveWithUniversalNativeDialog') &&
      appSrc.includes("performLocalSave('save')") &&
      appSrc.includes("performLocalSave('save-as')") &&
      appSrc.includes("performLocalSave('save-copy')") &&
      appSrc.includes("performLocalSave('save-vm')") &&
      appSrc.includes("performLocalSave('export-vmpack')") &&
      appSrc.includes('<SaveFileDialog'),
    'App.tsx must route all save actions through universal native dialog + SaveFileDialog'
  );
  const importHelpersSrc = fs.readFileSync(path.resolve('src/app/importFileHelpers.ts'), 'utf8');
  assert.ok(
    appSrc.includes('.vmp,.vm,.vmpack,.pdf,.ai,.svg,.eps,.dxf,.png,.jpg,.jpeg,.webp,.json') &&
      (appSrc.includes("lower.endsWith('.pdf')") ||
        (appSrc.includes('isImportableAssetFilename') && importHelpersSrc.includes("'pdf'"))) &&
      mainCjsSrc.includes("extensions: ['vmp', 'vm', 'vmpack']"),
    'File > Open must expose and import all universal project, vector, print, and raster formats'
  );
});

test('Unified app icon and file icon (.vmp, .vm, .vmpack) across desktop, Android, web, and UI', () => {
  const iconFiles = [
    'public/icons/icon-64.png',
    'public/icons/icon-192.png',
    'public/icons/icon-512.png',
    'public/icons/foreground-512.png',
    'public/favicon.ico',
    'public/favicon.svg',
    'desktop/icon.png',
    'desktop/icon.ico',
  ];
  for (const rel of iconFiles) {
    const abs = path.resolve(process.cwd(), rel);
    assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 2048, `Expected unified icon ${rel} to exist and be non-empty`);
  }

  // PNG icons generated from brand asset must include RGBA alpha channel (colorType 6) for transparent corners
  for (const rel of ['public/icons/icon-64.png', 'public/icons/icon-192.png', 'public/icons/icon-512.png', 'public/icons/foreground-512.png', 'desktop/icon.png']) {
    const buf = fs.readFileSync(path.resolve(process.cwd(), rel));
    assert.equal(buf[25], 6, `${rel} must be RGBA (colorType 6) so rounded corners stay transparent`);
  }

  // favicon.svg must embed the exact PNG brand icon rather than a mismatched hand-drawn approximation
  const faviconSvg = fs.readFileSync(path.resolve(process.cwd(), 'public/favicon.svg'), 'utf8');
  assert.ok(faviconSvg.includes('data:image/png;base64,'), 'public/favicon.svg must embed the unified brand PNG');

  // electron-builder.yml must assign desktop/icon.ico to win, installer, uninstaller, and all project file associations
  const ebYml = fs.readFileSync(path.resolve(process.cwd(), 'electron-builder.yml'), 'utf8');
  for (const ext of ['vmp', 'vm', 'vmpack']) {
    assert.ok(
      new RegExp(`- ext:\\s*${ext}[\\s\\S]*?icon:\\s*desktop/icon\\.ico`).test(ebYml),
      `electron-builder.yml must associate .${ext} files with icon: desktop/icon.ico`
    );
  }
  assert.ok(ebYml.includes('signAndEditExecutable: true'), 'electron-builder.yml must keep signAndEditExecutable: true so the installed EXE keeps its brand icon');
  assert.ok(ebYml.includes('asarUnpack:') && ebYml.includes('desktop/icon.ico'), 'electron-builder.yml must unpack desktop/icon.ico for Windows shell/window loading');
  assert.ok(ebYml.includes('installerHeaderIcon: desktop/icon.ico') && ebYml.includes('shortcutName: VECTOR MASTER'), 'electron-builder.yml must configure installerHeaderIcon and shortcutName');

  // Electron main process must prefer icon.ico on Windows, set AppUserModelId, and recognize .vm alongside .vmp and .vmpack
  const mainCjs = fs.readFileSync(path.resolve(process.cwd(), 'desktop/main.cjs'), 'utf8');
  assert.ok(
    mainCjs.includes("'icon.ico'") &&
      mainCjs.includes("app.setAppUserModelId('com.mosaddaq.vectormaster')") &&
      mainCjs.includes('app.asar.unpacked') &&
      mainCjs.includes("vm: 'VECTOR MASTER Package'"),
    'desktop/main.cjs must use unpacked icon.ico on Windows, set AppUserModelId, and register .vm format metadata'
  );

  // Android configuration must register .vmp, .vmpack, and .vm intent filters and brand navy background
  const androidScript = fs.readFileSync(path.resolve(process.cwd(), 'scripts/configure-android.mjs'), 'utf8');
  for (const ext of ['vmp', 'vmpack', 'vm']) {
    assert.ok(androidScript.includes(`pathPattern=".*\\\\\\\\.${ext}"`), `configure-android.mjs must register .${ext} intent filter`);
  }
  assert.ok(androidScript.includes('#090D52'), 'configure-android.mjs must set brand navy adaptive icon background');

  // Web HTML and manifest must link unified icons
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.ok(
    indexHtml.includes('./icons/icon-64.png') &&
      indexHtml.includes('./icons/icon-192.png') &&
      indexHtml.includes('./icons/icon-512.png') &&
      indexHtml.includes('./favicon.ico') &&
      indexHtml.includes('./favicon.svg'),
    'index.html must reference unified PNG, ICO, and SVG brand icons'
  );
  const manifest = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/manifest.webmanifest'), 'utf8'));
  assert.ok(manifest.icons.length >= 4, 'manifest.webmanifest must list 64, 192, 512, and maskable foreground icons');

  // In-app UI chrome and file dialogs must consistently use the unified brand icons
  for (const rel of [
    'src/components/TitleMenuBar.tsx',
    'src/components/StartWorkspace.tsx',
    'src/components/MobileWorkspace.tsx',
    'src/components/StudioModals.tsx',
    'src/components/SaveFileDialog.tsx',
    'src/components/UnifiedExportDialog.tsx',
  ]) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.ok(src.includes('./icons/icon-'), `${rel} must render unified ./icons/icon-* brand asset`);
  }
});

test('PDF Complete UI Architecture: Ribbon Removed, Modular Toolbars, Layout Tabs, Command Bar & Enhanced Title/Tabs/Status', () => {
  assert.ok(
    !fs.existsSync(path.resolve(process.cwd(), 'src/components/StudioRibbon.tsx')),
    'Retired StudioRibbon.tsx must be cleaned up after user requested removing ribbons'
  );

  const modSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ModularToolbars.tsx'), 'utf8');
  assert.ok(
    modSrc.includes("drawing:") &&
      modSrc.includes("modify:") &&
      modSrc.includes("annotation:") &&
      modSrc.includes('vm_modular_toolbars_v1') &&
      modSrc.includes("'float'") &&
      modSrc.includes("'right'"),
    'ModularToolbars must provide Drawing, Modify, and Annotation toolbars with left/right/float docking and customization'
  );

  const cmdSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CommandAndLayoutBar.tsx'), 'utf8');
  assert.ok(
    cmdSrc.includes('Model') &&
      cmdSrc.includes('Layout {idx + 1}') &&
      cmdSrc.includes('vm_command_history_v1') &&
      cmdSrc.includes('Recent Commands'),
    'CommandAndLayoutBar must provide Model/Layout tabs, + Add Layout, autocomplete, and command history'
  );

  const titleSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(
    !titleSrc.includes('Notification Center') &&
      !titleSrc.includes('Help & Support') &&
      !titleSrc.includes('Classic Workspace') &&
      !titleSrc.includes('Search tools & commands...') &&
      titleSrc.includes('Switch Dark / Light Theme') &&
      titleSrc.includes('Close Application'),
    'TitleMenuBar must keep the clean minimal menu bar with Theme and Window controls'
  );

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(
    !appSrc.includes('<StudioRibbon') &&
      appSrc.includes('<ModularToolbarsDock') &&
      appSrc.includes('<CommandAndLayoutBar') &&
      appSrc.includes('togglePinTab') &&
      appSrc.includes('reorderTabs') &&
      appSrc.includes('hoveredTabPreview') &&
      appSrc.includes('transparencyGrid') &&
      appSrc.includes('cursorCoords'),
    'App.tsx must unmount StudioRibbon while keeping Modular Toolbars, Command/Layout Bar, Tab Pin/Reorder/Preview, Transparency Grid, and live cursor coordinates'
  );
});

test('Unified Panel Chrome: Single-Panel Default, Outer Icon Rail, Pin Auto-Hide & More Menu', () => {
  const dockSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/RightDockPanels.tsx'), 'utf8');
  assert.ok(
    dockSrc.includes('useState(false)') && dockSrc.includes('const [stackedMode, setStackedMode] = useState(false);'),
    'RightDockPanels must default stackedMode to false for clean single-panel view'
  );
  assert.ok(
    dockSrc.includes('vm_dock_pinned_v1') && dockSrc.includes('Pin') && dockSrc.includes('PinOff') && dockSrc.includes('onMouseLeave'),
    'RightDockPanels must persist pinned state and auto-hide on mouse leave when unpinned'
  );
  assert.ok(
    dockSrc.includes('MoreHorizontal') && dockSrc.includes('Reset Panel Layout') && dockSrc.includes('Stacked Panel Mode'),
    'RightDockPanels must expose a MoreHorizontal (...) panel options menu with reset and stacked mode toggle'
  );
  assert.ok(
    dockSrc.includes('bg-sky-500/20 text-sky-400'),
    'RightDockPanels active rail icon must highlight with soft cyan-blue background'
  );
  const rightOrderIdx = dockSrc.lastIndexOf("dockSide === 'right' ? (");
  assert.ok(rightOrderIdx !== -1, 'RightDockPanels must order dock columns conditionally by dockSide');
  const rightBlock = dockSrc.slice(rightOrderIdx, rightOrderIdx + 220);
  assert.ok(
    rightBlock.indexOf('{resizeHandle}') < rightBlock.indexOf('{mainColumn}') &&
      rightBlock.indexOf('{mainColumn}') < rightBlock.indexOf('{railStrip}'),
    'Right dock must render [resizeHandle][mainColumn][railStrip] so the icon rail sits on the outer right edge'
  );
});

test('Smooth & Comfortable Panel Animations: Zero Overshoot, Content Cross-Fade & Smooth Ribbon', () => {
  const cssSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.ok(
    cssSrc.includes('--vm-spring-ease: cubic-bezier(0.22, 1, 0.36, 1)') &&
      cssSrc.includes('--vm-spring-dock: cubic-bezier(0.22, 1, 0.36, 1)'),
    'index.css must use smooth critically damped cubic-bezier curves with zero jarring overshoot'
  );
  assert.ok(
    cssSrc.includes('.vm-panel-content-enter') &&
      cssSrc.includes('.vm-menu-pop-right') &&
      cssSrc.includes('.vm-dock-backdrop'),
    'index.css must define smooth panel content cross-fade, right-origin menu pop, and backdrop fade classes'
  );
  const dockSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/RightDockPanels.tsx'), 'utf8');
  assert.ok(
    dockSrc.includes('vm-panel-content-enter') && dockSrc.includes('vm-menu-pop-right') && dockSrc.includes('vm-dock-backdrop'),
    'RightDockPanels must animate panel switches, right-aligned menus, and mobile scrim smoothly'
  );
  assert.ok(
    !fs.existsSync(path.resolve(process.cwd(), 'src/components/StudioRibbon.tsx')),
    'Retired StudioRibbon.tsx must remain removed'
  );
});

test('Stationary Vertical Icon Strip: Zero Shift During Panel Expand/Collapse', () => {
  const dockSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/RightDockPanels.tsx'), 'utf8');
  assert.ok(
    dockSrc.includes("railTwoCol ? 'w-[76px]' : 'w-[42px]'") &&
      dockSrc.includes('vm_dock_rail_twocol_v1') &&
      dockSrc.includes('grid grid-cols-2') &&
      dockSrc.includes('ChevronsLeft') &&
      dockSrc.includes('ChevronsRight') &&
      !dockSrc.includes("isRailOnly ? '' : dockSide === 'right' ? 'border-l' : 'border-r'"),
    'railStrip must keep fixed 42px/76px widths, support double-column chevron toggle, and keep a constant border regardless of panel expand/collapse state'
  );
  assert.ok(
    dockSrc.includes('width: isRailOnly ? 0 : drawerWidth,') &&
      dockSrc.includes("dockSide === 'right' ? { right: railOffset } : { left: railOffset }") &&
      dockSrc.includes("isResizing ? '' : 'vm-dock-panel'"),
    'mainColumn must independently animate width from 0 to drawerWidth as an overlay anchored beside railOffset'
  );
  assert.ok(
    dockSrc.includes('relative z-30 shrink-0 w-[42px] h-full') &&
      dockSrc.includes('relative z-30 shrink-0 w-full h-9'),
    'outer vertical and horizontal dock asides must keep fixed layout footprints so expanding/collapsing never shifts the workspace'
  );
  assert.ok(
    dockSrc.includes('absolute top-0 bottom-0 z-30 w-1.5 cursor-ew-resize'),
    'resizeHandle must use zero-flow absolute positioning so toggling the panel never shifts the icon strip'
  );
  assert.ok(
    !dockSrc.includes('style={{ width: isRailOnly ? 42 : width }}'),
    'outer aside must not animate width together with mainColumn'
  );
  const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(
    canvasSrc.includes('panX: v.panX - dCenterX') && canvasSrc.includes('panY: v.panY - dCenterY'),
    'VectorCanvas ResizeObserver must compensate panX/panY when surrounding toolbars or ribbons resize without a window resize'
  );
});

test('Auto-Hide Vertical Panel Strip: Rotated Title Tab & Hover-to-Expand', () => {
  const dockSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/RightDockPanels.tsx'), 'utf8');
  assert.ok(
    dockSrc.includes('autoHideTab') &&
      dockSrc.includes("writingMode: 'vertical-rl'") &&
      dockSrc.includes('showHiddenTab'),
    'RightDockPanels must render a vertical auto-hide panel title strip when in hide mode'
  );
  assert.ok(
    dockSrc.includes('scheduleHoverExpand') &&
      dockSrc.includes('scheduleHoverCollapse') &&
      dockSrc.includes('hoverExpanded'),
    'RightDockPanels must smoothly expand on hover over the hidden strip and collapse on mouse leave'
  );
  const rightOrderIdx = dockSrc.lastIndexOf("dockSide === 'right' ? (");
  const rightBlock = dockSrc.slice(rightOrderIdx, rightOrderIdx + 240);
  assert.ok(
    rightBlock.indexOf('{mainColumn}') < rightBlock.indexOf('{autoHideTab}') &&
      rightBlock.indexOf('{autoHideTab}') < rightBlock.indexOf('{railStrip}'),
    'Right dock must place the vertical auto-hide tab strip immediately beside the stationary icon rail'
  );
});

test('Four-Side Dockable Panels System: Engine, Drop Zones, Multi-Floating & App Wiring', async () => {
  const dl = await import('../src/engine/dockLayoutSchema');
  const initial = dl.createDefaultFourSideDockState('right');
  assert.equal(dl.getPanelDockZone(initial, 'layers'), 'right');
  assert.equal(initial.order.left.length, 0);
  assert.equal(initial.order.top.length, 0);
  assert.equal(initial.order.bottom.length, 0);
  assert.equal(initial.floating.length, 0);

  // Move panels across all 4 sides and floating simultaneously
  const s1 = dl.movePanelToDockZone(initial, 'layers', 'left');
  assert.equal(dl.getPanelDockZone(s1, 'layers'), 'left');
  assert.equal(s1.activeTab.left, 'layers');
  assert.ok(!s1.order.right.includes('layers'));
  assert.ok(s1.activeTab.right && s1.activeTab.right !== 'layers');

  const s2 = dl.movePanelToDockZone(s1, 'color', 'top');
  assert.equal(dl.getPanelDockZone(s2, 'color'), 'top');
  assert.equal(s2.activeTab.top, 'color');

  const s3 = dl.movePanelToDockZone(s2, 'history', 'bottom');
  assert.equal(dl.getPanelDockZone(s3, 'history'), 'bottom');
  assert.equal(s3.activeTab.bottom, 'history');

  const s4 = dl.movePanelToDockZone(s3, 'properties', 'float', { x: 420, y: 180 });
  assert.equal(dl.getPanelDockZone(s4, 'properties'), 'float');
  assert.equal(s4.floating.length, 1);
  assert.equal(s4.floating[0].panelId, 'properties');
  assert.equal(s4.floating[0].x, 420);
  assert.equal(s4.floating[0].y, 180);

  // Re-dock floating panel back to right
  const s5 = dl.movePanelToDockZone(s4, 'properties', 'right');
  assert.equal(dl.getPanelDockZone(s5, 'properties'), 'right');
  assert.equal(s5.floating.length, 0);

  // Reorder inside a dock
  const beforeIdx = s5.order.right.indexOf('swatches');
  const targetId = s5.order.right[0];
  if (beforeIdx > 0 && targetId) {
    const s6 = dl.reorderPanelInDock(s5, 'right', 'swatches', targetId);
    assert.equal(s6.order.right[0], 'swatches');
  }

  // Hit-testing all 4 edges, center float, and outside bounds
  const rect = { left: 100, top: 80, width: 1000, height: 600 };
  assert.equal(dl.detectDockDropZone(114, 380, rect), 'left');
  assert.equal(dl.detectDockDropZone(120, 380, rect), 'float');
  assert.equal(dl.detectDockDropZone(1086, 380, rect), 'right');
  assert.equal(dl.detectDockDropZone(600, 95, rect), 'top');
  assert.equal(dl.detectDockDropZone(600, 665, rect), 'bottom');
  assert.equal(dl.detectDockDropZone(600, 380, rect), 'float');
  assert.equal(dl.detectDockDropZone(20, 380, rect), null);
  assert.equal(dl.detectDockDropZone(600, 900, rect), null);

  // Source wiring assertions (minimal subtle edge highlight only — no distracting dock labels or boxes)
  const overlaySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/DockDropOverlay.tsx'), 'utf8');
  assert.ok(
    overlaySrc.includes('data-snap-highlight="left"') &&
      overlaySrc.includes('data-snap-highlight="right"') &&
      overlaySrc.includes('data-snap-highlight="top"') &&
      overlaySrc.includes('data-snap-highlight="bottom"') &&
      !overlaySrc.includes('Dock Left') &&
      !overlaySrc.includes('Dock Right') &&
      !overlaySrc.includes('Dock Top') &&
      !overlaySrc.includes('Dock Bottom'),
    'DockDropOverlay must show only subtle text-free edge snap highlights with no distracting labels'
  );

  const dockSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/RightDockPanels.tsx'), 'utf8');
  assert.ok(
    dockSrc.includes('dockSlot') &&
      dockSrc.includes('startPointerDragCandidate') &&
      dockSrc.includes('renderDockZoneButtons') &&
      dockSrc.includes('Dock to Top Side') &&
      dockSrc.includes('Dock to Bottom Side') &&
      dockSrc.includes('Dock to Left Side') &&
      dockSrc.includes('Dock to Right Side'),
    'RightDockPanels must support all 4 dock sides, drag handles, and dock zone menu actions'
  );

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes('fourSideDock') &&
      appSrc.includes('DockDropOverlay') &&
      appSrc.includes('dockSlot="top"') &&
      appSrc.includes('dockSlot="bottom"') &&
      appSrc.includes('dockSlot="left"') &&
      appSrc.includes('dockSlot="right"') &&
      appSrc.includes('dockSlot="floating"'),
    'App.tsx must mount all four dock slots, floating panel slot, and DockDropOverlay'
  );
});

test('Floating, Resizable & Re-Dockable Tool Panels + Restore All Panels Default Arrangement', async () => {
  const dl = await import('../src/engine/dockLayoutSchema');
  let state = dl.createDefaultFourSideDockState('right');
  state = dl.movePanelToDockZone(state, 'layers', 'float', { x: 200, y: 120 });
  state = dl.movePanelToDockZone(state, 'color', 'float', { x: 260, y: 160 });

  // Resize floating panel bounds with min/max clamps
  const resized = dl.updateFloatingPanelBounds(state, 'layers', { x: 180, y: 140, width: 460, height: 520 });
  const layersWin = resized.floating.find((f) => f.panelId === 'layers');
  assert.ok(layersWin);
  assert.equal(layersWin.width, 460);
  assert.equal(layersWin.height, 520);
  assert.equal(layersWin.x, 180);
  assert.equal(layersWin.y, 140);

  const clampedSmall = dl.updateFloatingPanelBounds(resized, 'layers', { x: -20, y: 5, width: 80, height: 40 });
  const clampedWin = clampedSmall.floating.find((f) => f.panelId === 'layers');
  assert.ok(clampedWin);
  assert.equal(clampedWin.x, 0);
  assert.equal(clampedWin.y, 5);
  assert.equal(clampedWin.width, dl.MIN_FLOATING_PANEL_WIDTH);
  assert.equal(clampedWin.height, dl.MIN_FLOATING_PANEL_HEIGHT);

  const clampedBig = dl.updateFloatingPanelBounds(clampedSmall, 'layers', { width: 2000, height: 2000 });
  const bigWin = clampedBig.floating.find((f) => f.panelId === 'layers');
  assert.ok(bigWin);
  assert.equal(bigWin.width, dl.MAX_FLOATING_PANEL_WIDTH);
  assert.equal(bigWin.height, dl.MAX_FLOATING_PANEL_HEIGHT);

  // Bring floating panel to front (end of list = highest z-index)
  assert.equal(clampedBig.floating[clampedBig.floating.length - 1].panelId, 'color');
  const fronted = dl.bringFloatingPanelToFront(clampedBig, 'layers');
  assert.equal(fronted.floating[fronted.floating.length - 1].panelId, 'layers');

  // Default Tools dock state
  const defTools = dl.createDefaultToolsDockState();
  assert.equal(defTools.dock, 'left');
  assert.ok(defTools.width >= 48 && defTools.height >= 220);

  // RightDockPanels resize handles & Restore All Panels
  const dockSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/panels/RightDockPanels.tsx'), 'utf8');
  assert.ok(
    dockSrc.includes('startFloatingResize') &&
      dockSrc.includes('data-float-resize-handle') &&
      dockSrc.includes('onBringFloatingToFront') &&
      dockSrc.includes('onRestoreAllPanels') &&
      dockSrc.includes('Restore All Panels') &&
      dockSrc.includes('Re-Dock to Main Workspace'),
    'RightDockPanels must support resizable floating panels, bring-to-front, re-dock button, and Restore All Panels'
  );

  // ToolsSidebar floating, movable, resizable, 3-dot all-side dock menu & silent snap re-docking
  const toolsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ToolsSidebar.tsx'), 'utf8');
  assert.ok(
    toolsSrc.includes('data-tools-dock') &&
      toolsSrc.includes('data-tools-resize-handle') &&
      toolsSrc.includes('startToolsFloatDrag') &&
      toolsSrc.includes('startToolsResize') &&
      !toolsSrc.includes('snapPreviewSide') &&
      !toolsSrc.includes('aria-label="Dock Tools Left"') &&
      !toolsSrc.includes('aria-label="Dock Tools Right"') &&
      !toolsSrc.includes('aria-label="Switch to Two-Row Category Toolbar"') &&
      !toolsSrc.includes('aria-label="Collapse Tools Dock"') &&
      toolsSrc.includes('aria-label="Tools Panel Options"') &&
      toolsSrc.includes('Two-Row Category Bar') &&
      toolsSrc.includes('Collapse Tools Sidebar') &&
      toolsSrc.includes('Dock Left') &&
      toolsSrc.includes('Dock Right') &&
      toolsSrc.includes('Dock Top') &&
      toolsSrc.includes('Dock Bottom') &&
      toolsSrc.includes('Restore All Panels') &&
      toolsSrc.includes('Float Tools Panel'),
    'ToolsSidebar must support floating, moving, resizing, a 3-dot all-side dock menu, and silent snap re-docking'
  );

  // ModularToolbars resizable & silent snap re-docking
  const modSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ModularToolbars.tsx'), 'utf8');
  assert.ok(
    modSrc.includes('data-toolbar-resize-handle') &&
      modSrc.includes('resizeRef') &&
      !modSrc.includes('snapEdge'),
    'ModularToolbars must support resizing and silent snap re-docking when floating'
  );

  // Window menu & App.tsx Restore All Panels wiring
  const menuSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/engine/menuRegistry.ts'), 'utf8');
  assert.ok(
    menuSrc.includes("id: 'dock:float-tools'") && menuSrc.includes("label: 'Restore All Panels'"),
    'menuRegistry must expose Float Tools Panel and Restore All Panels under Window menu'
  );

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes('handleRestoreAllPanels') &&
      appSrc.includes('handleUpdateFloatingBounds') &&
      appSrc.includes('handleBringFloatingToFront') &&
      appSrc.includes('toolsDock.dock === \'float\'') &&
      appSrc.includes('toolsDock.dock === \'right\''),
    'App.tsx must wire handleRestoreAllPanels, floating resize/z-order handlers, and left/right/float ToolsSidebar slots'
  );
});

test('Silent Magnetic Edge Snap: 4-Side Pull, Breakaway Hysteresis & Zero Visual Overlays', async () => {
  const dl = await import('../src/engine/dockLayoutSchema');
  const vp = { left: 0, top: 0, width: 1200, height: 800 };

  // Middle of screen -> free movement, no snap
  const free = dl.computeMagneticEdgeSnap(420, 260, 300, 380, vp, 500, 280, null);
  assert.equal(free.snappedZone, null);
  assert.equal(free.x, 420);
  assert.equal(free.y, 260);

  // Even if the panel box edge touches the right/bottom edge, if the CURSOR is far away -> NO snap!
  const boxNearEdgeButCursorFar = dl.computeMagneticEdgeSnap(895, 415, 300, 380, vp, 940, 440, null);
  assert.equal(boxNearEdgeButCursorFar.snappedZone, null);
  assert.equal(boxNearEdgeButCursorFar.x, 895);
  assert.equal(boxNearEdgeButCursorFar.y, 415);

  // Cursor pulled very close to left edge (<= 18px) -> snaps flush to left (0)
  const leftSnap = dl.computeMagneticEdgeSnap(2, 260, 300, 380, vp, 14, 280, null);
  assert.equal(leftSnap.snappedZone, 'left');
  assert.equal(leftSnap.x, 0);

  // Small hysteresis holds briefly (<= 26px), then cleanly releases (> 26px)
  const sticky = dl.computeMagneticEdgeSnap(10, 260, 300, 380, vp, 24, 280, 'left');
  assert.equal(sticky.snappedZone, 'left');
  assert.equal(sticky.x, 0);
  const released = dl.computeMagneticEdgeSnap(25, 260, 300, 380, vp, 40, 280, 'left');
  assert.equal(released.snappedZone, null);
  assert.equal(released.x, 25);

  // Right, Top, Bottom snap ONLY when cursor is within 18px of that edge
  const rightSnap = dl.computeMagneticEdgeSnap(870, 260, 300, 380, vp, 1188, 280, null);
  assert.equal(rightSnap.snappedZone, 'right');
  assert.equal(rightSnap.x, 900);

  const topSnap = dl.computeMagneticEdgeSnap(420, 12, 300, 380, vp, 460, 10, null);
  assert.equal(topSnap.snappedZone, 'top');
  assert.equal(topSnap.y, 0);

  const bottomSnap = dl.computeMagneticEdgeSnap(420, 410, 300, 380, vp, 460, 790, null);
  assert.equal(bottomSnap.snappedZone, 'bottom');
  assert.equal(bottomSnap.y, 420);

  // allowedZones restricts modular toolbars to left/right only
  const topBlocked = dl.computeMagneticEdgeSnap(420, 6, 48, 220, vp, 440, 8, null, {
    allowedZones: ['left', 'right'],
  });
  assert.equal(topBlocked.snappedZone, null);

  // All 3 drag pipelines use computeMagneticEdgeSnap and overlay remains strictly null
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const toolsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ToolsSidebar.tsx'), 'utf8');
  const modSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ModularToolbars.tsx'), 'utf8');
  const overlaySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/DockDropOverlay.tsx'), 'utf8');

  assert.ok(appSrc.includes('computeMagneticEdgeSnap'), 'App.tsx must use computeMagneticEdgeSnap for floating panels');
  assert.ok(toolsSrc.includes('computeMagneticEdgeSnap') && toolsSrc.includes('onSnapZoneChange'), 'ToolsSidebar.tsx must use computeMagneticEdgeSnap and report snap zone');
  assert.ok(modSrc.includes('computeMagneticEdgeSnap') && modSrc.includes('onSnapZoneChange'), 'ModularToolbars.tsx must use computeMagneticEdgeSnap and report snap zone');
  assert.ok(
    overlaySrc.includes('data-snap-highlight') && !overlaySrc.includes('Dock Left'),
    'DockDropOverlay must render only a subtle text-free edge snap highlight'
  );
});

test('Universal Adobe Illustrator Complete Toolset (97 Tools: Warp, Free Distort, Objects on Path, All 9 Graphs)', async () => {
  const { ALL_TOOLS, TOOL_GROUPS } = await import('../src/tools/toolDefinitions');
  const {
    TOOL_ID_TO_LIQUIFY_MODE,
    TOOL_ID_TO_GRAPH_TYPE,
    bilinearMapPoint,
    freeDistortQuadToPath,
    arrangeObjectsAlongPath,
    isGraphTool,
    isLiquifyVariantTool,
  } = await import('../src/engine/illustratorToolsEngine');

  assert.ok(ALL_TOOLS.length >= 97, `Expected >= 97 Adobe Illustrator universal tools, got ${ALL_TOOLS.length}`);

  // All tool IDs must be unique across all groups
  const ids = ALL_TOOLS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, 'Every tool ID in TOOL_GROUPS must be unique');

  // Verify K shortcut conflict between corner-radius and live-paint is resolved
  const cornerDef = ALL_TOOLS.find((t) => t.id === 'corner-radius');
  const livePaintDef = ALL_TOOLS.find((t) => t.id === 'live-paint');
  assert.equal(cornerDef?.shortcut, 'Alt+K');
  assert.equal(livePaintDef?.shortcut, 'K');

  // Verify all 9 official Illustrator Graph tools exist in the Column Graph group
  const graphGroup = TOOL_GROUPS.find((g) => g.id === 'graph');
  assert.ok(graphGroup && graphGroup.tools.length === 9, 'Column Graph group must expose all 9 Illustrator graph tools');
  for (const tid of [
    'graph',
    'stacked-column-graph',
    'bar-graph',
    'stacked-bar-graph',
    'line-graph',
    'area-graph',
    'scatter-graph',
    'pie-graph',
    'radar-graph',
  ] as const) {
    assert.ok(isGraphTool(tid), `${tid} must be registered in TOOL_ID_TO_GRAPH_TYPE`);
  }

  // Verify all new graph chart types generate valid groups + vector geometry
  for (const chartType of ['column', 'stacked-column', 'h-bar', 'h-stacked-bar', 'radar'] as const) {
    const objs = createRichDataGraphObjects(
      { chartType, labels: ['A', 'B', 'C', 'D'], values: [25, 60, 45, 90], multiSeries: [[25, 60, 45, 90], [15, 30, 25, 40]] },
      'l1',
      { x: 50, y: 50, width: 240, height: 180 }
    );
    assert.ok(objs.length >= 4 && objs[0].type === 'group', `Chart type ${chartType} must generate a group with vector children`);
  }

  // Verify Warp brush mode pushes path anchors in drag direction
  assert.equal(TOOL_ID_TO_LIQUIFY_MODE.warp, 'warp');
  assert.ok(isLiquifyVariantTool('warp'));
  const rectPath = {
    closed: true,
    points: Array.from({ length: 16 }, (_, i) => ({
      id: `p${i}`,
      x: i * 10,
      y: 50,
      pointType: 'corner' as const,
    })),
  };
  const warped = applyLiquifyBrushToPath(rectPath, { x: 80, y: 50 }, 50, 'warp', 0.6, { x: 0, y: -20 });
  assert.ok(warped.points[8].y < 50, 'Warp brush must push points upward when dragged upward');

  // Verify Free Distort 4-corner bilinear mapping
  const quad = { tl: { x: 20, y: 10 }, tr: { x: 180, y: 30 }, br: { x: 200, y: 120 }, bl: { x: 0, y: 100 } };
  assert.deepEqual(bilinearMapPoint(0, 0, quad), quad.tl);
  assert.deepEqual(bilinearMapPoint(1, 1, quad), quad.br);
  const fdOut = freeDistortQuadToPath(
    { closed: true, points: [{ id: 'a', x: 0, y: 0, pointType: 'corner' }, { id: 'b', x: 100, y: 100, pointType: 'corner' }] },
    { x: 0, y: 0, width: 100, height: 100 },
    quad
  );
  assert.equal(fdOut.points[0].x, 20);
  assert.equal(fdOut.points[0].y, 10);
  assert.equal(fdOut.points[1].x, 200);
  assert.equal(fdOut.points[1].y, 120);

  // Verify Objects on Path distributes items evenly along a horizontal target line
  const doc = createNewDocument({ name: 'ObjectsOnPathTest' });
  const layerId = doc.layers[0].id;
  const line = createVectorObject('path', layerId, {
    name: 'Curve',
    x: 0,
    y: 100,
    width: 400,
    height: 10,
    pathData: {
      closed: false,
      points: [
        { id: 's', x: 0, y: 0, pointType: 'corner' },
        { id: 'e', x: 400, y: 0, pointType: 'corner' },
      ],
    },
  });
  const o1 = createVectorObject('rect', layerId, { x: 0, y: 0, width: 20, height: 20 });
  const o2 = createVectorObject('rect', layerId, { x: 0, y: 0, width: 20, height: 20 });
  const o3 = createVectorObject('rect', layerId, { x: 0, y: 0, width: 20, height: 20 });
  doc.objects[line.id] = line;
  doc.objects[o1.id] = o1;
  doc.objects[o2.id] = o2;
  doc.objects[o3.id] = o3;
  const placed = arrangeObjectsAlongPath(doc, line.id, [o1.id, o2.id, o3.id], true);
  assert.equal(placed, 3);
  assert.ok(Math.abs(o1.x + o1.width / 2 - 0) <= 2);
  assert.ok(Math.abs(o2.x + o2.width / 2 - 200) <= 2);
  assert.ok(Math.abs(o3.x + o3.width / 2 - 400) <= 2);
  assert.equal(TOOL_ID_TO_GRAPH_TYPE['radar-graph'], 'radar');
});

test('Phase 28: Dynamic Live Shape Widgets, Free Distort Presets & Contextual Toolbars', async () => {
  const dw = await import('../src/engine/dynamicWidgetsEngine');
  const titleSrc = fs.readFileSync(path.resolve('src/components/TitleMenuBar.tsx'), 'utf8');
  const mobileSrc = fs.readFileSync(path.resolve('src/components/MobileWorkspace.tsx'), 'utf8');
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');

  // 1. Live Rectangle Corner widgets & drag radius math
  const rect = { x: 100, y: 100, width: 200, height: 100, rx: 10, ry: 10, rotation: 0 };
  const corners = dw.getLiveCornerWidgetPositions(rect, 1);
  assert.equal(corners.length, 4);
  assert.equal(dw.computeLiveCornerRadiusFromDrag(rect, 'tl', { x: 125, y: 125 }), 25);
  assert.equal(dw.computeLiveCornerRadiusFromDrag(rect, 'tl', { x: 90, y: 90 }), 0);
  assert.equal(dw.computeLiveCornerRadiusFromDrag(rect, 'br', { x: 200, y: 150 }), 50);

  // 2. Live Polygon Sides widget & drag calculation
  const poly = { x: 0, y: 0, width: 100, height: 100, rotation: 0 };
  const polyHandle = dw.getPolygonSidesWidgetPosition(poly, 1);
  assert.ok(polyHandle.y < 0);
  assert.equal(dw.computePolygonSidesFromDrag(6, 28, 1), 8);
  assert.equal(dw.computePolygonSidesFromDrag(4, -100, 1), 3);
  assert.equal(dw.computePolygonSidesFromDrag(20, 200, 1), 24);

  // 3. Live Star Inner Radius & Points widgets
  const star = { x: 0, y: 0, width: 200, height: 200, rotation: 0, spikes: 5, innerRadiusRatio: 0.45 };
  const innerPos = dw.getStarInnerRadiusWidgetPosition(star);
  assert.ok(Number.isFinite(innerPos.x) && Number.isFinite(innerPos.y));
  const spikesPos = dw.getStarSpikesWidgetPosition(star, 1);
  assert.ok(spikesPos.y < 0);
  assert.equal(dw.computeStarInnerRatioFromDrag(star, { x: 150, y: 100 }), 0.5);
  assert.equal(dw.computeStarInnerRatioFromDrag(star, { x: 100, y: 100 }), 0.12);
  assert.equal(dw.computeStarInnerRatioFromDrag(star, { x: 250, y: 100 }), 0.92);
  assert.equal(dw.computeStarSpikesFromDrag(5, 24, 1), 7);
  assert.equal(dw.computeStarSpikesFromDrag(3, -100, 1), 3);
  assert.equal(dw.computeStarSpikesFromDrag(30, 100, 1), 32);

  // 4. Live Radial Repeat Radius widget
  const rep = { x: 100, y: 100, width: 100, height: 100, repeatRadius: 80 };
  const repHandle = dw.getRepeatRadiusWidgetPosition(rep);
  assert.deepEqual(repHandle, { x: 230, y: 150 });
  assert.equal(dw.computeRepeatRadiusFromDrag(rep, { x: 270, y: 150 }), 120);
  assert.equal(dw.computeRepeatRadiusFromDrag(rep, { x: 150, y: 150 }), 16);

  // 5. All 5 Free Distort perspective presets
  const bounds = { x: 100, y: 100, width: 200, height: 100 };
  for (const preset of ['taper-top', 'taper-bottom', 'tilt-left', 'tilt-right', 'keystone'] as const) {
    const q = dw.buildFreeDistortPresetQuad(bounds, preset);
    assert.ok(q.tl && q.tr && q.br && q.bl);
  }
  const taperTop = dw.buildFreeDistortPresetQuad(bounds, 'taper-top');
  assert.ok(taperTop.tl.x > bounds.x && taperTop.tr.x < bounds.x + bounds.width);
  const taperBot = dw.buildFreeDistortPresetQuad(bounds, 'taper-bottom');
  assert.ok(taperBot.bl.x > bounds.x && taperBot.br.x < bounds.x + bounds.width);

  // 6. Contextual toolbar & live canvas widget wiring assertions
  for (const src of [titleSrc, mobileSrc]) {
    assert.ok(src.includes('isGraphTool(activeTool)'), 'Contextual toolbar must cover all graph tools');
    assert.ok(src.includes('isLiquifyVariantTool(activeTool)'), 'Contextual toolbar must cover all liquify/warp tools');
    assert.ok(src.includes('isSymbolismTool(activeTool)'), 'Contextual toolbar must cover all symbolism tools');
    assert.ok(src.includes("activeTool === 'objects-on-path'"), 'Contextual toolbar must cover objects-on-path');
    assert.ok(src.includes("activeTool === 'free-distort'"), 'Contextual toolbar must cover free-distort');
  }
  assert.ok(titleSrc.includes('onApplyFreeDistortPreset'), 'Desktop contextual bar must expose Free Distort presets');
  assert.ok(titleSrc.includes('onUpdateSelectedObjects'), 'Desktop contextual bar must expose live shape numeric controls');
  const shapeWidgetsSrc = fs.readFileSync(path.resolve('src/canvas/LiveShapeWidgetsOverlay.tsx'), 'utf8');
  assert.ok(canvasSrc.includes("kind: 'live-widget'"), 'VectorCanvas must handle live shape widget drags');
  assert.ok(
    canvasSrc.includes('LiveShapeWidgetsOverlay') && shapeWidgetsSrc.includes('getLiveCornerWidgetPositions'),
    'VectorCanvas must render live corner widgets'
  );
  assert.ok(
    canvasSrc.includes('LiveShapeWidgetsOverlay') && shapeWidgetsSrc.includes('getRepeatRadiusWidgetPosition'),
    'VectorCanvas must render radial repeat radius widget'
  );
});

test('Phase 29: Roadmap Suite (Live Distort, Per-Corner Radii, Worker Bridge, Version History, Collab WS, SVG Sanitizer, Stylus & Multi-OS)', async () => {
  const { createNewDocument, createVectorObject } = await import('../src/engine/documentFactory');
  const vc = await import('../src/engine/viewportCulling');
  const ld = await import('../src/engine/liveDistortEngine');
  const gw = await import('../src/engine/geometryWorkerBridge');
  const vh = await import('../src/engine/versionHistoryEngine');
  const sv = await import('../src/engine/svgInteropValidator');
  const cc = await import('../src/engine/collabClient');
  const ge = await import('../src/engine/gestureEngine');
  const dw = await import('../src/engine/dynamicWidgetsEngine');

  // 1. Viewport culling accuracy
  const vp = vc.computeWorldViewportRect(800, 600, 0, 0, 1, 100);
  const inside = createVectorObject('rect', 'layer_1', { x: 100, y: 100, width: 100, height: 100 });
  const outside = createVectorObject('rect', 'layer_1', { x: 3000, y: 3000, width: 80, height: 80 });
  assert.equal(vc.isObjectVisibleInViewport(inside, vp), true);
  assert.equal(vc.isObjectVisibleInViewport(outside, vp), false);
  assert.equal(vc.isObjectVisibleInViewport(outside, vp, new Set([outside.id])), true, 'Selected objects must never be culled');

  // 2. Per-corner independent radii & SVG path builder
  const rObj = createVectorObject('rect', 'layer_1', { x: 10, y: 20, width: 200, height: 100, rx: 10, ry: 10 });
  const perCorner = ld.setSingleCornerRadius(rObj, 'tl', 40);
  assert.deepEqual(perCorner, { tl: 40, tr: 10, br: 10, bl: 10 });
  assert.equal(ld.hasPerCornerRadii(perCorner), true);
  const dStr = ld.buildRoundedRectPathD(0, 0, 200, 100, perCorner);
  assert.ok(dStr.includes('A 40 40') && dStr.includes('A 10 10') && dStr.endsWith('Z'));

  // 3. Non-destructive Free Distort + Reset
  const origBounds = { x: rObj.x, y: rObj.y, width: rObj.width, height: rObj.height };
  const quad1 = dw.buildFreeDistortPresetQuad(origBounds, 'taper-top');
  assert.equal(ld.applyNonDestructiveFreeDistort(rObj, origBounds, quad1), true);
  assert.equal(rObj.type, 'path');
  assert.ok(rObj.freeDistort, 'Must store original shape state non-destructively');
  const quad2 = dw.buildFreeDistortPresetQuad(origBounds, 'keystone');
  ld.applyNonDestructiveFreeDistort(rObj, origBounds, quad2);
  assert.equal(ld.resetFreeDistortObject(rObj), true);
  assert.equal(rObj.type, 'rect');
  assert.equal(rObj.x, 10);
  assert.equal(rObj.width, 200);
  assert.equal(rObj.freeDistort, undefined);

  // 4. Web Worker bridge (graceful Node fallback)
  const rawPts = Array.from({ length: 200 }, (_, i) => ({ x: i * 2, y: i === 100 ? 40 : 0 }));
  const simp = await gw.runSimplifyOffThread(rawPts, 2);
  assert.ok(simp.points.length < 10 && simp.points.length >= 3, 'RDP simplification must keep peak point');
  const bb = await gw.runBatchBoundsOffThread([
    { x: 10, y: 20, width: 50, height: 30 },
    { x: 100, y: 10, width: 40, height: 80 },
  ]);
  assert.deepEqual(bb, { x: 10, y: 10, width: 130, height: 80 });

  // 5. Local-first Version History snapshots & diff summary
  vh.clearMemoryVersionSnapshots();
  const docA = createNewDocument({ name: 'SnapTest' });
  const snap1 = await vh.saveVersionSnapshot(docA, 'Baseline');
  const added = createVectorObject('ellipse', docA.layers[0].id, { x: 40, y: 40, width: 60, height: 60 });
  docA.objects[added.id] = added;
  const diff = vh.computeSnapshotDiff(snap1.doc, docA);
  assert.equal(diff.addedObjects, 1);
  assert.equal(diff.removedObjects, 0);
  const snaps = await vh.listVersionSnapshots(docA.id);
  assert.equal(snaps.length, 1);
  await vh.deleteVersionSnapshot(docA.id, snap1.id);
  assert.equal((await vh.listVersionSnapshots(docA.id)).length, 0);

  // 6. Strict SVG sanitizer & Indic/CMYK detection
  const evilSvg = `<!DOCTYPE svg [<!ENTITY lol "boom">]><svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><foreignObject><div/></foreignObject><rect onclick="evil()" width="10" height="10" fill="device-cmyk(0,1,1,0)"/><text>বাংলা</text><a href="javascript:alert(2)">bad</a><image href="https://example.com/a.png"/></svg>`;
  const report = sv.validateAndSanitizeSvgImport(evilSvg);
  assert.equal(report.valid, true);
  assert.ok(!report.safeSvg.includes('<script'));
  assert.ok(!report.safeSvg.includes('<foreignObject'));
  assert.ok(!report.safeSvg.includes('onclick='));
  assert.ok(!report.safeSvg.includes('javascript:'));
  assert.equal(report.hasUnicodeIndicText, true);
  assert.equal(report.hasCmykColors, true);
  assert.ok(report.strippedTags.includes('script'));

  // 7. Collaboration idempotent delta helpers + server WS route
  const docC = createNewDocument({ name: 'CollabTest' });
  const item = createVectorObject('rect', docC.layers[0].id, { x: 5, y: 5, width: 20, height: 20 });
  const once = cc.applyIdempotentObjectUpsert(docC, item);
  const twice = cc.applyIdempotentObjectUpsert(once, item);
  assert.equal(Object.keys(twice.objects).length, Object.keys(once.objects).length);
  const afterDel = cc.applyIdempotentObjectDelete(twice, item.id);
  assert.equal(item.id in afterDel.objects, false);
  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  assert.ok(serverSrc.includes("'/api/collab'") && serverSrc.includes('WebSocketServer'), 'server.ts must expose /api/collab WebSocket server');

  // 8. Stylus pressure curve & tilt width calculation
  assert.ok(ge.applyStylusPressureCurve(0.25, 0.5) > 0.25, 'Softer gamma boosts light pressure');
  assert.ok(ge.computeStylusStrokeWidth(10, 0.9, 30, 0) > ge.computeStylusStrokeWidth(10, 0.2, 0, 0));

  // 9. Multi-OS packaging & UI wiring checks
  const ymlSrc = fs.readFileSync(path.resolve('electron-builder.yml'), 'utf8');
  assert.ok(ymlSrc.includes('mac:') && ymlSrc.includes('linux:') && ymlSrc.includes('signAndEditExecutable: true'));
  assert.ok(fs.existsSync(path.resolve('tests/e2e/vector-master.spec.mjs')));
});

test('Default canvas position is centered in viewport', async () => {
  const vc = await import('../src/engine/viewportCulling');

  // 1. Fit view always centers at (0, 0) for square, wide, tall, and mobile viewports
  const desktopSq = vc.computeCenteredArtboardView({ width: 1080, height: 1080 }, 1300, 720);
  assert.equal(desktopSq.panX, 0);
  assert.equal(desktopSq.panY, 0);
  assert.ok(1080 * desktopSq.zoom <= 1300 && 1080 * desktopSq.zoom <= 720);

  const wide = vc.computeCenteredArtboardView({ width: 1920, height: 1080 }, 1000, 600);
  assert.equal(wide.panX, 0);
  assert.equal(wide.panY, 0);
  assert.ok(1920 * wide.zoom <= 1000 && 1080 * wide.zoom <= 600);

  const mobile = vc.computeCenteredArtboardView({ width: 1080, height: 1080 }, 340, 560);
  assert.equal(mobile.panX, 0);
  assert.equal(mobile.panY, 0);
  assert.ok(1080 * mobile.zoom <= 340);

  // 2. Selection centering math places artboard center at (0,0) and offsets off-center selections
  const ab = { x: 0, y: 0, width: 1000, height: 800 };
  const abPan = vc.computeCenteredPanForBounds(ab, ab, 0.8);
  assert.deepEqual(abPan, { panX: 0, panY: 0 });
  const offPan = vc.computeCenteredPanForBounds({ x: 100, y: 100, width: 200, height: 100 }, ab, 1);
  assert.deepEqual(offPan, { panX: 300, panY: 250 });

  // 3. Stage wrapper prevents flex shrink so oversized artboards stay centered and ResizeObserver guards initial settle
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(canvasSrc.includes('data-vm-canvas-viewport="true"'));
  assert.ok(canvasSrc.includes('relative shrink-0 pointer-events-none'));
  assert.ok(canvasSrc.includes('!settled || !prevRect'));

  // 4. Editor hook and App new-tab flow use centered view helpers
  const editorSrc = fs.readFileSync(path.resolve('src/app/useVectorEditor.ts'), 'utf8');
  assert.ok(editorSrc.includes('computeCenteredArtboardView') && editorSrc.includes('computeCenteredPanForBounds'));
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('computeCenteredArtboardView(targetAb'));
});

test('Master UI/UX Architecture: Virtual FS, Open/Save Dialogs, Toasts, Confirmations, Command Palette & Window Manager', async () => {
  const vfs = await import('../src/storage/virtualFileSystem');

  // 1. Virtual FS folder creation, breadcrumbs, duplicate guard, collision detection & filtering
  let state = vfs.createDefaultVirtualFs();
  const created = vfs.createVirtualFolder(state, 'fld_projects', 'Client Logos');
  assert.equal(created.error, undefined);
  assert.ok(created.folder);
  state = created.state;
  const dup = vfs.createVirtualFolder(state, 'fld_projects', 'client logos');
  assert.ok(dup.error, 'Duplicate folder names in same directory must be rejected');

  const crumbs = vfs.getFolderBreadcrumbs(state, created.folder!.id);
  assert.deepEqual(
    crumbs.map((c) => c.name),
    ['Workspace', 'My Projects', 'Client Logos']
  );

  state = vfs.upsertVirtualFile(state, { name: 'logo.svg', folderId: created.folder!.id, format: 'svg' });
  state = vfs.upsertVirtualFile(state, { name: 'poster.vmp', folderId: created.folder!.id, format: 'vmp' });
  assert.ok(vfs.detectFileCollision(state, created.folder!.id, 'LOGO.SVG'));
  assert.equal(vfs.detectFileCollision(state, created.folder!.id, 'missing.svg'), null);
  assert.equal(vfs.filterFilesByExtensions(state.files, ['svg']).length, 1);

  const afterDel = vfs.deleteVirtualFolder(state, created.folder!.id);
  assert.equal(afterDel.folders.some((f) => f.id === created.folder!.id), false);
  assert.ok(afterDel.files.every((f) => f.folderId === null), 'Deleting a folder moves files safely to root');

  // 2. Display environment helper returns sane dimensions & DPR
  const disp = vfs.detectDisplayEnvironment();
  assert.ok(disp.viewportWidth > 0 && disp.viewportHeight > 0 && disp.devicePixelRatio >= 1);

  // 3. Component & App wiring verification
  const feedbackSrc = fs.readFileSync(path.resolve('src/components/ShellFeedback.tsx'), 'utf8');
  assert.ok(feedbackSrc.includes('export const ToastHost') && feedbackSrc.includes('export const ConfirmDialog') && feedbackSrc.includes('export const SearchableDropdown'));

  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const toolbarSrc = fs.readFileSync(path.resolve('src/components/FileBrowserToolbar.tsx'), 'utf8');
  assert.ok(toolbarSrc.includes('Directory Breadcrumb') && toolbarSrc.includes('New Folder') && openSrc.includes('File type filter'));

  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  assert.ok(saveSrc.includes('Overwrite Existing File?') && toolbarSrc.includes('New Folder') && saveSrc.includes('getFolderBreadcrumbs'));

  const paletteSrc = fs.readFileSync(path.resolve('src/components/CommandPaletteModal.tsx'), 'utf8');
  assert.ok(paletteSrc.includes('FLATTENED_MENU_COMMANDS_LIST') && paletteSrc.includes('ALL_TOOLS'));

  const cmdBarSrc = fs.readFileSync(path.resolve('src/components/CommandAndLayoutBar.tsx'), 'utf8');
  assert.ok(cmdBarSrc.includes('Command History') && cmdBarSrc.includes('onOpenCommandPalette'));

  assert.ok(!fs.existsSync(path.resolve('src/components/StudioRibbon.tsx')));

  const wmSrc = fs.readFileSync(path.resolve('src/components/WorkspaceWindowManagerModal.tsx'), 'utf8');
  assert.ok(wmSrc.includes('Multi-Monitor') && wmSrc.includes('Remember Bounds') && wmSrc.includes('Export JSON'));

  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes('<OpenFileDialog') &&
      appSrc.includes('<CommandPaletteModal') &&
      appSrc.includes('<WorkspaceWindowManagerModal') &&
      appSrc.includes('<ConfirmDialog') &&
      appSrc.includes('<ToastHost') &&
      appSrc.includes('Unsaved Changes')
  );
});

test('Full Roadmap Suite: Background Engines, Shortcut Manager, Soft-Proofing, Pop-out Windows, Offline PWA & Accessibility', async () => {
  // 1. Background engines actively wired
  const enginesSrc = fs.readFileSync(path.resolve('src/app/useStudioEngines.ts'), 'utf8');
  assert.ok(
    enginesSrc.includes('SpatialGridBucketIndex') &&
      enginesSrc.includes('CommandHistoryEngine') &&
      enginesSrc.includes('CrashRecoveryEngine') &&
      enginesSrc.includes('runBatchBoundsOffThread') &&
      enginesSrc.includes('runSimplifyOffThread') &&
      enginesSrc.includes('hydrateWorkspacePreset'),
    'useStudioEngines must wire spatial index, command engine, crash recovery, worker bridge, and workspace presets'
  );
  const exportSrc = fs.readFileSync(path.resolve('src/export/exportEngine.ts'), 'utf8');
  assert.ok(exportSrc.includes('writeCompiledSceneToSvg') && exportSrc.includes('./exportWriters'));

  const editorSrc = fs.readFileSync(path.resolve('src/app/useVectorEditor.ts'), 'utf8');
  assert.ok(editorSrc.includes('runSimplifyOffThread'));

  // 2. Soft-proofing CMYK gamut math & TAC clamping
  const { analyzeDocumentSoftProof, clampHexToSafeCmyk } = await import('../src/engine/softProofEngine');
  const { createNewDocument, createVectorObject } = await import('../src/engine/documentFactory');
  const doc = createNewDocument({ name: 'Proof Test', width: 800, height: 600 });
  const neon = createVectorObject('rect', doc.layers[0].id, {
    x: 10,
    y: 10,
    width: 100,
    height: 100,
    fill: { type: 'solid', color: '#00FF66' },
  });
  doc.objects[neon.id] = neon;
  doc.layers[0].objectIds.push(neon.id);
  const proofReport = analyzeDocumentSoftProof(doc, 'newsprint');
  assert.ok(proofReport.outOfGamutCount >= 1, 'Neon RGB green must trigger out-of-gamut warning under newsprint profile');
  const clamped = clampHexToSafeCmyk('#00FF66', 240);
  assert.ok(clamped.tacPercent <= 240, 'Safe CMYK clamp must respect TAC ink limit');

  // 3. Keyboard Shortcut Manager presets & conflict check
  const kmSrc = fs.readFileSync(path.resolve('src/components/KeyboardShortcutManagerModal.tsx'), 'utf8');
  assert.ok(
    kmSrc.includes('Illustrator Classic') &&
      kmSrc.includes('CorelDRAW Style') &&
      kmSrc.includes('Inkscape Style') &&
      kmSrc.includes('detectKeymapConflicts') &&
      kmSrc.includes('useFocusTrap')
  );

  // 4. Multi-monitor Pop-out IPC bridge
  const mainCjs = fs.readFileSync(path.resolve('desktop/main.cjs'), 'utf8');
  const preloadCjs = fs.readFileSync(path.resolve('desktop/preload.cjs'), 'utf8');
  assert.ok(mainCjs.includes('vm:open-popout-panel') && preloadCjs.includes('openPopoutPanel'));

  // 5. Offline PWA manifest, service worker & local Bangla font caching
  const manifest = JSON.parse(fs.readFileSync(path.resolve('public/manifest.webmanifest'), 'utf8'));
  assert.ok(manifest.id && manifest.scope, 'Manifest must define id and scope');
  assert.ok(manifest.short_name.length <= 12, `Manifest short_name must be <= 12 chars (got "${manifest.short_name}")`);
  assert.ok(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'any'));
  assert.ok(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable'));
  const swSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(swSrc.includes('NotoSansBengali-Regular.ttf') && swSrc.includes('PRECACHE_ASSETS'));

  // 6. Accessibility high-contrast CSS, focus trap, and E2E script
  const cssSrc = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  assert.ok(cssSrc.includes('vm-high-contrast') && cssSrc.includes(':focus-visible'));
  assert.ok(fs.existsSync(path.resolve('src/hooks/useFocusTrap.ts')));
  assert.ok(fs.existsSync(path.resolve('tests/e2e-check.mjs')));
});

test('Code-splitting, pop-out sync, gamut overlay, collab hardening, focus traps & release verification', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  // 1. Code-splitting via manualChunks + React.lazy/Suspense
  const viteSrc = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
  assert.ok(viteSrc.includes('manualChunks'), 'vite.config.ts must configure manualChunks');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes('lazy(') && appSrc.includes('<Suspense'),
    'App.tsx must use React.lazy and Suspense for heavy modals'
  );

  // 2. Multi-monitor pop-out panel receiver & BroadcastChannel sync
  assert.ok(fs.existsSync(path.resolve('src/platform/popoutSync.ts')));
  assert.ok(fs.existsSync(path.resolve('src/components/PopoutPanelHost.tsx')));
  const mainSrc = fs.readFileSync(path.resolve('src/main.tsx'), 'utf8');
  assert.ok(mainSrc.includes('getPopoutPanelFromUrl') && mainSrc.includes('PopoutPanelHost'));
  assert.ok(appSrc.includes('openPopoutChannel'));

  // 3. Shortcut helpers & StudioStatusIndicators + VectorCanvas wiring
  const { formatShortcutCombo, getEffectiveShortcutBadge } = await import(
    '../src/app/shortcutLabels.ts'
  );
  assert.equal(formatShortcutCombo('Control+KeyZ'), 'Ctrl+Z');
  const rebound = getEffectiveShortcutBadge('tool.pen', { 'tool.pen': ['Shift+KeyP'] });
  assert.equal(rebound, 'Shift+P');
  assert.ok(fs.existsSync(path.resolve('src/components/StudioStatusIndicators.tsx')));
  assert.ok(
    appSrc.includes('gamutWarningIds={gamutWarningIds}') &&
      appSrc.includes('spatialQueryPoint={studioEngines.querySpatialPoint}')
  );

  // 4. Per-object CMYK gamut overlay in VectorCanvas & print/export badges
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(canvasSrc.includes('gamutWarningIds'));
  const printSrc = fs.readFileSync(path.resolve('src/components/PrintStudioModal.tsx'), 'utf8');
  const exportSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  assert.ok(printSrc.includes('analyzeDocumentSoftProof') && exportSrc.includes('analyzeDocumentSoftProof'));

  // 5. Collab invite code format/parse & per-user undo safety guard
  const { formatRoomInviteCode, parseRoomInviteCode, createUndoOwnerGuard } = await import(
    '../src/engine/collabClient.ts'
  );
  const invite = formatRoomInviteCode('studio-room-42');
  assert.equal(invite, 'STUDIO-ROOM-42');
  assert.equal(parseRoomInviteCode(invite), 'studio-room-42');
  assert.equal(parseRoomInviteCode('https://example.com/?room=Design-99'), 'design-99');
  const now = 100_000;
  const guard = createUndoOwnerGuard('user-a');
  guard.markRemoteEdit('obj-1', 'user-a', now);
  guard.markRemoteEdit('obj-2', 'user-b', now);
  assert.equal(guard.isRecentlyEditedByRemote('obj-1', 8000, now + 1000), false);
  assert.equal(guard.isRecentlyEditedByRemote('obj-2', 8000, now + 1000), true);
  assert.deepEqual(guard.filterSafeUndoIds(['obj-1', 'obj-2'], now + 1000), ['obj-1']);

  // 6. Focus traps across older dialogs & release verification script
  const trappedDialogs = [
    'src/components/OpenFileDialog.tsx',
    'src/components/SaveFileDialog.tsx',
    'src/components/PreferencesDialog.tsx',
    'src/components/PrintStudioModal.tsx',
    'src/components/UnifiedExportDialog.tsx',
  ];
  for (const rel of trappedDialogs) {
    const src = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.ok(src.includes('useFocusTrap'), `${rel} must use useFocusTrap`);
  }
  assert.ok(fs.existsSync(path.resolve('scripts/verify-release.mjs')));
});

test('Full polish suite: live helper wiring, complete focus traps, extracted overlays, hardened collab server, variable font axes & CIELAB deltaE', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  // 1. Live helper wiring (shortcutLabels, invite codes, undo owner guard, spatialQueryPoint)
  const paletteSrc = fs.readFileSync(path.resolve('src/components/CommandPaletteModal.tsx'), 'utf8');
  assert.ok(paletteSrc.includes('buildShortcutBadgeMap'), 'CommandPaletteModal must wire buildShortcutBadgeMap');
  const cloudSrc = fs.readFileSync(path.resolve('src/components/StudioCloudToolsModal.tsx'), 'utf8');
  assert.ok(
    cloudSrc.includes('formatRoomInviteCode') && cloudSrc.includes('parseRoomInviteCode'),
    'StudioCloudToolsModal must wire invite code helpers'
  );
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes('createUndoOwnerGuard') && appSrc.includes('undoOwnerGuardRef'),
    'App.tsx must wire createUndoOwnerGuard'
  );
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(
    !canvasSrc.includes('_spatialQueryPoint') && canvasSrc.includes('spatialQueryPoint('),
    'VectorCanvas must actively invoke spatialQueryPoint'
  );

  // 2. Extracted CanvasStatusOverlays module
  assert.ok(fs.existsSync(path.resolve('src/canvas/CanvasStatusOverlays.tsx')));
  assert.ok(canvasSrc.includes('<CanvasStatusOverlays'));

  // 3. Complete focus trap coverage across all remaining modals
  const allNewlyTrapped = [
    'src/components/StudioCloudToolsModal.tsx',
    'src/components/CrashRecoveryDialog.tsx',
    'src/components/UniversalToolDialog.tsx',
    'src/components/RecolorArtworkModal.tsx',
    'src/components/QrGeneratorModal.tsx',
    'src/components/PresetTemplateModal.tsx',
    'src/components/TemplateStudioModal.tsx',
    'src/components/StudioModals.tsx',
  ];
  for (const rel of allNewlyTrapped) {
    const src = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.ok(src.includes('useFocusTrap'), `${rel} must use useFocusTrap`);
  }

  // 4. Finer Vite chunk splitting & lazy MobileWorkspace / StudioCloudToolsModal
  const viteSrc = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
  assert.ok(
    viteSrc.includes('chunk-export-pdf') &&
      viteSrc.includes('chunk-panels-advanced') &&
      viteSrc.includes('chunk-panels-core')
  );
  assert.ok(
    appSrc.includes("import('./components/MobileWorkspace')") &&
      appSrc.includes("import('./components/StudioCloudToolsModal')")
  );

  // 5. Hardened WebSocket collaboration server
  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  assert.ok(
    serverSrc.includes('heartbeatInterval') &&
      serverSrc.includes('isRateLimited') &&
      serverSrc.includes('stripDangerousKeys') &&
      serverSrc.includes('clampCoord') &&
      serverSrc.includes("msgType === 'request:sync'") &&
      serverSrc.includes('COLLAB_ACCESS_TOKEN')
  );

  // 6. Perceptual CIELAB deltaE math & Variable Font Axes UI
  const { hexToLab, computeColorDeltaE, clampHexToSafeCmyk } = await import(
    '../src/engine/softProofEngine.ts'
  );
  const whiteLab = hexToLab('#FFFFFF');
  assert.ok(whiteLab.l > 99, 'White L* must be near 100');
  assert.equal(computeColorDeltaE('#336699', '#336699'), 0);
  const neonShift = clampHexToSafeCmyk('#00FF66', 240);
  assert.ok(neonShift.deltaE > 0, 'Neon green CMYK clamp must report positive CIELAB deltaE');
  const textEditorSrc = fs.readFileSync(path.resolve('src/components/InlineTextEditor.tsx'), 'utf8');
  assert.ok(
    textEditorSrc.includes('Variable Font Axes') &&
      textEditorSrc.includes('wght') &&
      textEditorSrc.includes('wdth') &&
      textEditorSrc.includes('opsz')
  );
});

test('Auto collab deltas, live menu/rail shortcut badges, panel error boundaries, document health, web CI & export round-trip fidelity', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  // 1. Collab delta sync methods & offline pending queue
  const { CollabRoomClient } = await import('../src/engine/collabClient.ts');
  const client = new CollabRoomClient('room-rt', 'Alice', {
    onStatus: () => {},
    onPeersChange: () => {},
    onRemoteDoc: () => {},
    onRemoteUpsert: () => {},
    onRemoteDelete: () => {},
  });
  const doc = createNewDocument({ name: 'RT Doc', width: 800, height: 600 });
  const rect = createVectorObject('rect', doc.layers[0].id, {
    x: 40,
    y: 50,
    width: 120,
    height: 80,
    fill: { type: 'solid', color: '#2563EB' },
  });
  client.upsertObject(rect);
  client.deleteObject('missing-id');
  assert.equal(client.getPendingDeltaCount(), 2, 'Offline delta calls must queue cleanly');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes('isRemoteCollabUpdateRef') &&
      appSrc.includes('liveClient.upsertObject') &&
      appSrc.includes('liveClient.deleteObject')
  );

  // 2. Live rebound shortcut badges in ToolsSidebar & TitleMenuBar
  const toolsSrc = fs.readFileSync(path.resolve('src/components/ToolsSidebar.tsx'), 'utf8');
  const menuSrc = fs.readFileSync(path.resolve('src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(toolsSrc.includes('buildShortcutBadgeMap'), 'ToolsSidebar must wire buildShortcutBadgeMap');
  assert.ok(menuSrc.includes('buildShortcutBadgeMap'), 'TitleMenuBar must wire buildShortcutBadgeMap');

  // 3. Per-panel ErrorBoundary isolation across all 5 dock slots
  assert.ok(fs.existsSync(path.resolve('src/components/PanelErrorBoundary.tsx')));
  const boundaryMatches = appSrc.match(/<PanelErrorBoundary /g) ?? [];
  assert.ok(boundaryMatches.length >= 5, `Expected >=5 PanelErrorBoundary slots, got ${boundaryMatches.length}`);

  // 4. Document Health Inspector math
  const { analyzeDocumentHealth } = await import('../src/engine/documentHealthEngine.ts');
  const healthDoc = createNewDocument({ name: 'Health Test', width: 800, height: 600 });
  const brokenImg = createVectorObject('image', healthDoc.layers[0].id, {
    x: 10,
    y: 10,
    width: 100,
    height: 100,
    src: '',
  });
  const goodRect = createVectorObject('rect', healthDoc.layers[0].id, {
    x: 140,
    y: 40,
    width: 160,
    height: 90,
    fill: { type: 'solid', color: '#10B981' },
  });
  healthDoc.objects[brokenImg.id] = brokenImg;
  healthDoc.objects[goodRect.id] = goodRect;
  healthDoc.layers[0].objectIds.push(brokenImg.id, goodRect.id);
  const healthReport = analyzeDocumentHealth(healthDoc);
  assert.ok(healthReport.issues.some((i) => i.category === 'image' && i.severity === 'error'));
  assert.ok(healthReport.score < 100 && healthReport.score >= 0);

  // 5. Automated Web CI checks merged into single unified workflow
  const ciSrc = fs.readFileSync(path.resolve('.github/workflows/build-apk-and-exe.yml'), 'utf8');
  assert.ok(
    ciSrc.includes('npm run lint') &&
      ciSrc.includes('npm test') &&
      ciSrc.includes('npm run build') &&
      ciSrc.includes('verify-release.mjs') &&
      ciSrc.includes('e2e-check.mjs') &&
      !fs.existsSync(path.resolve('.github/workflows/web-ci.yml')) &&
      !ciSrc.includes('npm ci')
  );

  // 6. Export round-trip fidelity across SVG, DXF, and native PDF
  const rtDoc = createNewDocument({ name: 'Fidelity Test', width: 600, height: 400 });
  const rtRect = createVectorObject('rect', rtDoc.layers[0].id, {
    x: 50,
    y: 60,
    width: 200,
    height: 120,
    fill: { type: 'solid', color: '#FF5500' },
  });
  const rtEllipse = createVectorObject('ellipse', rtDoc.layers[0].id, {
    x: 300,
    y: 100,
    width: 140,
    height: 140,
    fill: { type: 'solid', color: '#0088FF' },
  });
  rtDoc.objects[rtRect.id] = rtRect;
  rtDoc.objects[rtEllipse.id] = rtEllipse;
  rtDoc.layers[0].objectIds.push(rtRect.id, rtEllipse.id);

  const svg = serializeArtboardToSvg(rtDoc, rtDoc.artboards[0], [], false);
  assert.ok(svg.includes('#FF5500') || svg.includes('#ff5500'), 'SVG must preserve rect fill color');
  assert.ok(svg.includes('#0088FF') || svg.includes('#0088ff'), 'SVG must preserve ellipse fill color');
  const dxf = serializeDocumentToDxf(rtDoc);
  assert.equal((dxf.match(/LWPOLYLINE/g) ?? []).length, 2, 'DXF must preserve both vector shapes');
  const pdfBytes = buildNativePdfBytes(rtDoc, [], false);
  assert.ok(pdfBytes.byteLength > 800, 'Native PDF must emit non-trivial vector document bytes');
});

test('Decoupled SVG Thumbnails, Variable Font SVG Export, DocumentHealthModal, Mixed Helpers, Contrast Audit & 1,000-Object Stress Benchmark', () => {
  // 1. Standalone svgThumbnails.ts has zero heavy PDF/raster/zip imports
  const thumbSrc = fs.readFileSync(path.resolve('src/export/svgThumbnails.ts'), 'utf8');
  for (const banned of ['jspdf', 'pdf-lib', 'html2canvas', 'canvg', 'fflate', './exportEngine']) {
    assert.ok(!thumbSrc.includes(banned), `svgThumbnails.ts must not import ${banned}`);
  }
  const startupCallers = [
    'src/App.tsx',
    'src/components/StartWorkspace.tsx',
    'src/storage/projectStorage.ts',
    'src/presets/templatesData.ts',
    'src/engine/vmPackage.ts',
    'src/engine/templateMetaStore.ts',
    'src/components/TemplateStudioModal.tsx',
  ];
  for (const relPath of startupCallers) {
    const src = fs.readFileSync(path.resolve(relPath), 'utf8');
    assert.ok(src.includes('svgThumbnails'), `${relPath} must import renderDocumentThumbnailSvg from svgThumbnails`);
  }

  // Namespaced gradient thumbnail output
  const gradDoc = createNewDocument({ name: 'Thumb Grad', width: 400, height: 300, starterContent: false });
  gradDoc.gradients['grad_hero'] = {
    id: 'grad_hero',
    name: 'Hero',
    type: 'linear',
    angle: 45,
    stops: [
      { id: 'gs_1', offset: 0, color: '#0EA5E9', opacity: 1 },
      { id: 'gs_2', offset: 1, color: '#8B5CF6', opacity: 1 },
    ],
  };
  const gr = createVectorObject('rect', gradDoc.layers[0].id, {
    x: 20,
    y: 20,
    width: 200,
    height: 120,
    fill: { type: 'gradient', color: '#0EA5E9', gradientId: 'grad_hero' },
  });
  gradDoc.objects[gr.id] = gr;
  gradDoc.layers[0].objectIds.push(gr.id);
  const thumbSvg = renderDocumentThumbnailSvg(gradDoc);
  assert.ok(thumbSvg.includes('<svg') && thumbSvg.includes('thumb_') && thumbSvg.includes('grad_hero'));

  // 2. Variable font axes & OpenType features exported into SVG text
  const vfDoc = createNewDocument({ name: 'VarFont SVG', width: 500, height: 300, starterContent: false });
  const vfText = createVectorObject('text', vfDoc.layers[0].id, {
    x: 24,
    y: 40,
    width: 300,
    height: 80,
    text: 'Variable Type',
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 36,
    fontWeight: 400,
    fontVariationAxes: { wght: 650, wdth: 110, opsz: 32 },
    openTypeFeatures: { ligatures: true, smallCaps: true },
  });
  vfDoc.objects[vfText.id] = vfText;
  vfDoc.layers[0].objectIds.push(vfText.id);
  const vfSvg = serializeArtboardToSvg(vfDoc, vfDoc.artboards[0], [], false);
  assert.ok(vfSvg.includes('font-weight="650"'), 'SVG text must prefer fontVariationAxes.wght for font-weight');
  assert.ok(vfSvg.includes('font-variation-settings:'), 'SVG text must emit font-variation-settings');
  assert.ok(vfSvg.includes('&quot;wght&quot; 650') || vfSvg.includes('"wght" 650'));
  assert.ok(vfSvg.includes('font-feature-settings:'), 'SVG text must emit font-feature-settings');
  assert.ok(vfSvg.includes('font-variant-caps: small-caps'), 'SVG text must emit font-variant-caps');

  // 3. DocumentHealthModal uses useFocusTrap & is wired into App, CommandPalette & StudioStatusIndicators
  const healthModalSrc = fs.readFileSync(path.resolve('src/components/DocumentHealthModal.tsx'), 'utf8');
  assert.ok(healthModalSrc.includes('useFocusTrap'));
  assert.ok(healthModalSrc.includes('Remove Broken Image'));
  assert.ok(healthModalSrc.includes('Assign Noto Sans'));
  assert.ok(healthModalSrc.includes('Simplify Heavy Path'));
  assert.ok(fs.readFileSync(path.resolve('src/App.tsx'), 'utf8').includes('DocumentHealthModal'));
  assert.ok(fs.readFileSync(path.resolve('src/components/CommandPaletteModal.tsx'), 'utf8').includes('onOpenDocumentHealth'));
  assert.ok(fs.readFileSync(path.resolve('src/components/StudioStatusIndicators.tsx'), 'utf8').includes('onOpenHealth'));

  // 4. Multi-select "Mixed" value helpers
  const sel = [
    { x: 10, opacity: 1, name: 'A' },
    { x: 25, opacity: 1, name: 'B' },
  ];
  assert.deepEqual(resolveMixedValue(sel, (i) => i.opacity), { mixed: false, value: 1 });
  assert.deepEqual(resolveMixedValue(sel, (i) => i.x), { mixed: true, value: undefined });
  assert.equal(formatMixedNumeric(sel, (i) => i.x, 'px'), 'Mixed');
  assert.equal(formatMixedNumeric(sel, (i) => i.opacity * 100, '%'), '100%');
  assert.equal(formatMixedNumeric([], (i: { x: number }) => i.x, 'px'), '');

  // 5. WCAG 2.1 contrast audit helper
  assert.equal(hexContrastRatio('#ffffff', '#000000'), 21);
  assert.equal(hexContrastRatio('#336699', '#336699'), 1);
  const hcAudit = auditThemeContrast(THEME_TOKEN_SETS['high-contrast'], 'high-contrast');
  assert.equal(hcAudit.allPassAA, true, 'High-contrast theme must pass WCAG AA across all token pairs');
  assert.ok(auditThemeContrast(THEME_TOKEN_SETS.light, 'light').pairs.length === 10);
  assert.ok(auditThemeContrast(THEME_TOKEN_SETS.dark, 'dark').pairs.length === 10);

  // 6. Unified workflow includes Playwright Chromium install step
  const ciText = fs.readFileSync(path.resolve('.github/workflows/build-apk-and-exe.yml'), 'utf8');
  assert.ok(ciText.includes('playwright install --with-deps chromium'));

  // 7. 1,000-object stress benchmark (health audit + thumbnail SVG serialization)
  const stressDoc = createNewDocument({ name: 'Stress 1000', width: 2000, height: 2000, starterContent: false });
  const stressLayer = stressDoc.layers[0].id;
  for (let i = 0; i < 1000; i++) {
    const col = i % 40;
    const row = Math.floor(i / 40);
    const kind = i % 3 === 0 ? 'rect' : i % 3 === 1 ? 'ellipse' : 'text';
    const obj = createVectorObject(kind, stressLayer, {
      x: col * 48,
      y: row * 48,
      width: 36,
      height: 36,
      fill: { type: 'solid', color: i % 2 === 0 ? '#38BDF8' : '#F59E0B' },
      ...(kind === 'text' ? { text: `T${i}`, fontFamily: 'Noto Sans', fontSize: 12 } : {}),
    });
    stressDoc.objects[obj.id] = obj;
    stressDoc.layers[0].objectIds.push(obj.id);
  }
  const t0 = performance.now();
  const stressHealth = analyzeDocumentHealth(stressDoc);
  const stressThumb = renderDocumentThumbnailSvg(stressDoc);
  const elapsedMs = performance.now() - t0;
  assert.equal(stressHealth.objectCount, 1000);
  assert.ok(stressThumb.length > 5000, '1,000-object thumbnail SVG must serialize all geometry');
  assert.ok(elapsedMs < 2000, `1,000-object audit + thumbnail exceeded budget: ${elapsedMs.toFixed(1)}ms`);
});

test('Unicode PDF fontkit embedding, WCAG AA all-theme contrast, italic fonts, trimmed SW precache, Mixed panel wiring & extracted helpers', async () => {
  // 1. All 3 themes pass WCAG AA contrast
  for (const theme of ['light', 'dark', 'high-contrast'] as const) {
    const audit = auditThemeContrast(THEME_TOKEN_SETS[theme], theme);
    assert.equal(
      audit.allPassAA,
      true,
      `Theme "${theme}" failed WCAG AA: ${audit.pairs
        .filter((p) => !p.passesAA)
        .map((p) => `${p.pair} (${p.ratio}:1, ${p.kind})`)
        .join(', ')}`
    );
  }

  // 2. All 12 italic font files exist & resolveBundledFontPath selects italic variants
  const { resolveBundledFontPath } = await import('../src/engine/fontOutlineEngine.ts');
  const italicFonts = [
    'PlusJakartaSans-Italic.ttf',
    'PlusJakartaSans-BoldItalic.ttf',
    'DMSans-Italic.ttf',
    'DMSans-BoldItalic.ttf',
    'Inter-Italic.ttf',
    'Inter-BoldItalic.ttf',
    'PlayfairDisplay-Italic.ttf',
    'PlayfairDisplay-BoldItalic.ttf',
    'Merriweather-Italic.ttf',
    'Merriweather-BoldItalic.ttf',
    'Lora-Italic.ttf',
    'Lora-BoldItalic.ttf',
  ];
  for (const f of italicFonts) {
    assert.ok(fs.existsSync(path.resolve('public/fonts', f)), `Missing italic font ${f}`);
  }
  assert.equal(resolveBundledFontPath('Playfair Display', 400, 'italic'), '/fonts/PlayfairDisplay-Italic.ttf');
  assert.equal(resolveBundledFontPath('Plus Jakarta Sans', 700, 'italic'), '/fonts/PlusJakartaSans-BoldItalic.ttf');
  assert.equal(resolveBundledFontPath('Inter', 400, 'bold italic'), '/fonts/Inter-BoldItalic.ttf');

  // 3. Service worker precaches core startup fonts only
  const swSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  const precacheMatch = swSrc.match(/PRECACHE_ASSETS\s*=\s*\[([\s\S]*?)\]/);
  assert.ok(precacheMatch, 'public/sw.js must define PRECACHE_ASSETS');
  const precacheBlock = precacheMatch[1];
  assert.ok(!precacheBlock.includes('Merriweather'), 'Secondary font Merriweather must not be precached upfront');
  assert.ok(!precacheBlock.includes('Oswald'), 'Secondary font Oswald must not be precached upfront');
  assert.ok(!precacheBlock.includes('Italic'), 'Italic fonts must cache lazily, not in PRECACHE_ASSETS');
  assert.ok(precacheBlock.includes('NotoSansBengali-Regular.ttf'));

  // 4. Real PDF fontkit Unicode embedding (Italic Latin + Bangla)
  const { PdfLibWriterAdapter } = await import('../src/export/pdfLibWriter.ts');
  const writer = new PdfLibWriterAdapter();
  await writer.createDocument({ title: 'Unicode Font Test', colorSpaceHint: 'sRGB' });
  await writer.addPage(
    {
      pageIndex: 0,
      artboardId: 'ab_1',
      artboardName: 'Page 1',
      dpi: 300,
      mediaBox: { x: 0, y: 0, width: 595, height: 842 },
      bleedBox: { x: 0, y: 0, width: 595, height: 842 },
      trimBox: { x: 0, y: 0, width: 595, height: 842 },
      cropMarks: [],
      contentShift: { tx: 0, ty: 0 },
      rasterizeEffects: false,
      layers: [
        {
          id: 'layer_1',
          name: 'Layer 1',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          children: [
            {
              id: 'txt_en',
              type: 'text',
              name: 'Italic Heading',
              visible: true,
              locked: false,
              opacity: 1,
              blendMode: 'normal',
              transform: { tx: 48, ty: 80, sx: 1, sy: 1, rotationDeg: 0 },
              appearance: {
                fill: { type: 'color', color: { space: 'hex', hex: '#111827', alpha: 1 } },
                effects: [],
              },
              text: {
                content: 'Editorial Italic Type',
                fontFamily: 'Playfair Display',
                fontStyle: 'italic',
                fontSize: 28,
                align: 'left',
              },
            },
            {
              id: 'txt_bn',
              type: 'text',
              name: 'Bangla Title',
              visible: true,
              locked: false,
              opacity: 1,
              blendMode: 'normal',
              transform: { tx: 48, ty: 140, sx: 1, sy: 1, rotationDeg: 0 },
              appearance: {
                fill: { type: 'color', color: { space: 'hex', hex: '#0F172A', alpha: 1 } },
                effects: [],
              },
              text: {
                content: 'ভেক্টর মাস্টার',
                fontFamily: 'Plus Jakarta Sans',
                fontStyle: 'normal',
                fontSize: 24,
                align: 'left',
              },
            },
          ],
        },
      ],
    },
    { schemaVersion: '1.0.0', groups: [] }
  );
  const pdfOut = await writer.finalize();
  const pdfHeader = new TextDecoder().decode(pdfOut.slice(0, 5));
  assert.equal(pdfHeader, '%PDF-', 'PdfLibWriterAdapter output must start with %PDF-');
  const { PDFDocument } = await import('pdf-lib');
  const loadedPdf = await PDFDocument.load(pdfOut);
  const unpacked = new TextDecoder('latin1').decode(await loadedPdf.save({ useObjectStreams: false }));
  assert.ok(unpacked.includes('/FontFile2'), 'PDF must embed real TrueType FontFile2 streams');
  assert.ok(unpacked.includes('/Identity-H'), 'PDF must use Identity-H CID encoding for Unicode text');
  assert.ok(unpacked.includes('PlayfairDisplay-Italic'), 'PDF must embed PlayfairDisplay-Italic subset');
  assert.ok(unpacked.includes('NotoSansBengali-Regular'), 'PDF must embed NotoSansBengali-Regular subset');

  // 5. Design panels wire Mixed multi-select helpers
  const corePanelSrc = fs.readFileSync(path.resolve('src/panels/PropertiesPanel.tsx'), 'utf8');
  assert.ok(corePanelSrc.includes('formatMixedNumeric') && corePanelSrc.includes('resolveMixedValue'));
  const appearanceSrc = fs.readFileSync(path.resolve('src/panels/AppearancePanel.tsx'), 'utf8');
  assert.ok(appearanceSrc.includes('formatMixedNumeric'));

  // 6. Extracted canvas geometry & document health action helpers
  const { collectSubtreeIds, computeObjectWorldCenter, isPointInRectBounds } = await import(
    '../src/canvas/canvasGeometry.ts'
  );
  const { removeObjectFromDraft, assignFallbackFontOnDraft, simplifyObjectPathOnDraft } = await import(
    '../src/app/documentHealthActions.ts'
  );
  const hDoc = createNewDocument({ name: 'Helper Check', width: 600, height: 400, starterContent: false });
  const layerId = hDoc.layers[0].id;
  const child = createVectorObject('rect', layerId, { x: 10, y: 20, width: 100, height: 60 });
  const group = createVectorObject('group', layerId, { x: 0, y: 0, width: 120, height: 100, childrenIds: [child.id] });
  const txt = createVectorObject('text', layerId, { x: 150, y: 50, width: 200, height: 40, text: 'Hi', fontFamily: 'UnknownFont' });
  const heavyPts = Array.from({ length: 30 }, (_, i) => ({
    id: `p_${i}`,
    x: i * 10,
    y: i % 2 === 0 ? 50 : 50.5,
    inX: i * 10,
    inY: 50,
    outX: i * 10,
    outY: 50,
    pointType: 'corner' as const,
  }));
  const heavy = createVectorObject('path', layerId, {
    x: 0,
    y: 0,
    width: 300,
    height: 100,
    pathData: { closed: false, points: heavyPts },
  });
  hDoc.objects[child.id] = child;
  hDoc.objects[group.id] = group;
  hDoc.objects[txt.id] = txt;
  hDoc.objects[heavy.id] = heavy;
  hDoc.layers[0].objectIds.push(group.id, txt.id, heavy.id);

  assert.deepEqual(collectSubtreeIds(group, hDoc.objects), [group.id, child.id]);
  assert.deepEqual(computeObjectWorldCenter(child), { x: 60, y: 50 });
  assert.equal(isPointInRectBounds({ x: 50, y: 40 }, child), true);
  assert.equal(isPointInRectBounds({ x: 200, y: 40 }, child), false);

  assert.equal(assignFallbackFontOnDraft(hDoc, txt.id, 'Noto Sans'), true);
  assert.equal(hDoc.objects[txt.id].fontFamily, 'Noto Sans');
  const simpStats = simplifyObjectPathOnDraft(hDoc, heavy.id, 4.0);
  assert.ok(simpStats.before === 30 && simpStats.after < simpStats.before, 'Collinear heavy path must simplify');
  assert.equal(removeObjectFromDraft(hDoc, child.id), true);
  assert.equal(child.id in hDoc.objects, false);
  assert.equal(group.childrenIds?.includes(child.id), false);
});

test('Native-style OpenFileDialog: preview helpers, SVG sanitization, sorting, filtering & dialog wiring', async () => {
  const ofp = await import('../src/storage/openFilePreview.ts');

  // 1. Extension, category & preview support detection
  assert.equal(ofp.getFileExtension('poster.v2.SVG'), 'svg');
  assert.equal(ofp.getFileExtension('README'), '');
  assert.equal(ofp.classifyFileType('logo.vmp'), 'project');
  assert.equal(ofp.classifyFileType('icon.svg'), 'svg');
  assert.equal(ofp.classifyFileType('photo.webp'), 'raster');
  assert.equal(ofp.classifyFileType('brochure.pdf'), 'pdf');
  assert.equal(ofp.classifyFileType('blueprint.dxf'), 'vector');
  assert.equal(ofp.getPreviewSupport('logo.vmp'), 'project-thumb');
  assert.equal(ofp.getPreviewSupport('icon.svg'), 'svg');
  assert.equal(ofp.getPreviewSupport('photo.png'), 'raster');
  assert.equal(ofp.getPreviewSupport('doc.pdf'), 'pdf');
  assert.equal(ofp.getPreviewSupport('data.json'), 'text');

  // 2. File type filter matching
  assert.equal(ofp.matchesFileFilter('design.vmp', 'project'), true);
  assert.equal(ofp.matchesFileFilter('design.png', 'project'), false);
  assert.equal(ofp.matchesFileFilter('photo.webp', 'raster'), true);
  assert.equal(ofp.matchesFileFilter('logo.svg', 'svg'), true);
  assert.equal(ofp.matchesFileFilter('anything.bin', 'any'), true);
  assert.equal(ofp.matchesFileFilter('anything.bin', 'all'), false);

  // 3. Human-readable file sizes
  assert.equal(ofp.formatFileSize(512), '512 B');
  assert.equal(ofp.formatFileSize(2048), '2.0 KB');
  assert.equal(ofp.formatFileSize(2 * 1024 * 1024), '2.0 MB');
  assert.equal(ofp.formatFileSize(undefined), '—');

  // 4. Folders pinned first + multi-field sorting
  const sortedByName = ofp.sortBrowserEntries(
    [
      { id: 'f1', name: 'beta.svg', isFolder: false, ext: 'svg', modifiedMs: 200, sizeValue: 50 },
      { id: 'd1', name: 'Assets', isFolder: true, ext: '', modifiedMs: 100, sizeValue: 0 },
      { id: 'f2', name: 'alpha.png', isFolder: false, ext: 'png', modifiedMs: 300, sizeValue: 900 },
    ],
    'name',
    'asc'
  );
  assert.deepEqual(
    sortedByName.map((x) => x.id),
    ['d1', 'f2', 'f1'],
    'Folders must stay pinned above files when sorting'
  );
  const sortedBySizeDesc = ofp.sortBrowserEntries(sortedByName, 'size', 'desc');
  assert.deepEqual(sortedBySizeDesc.map((x) => x.id), ['d1', 'f2', 'f1']);

  // 5. XSS-safe SVG preview sanitization & project metadata extraction
  const dirtySvg = '<svg onload="alert(1)"><script>alert(2)</script><foreignObject><b>x</b></foreignObject><a href="javascript:evil()"><rect width="10" height="10"/></a></svg>';
  const cleanSvg = ofp.sanitizePreviewSvg(dirtySvg);
  assert.ok(!cleanSvg.includes('<script'), 'sanitizePreviewSvg must strip <script>');
  assert.ok(!cleanSvg.includes('<foreignObject'), 'sanitizePreviewSvg must strip <foreignObject>');
  assert.ok(!cleanSvg.includes('onload='), 'sanitizePreviewSvg must strip event handlers');
  assert.ok(!cleanSvg.includes('javascript:'), 'sanitizePreviewSvg must strip javascript: hrefs');
  assert.ok(ofp.svgTextToDataUrl(dirtySvg).startsWith('data:image/svg+xml;charset=utf-8,'));

  const meta = ofp.extractProjectFileMeta(
    JSON.stringify({ name: 'Brand Kit', artboards: [{ width: 1080, height: 1080 }], objects: { a: {}, b: {} } })
  );
  assert.deepEqual(meta, { name: 'Brand Kit', width: 1080, height: 1080, artboardCount: 1, objectCount: 2 });
  assert.equal(ofp.extractProjectFileMeta('{bad json'), null);

  // 6. OpenFileDialog component & App wiring assertions
  const dlgSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const toolbarSrc = fs.readFileSync(path.resolve('src/components/FileBrowserToolbar.tsx'), 'utf8');
  const previewSrc = fs.readFileSync(path.resolve('src/components/OpenFilePreviewPane.tsx'), 'utf8');
  assert.ok(dlgSrc.includes('useFocusTrap'), 'OpenFileDialog must trap focus');
  assert.ok(toolbarSrc.includes('Navigate back') && toolbarSrc.includes('Navigate forward') && dlgSrc.includes('FileBrowserToolbar'), 'Must include Back/Forward navigation');
  assert.ok(toolbarSrc.includes('Directory Breadcrumb') && dlgSrc.includes('showDirectoryPicker'), 'Must include breadcrumbs and local directory picker');
  assert.ok(dlgSrc.includes('OpenFilePreviewPane') && dlgSrc.includes('svgTextToDataUrl'), 'Must delegate live preview to OpenFilePreviewPane');
  assert.ok(previewSrc.includes('File preview pane') && !previewSrc.includes('dangerouslySetInnerHTML'), 'OpenFilePreviewPane must render accessible, XSS-safe preview pane');
  assert.ok(dlgSrc.includes('Thumbnail grid view') && dlgSrc.includes('Details list view'), 'Must support grid and list views');
  assert.ok(dlgSrc.includes('onDrop={handleDropFiles}'), 'Must support drag-and-drop file staging');
  assert.ok(!dlgSrc.includes('dangerouslySetInnerHTML'), 'Must never inject raw HTML/SVG into preview');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('onOpenLocalFile={'), 'App.tsx must wire onOpenLocalFile into OpenFileDialog');
});

test('102. Roadmap Upgrades: TitleMenuBar cleanup, CommandPalette actions, SaveFileDialog parity, mixed panels, HarfBuzz Bangla PDF outliner & dialog chunk', async () => {
  // 1. TitleMenuBar dead state/imports removed
  const titleBarSrc = fs.readFileSync(path.resolve('src/components/TitleMenuBar.tsx'), 'utf8');
  assert.ok(!titleBarSrc.includes('searchResults'), 'TitleMenuBar must remove dead searchResults state');
  assert.ok(!titleBarSrc.includes('notifOpen'), 'TitleMenuBar must remove dead notifOpen state');

  // 2. Removed actions re-homed inside CommandPaletteModal & App
  const paletteSrc = fs.readFileSync(path.resolve('src/components/CommandPaletteModal.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(paletteSrc.includes('Local Version History Snapshots'), 'CommandPalette must expose Version History');
  assert.ok(paletteSrc.includes('Live Collaboration Room'), 'CommandPalette must expose Live Collaboration Room');
  assert.ok(paletteSrc.includes('Template Studio — Fill & Merge'), 'CommandPalette must expose Template Studio');
  assert.ok(paletteSrc.includes('New from Templates Gallery'), 'CommandPalette must expose Templates Gallery');
  assert.ok(
    appSrc.includes('onOpenVersionHistory={') &&
      appSrc.includes('onOpenLiveRoom={') &&
      appSrc.includes('onOpenTemplateStudio={') &&
      appSrc.includes('onOpenTemplates={'),
    'App.tsx must wire all 4 re-homed quick actions into CommandPaletteModal'
  );

  // 3. SaveFileDialog native-style parity & App preview wiring
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  const toolbarSrc = fs.readFileSync(path.resolve('src/components/FileBrowserToolbar.tsx'), 'utf8');
  assert.ok(toolbarSrc.includes('Navigate back') && toolbarSrc.includes('Navigate forward') && saveSrc.includes('FileBrowserToolbar'), 'SaveFileDialog must have Back/Forward history');
  assert.ok(saveSrc.includes('showDirectoryPicker'), 'SaveFileDialog must support local folder browsing');
  assert.ok(saveSrc.includes('Thumbnail grid view') && saveSrc.includes('Details list view'), 'SaveFileDialog must toggle grid/list view');
  assert.ok(saveSrc.includes('Overwrite Comparison') && saveSrc.includes('currentPreviewSvg'), 'SaveFileDialog must show preview and overwrite comparison pane');
  assert.ok(!saveSrc.includes('dangerouslySetInnerHTML'), 'SaveFileDialog must never inject raw HTML/SVG');
  assert.ok(appSrc.includes('currentPreviewSvg={saveDialogState.open ?'), 'App.tsx must lazily pass currentPreviewSvg to SaveFileDialog');

  // 4. Multi-select "Mixed" values across ColorPanel, AppearancePanel, and CharacterParagraphPanel
  const colorSrc = fs.readFileSync(path.resolve('src/panels/ColorPanel.tsx'), 'utf8');
  const appearanceSrc2 = fs.readFileSync(path.resolve('src/panels/AppearancePanel.tsx'), 'utf8');
  const charParaSrc = fs.readFileSync(path.resolve('src/panels/CharacterParagraphPanel.tsx'), 'utf8');
  assert.ok(colorSrc.includes('fillColorMixed') && colorSrc.includes("placeholder={activeColorMixed ? 'Mixed' : undefined}"), 'ColorPanel must indicate mixed colors');
  assert.ok(appearanceSrc2.includes('blendModeMixed') && appearanceSrc2.includes('Mixed Objects ('), 'AppearancePanel must indicate mixed properties');
  assert.ok(charParaSrc.includes('textFamilyMixed') && charParaSrc.includes('textSizeMixed') && charParaSrc.includes('textWeightMixed'), 'CharacterParagraphPanel must indicate mixed typography');

  // 5. HarfBuzz Bangla PDF outliner + PdfLibWriterAdapter integration
  const { containsBengaliScript, precomputeHarfBuzzPdfOutlines } = await import('../src/export/pdfBanglaOutliner');
  const { PdfLibWriterAdapter } = await import('../src/export/pdfLibWriter');
  const { PDFDocument } = await import('pdf-lib');

  assert.equal(containsBengaliScript('বাংলা ডিজাইন'), true);
  assert.equal(containsBengaliScript('Hello Vector'), false);

  const writer = new PdfLibWriterAdapter({ outlineBengaliWithHarfBuzz: true });
  await writer.createDocument({ title: 'Bangla Outline Test', colorSpaceHint: 'sRGB' });
  await writer.addPage(
    {
      pageIndex: 0,
      artboardId: 'ab_bn',
      artboardName: 'Bangla',
      dpi: 300,
      mediaBox: { x: 0, y: 0, width: 400, height: 200 },
      bleedBox: { x: 0, y: 0, width: 400, height: 200 },
      trimBox: { x: 0, y: 0, width: 400, height: 200 },
      cropMarks: [],
      contentShift: { tx: 0, ty: 0 },
      rasterizeEffects: false,
      layers: [
        {
          id: 'layer_1',
          name: 'Layer 1',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          children: [
            {
              id: 'txt_bn',
              type: 'text',
              name: 'Bangla Heading',
              visible: true,
              locked: false,
              opacity: 1,
              blendMode: 'normal',
              transform: { tx: 24, ty: 40, sx: 1, sy: 1, rotationDeg: 0 },
              appearance: {
                fill: { type: 'color', color: { space: 'hex', hex: '#111827', alpha: 1 } },
                effects: [],
              },
              text: {
                content: 'বাংলা',
                fontFamily: 'Noto Sans Bengali',
                fontStyle: 'normal',
                fontSize: 36,
                lineHeight: 44,
                letterSpacing: 0,
                align: 'left',
              },
            },
          ],
        },
      ],
    },
    { schemaVersion: '1.0.0', groups: [] }
  );
  const pdfBytes = await writer.finalize();
  assert.equal(new TextDecoder('ascii').decode(pdfBytes.slice(0, 5)), '%PDF-', 'Output must be a valid PDF');
  const loaded = await PDFDocument.load(pdfBytes);
  const expanded = await loaded.save({ useObjectStreams: false });
  const pdfAscii = new TextDecoder('latin1').decode(expanded);
  assert.ok(pdfAscii.includes('/Pages') && pdfBytes.length > 800, 'PDF must contain valid page structure');
  assert.equal(typeof precomputeHarfBuzzPdfOutlines, 'function');

  // 6. Vite chunk splitting for dialogs
  const viteSrc = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
  assert.ok(viteSrc.includes("return 'chunk-dialogs'"), 'vite.config.ts must split dialog modules into chunk-dialogs');
});

test('103. Final Roadmap: Live Bangla PDF outlining, Drafting Aids card, direct local save, shared directory hook, lazy dialogs & extracted helpers', async () => {
  // 1. Live HarfBuzz Bangla PDF outlining wired through exportWorker & UnifiedExportDialog
  const workerSrc = fs.readFileSync(path.resolve('src/export/exportWorker.ts'), 'utf8');
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  assert.ok(
    workerSrc.includes('outlineBengaliWithHarfBuzz') && workerSrc.includes('req.outlineBengaliWithHarfBuzz ?? true'),
    'exportWorker must forward outlineBengaliWithHarfBuzz (default true) into PdfLibWriterAdapter'
  );
  assert.ok(
    exportDlgSrc.includes('outlineBengaliWithHarfBuzz') && exportDlgSrc.includes('Outline Bangla text for print'),
    'UnifiedExportDialog must expose and forward outlineBengaliWithHarfBuzz option'
  );

  // 2. Drafting Aids card & PERSP chip consistency
  const coreSrc = fs.readFileSync(path.resolve('src/panels/PropertiesPanel.tsx'), 'utf8');
  const rightDockSrc = fs.readFileSync(path.resolve('src/panels/RightDockPanels.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    coreSrc.includes('Drafting Aids') && coreSrc.includes('view && setView'),
    'PropertiesPanel must render live Drafting Aids card when view/setView are supplied'
  );
  assert.ok(
    rightDockSrc.includes('view={props.view}') && rightDockSrc.includes('setView={props.setView}'),
    'RightDockPanels must pass view and setView into PropertiesPanel'
  );
  assert.ok(
    appSrc.includes('PERSP') && appSrc.includes('dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'),
    'App status bar must style PERSP and drafting toggles with Blueprint CAD tokens'
  );

  // 3. Shared directory browser hook & safe direct folder writer
  const dirHook = await import('../src/hooks/useDirectoryBrowser');
  assert.equal(dirHook.isValidLocalFilename('poster.svg'), true);
  assert.equal(dirHook.isValidLocalFilename('design-v2.vmp'), true);
  for (const bad of ['', '.', '..', '../secret.vmp', 'sub/file.svg', 'sub\\file.svg', 'bad:name.svg']) {
    assert.equal(dirHook.isValidLocalFilename(bad), false, `Expected invalid filename rejected: ${JSON.stringify(bad)}`);
  }

  let capturedName = '';
  let closed = false;
  let writtenPayload: unknown = null;
  const mockDir = {
    kind: 'directory' as const,
    name: 'MockFolder',
    values: async function* () {},
    getFileHandle: async (name: string) => {
      capturedName = name;
      return {
        kind: 'file' as const,
        name,
        getFile: async () => new File([''], name),
        createWritable: async () => ({
          write: async (data: unknown) => {
            writtenPayload = data;
          },
          close: async () => {
            closed = true;
          },
        }),
      };
    },
  };
  const okRes = await dirHook.writeFileToDirectoryHandle(mockDir, 'export.svg', '<svg/>', 'image/svg+xml');
  assert.equal(okRes.ok, true);
  assert.equal(capturedName, 'export.svg');
  assert.equal(closed, true);
  assert.ok(writtenPayload instanceof Blob);

  const badRes = await dirHook.writeFileToDirectoryHandle(mockDir, '../escape.svg', '<svg/>', 'image/svg+xml');
  assert.equal(badRes.ok, false, 'writeFileToDirectoryHandle must block path traversal filenames');

  // 4. OpenFileDialog & SaveFileDialog share hook + direct Save Here action
  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  assert.ok(openSrc.includes("from '../hooks/useDirectoryBrowser'"), 'OpenFileDialog must use shared useDirectoryBrowser hook');
  assert.ok(saveSrc.includes("from '../hooks/useDirectoryBrowser'"), 'SaveFileDialog must use shared useDirectoryBrowser hook');
  assert.ok(saveSrc.includes('Save Here') && saveSrc.includes('targetDirHandle'), 'SaveFileDialog must support direct Save Here into open PC folder');

  // 5. Lazy-loaded dialogs & direct folder save handler in App.tsx
  assert.ok(appSrc.includes("import('./components/SaveFileDialog')"), 'App.tsx must lazy-load SaveFileDialog');
  assert.ok(appSrc.includes("import('./components/OpenFileDialog')"), 'App.tsx must lazy-load OpenFileDialog');
  assert.ok(appSrc.includes("import('./components/CommandPaletteModal')"), 'App.tsx must lazy-load CommandPaletteModal');
  assert.ok(appSrc.includes('writeFileToDirectoryHandle('), 'App.tsx must handle direct folder saves via writeFileToDirectoryHandle');

  // 6. Cohesive module extractions from VectorCanvas.tsx & App.tsx
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  const memoObjSrc = fs.readFileSync(path.resolve('src/canvas/MemoVectorObject.tsx'), 'utf8');
  const saveHelpersSrc = fs.readFileSync(path.resolve('src/app/savePayloadHelpers.ts'), 'utf8');
  assert.ok(canvasSrc.includes("from './MemoVectorObject'") && memoObjSrc.includes('export const MemoVectorObject'), 'VectorCanvas must import extracted MemoVectorObject');
  assert.ok(canvasSrc.split('\n').length < 10200, 'VectorCanvas.tsx line count should reflect MemoVectorObject extraction');
  assert.ok(appSrc.includes("from './app/savePayloadHelpers'") && saveHelpersSrc.includes('export async function buildProjectSavePayload'), 'App.tsx must use extracted buildProjectSavePayload helper');
});

test('104. Polish & Architecture Suite: module shim, Illustrator chunk, CanvasSvgDefs, workspaceHelpers, CAD panel surface, FileBrowserToolbar, local New Folder, mixed Bangla shaping & strict CI E2E', async () => {
  // 1. Vite module shim & IllustratorPanels chunk split
  const viteSrc = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
  assert.ok(viteSrc.includes("src/shims/nodeModuleShim.ts"), 'vite.config.ts must alias Node module for harfbuzzjs');
  assert.ok(viteSrc.includes("return 'chunk-panels-illustrator'"), 'vite.config.ts must split IllustratorPanels into its own chunk');
  const shim = await import('../src/shims/nodeModuleShim');
  assert.equal(typeof shim.createRequire, 'function');

  // 2. CanvasSvgDefs & workspaceHelpers extractions
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  const defsSrc = fs.readFileSync(path.resolve('src/canvas/CanvasSvgDefs.tsx'), 'utf8');
  assert.ok(canvasSrc.includes("from './CanvasSvgDefs'") && defsSrc.includes('export const CanvasSvgDefs'), 'VectorCanvas must use extracted CanvasSvgDefs');
  assert.ok(canvasSrc.split('\n').length < 9800, 'VectorCanvas.tsx line count should reflect CanvasSvgDefs extraction');

  const wsHelpers = await import('../src/app/workspaceHelpers');
  assert.deepEqual(
    wsHelpers.reorderDocumentTabs([{ tabId: 'a' }, { tabId: 'b' }, { tabId: 'c' }], 'c', 'a').map((t) => t.tabId),
    ['c', 'a', 'b']
  );
  assert.equal(wsHelpers.isEditableKeyboardTarget(null), false);

  // 3. Unified Blueprint CAD dark theme surface across all dock panels & dialogs
  const cssSrc = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  const rightDockSrc = fs.readFileSync(path.resolve('src/panels/RightDockPanels.tsx'), 'utf8');
  assert.ok(cssSrc.includes('.dark .vm-panel-surface') && cssSrc.includes('.dark .vm-cad-dialog'), 'index.css must define unified CAD panel & dialog rules');
  assert.ok((rightDockSrc.match(/vm-panel-surface/g) ?? []).length >= 4, 'RightDockPanels must apply vm-panel-surface across all panel mounts');

  // 4. Shared FileBrowserToolbar & createDirectoryInHandle
  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  assert.ok(openSrc.includes("from './FileBrowserToolbar'") && saveSrc.includes("from './FileBrowserToolbar'"), 'Open and Save dialogs must share FileBrowserToolbar');
  assert.ok(saveSrc.includes('createDirectoryInHandle'), 'SaveFileDialog must create subfolders in open local PC folders');

  const dirHook = await import('../src/hooks/useDirectoryBrowser');
  let createdFolder = '';
  const mockParent = {
    kind: 'directory' as const,
    name: 'Root',
    values: async function* () {},
    getDirectoryHandle: async (name: string) => {
      createdFolder = name;
      return { kind: 'directory' as const, name, values: async function* () {} };
    },
  };
  const badFolder = await dirHook.createDirectoryInHandle(mockParent, '../evil');
  assert.equal(badFolder.ok, false);
  const okFolder = await dirHook.createDirectoryInHandle(mockParent, 'Print Exports');
  assert.equal(okFolder.ok, true);
  assert.equal(createdFolder, 'Print Exports');

  // 5. Mixed Bangla + English script run shaping & preview helper + custom font hook
  const outliner = await import('../src/export/pdfBanglaOutliner');
  const runs = outliner.splitMixedScriptRuns('বাংলা Design 2026');
  assert.equal(runs.length, 2, 'Should split into Bengali and Latin runs');
  assert.equal(runs[0].isBengali, true);
  assert.equal(runs[1].isBengali, false);
  assert.equal(outliner.isCustomFontRegistered('NonExistentCustomFont'), false);

  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  const banglaQaSrc = fs.readFileSync(path.resolve('src/components/BanglaOutlineQaSection.tsx'), 'utf8');
  assert.ok(banglaQaSrc.includes('Preview Bangla outlines') && exportDlgSrc.includes('buildBanglaOutlinePreviewSvg'), 'UnifiedExportDialog/BanglaOutlineQaSection must include inline Bangla outline QA preview');

  // 6. Strict browser E2E mode in unified CI workflow
  const ciSrc = fs.readFileSync(path.resolve('.github/workflows/build-apk-and-exe.yml'), 'utf8');
  const e2eSrc = fs.readFileSync(path.resolve('tests/e2e-check.mjs'), 'utf8');
  assert.ok(ciSrc.includes('--strict-browser') && e2eSrc.includes('--strict-browser'), 'Unified CI workflow must enforce strict Playwright browser execution');
});

test('105. File Browser & Modularity Suite: lazy secondary modals, IndexedDB recent folders, safe rename/delete, FileBrowserListView, SelectionHandlesOverlay, importFileHelpers, interactive Bangla QA & SW v4', async () => {
  // 1. Lazy-loaded secondary modals routed to chunk-dialogs
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const viteSrc = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
  for (const modName of [
    'PreferencesDialog',
    'CrashRecoveryDialog',
    'WorkspaceWindowManagerModal',
    'KeyboardShortcutManagerModal',
    'SoftProofPanelModal',
    'StudioModals',
    'StartWorkspace',
  ]) {
    assert.ok(
      new RegExp(`const\\s+${modName}\\s*=\\s*(?:React\\.)?lazy\\(`).test(appSrc),
      `App.tsx must lazy-load ${modName}`
    );
    assert.ok(viteSrc.includes(modName), `vite.config.ts must route ${modName} into chunk-dialogs`);
  }

  // 2. IndexedDB recent local folders store gracefully falls back when indexedDB is unavailable
  const recentStore = await import('../src/storage/recentFoldersStore');
  assert.deepEqual(await recentStore.listRecentLocalFolders(), []);
  assert.equal(await recentStore.removeRecentLocalFolder('nonexistent'), false);

  // 3. Safe Rename & Delete helpers validate filenames and protect against collisions
  const dirHook = await import('../src/hooks/useDirectoryBrowser');
  const files = new Map<string, Uint8Array>([
    ['logo.svg', new TextEncoder().encode('<svg/>')],
    ['existing.svg', new TextEncoder().encode('<svg id="old"/>')],
  ]);
  const removedNames: string[] = [];
  const mockDir = {
    kind: 'directory' as const,
    name: 'Projects',
    values: async function* () {},
    getFileHandle: async (name: string, opts?: { create?: boolean }) => {
      if (!files.has(name)) {
        if (!opts?.create) throw new Error('NotFoundError');
        files.set(name, new Uint8Array());
      }
      return {
        kind: 'file' as const,
        name,
        getFile: async () => {
          const buf = files.get(name)!;
          return new File([buf.slice().buffer as ArrayBuffer], name);
        },
        createWritable: async () => ({
          write: async (data: Blob | string | BufferSource) => {
            if (data instanceof ArrayBuffer) files.set(name, new Uint8Array(data));
          },
          close: async () => {},
        }),
      };
    },
    removeEntry: async (name: string) => {
      removedNames.push(name);
      files.delete(name);
    },
  };
  assert.equal((await dirHook.renameFileInHandle(mockDir, '../bad', 'ok.svg')).ok, false);
  assert.equal((await dirHook.renameFileInHandle(mockDir, 'logo.svg', 'bad:name.svg')).ok, false);
  assert.equal((await dirHook.renameFileInHandle(mockDir, 'logo.svg', 'existing.svg')).ok, false);
  const renamed = await dirHook.renameFileInHandle(mockDir, 'logo.svg', 'brand.svg');
  assert.equal(renamed.ok, true);
  assert.equal(files.has('brand.svg'), true);
  assert.equal(files.has('logo.svg'), false);
  assert.equal((await dirHook.removeEntryInHandle(mockDir, '../evil')).ok, false);
  assert.equal((await dirHook.removeEntryInHandle(mockDir, 'brand.svg')).ok, true);
  assert.equal(files.has('brand.svg'), false);
  assert.ok(removedNames.includes('logo.svg') && removedNames.includes('brand.svg'));

  const vfsMod = await import('../src/storage/virtualFileSystem');
  const baseVfs = vfsMod.createDefaultVirtualFs();
  const badRename = vfsMod.renameVirtualFolder(baseVfs, 'fld_exports', 'bad/name');
  assert.equal(badRename.folder, null);
  const dupRename = vfsMod.renameVirtualFolder(baseVfs, 'fld_exports', 'Archive');
  assert.equal(dupRename.folder, null);
  const okRename = vfsMod.renameVirtualFolder(baseVfs, 'fld_exports', 'Print Ready');
  assert.equal(okRename.folder?.name, 'Print Ready');

  // 4. Shared FileBrowserListView adopted by OpenFileDialog & SaveFileDialog
  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  assert.ok(
    openSrc.includes("from './FileBrowserListView'") && saveSrc.includes("from './FileBrowserListView'"),
    'OpenFileDialog and SaveFileDialog must share FileBrowserListView'
  );
  const recentSectionSrc = fs.readFileSync(path.resolve('src/components/RecentFoldersSection.tsx'), 'utf8');
  assert.ok(
    openSrc.includes('RecentFoldersSection') &&
      saveSrc.includes('RecentFoldersSection') &&
      recentSectionSrc.includes('Recent Folders'),
    'OpenFileDialog and SaveFileDialog must display Recent Folders sidebar section'
  );
  assert.ok(
    openSrc.includes('renameFileInHandle') && saveSrc.includes('renameFileInHandle'),
    'OpenFileDialog and SaveFileDialog must support safe local file rename'
  );

  // 5. SelectionHandlesOverlay & importFileHelpers extractions
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  const overlaySrc = fs.readFileSync(path.resolve('src/canvas/SelectionHandlesOverlay.tsx'), 'utf8');
  assert.ok(
    canvasSrc.includes("from './SelectionHandlesOverlay'") && overlaySrc.includes('export const SelectionHandlesOverlay'),
    'VectorCanvas must render extracted SelectionHandlesOverlay'
  );
  assert.ok(canvasSrc.split('\n').length < 9550, 'VectorCanvas.tsx line count should reflect SelectionHandlesOverlay extraction');

  const importHelpers = await import('../src/app/importFileHelpers');
  assert.equal(importHelpers.isImportableAssetFilename('diagram.SVG'), true);
  assert.equal(importHelpers.isImportableAssetFilename('project.vmp'), false);
  assert.ok(appSrc.includes("from './app/importFileHelpers'"), 'App.tsx must use extracted importFileHelpers');

  // 6. Interactive Bangla Export QA controls & SW cache v4 bump
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  const banglaQaSrc = fs.readFileSync(path.resolve('src/components/BanglaOutlineQaSection.tsx'), 'utf8');
  assert.ok(
    banglaQaSrc.includes('Bangla QA test phrase') &&
      banglaQaSrc.includes('Bangla QA font family') &&
      exportDlgSrc.includes('getRegisteredCustomFonts'),
    'UnifiedExportDialog/BanglaOutlineQaSection must expose editable Bangla QA text input and font selector'
  );
  const swSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(/CACHE_NAME = 'vector-master-offline-v(?:[4-9]|[1-9]\d+)'/.test(swSrc), 'public/sw.js must be at CACHE_NAME v4 or newer');
});

test('106. Dialog chunk split, lazy importers, desktop file browser DnD/keys, Bangla QA v2, canvas/menu extractions, E2E & SW v5', async () => {
  // 1. Dialog chunk split in vite.config.ts
  const viteSrc = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
  assert.ok(
    viteSrc.includes("return 'chunk-file-browser'") &&
      viteSrc.includes("return 'chunk-start-workspace'") &&
      viteSrc.includes("return 'chunk-dialogs'"),
    'vite.config.ts must split dialog bundles into chunk-file-browser, chunk-start-workspace, and chunk-dialogs'
  );

  // 2. Dynamic imports in importFileHelpers and no static fileImporter/svgInteropValidator in App.tsx
  const importHelpersSrc = fs.readFileSync(path.resolve('src/app/importFileHelpers.ts'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    importHelpersSrc.includes("import('../import/fileImporter')") &&
      importHelpersSrc.includes("import('../engine/svgInteropValidator')"),
    'importFileHelpers must lazily import heavy parsers'
  );
  assert.ok(
    !/^import\s+.*from\s+['"]\.\/import\/fileImporter['"]/m.test(appSrc) &&
      !/^import\s+.*from\s+['"]\.\/engine\/svgInteropValidator['"]/m.test(appSrc),
    'App.tsx must not statically import fileImporter or svgInteropValidator'
  );

  // 3. Virtual FS move helpers (with cycle/duplicate protection) + F2/Delete/DnD wiring
  const vfsMod = await import('../src/storage/virtualFileSystem');
  const baseVfs = vfsMod.createDefaultVirtualFs();
  const rootA = vfsMod.createVirtualFolder(baseVfs, null, 'Alpha');
  assert.ok(!rootA.error, 'Creating Alpha folder should succeed');
  const rootB = vfsMod.createVirtualFolder(rootA.state, null, 'Beta');
  assert.ok(!rootB.error, 'Creating Beta folder should succeed');
  const alphaId = rootB.state.folders.find((f) => f.name === 'Alpha')!.id;
  const betaId = rootB.state.folders.find((f) => f.name === 'Beta')!.id;
  const childAlpha = vfsMod.createVirtualFolder(rootB.state, alphaId, 'Child');
  const childId = childAlpha.state.folders.find((f) => f.name === 'Child')!.id;

  const cycleRes = vfsMod.moveVirtualFolderToParent(childAlpha.state, alphaId, childId);
  assert.ok(cycleRes.error, 'Moving a folder into its own descendant must be rejected');

  const moveOk = vfsMod.moveVirtualFolderToParent(childAlpha.state, childId, betaId);
  assert.ok(!moveOk.error, 'Moving Child into Beta should succeed');
  assert.equal(moveOk.state.folders.find((f) => f.id === childId)?.parentId, betaId);

  const dupFolder = vfsMod.createVirtualFolder(moveOk.state, null, 'Child');
  const dupId = dupFolder.state.folders.find((f) => f.name === 'Child' && f.parentId === null)!.id;
  const dupMove = vfsMod.moveVirtualFolderToParent(dupFolder.state, dupId, betaId);
  assert.ok(dupMove.error, 'Moving duplicate-named folder into same parent must be rejected');

  const movedFileState = vfsMod.moveVirtualFileToFolder(
    moveOk.state,
    { id: 'proj_1', projectId: 'proj_1', name: 'Poster', format: 'vmp' },
    betaId
  );
  assert.equal(movedFileState.files.find((f) => f.projectId === 'proj_1')?.folderId, betaId);

  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  const listViewSrc = fs.readFileSync(path.resolve('src/components/FileBrowserListView.tsx'), 'utf8');
  assert.ok(
    listViewSrc.includes('onMoveItemToFolder') &&
      openSrc.includes('onMoveItemToFolder') &&
      saveSrc.includes('onMoveItemToFolder') &&
      openSrc.includes("e.key === 'F2'") &&
      saveSrc.includes("e.key === 'F2'") &&
      openSrc.includes("e.key === 'Delete'") &&
      saveSrc.includes("e.key === 'Delete'"),
    'File browser dialogs must wire F2 rename, Delete confirm, and drag-and-drop move'
  );
  assert.ok(
    openSrc.includes('Renaming local PC folders is not supported by browser File System APIs.') &&
      saveSrc.includes('Renaming local PC folders is not supported by browser File System APIs.'),
    'File browser dialogs must explain local PC folder rename browser limitation'
  );

  // 4. Deeper Bangla Print QA controls & standalone SVG formatter
  const outliner = await import('../src/export/pdfBanglaOutliner');
  assert.equal(typeof outliner.buildBanglaOutlinePreviewSvg, 'function');
  const qaSvg = outliner.formatOutlinePreviewAsStandaloneSvg(
    {
      paths: ['M 10 10 L 40 10 L 40 40 Z'],
      viewBox: '0 0 120 40',
      width: 120,
      height: 40,
    },
    '#112233'
  );
  assert.ok(
    qaSvg.startsWith('<?xml') &&
      qaSvg.includes('<svg ') &&
      qaSvg.includes('viewBox="0 0 120 40"') &&
      qaSvg.includes('fill="#112233"') &&
      qaSvg.includes('d="M 10 10 L 40 10 L 40 40 Z"'),
    'formatOutlinePreviewAsStandaloneSvg must emit valid standalone SVG'
  );
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  assert.ok(
    exportDlgSrc.includes('outlinePreviewWeight') &&
      exportDlgSrc.includes('outlinePreviewSize') &&
      exportDlgSrc.includes('outlineCompareSideBySide') &&
      exportDlgSrc.includes('Download QA SVG'),
    'UnifiedExportDialog must include weight, size, side-by-side compare, and Download QA SVG controls'
  );

  // 5. ArtboardHeaderBars, CanvasContextMenu, and menuActionHelpers extractions
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(
    canvasSrc.includes("from './ArtboardHeaderBars'") &&
      canvasSrc.includes("from './CanvasContextMenu'") &&
      canvasSrc.includes('<ArtboardHeaderBars') &&
      canvasSrc.includes('<CanvasContextMenu'),
    'VectorCanvas must render extracted ArtboardHeaderBars and CanvasContextMenu'
  );
  assert.ok(
    canvasSrc.split('\n').length < 9300,
    `VectorCanvas.tsx line count should reflect header/context-menu extraction (got ${canvasSrc.split('\n').length})`
  );

  const menuHelpers = await import('../src/app/menuActionHelpers');
  assert.equal(menuHelpers.resolvePrefsTabFromMenuAction('edit:prefs:units'), 'units');
  assert.equal(menuHelpers.resolvePrefsTabFromMenuAction('unknown:action'), null);
  const sampleDoc = createNewDocument({ name: 'Menu Helper Doc', width: 800, height: 600, starterContent: false });
  const abId = sampleDoc.activeArtboardId;
  const insideObj = createVectorObject('rect', sampleDoc.activeLayerId, { x: 100, y: 100, width: 100, height: 100 });
  const outsideObj = createVectorObject('rect', sampleDoc.activeLayerId, { x: 2500, y: 2500, width: 100, height: 100 });
  sampleDoc.objects[insideObj.id] = insideObj;
  sampleDoc.objects[outsideObj.id] = outsideObj;
  sampleDoc.layers[0].objectIds.push(insideObj.id, outsideObj.id);
  const scopedIds = menuHelpers.getArtboardScopedObjectIds(sampleDoc, abId);
  assert.deepEqual(scopedIds, [insideObj.id]);
  assert.ok(appSrc.includes("from './app/menuActionHelpers'"), 'App.tsx must use extracted menuActionHelpers');

  // 6. E2E checks expansion & SW v5 precache asset integrity
  const e2eSrc = fs.readFileSync(path.resolve('tests/e2e-check.mjs'), 'utf8');
  assert.ok(
    e2eSrc.includes('pageerror') &&
      e2eSrc.includes('Open File Dialog') &&
      e2eSrc.includes('Bangla QA test phrase') &&
      e2eSrc.includes('Download QA SVG'),
    'tests/e2e-check.mjs must cover runtime errors, file browser, and Bangla QA controls'
  );
  const swSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(/CACHE_NAME = 'vector-master-offline-v(?:[5-9]|[1-9]\d+)'/.test(swSrc), 'public/sw.js must be at CACHE_NAME v5 or newer');
  const precacheBlock = swSrc.match(/PRECACHE_ASSETS\s*=\s*\[([\s\S]*?)\]/);
  assert.ok(precacheBlock, 'PRECACHE_ASSETS array must exist in public/sw.js');
  const assetEntries = [...precacheBlock[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(assetEntries.length >= 10, 'PRECACHE_ASSETS should list core offline assets');
  for (const rel of assetEntries) {
    if (rel === './' || rel === './index.html') continue;
    const diskPath = path.resolve('public', rel.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(diskPath), `Precached asset missing on disk: ${diskPath}`);
  }
});

test('107. Bundle isolation & budget gate, shared useFileBrowserState, canvas overlay extractions, Bangla QA presets/warnings & breadcrumb drops', async () => {
  // 1. Chunk isolation & lazy imports in App.tsx / ArtboardHeaderBars.tsx
  const viteSrc = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
  assert.ok(
    viteSrc.includes("return 'chunk-file-importers'") &&
      viteSrc.includes("return 'chunk-trace-qr'") &&
      viteSrc.includes("return 'chunk-ai-panel'"),
    'vite.config.ts must isolate file importers, trace/QR engines, and AI panel chunks'
  );
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  for (const modPath of [
    './export/exportEngine',
    './engine/imageTraceEngine',
    './engine/qrEngine',
    './engine/vmPackage',
    './engine/vmpackZipBridge',
    './panels/AiAssistantPanel',
  ]) {
    const escaped = modPath.replace(/[./]/g, '\\$&');
    assert.ok(
      !new RegExp(`^import\\s+.*from\\s+['"]${escaped}['"]`, 'm').test(appSrc),
      `App.tsx must not statically import ${modPath}`
    );
  }
  const headerBarsSrc = fs.readFileSync(path.resolve('src/canvas/ArtboardHeaderBars.tsx'), 'utf8');
  assert.ok(
    !/^import\s+.*from\s+['"]\.\.\/export\/exportEngine['"]/m.test(headerBarsSrc) &&
      headerBarsSrc.includes("import('../export/exportEngine')"),
    'ArtboardHeaderBars must dynamically import exportEngine on click'
  );

  // 2. Automated bundle-size budget script & npm script
  assert.ok(fs.existsSync(path.resolve('scripts/check-bundle-budget.mjs')), 'scripts/check-bundle-budget.mjs must exist');
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  assert.equal(pkg.scripts?.budget, 'node scripts/check-bundle-budget.mjs');

  // 3. Shared useFileBrowserState helpers (multi-select & up-folder shortcut)
  const fbHook = await import('../src/hooks/useFileBrowserState');
  assert.equal(fbHook.isUpFolderShortcut({ key: 'Backspace', altKey: false }), true);
  assert.equal(fbHook.isUpFolderShortcut({ key: 'ArrowUp', altKey: true }), true);
  assert.equal(fbHook.isUpFolderShortcut({ key: 'ArrowUp', altKey: false }), false);

  const ordered = ['a', 'b', 'c', 'd'];
  const single = fbHook.computeBrowserMultiSelection(ordered, [], null, 'b', {});
  assert.deepEqual(single.nextIds, ['b']);
  const toggled = fbHook.computeBrowserMultiSelection(ordered, single.nextIds, single.nextAnchorId, 'd', { ctrlKey: true });
  assert.deepEqual(toggled.nextIds, ['b', 'd']);
  const untoggled = fbHook.computeBrowserMultiSelection(ordered, toggled.nextIds, toggled.nextAnchorId, 'b', { metaKey: true });
  assert.deepEqual(untoggled.nextIds, ['d']);
  const ranged = fbHook.computeBrowserMultiSelection(ordered, ['a'], 'a', 'c', { shiftKey: true });
  assert.deepEqual(ranged.nextIds, ['a', 'b', 'c']);

  // 4. Canvas overlay extractions
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(
    canvasSrc.includes("from './IsolationBreadcrumbBar'") &&
      canvasSrc.includes("from './VertexEditingHud'") &&
      canvasSrc.includes("from './GuideEditorPopover'") &&
      canvasSrc.includes('<IsolationBreadcrumbBar') &&
      canvasSrc.includes('<VertexEditingHud') &&
      canvasSrc.includes('<GuideEditorPopover'),
    'VectorCanvas must render extracted IsolationBreadcrumbBar, VertexEditingHud, and GuideEditorPopover'
  );
  assert.ok(
    canvasSrc.split('\n').length < 8950,
    `VectorCanvas.tsx line count should reflect extracted overlays (got ${canvasSrc.split('\n').length})`
  );

  // 5. Bangla QA presets, knockout contrast toggle & font fallback warning
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  const banglaQaSrc = fs.readFileSync(path.resolve('src/components/BanglaOutlineQaSection.tsx'), 'utf8');
  assert.ok(
    banglaQaSrc.includes('BANGLA_QA_PRESETS') &&
      exportDlgSrc.includes('outlineInvertPreview') &&
      exportDlgSrc.includes('banglaFallbackWarnings') &&
      banglaQaSrc.includes('White on Dark') &&
      banglaQaSrc.includes('Conjuncts'),
    'UnifiedExportDialog/BanglaOutlineQaSection must include Bangla QA presets, contrast toggle, and fallback warning banner'
  );

  // 6. Breadcrumb drop-to-move-up & multi-select wiring across file browser components
  const toolbarSrc = fs.readFileSync(path.resolve('src/components/FileBrowserToolbar.tsx'), 'utf8');
  const listViewSrc = fs.readFileSync(path.resolve('src/components/FileBrowserListView.tsx'), 'utf8');
  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  assert.ok(
    toolbarSrc.includes('onDropItem') &&
      listViewSrc.includes('selectedIds') &&
      openSrc.includes('useFileBrowserState') &&
      saveSrc.includes('useFileBrowserState') &&
      openSrc.includes('onDropItem') &&
      saveSrc.includes('onDropItem') &&
      openSrc.includes('isUpFolderShortcut') &&
      saveSrc.includes('isUpFolderShortcut'),
    'File browser dialogs must wire shared hook, multi-select, Alt+Up/Backspace, and breadcrumb drop moves'
  );

  const swSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(/CACHE_NAME = 'vector-master-offline-v(?:[6-9]|[1-9]\d+)'/.test(swSrc), 'public/sw.js must bump CACHE_NAME to v6+');
});

test('108. CI bundle budget, TouchType/Measure HUD extractions, core modularization, file browser multi-select batch delete, recent folder status & Bangla QA quick fixes', async () => {
  // 1. Unified CI workflow enforces bundle size budgets
  const ciSrc = fs.readFileSync(path.resolve('.github/workflows/build-apk-and-exe.yml'), 'utf8');
  assert.ok(ciSrc.includes('npm run budget'), 'Unified workflow must run npm run budget');

  // 2. Extracted TouchTypeHud & MeasureActionCard rendered by VectorCanvas
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(
    canvasSrc.includes("from './TouchTypeHud'") &&
      canvasSrc.includes("from './MeasureActionCard'") &&
      canvasSrc.includes('<TouchTypeHud') &&
      canvasSrc.includes('<MeasureActionCard'),
    'VectorCanvas must render extracted TouchTypeHud and MeasureActionCard'
  );
  assert.ok(
    canvasSrc.split('\n').length < 8800,
    `VectorCanvas.tsx line count should reflect extracted HUD cards (got ${canvasSrc.split('\n').length})`
  );

  // 3. Modularized editor clipboard helpers & panel meta components
  const editorSrc = fs.readFileSync(path.resolve('src/app/useVectorEditor.ts'), 'utf8');
  const advSrc = fs.readFileSync(path.resolve('src/panels/AdvancedPanels.tsx'), 'utf8');
  assert.ok(
    editorSrc.includes("from './editorClipboardHelpers'") &&
      advSrc.includes("from './DocumentMetaPanels'"),
    'useVectorEditor and AdvancedPanels must delegate to extracted helper/panel modules'
  );
  const clipMod = await import('../src/app/editorClipboardHelpers');
  assert.equal(typeof clipMod.cloneSubtreeForPaste, 'function');
  assert.equal(typeof clipMod.collectObjectTreeFromDoc, 'function');

  // 4. File browser multi-select workflows: Ctrl+A, selected count badge, batch Delete
  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  const fbModalsSrc = fs.readFileSync(path.resolve('src/components/FileBrowserModals.tsx'), 'utf8');
  for (const [label, src] of [
    ['OpenFileDialog', openSrc],
    ['SaveFileDialog', saveSrc],
  ] as const) {
    assert.ok(
      (src.includes("toLowerCase() === 'a'") || src.includes('isSelectAllShortcut(e)')) &&
        src.includes('<FileBrowserSelectionActions') &&
        fbModalsSrc.includes('selectedCount} selected') &&
        fbModalsSrc.includes('Delete Selected') &&
        src.includes('pendingDeleteEntry.items'),
      `${label} must support Ctrl+A select-all, selected count badge, and batch Delete confirmation`
    );
  }

  // 5. Remembered local folder permission state & Clear Recent Folders
  const recentStore = await import('../src/storage/recentFoldersStore');
  assert.equal(typeof recentStore.clearAllRecentLocalFolders, 'function');
  assert.equal(typeof recentStore.queryFolderPermissionState, 'function');
  assert.equal(await recentStore.queryFolderPermissionState({} as FileSystemDirectoryHandle, 'read'), 'unknown');
  const recentSectionSrc2 = fs.readFileSync(path.resolve('src/components/RecentFoldersSection.tsx'), 'utf8');
  for (const [label, src] of [
    ['OpenFileDialog', openSrc],
    ['SaveFileDialog', saveSrc],
  ] as const) {
    assert.ok(
      src.includes('clearAllRecentLocalFolders') &&
        src.includes('queryFolderPermissionState') &&
        src.includes('recentFolderPerms') &&
        (src.includes('Reconnect needed') || (src.includes('RecentFoldersSection') && recentSectionSrc2.includes('Reconnect needed'))),
      `${label} must show remembered folder permission status and Clear action`
    );
  }

  // 6. Bangla Print QA one-click fixes: Fix All, Copy QA SVG, Checkerboard & SW v7
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  const banglaQaSrc = fs.readFileSync(path.resolve('src/components/BanglaOutlineQaSection.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    banglaQaSrc.includes('Fix All to Noto Sans Bengali') &&
      banglaQaSrc.includes('Copy QA SVG') &&
      banglaQaSrc.includes('Checkerboard') &&
      exportDlgSrc.includes('outlineCheckerPreview') &&
      appSrc.includes('onFixBanglaFontsToNoto'),
    'UnifiedExportDialog/BanglaOutlineQaSection and App must wire Bangla QA Fix All, Copy QA SVG, and Checkerboard preview'
  );
  const swSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(/CACHE_NAME = 'vector-master-offline-v(?:[7-9]|[1-9]\d+)'/.test(swSrc), 'public/sw.js must bump CACHE_NAME to v7+');
});

test('109. Expanded E2E, full chunk budgets, LiveTelemetry/PenFinish HUDs, Artboards/Align/Defaults splits, file browser Undo/Select All & Bangla per-object QA', async () => {
  // 1. Expanded E2E coverage
  const e2eSrc = fs.readFileSync(path.resolve('tests/e2e-check.mjs'), 'utf8');
  assert.ok(
    e2eSrc.includes('Select All') &&
      e2eSrc.includes('Copy QA SVG') &&
      e2eSrc.includes('Checkerboard'),
    'tests/e2e-check.mjs must verify file browser multi-select and Bangla QA controls'
  );

  // 2. Full bundle budget tracking
  const budgetSrc = fs.readFileSync(path.resolve('scripts/check-bundle-budget.mjs'), 'utf8');
  for (const key of ['exportWorker', 'chunk-export-pdf', 'chunk-ai-panel', 'vendor-pdfjs', 'vendor-react']) {
    assert.ok(budgetSrc.includes(key), `check-bundle-budget.mjs must track ${key}`);
  }

  // 3. Final floating canvas HUD extractions
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(
    canvasSrc.includes("from './LiveTelemetryHud'") &&
      canvasSrc.includes("from './PenFinishHud'") &&
      canvasSrc.includes('<LiveTelemetryHud') &&
      canvasSrc.includes('<PenFinishHud'),
    'VectorCanvas must render extracted LiveTelemetryHud and PenFinishHud'
  );
  assert.ok(
    canvasSrc.split('\n').length < 8600,
    `VectorCanvas.tsx line count should reflect extracted HUDs (got ${canvasSrc.split('\n').length})`
  );

  // 4. Panel & editor monolith splits with preserved re-exports
  const advSrc = fs.readFileSync(path.resolve('src/panels/AdvancedPanels.tsx'), 'utf8');
  const coreSrc = fs.readFileSync(path.resolve('src/panels/CoreDesignPanels.tsx'), 'utf8');
  const editorSrc = fs.readFileSync(path.resolve('src/app/useVectorEditor.ts'), 'utf8');
  assert.ok(
    advSrc.includes("from './ArtboardsPanel'") &&
      coreSrc.includes("from './AlignPanel'") &&
      editorSrc.includes("from './editorDefaults'"),
    'AdvancedPanels, CoreDesignPanels, and useVectorEditor must delegate to extracted modules'
  );
  const defs = await import('../src/app/editorDefaults');
  assert.ok(defs.DEFAULT_TOOL_OPTIONS && typeof defs.DEFAULT_TOOL_OPTIONS.strokeWidth === 'number');

  // 5. File browser Undo toast + touch-friendly Select All / Clear controls
  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  for (const [label, src] of [
    ['OpenFileDialog', openSrc],
    ['SaveFileDialog', saveSrc],
  ] as const) {
    assert.ok(
      src.includes('lastVfsUndo') &&
        src.includes('Select All') &&
        src.includes('>Clear<') || src.includes('Undo'),
      `${label} must provide workspace Undo toast and Select All / Clear buttons`
    );
  }
  const fbModalsSrc9 = fs.readFileSync(path.resolve('src/components/FileBrowserModals.tsx'), 'utf8');
  assert.ok(fbModalsSrc9.includes('Select All') && fbModalsSrc9.includes('Clear') && openSrc.includes('Undo'));
  assert.ok(fbModalsSrc9.includes('Select All') && fbModalsSrc9.includes('Clear') && saveSrc.includes('Undo'));

  // 6. Bangla Print QA per-object audit & Select Flagged jump action + SW v8
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  const banglaQaSrc = fs.readFileSync(path.resolve('src/components/BanglaOutlineQaSection.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    exportDlgSrc.includes('banglaQaAudit') &&
      banglaQaSrc.includes('BN ready') &&
      banglaQaSrc.includes('Select Flagged') &&
      exportDlgSrc.includes('onSelectFlaggedObjects') &&
      appSrc.includes('onSelectFlaggedObjects'),
    'UnifiedExportDialog/BanglaOutlineQaSection and App must provide per-object Bangla QA coverage and Select Flagged jump'
  );
  const swSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(/CACHE_NAME = 'vector-master-offline-v(?:[8-9]|[1-9]\d+)'/.test(swSrc), 'public/sw.js must bump CACHE_NAME to v8+');
});

test('110. Prepress overlays extraction, Transform/Stroke panel splits, dialog Ctrl+Z/Rename, lazy UniversalToolDialog, Print Preflight strip & SW v9', async () => {
  // 1. Canvas prepress overlays extracted
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  const prepressSrc = fs.readFileSync(path.resolve('src/canvas/CanvasPrepressOverlays.tsx'), 'utf8');
  assert.ok(
    canvasSrc.includes("from './CanvasPrepressOverlays'") &&
      canvasSrc.includes('<CanvasPrepressOverlays') &&
      prepressSrc.includes('flattenerPreview') &&
      prepressSrc.includes('showPrintTiling') &&
      prepressSrc.includes('showSlices'),
    'VectorCanvas must delegate Flattener Preview, Print Tiling, and Export Slices to CanvasPrepressOverlays'
  );

  // 2. TransformPanel & StrokePanel splits with preserved re-exports
  const advSrc = fs.readFileSync(path.resolve('src/panels/AdvancedPanels.tsx'), 'utf8');
  const coreSrc = fs.readFileSync(path.resolve('src/panels/CoreDesignPanels.tsx'), 'utf8');
  assert.ok(
    advSrc.includes("export { TransformPanel } from './TransformPanel'") &&
      coreSrc.includes("export { StrokePanel } from './StrokePanel'"),
    'AdvancedPanels and CoreDesignPanels must re-export extracted TransformPanel and StrokePanel'
  );
  const transformMod = await import('../src/panels/TransformPanel');
  const strokeMod = await import('../src/panels/StrokePanel');
  assert.equal(typeof transformMod.TransformPanel, 'function');
  assert.equal(typeof strokeMod.StrokePanel, 'function');

  // 3. Ctrl+Z undo & single-item Rename button in OpenFileDialog and SaveFileDialog
  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  const fbModalsSrc10 = fs.readFileSync(path.resolve('src/components/FileBrowserModals.tsx'), 'utf8');
  for (const [label, src] of [
    ['OpenFileDialog', openSrc],
    ['SaveFileDialog', saveSrc],
  ] as const) {
    assert.ok(
      (src.includes("e.key.toLowerCase() === 'z' && !e.shiftKey && lastVfsUndo") ||
        src.includes('isUndoShortcut(e) && lastVfsUndo')) &&
        src.includes('<FileBrowserSelectionActions') &&
        fbModalsSrc10.includes('<span>Rename</span>') &&
        fbModalsSrc10.includes('Rename selected item (F2)'),
      `${label} must support Ctrl+Z workspace undo and a single-item footer Rename button`
    );
  }

  // 4. Lazy-loaded UniversalToolDialog in App.tsx
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes("import type { ExactShapeCreateParams } from './components/UniversalToolDialog'") &&
      appSrc.includes("const UniversalToolDialog = lazy(() =>") &&
      appSrc.includes('{universalDialog && ('),
    'App.tsx must lazy-load UniversalToolDialog with type-only ExactShapeCreateParams import'
  );

  // 5. Unified Print Preflight Summary strip in UnifiedExportDialog
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  const preflightDrawerSrc10 = fs.readFileSync(path.resolve('src/components/ExportPreflightDrawer.tsx'), 'utf8');
  assert.ok(
    exportDlgSrc.includes('<PrintPreflightSummaryBar') &&
      preflightDrawerSrc10.includes('aria-label="Print Preflight Summary"') &&
      preflightDrawerSrc10.includes('CMYK OK') &&
      preflightDrawerSrc10.includes('out-of-gamut') &&
      preflightDrawerSrc10.includes('No BN text') &&
      preflightDrawerSrc10.includes('BN ready'),
    'UnifiedExportDialog must display a unified Print Preflight Summary strip'
  );

  // 6. Expanded E2E checks & SW v9+
  const e2eSrc = fs.readFileSync(path.resolve('tests/e2e-check.mjs'), 'utf8');
  assert.ok(
    e2eSrc.includes('SaveFileDialog Recent Folders section missing permission status indicator') &&
      e2eSrc.includes('[aria-label="Print Preflight Summary"]') &&
      e2eSrc.includes('Select Flagged'),
    'tests/e2e-check.mjs must verify SaveFileDialog controls/recent dots and Print Preflight / Select Flagged'
  );
  const swSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(/CACHE_NAME = 'vector-master-offline-v(?:9|[1-9]\d+)'/.test(swSrc), 'public/sw.js must bump CACHE_NAME to v9+');
});

test('111. LiveMeasure/FreeDistort overlays, Pathfinder/Actions/Links splits, shared browser shortcuts, lazy vectorGridEngine, CMYK gamut drawer & SW v10', async () => {
  // 1. Extracted canvas overlays
  const canvasSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(
    canvasSrc.includes("from './LiveMeasureOverlay'") &&
      canvasSrc.includes("from './FreeDistortQuadOverlay'") &&
      canvasSrc.includes('<LiveMeasureOverlay') &&
      canvasSrc.includes('<FreeDistortQuadOverlay'),
    'VectorCanvas must render extracted LiveMeasureOverlay and FreeDistortQuadOverlay'
  );

  // 2. Panel splits with preserved re-exports
  const advSrc = fs.readFileSync(path.resolve('src/panels/AdvancedPanels.tsx'), 'utf8');
  const coreSrc = fs.readFileSync(path.resolve('src/panels/CoreDesignPanels.tsx'), 'utf8');
  assert.ok(
    advSrc.includes("export { ActionsPanel } from './ActionsPanel'") &&
      advSrc.includes("export { LinksPanel } from './LinksPanel'") &&
      coreSrc.includes("export { PathfinderPanel } from './PathfinderPanel'"),
    'AdvancedPanels and CoreDesignPanels must re-export ActionsPanel, LinksPanel, and PathfinderPanel'
  );
  const pathfinderMod = await import('../src/panels/PathfinderPanel');
  const actionsMod = await import('../src/panels/ActionsPanel');
  const linksMod = await import('../src/panels/LinksPanel');
  assert.equal(typeof pathfinderMod.PathfinderPanel, 'function');
  assert.equal(typeof actionsMod.ActionsPanel, 'function');
  assert.equal(typeof linksMod.LinksPanel, 'function');

  // 3. Shared file browser shortcut & row-eligibility helpers
  const fb = await import('../src/hooks/useFileBrowserState');
  assert.equal(fb.isSelectAllShortcut({ key: 'a', ctrlKey: true, metaKey: false }), true);
  assert.equal(fb.isSelectAllShortcut({ key: 'a', ctrlKey: false, metaKey: false }), false);
  assert.equal(fb.isUndoShortcut({ key: 'z', ctrlKey: true, metaKey: false, shiftKey: false }), true);
  assert.equal(fb.isUndoShortcut({ key: 'z', ctrlKey: true, metaKey: false, shiftKey: true }), false);
  assert.equal(fb.isRenamableBrowserKind('folder'), true);
  assert.equal(fb.isRenamableBrowserKind('project'), false);
  assert.equal(fb.isDeletableBrowserKind('local-dir'), true);
  assert.equal(fb.isDeletableBrowserKind('project'), false);
  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  assert.ok(openSrc.includes('isUndoShortcut') && openSrc.includes('isRenamableBrowserKind'));
  assert.ok(saveSrc.includes('isUndoShortcut') && saveSrc.includes('isRenamableBrowserKind'));

  // 4. Lazy vectorGridEngine import in App.tsx
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    !appSrc.includes("import { generateVectorGridObjects } from './engine/vectorGridEngine'") &&
      appSrc.includes("import('./engine/vectorGridEngine')") &&
      appSrc.includes('onClampOutOfGamut'),
    'App.tsx must lazy-load vectorGridEngine and wire onClampOutOfGamut to UnifiedExportDialog'
  );

  // 5. CMYK Gamut Issues drawer with Clamp to Safe CMYK & Select Gamut Flagged
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  const preflightDrawerSrc = fs.readFileSync(path.resolve('src/components/ExportPreflightDrawer.tsx'), 'utf8');
  assert.ok(
    exportDlgSrc.includes('<CmykGamutIssuesDrawer') &&
      preflightDrawerSrc.includes('aria-label="CMYK Gamut Issues"') &&
      preflightDrawerSrc.includes('Select Gamut Flagged') &&
      preflightDrawerSrc.includes('Clamp to Safe CMYK'),
    'UnifiedExportDialog must include interactive CMYK Gamut Issues quick-fix drawer'
  );

  // 6. Expanded E2E checks & SW v10
  const e2eSrc = fs.readFileSync(path.resolve('tests/e2e-check.mjs'), 'utf8');
  assert.ok(
    e2eSrc.includes('Print Preflight strip did not update for SVG format') &&
      e2eSrc.includes('Clamp to Safe CMYK'),
    'tests/e2e-check.mjs must verify Print Preflight format switching and gamut drawer'
  );
  const swSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(/CACHE_NAME = 'vector-master-offline-v1\d+'/.test(swSrc), 'public/sw.js must be at CACHE_NAME v10+');
});

test('112. Batch 5 live widget overlays, extracted panels, lazy App engines, exportPreflightSummary, RecentFoldersSection, and SW v11', async () => {
  // 1. Extracted live widget overlays
  const shapeWidgets = await import('../src/canvas/LiveShapeWidgetsOverlay');
  const cornerWidgets = await import('../src/canvas/LiveCornerWidgetsOverlay');
  assert.equal(typeof shapeWidgets.LiveShapeWidgetsOverlay, 'function');
  assert.equal(typeof shapeWidgets.isLiveShapeWidgetTool, 'function');
  assert.equal(shapeWidgets.isLiveShapeWidgetTool('star'), true);
  assert.equal(shapeWidgets.isLiveShapeWidgetTool('pen'), false);
  assert.equal(typeof cornerWidgets.LiveCornerWidgetsOverlay, 'function');

  // 2. Extracted panels
  const histMod = await import('../src/panels/HistoryPanel');
  const assetMod = await import('../src/panels/AssetLibraryPanel');
  const gradMod = await import('../src/panels/GradientPanel');
  assert.equal(typeof histMod.HistoryPanel, 'function');
  assert.equal(typeof assetMod.AssetLibraryPanel, 'function');
  assert.equal(typeof gradMod.GradientPanel, 'function');

  // 3. Lazy engines in App.tsx
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes("import('./engine/fontOutlineEngine')") &&
      appSrc.includes("import('./engine/dynamicWidgetsEngine')") &&
      appSrc.includes("import('./engine/liveDistortEngine')") &&
      appSrc.includes("import('./engine/universalStudioEngine')"),
    'App.tsx must dynamically import fontOutlineEngine, dynamicWidgetsEngine, liveDistortEngine, and universalStudioEngine'
  );

  // 4. Export preflight summary pure engine
  const pf = await import('../src/engine/exportPreflightSummary');
  assert.equal(pf.computeEffectiveImageDpi(300, 300, 384, 384), 75);
  const sampleDoc = createNewDocument({ name: 'Preflight Test', width: 400, height: 400, starterContent: false });
  const ab = sampleDoc.artboards[0];
  const layerId = sampleDoc.activeLayerId;
  sampleDoc.objects.bleed_obj = createVectorObject('rect', layerId, {
    name: 'Overflow Box',
    x: ab.x - 2,
    y: ab.y + 10,
    width: 100,
    height: 100,
  });
  sampleDoc.objects.lowres_img = createVectorObject('image', layerId, {
    name: 'Low Res Photo',
    x: ab.x + 8,
    y: ab.y + 8,
    width: 384,
    height: 384,
    linkInfo: {
      filename: 'photo.png',
      status: 'embedded',
      updatedAt: new Date().toISOString(),
      dimensions: { width: 300, height: 300 },
    },
  });
  sampleDoc.objects.trans_obj = createVectorObject('rect', layerId, {
    name: 'Ghost Rect',
    x: ab.x + 40,
    y: ab.y + 40,
    width: 60,
    height: 60,
    opacity: 0.5,
    overprintFill: true,
  });
  sampleDoc.objects.font_obj = createVectorObject('text', layerId, {
    name: 'Custom Font Text',
    x: ab.x + 50,
    y: ab.y + 50,
    width: 120,
    height: 30,
    text: 'Hello',
    fontFamily: 'Uninstalled Exotic Sans',
  });
  const report = pf.analyzeExportPreflight(sampleDoc, {
    artboard: ab,
    targetDpi: 300,
    includeBleed: false,
  });
  assert.equal(report.bleedCount, 1);
  assert.equal(report.lowResImageCount, 1);
  assert.equal(report.transparencyCount, 1);
  assert.equal(report.overprintCount, 1);
  assert.equal(report.missingFontCount, 1);
  assert.equal(report.totalWarnings, 3);

  // 5. Shared RecentFoldersSection across Open & Save dialogs
  const recentMod = await import('../src/components/RecentFoldersSection');
  assert.equal(typeof recentMod.RecentFoldersSection, 'function');
  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  assert.ok(openSrc.includes('<RecentFoldersSection') && saveSrc.includes('<RecentFoldersSection'));

  // 6. Export dialog checklist drawer, E2E check, and SW v11
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  const preflightDrawerSrc5 = fs.readFileSync(path.resolve('src/components/ExportPreflightDrawer.tsx'), 'utf8');
  assert.ok(exportDlgSrc.includes('<ExportPreflightIssuesDrawer') && preflightDrawerSrc5.includes('aria-label="Export Preflight Issues"'));
  const e2eSrc = fs.readFileSync(path.resolve('tests/e2e-check.mjs'), 'utf8');
  assert.ok(e2eSrc.includes('Export Preflight Issues'));
  const swLatest = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(/CACHE_NAME = 'vector-master-offline-v(?:1[1-9]|[2-9]\d+)'/.test(swLatest), 'public/sw.js must be at CACHE_NAME v11+');
});

test('113. Batch 6 gizmo overlays, split panels, preflight quick fixes & JSON report, export presets, persisted file browser prefs, and SW v12', async () => {
  // 1. Extracted on-canvas gizmo overlays
  const meshGizmoMod = await import('../src/canvas/GradientMeshGizmosOverlay');
  const objGizmoMod = await import('../src/canvas/CanvasObjectGizmosOverlay');
  assert.equal(typeof meshGizmoMod.GradientMeshGizmosOverlay, 'function');
  assert.equal(typeof objGizmoMod.CanvasObjectGizmosOverlay, 'function');
  const vcSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(vcSrc.includes('<GradientMeshGizmosOverlay') && vcSrc.includes('<CanvasObjectGizmosOverlay'));

  // 2. Split Export, Layers, and Swatches panels with intact re-exports
  const exportPanelMod = await import('../src/panels/ExportPanel');
  const layersPanelMod = await import('../src/panels/LayersPanel');
  const swatchesPanelMod = await import('../src/panels/SwatchesPanel');
  assert.equal(typeof exportPanelMod.ExportPanel, 'function');
  assert.equal(typeof layersPanelMod.LayersPanel, 'function');
  assert.equal(typeof swatchesPanelMod.SwatchesPanel, 'function');
  const advSrc = fs.readFileSync(path.resolve('src/panels/AdvancedPanels.tsx'), 'utf8');
  const coreSrc = fs.readFileSync(path.resolve('src/panels/CoreDesignPanels.tsx'), 'utf8');
  assert.ok(advSrc.includes("export { ExportPanel } from './ExportPanel'"));
  assert.ok(coreSrc.includes("export { LayersPanel } from './LayersPanel'"));
  assert.ok(coreSrc.includes("export { SwatchesPanel } from './SwatchesPanel'"));

  // 3. Preflight JSON handoff report helper
  const pf = await import('../src/engine/exportPreflightSummary');
  const jsonStr = pf.formatPreflightReportJson(
    'Poster QA',
    {
      bleedCount: 1,
      lowResImageCount: 0,
      transparencyCount: 1,
      overprintCount: 0,
      missingFontCount: 1,
      totalWarnings: 2,
      issues: [
        {
          id: 'bleed_1',
          objectId: 'obj_1',
          objectName: 'Hero BG',
          kind: 'bleed',
          severity: 'warn',
          detail: 'Crosses trim edge without bleed enabled',
        },
      ],
    },
    {
      artboardName: 'A4 Print',
      artboardWidth: 794,
      artboardHeight: 1123,
      format: 'pdf',
      targetDpi: 300,
      includeBleed: false,
      gamutOutOfGamutCount: 3,
      generatedAtIso: '2026-12-30T00:00:00.000Z',
    }
  );
  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.schema, 'vector-master-preflight-v1');
  assert.equal(parsed.document, 'Poster QA');
  assert.equal(parsed.summary.totalWarnings, 2);
  assert.equal(parsed.summary.cmykOutOfGamutCount, 3);
  assert.equal(parsed.issues.length, 1);

  // 4. Reusable export presets store (SSR-safe + in-memory localStorage round-trip)
  const presetsMod = await import('../src/storage/exportPresetsStore');
  assert.ok(presetsMod.BUILTIN_EXPORT_PRESETS.length >= 3);
  const origStorage = (globalThis as any).localStorage;
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
  try {
    const saved = presetsMod.saveCustomExportPreset({
      name: 'Social WebP',
      format: 'webp',
      scaleKey: '2x',
      pdfDpi: 150,
      includeBleed: false,
      clipToArtboard: true,
      cropMarks: false,
      transparentBg: true,
      outlineBengaliWithHarfBuzz: true,
    });
    assert.equal(saved.length, 1);
    assert.equal(saved[0].name, 'Social WebP');
    assert.equal(presetsMod.loadCustomExportPresets().length, 1);
    const afterDelete = presetsMod.deleteCustomExportPreset(saved[0].id);
    assert.equal(afterDelete.length, 0);

    // 5. Persisted file browser preferences across Open & Save dialogs
    const fbMod = await import('../src/hooks/useFileBrowserState');
    fbMod.saveFileBrowserPreferences({
      viewMode: 'grid',
      sortField: 'modified',
      sortDir: 'desc',
      showPreview: false,
    });
    assert.deepEqual(fbMod.loadFileBrowserPreferences(), {
      viewMode: 'grid',
      sortField: 'modified',
      sortDir: 'desc',
      showPreview: false,
    });
  } finally {
    if (origStorage === undefined) {
      delete (globalThis as any).localStorage;
    } else {
      (globalThis as any).localStorage = origStorage;
    }
  }

  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  assert.ok(openSrc.includes('loadFileBrowserPreferences') && openSrc.includes('saveFileBrowserPreferences'));
  assert.ok(saveSrc.includes('loadFileBrowserPreferences') && saveSrc.includes('saveFileBrowserPreferences'));

  // 6. Export dialog quick fixes, presets UI, App wiring, E2E checks, and SW v12
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  const presetsBarSrc = fs.readFileSync(path.resolve('src/components/ExportPresetsBar.tsx'), 'utf8');
  assert.ok(presetsBarSrc.includes('aria-label="Export Presets"'));
  assert.ok(presetsBarSrc.includes('aria-label="Export preset name"'));
  assert.ok(presetsBarSrc.includes('Save Preset'));
  const preflightDrawerSrc6 = fs.readFileSync(path.resolve('src/components/ExportPreflightDrawer.tsx'), 'utf8');
  assert.ok(preflightDrawerSrc6.includes('Enable Bleed'));
  assert.ok(preflightDrawerSrc6.includes('Replace Missing Fonts'));
  assert.ok(preflightDrawerSrc6.includes('Copy Preflight JSON'));
  assert.ok(preflightDrawerSrc6.includes('Download Preflight JSON'));

  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('onFixMissingFonts='));

  const e2eSrc = fs.readFileSync(path.resolve('tests/e2e-check.mjs'), 'utf8');
  assert.ok(e2eSrc.includes('Export preset name') && e2eSrc.includes('Copy Preflight JSON'));

  const swLatest = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(/CACHE_NAME = 'vector-master-offline-v(?:1[2-9]|[2-9]\d+)'/.test(swLatest), 'public/sw.js must be at CACHE_NAME v12+');
});

test('114. Batch 7 mega-panel splits, modular export dialog & preset JSON share, live browser sync, canvas hooks, preflight score & filter, and SW v13', async () => {
  // 1. Split AppearancePanel, CharacterParagraphPanel, and ColorPanel with intact re-exports
  const appearanceMod = await import('../src/panels/AppearancePanel');
  const charParaMod = await import('../src/panels/CharacterParagraphPanel');
  const colorMod = await import('../src/panels/ColorPanel');
  assert.equal(typeof appearanceMod.AppearancePanel, 'function');
  assert.equal(typeof charParaMod.CharacterParagraphPanel, 'function');
  assert.equal(typeof colorMod.ColorPanel, 'function');
  const advSrc = fs.readFileSync(path.resolve('src/panels/AdvancedPanels.tsx'), 'utf8');
  const coreSrc = fs.readFileSync(path.resolve('src/panels/CoreDesignPanels.tsx'), 'utf8');
  assert.ok(advSrc.includes("export { AppearancePanel } from './AppearancePanel'"));
  assert.ok(advSrc.includes("export { CharacterParagraphPanel } from './CharacterParagraphPanel'"));
  assert.ok(coreSrc.includes("export { ColorPanel } from './ColorPanel'"));

  // 2. Modularized ExportPresetsBar & BanglaOutlineQaSection
  const presetsBarMod = await import('../src/components/ExportPresetsBar');
  const banglaQaMod = await import('../src/components/BanglaOutlineQaSection');
  assert.equal(typeof presetsBarMod.ExportPresetsBar, 'function');
  assert.equal(typeof banglaQaMod.BanglaOutlineQaSection, 'function');
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  assert.ok(exportDlgSrc.includes('<ExportPresetsBar') && exportDlgSrc.includes('<BanglaOutlineQaSection'));

  // 3. Export presets JSON export/import validation
  const presetsStore = await import('../src/storage/exportPresetsStore');
  const origStorage = (globalThis as any).localStorage;
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
  try {
    const exported = presetsStore.exportCustomPresetsToJson([
      {
        id: 'p1',
        name: 'CMYK Proof',
        format: 'pdf',
        scaleKey: '2x',
        pdfDpi: 300,
        includeBleed: true,
        clipToArtboard: true,
        cropMarks: true,
        transparentBg: false,
        outlineBengaliWithHarfBuzz: true,
      },
    ]);
    const badSyntax = presetsStore.importCustomPresetsFromJson('{bad-json');
    assert.ok(Boolean(badSyntax.error));
    const badSchema = presetsStore.importCustomPresetsFromJson('{"presets":[{"name":"Broken"}]}');
    assert.ok(Boolean(badSchema.error));
    const okImport = presetsStore.importCustomPresetsFromJson(exported);
    assert.equal(okImport.error, undefined);
    assert.equal(okImport.importedCount, 1);
    assert.equal(okImport.presets[0].name, 'CMYK Proof');

    // 4. Live file browser preference sync helper & breadcrumb path formatter
    const fbMod = await import('../src/hooks/useFileBrowserState');
    assert.equal(typeof fbMod.subscribeFileBrowserPreferences, 'function');
    assert.equal(fbMod.formatBreadcrumbPath(['Projects', '2026']), 'Workspace / Projects / 2026');
    assert.equal(fbMod.formatBreadcrumbPath([]), 'Workspace');
  } finally {
    if (origStorage === undefined) {
      delete (globalThis as any).localStorage;
    } else {
      (globalThis as any).localStorage = origStorage;
    }
  }
  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  assert.ok(openSrc.includes('subscribeFileBrowserPreferences') && saveSrc.includes('subscribeFileBrowserPreferences'));

  // 5. Extracted canvas snap resolver & keyboard hook
  const snapMod = await import('../src/canvas/canvasSnapResolver');
  const keysMod = await import('../src/canvas/useCanvasLiveKeys');
  assert.equal(typeof snapMod.resolveObjectMoveSnap, 'function');
  assert.equal(typeof keysMod.useCanvasLiveKeys, 'function');
  const vcSrc = fs.readFileSync(path.resolve('src/canvas/VectorCanvas.tsx'), 'utf8');
  assert.ok(vcSrc.includes('useCanvasLiveKeys(') && vcSrc.includes('resolveObjectMoveSnap('));

  // 6. Preflight readiness score, Warnings Only filter, Fix All Safe Issues, E2E checks & SW v13
  const pf = await import('../src/engine/exportPreflightSummary');
  const cleanScore = pf.computePrintReadinessScore({
    bleedCount: 0,
    lowResImageCount: 0,
    missingFontCount: 0,
    transparencyCount: 0,
    overprintCount: 0,
  }, 0);
  assert.equal(cleanScore.score, 100);
  assert.equal(cleanScore.label, 'Ready');
  const warnScore = pf.computePrintReadinessScore({
    bleedCount: 1,
    lowResImageCount: 1,
    missingFontCount: 1,
    transparencyCount: 2,
    overprintCount: 1,
  }, 3);
  assert.ok(warnScore.score < 70 && warnScore.label === 'Action Needed');

  const preflightDrawerSrc7 = fs.readFileSync(path.resolve('src/components/ExportPreflightDrawer.tsx'), 'utf8');
  assert.ok(preflightDrawerSrc7.includes('aria-label="Warnings Only"'));
  assert.ok(preflightDrawerSrc7.includes('aria-label="Print Readiness Score"'));
  assert.ok(preflightDrawerSrc7.includes('Fix All Safe Issues'));

  const e2eSrc = fs.readFileSync(path.resolve('tests/e2e-check.mjs'), 'utf8');
  assert.ok(e2eSrc.includes('Import Presets JSON') && e2eSrc.includes('Print Readiness Score') && e2eSrc.includes('Warnings Only'));

  const swLatest = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(/CACHE_NAME = 'vector-master-offline-v(?:1[3-9]|[2-9]\d+)'/.test(swLatest), 'public/sw.js must be at CACHE_NAME v13+');
});

test('115. Batch 8 Illustrator domain splits, PropertiesPanel barrel, AppearanceControls, persisted last-used export settings, FileBrowserModals, and SW v14', async () => {
  // 1. Illustrator domain panel splits + barrel re-exports
  const printPanels = await import('../src/panels/IllustratorPrintPanels');
  const typePanels = await import('../src/panels/IllustratorTypePanels');
  const studioPanels = await import('../src/panels/IllustratorStudioPanels');
  const illBarrel = await import('../src/panels/IllustratorPanels');
  assert.equal(typeof printPanels.AttributesPanel, 'function');
  assert.equal(typeof printPanels.TransparencyPanel, 'function');
  assert.equal(typeof typePanels.CharacterStylesPanel, 'function');
  assert.equal(typeof typePanels.GlyphsPanel, 'function');
  assert.equal(typeof studioPanels.BrushesPanel, 'function');
  assert.equal(typeof studioPanels.VersionHistoryPanel, 'function');
  assert.equal(illBarrel.AttributesPanel, printPanels.AttributesPanel);
  assert.equal(illBarrel.CharacterStylesPanel, typePanels.CharacterStylesPanel);
  assert.equal(illBarrel.BrushesPanel, studioPanels.BrushesPanel);
  const illBarrelSrc = fs.readFileSync(path.resolve('src/panels/IllustratorPanels.tsx'), 'utf8');
  assert.ok(illBarrelSrc.includes("from './IllustratorPrintPanels'"));
  assert.ok(illBarrelSrc.includes("from './IllustratorTypePanels'"));
  assert.ok(illBarrelSrc.includes("from './IllustratorStudioPanels'"));

  // 2. PropertiesPanel extracted + CoreDesignPanels barrel re-export
  const propsPanelMod = await import('../src/panels/PropertiesPanel');
  const coreBarrelMod = await import('../src/panels/CoreDesignPanels');
  assert.equal(typeof propsPanelMod.PropertiesPanel, 'function');
  assert.equal(coreBarrelMod.PropertiesPanel, propsPanelMod.PropertiesPanel);
  const coreBarrelSrc = fs.readFileSync(path.resolve('src/panels/CoreDesignPanels.tsx'), 'utf8');
  assert.ok(coreBarrelSrc.includes("from './PropertiesPanel'"));

  // 3. AppearanceControls extracted + wired into AppearancePanel
  const appControlsMod = await import('../src/components/AppearanceControls');
  assert.equal(typeof appControlsMod.AngleWheel, 'function');
  assert.equal(typeof appControlsMod.EffectAngleDistanceControl, 'function');
  assert.equal(typeof appControlsMod.GraphDataInlineEditor, 'function');
  const appPanelSrc = fs.readFileSync(path.resolve('src/panels/AppearancePanel.tsx'), 'utf8');
  assert.ok(appPanelSrc.includes("from '../components/AppearanceControls'"));

  // 4. Persisted last-used export settings round-trip + validation
  const presetsStore = await import('../src/storage/exportPresetsStore');
  const origStorage = (globalThis as any).localStorage;
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
  try {
    const initial = presetsStore.loadLastExportSettings();
    assert.equal(initial.format, presetsStore.DEFAULT_EXPORT_SETTINGS.format);
    assert.equal(initial.pdfDpi, 300);

    presetsStore.saveLastExportSettings({
      format: 'webp',
      scaleKey: '3x',
      quality: 0.78,
      includeBleed: false,
      clipToArtboard: false,
      cropMarks: false,
      transparentBg: false,
      pdfDpi: 150,
      useRasterFallback: false,
      outlineBengaliWithHarfBuzz: false,
    });
    const loaded = presetsStore.loadLastExportSettings();
    assert.equal(loaded.format, 'webp');
    assert.equal(loaded.scaleKey, '3x');
    assert.equal(loaded.quality, 0.78);
    assert.equal(loaded.pdfDpi, 150);
    assert.equal(loaded.includeBleed, false);

    // Invalid persisted values fall back safely to defaults
    mem.set(
      'vector_master_last_export_settings_v1',
      JSON.stringify({ format: 'bmp', quality: 99, pdfDpi: 999 })
    );
    const sanitized = presetsStore.loadLastExportSettings();
    assert.equal(sanitized.format, presetsStore.DEFAULT_EXPORT_SETTINGS.format);
    assert.equal(sanitized.quality, presetsStore.DEFAULT_EXPORT_SETTINGS.quality);
    assert.equal(sanitized.pdfDpi, presetsStore.DEFAULT_EXPORT_SETTINGS.pdfDpi);

    const reset = presetsStore.resetLastExportSettings();
    assert.equal(reset.format, presetsStore.DEFAULT_EXPORT_SETTINGS.format);
    assert.equal(presetsStore.loadLastExportSettings().scaleKey, presetsStore.DEFAULT_EXPORT_SETTINGS.scaleKey);
  } finally {
    if (origStorage === undefined) {
      delete (globalThis as any).localStorage;
    } else {
      (globalThis as any).localStorage = origStorage;
    }
  }
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  assert.ok(exportDlgSrc.includes('loadLastExportSettings'));
  assert.ok(exportDlgSrc.includes('saveLastExportSettings'));
  assert.ok(exportDlgSrc.includes('resetLastExportSettings'));
  assert.ok(exportDlgSrc.includes('Reset to Defaults'));

  // 5. Shared FileBrowserModals deduplication + copy coverage
  const fbModals = await import('../src/components/FileBrowserModals');
  assert.equal(typeof fbModals.FileBrowserRenameBar, 'function');
  assert.equal(typeof fbModals.getDeleteConfirmCopy, 'function');
  const folderCopy = fbModals.getDeleteConfirmCopy([{ kind: 'folder', id: 'f1', name: 'Branding' }]);
  assert.equal(folderCopy.title, 'Delete Folder?');
  assert.ok(folderCopy.message.includes('Branding'));
  const fileCopy = fbModals.getDeleteConfirmCopy([{ kind: 'local-file', id: 'l1', name: 'poster.vm' }]);
  assert.equal(fileCopy.title, 'Delete File?');
  assert.ok(fileCopy.message.includes('poster.vm'));
  const dirCopy = fbModals.getDeleteConfirmCopy([{ kind: 'local-dir', id: 'd1', name: 'Assets' }]);
  assert.equal(dirCopy.title, 'Delete Folder?');
  assert.ok(dirCopy.message.includes('Assets'));
  const multiCopy = fbModals.getDeleteConfirmCopy([
    { kind: 'folder', id: 'f1', name: 'Branding' },
    { kind: 'local-file', id: 'l1', name: 'poster.vm' },
  ]);
  assert.equal(multiCopy.title, 'Delete 2 Items?');
  assert.equal(multiCopy.confirmLabel, 'Delete 2 Items');

  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  assert.ok(openSrc.includes('<FileBrowserRenameBar') && openSrc.includes('getDeleteConfirmCopy'));
  assert.ok(saveSrc.includes('<FileBrowserRenameBar') && saveSrc.includes('getDeleteConfirmCopy'));

  // 6. E2E Reset to Defaults check & SW v14
  const e2eSrc = fs.readFileSync(path.resolve('tests/e2e-check.mjs'), 'utf8');
  assert.ok(e2eSrc.includes('Reset to Defaults'));

  const swV14 = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(/CACHE_NAME = 'vector-master-offline-v(?:1[4-9]|[2-9]\d+)'/.test(swV14), 'public/sw.js must be at CACHE_NAME v14+');
});

test('116. Batch 9 unused-import cleanup, IllustratorStudioPanels workflow split, ExportPreflightDrawer & settings diff, shared FileBrowserModals bars, PanelQuickSearch, and SW v15', async () => {
  // 1. IllustratorStudioPanels split into Assets, Visual & Workflow modules with barrel intact
  const assetsMod = await import('../src/panels/IllustratorAssetsPanels');
  const visualMod = await import('../src/panels/IllustratorVisualPanels');
  const workflowMod = await import('../src/panels/IllustratorWorkflowPanels');
  const studioBarrel = await import('../src/panels/IllustratorStudioPanels');
  assert.equal(studioBarrel.BrushesPanel, assetsMod.BrushesPanel);
  assert.equal(studioBarrel.SymbolsPanel, assetsMod.SymbolsPanel);
  assert.equal(studioBarrel.ThreeDMaterialsPanel, visualMod.ThreeDMaterialsPanel);
  assert.equal(studioBarrel.ImageTracePanel, visualMod.ImageTracePanel);
  assert.equal(studioBarrel.CommentsPanel, workflowMod.CommentsPanel);
  assert.equal(studioBarrel.VersionHistoryPanel, workflowMod.VersionHistoryPanel);

  // 2. Extracted ExportPreflightDrawer components & modified export settings helper
  const preflightDrawerMod = await import('../src/components/ExportPreflightDrawer');
  assert.equal(typeof preflightDrawerMod.CmykGamutIssuesDrawer, 'function');
  assert.equal(typeof preflightDrawerMod.ExportPreflightIssuesDrawer, 'function');
  assert.equal(typeof preflightDrawerMod.PrintPreflightSummaryBar, 'function');
  const exportDlgSrc = fs.readFileSync(path.resolve('src/components/UnifiedExportDialog.tsx'), 'utf8');
  assert.ok(exportDlgSrc.includes('<CmykGamutIssuesDrawer'));
  assert.ok(exportDlgSrc.includes('<ExportPreflightIssuesDrawer'));
  assert.ok(exportDlgSrc.includes('<PrintPreflightSummaryBar'));
  assert.ok(exportDlgSrc.includes('aria-label="Export settings status"'));

  const presetsStore = await import('../src/storage/exportPresetsStore');
  assert.deepEqual(
    presetsStore.getModifiedExportSettingKeys(presetsStore.DEFAULT_EXPORT_SETTINGS),
    []
  );
  assert.deepEqual(
    presetsStore.getModifiedExportSettingKeys({
      ...presetsStore.DEFAULT_EXPORT_SETTINGS,
      format: 'webp',
      quality: 0.75,
      includeBleed: false,
    }),
    ['format', 'quality', 'includeBleed']
  );

  // 3. Shared FileBrowserNewFolderBar & FileBrowserSelectionActions wired into both dialogs
  const fbModals = await import('../src/components/FileBrowserModals');
  assert.equal(typeof fbModals.FileBrowserNewFolderBar, 'function');
  assert.equal(typeof fbModals.FileBrowserSelectionActions, 'function');
  const openSrc = fs.readFileSync(path.resolve('src/components/OpenFileDialog.tsx'), 'utf8');
  const saveSrc = fs.readFileSync(path.resolve('src/components/SaveFileDialog.tsx'), 'utf8');
  assert.ok(openSrc.includes('<FileBrowserNewFolderBar') && openSrc.includes('<FileBrowserSelectionActions'));
  assert.ok(saveSrc.includes('<FileBrowserNewFolderBar') && saveSrc.includes('<FileBrowserSelectionActions'));

  // 4. PanelQuickSearch filter helper & RightDockPanels wiring
  const searchMod = await import('../src/components/PanelQuickSearch');
  assert.equal(typeof searchMod.PanelQuickSearch, 'function');
  const samplePanels = [
    { id: 'layers' as const, label: 'Layers' },
    { id: 'color-guide' as const, label: 'Color Guide' },
    { id: 'version-history' as const, label: 'Versions' },
  ];
  assert.equal(searchMod.filterPanelsByQuery(samplePanels, '').length, 3);
  assert.deepEqual(
    searchMod.filterPanelsByQuery(samplePanels, 'color').map((p) => p.id),
    ['color-guide']
  );
  assert.deepEqual(
    searchMod.filterPanelsByQuery(samplePanels, 'history').map((p) => p.id),
    ['version-history']
  );
  const dockSrc = fs.readFileSync(path.resolve('src/panels/RightDockPanels.tsx'), 'utf8');
  assert.ok(dockSrc.includes('<PanelQuickSearch'));

  // 5. E2E checks & SW v15
  const e2eSrc = fs.readFileSync(path.resolve('tests/e2e-check.mjs'), 'utf8');
  assert.ok(e2eSrc.includes('Export settings status') && e2eSrc.includes('Search panels'));

  const swV15 = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.ok(swV15.includes("CACHE_NAME = 'vector-master-offline-v15'"), 'public/sw.js must bump CACHE_NAME to v15');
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
