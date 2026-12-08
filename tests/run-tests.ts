import assert from 'node:assert/strict';
import {
  cmykToHex,
  hexToCmyk,
  hexToHsl,
  hexToRgb,
  hslToHex,
  normalizeHex,
  rgbToHex,
} from '../src/engine/colorEngine';
import {
  computeAlignedPositions,
  computeDistributedPositions,
  createNewDocument,
  createVectorObject,
  getSelectionBounds,
} from '../src/engine/documentFactory';
import {
  addAnchorAtSegment,
  deleteAnchorAt,
  pathDataToSvgD,
  shapeToPathData,
  splitPathAtSegment,
  svgDToPathData,
  toggleAnchorPointType,
} from '../src/engine/pathEngine';
import { runPathfinderOperation } from '../src/engine/booleanOps';
import { serializeArtboardToSvg, serializeDocumentToDxf } from '../src/export/exportEngine';
import { importDxfToObjects, sanitizeSvgMarkup, validateVmpProject } from '../src/import/fileImporter';
import { DESIGN_TEMPLATES } from '../src/presets/templatesData';

let passed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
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

test('Pathfinder Boolean Operations (Unite, Minus Front, Intersect, Exclude, Divide)', () => {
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
});

test('Ready-made Templates build valid editable documents', () => {
  for (const tpl of DESIGN_TEMPLATES) {
    const doc = tpl.build();
    assert.ok(doc.artboards.length >= 1, `Template ${tpl.id} has artboard`);
    assert.ok(Object.keys(doc.objects).length >= 3, `Template ${tpl.id} has objects`);
  }
});

test('SVG Sanitizer, SVG Export, and DXF Round-Trip', () => {
  const dirty = '<svg><script>alert(1)</script><rect x="10" y="10" width="50" height="50" onclick="evil()"/></svg>';
  const clean = sanitizeSvgMarkup(dirty);
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('onclick'), false);

  const doc = createNewDocument({ name: 'Export Test', width: 500, height: 400, starterContent: true });
  const svgOut = serializeArtboardToSvg(doc, doc.artboards[0]);
  assert.ok(svgOut.includes('<svg') && svgOut.includes('viewBox="0 0 500 400"'));

  const dxfOut = serializeDocumentToDxf(doc);
  assert.ok(dxfOut.includes('ENTITIES'));

  const sampleDxf = '0\nLINE\n10\n0\n20\n0\n11\n100\n21\n50\n0\nENDSEC';
  const imported = importDxfToObjects(sampleDxf, 'l1');
  assert.equal(imported.length, 1);
  assert.equal(imported[0].width, 100);
});

console.log(`\nTotal passed: ${passed}`);
