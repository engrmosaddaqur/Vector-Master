import { createDefaultFill, createDefaultStroke, createVectorObject } from './documentFactory';
import { nextId } from './pathEngine';
import { extractTemplateFields, TemplateTextField } from './templateFillEngine';
import { Artboard, VectorDocument, VectorObject } from './types';

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

export interface SheetPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  unitLabel: string;
}

export const IMPOSITION_SHEETS: SheetPreset[] = [
  { id: 'a4', label: 'A4 (210 × 297 mm)', width: 794, height: 1123, unitLabel: 'mm' },
  { id: 'letter', label: 'US Letter (8.5 × 11 in)', width: 816, height: 1056, unitLabel: 'in' },
  { id: 'a3', label: 'A3 (297 × 420 mm)', width: 1123, height: 1587, unitLabel: 'mm' },
  { id: 'tabloid', label: 'Tabloid (11 × 17 in)', width: 1056, height: 1632, unitLabel: 'in' },
  { id: 'sra3', label: 'SRA3 (320 × 450 mm)', width: 1210, height: 1701, unitLabel: 'mm' },
];

export interface ImpositionConfig {
  sheetId: string;
  orientation: 'portrait' | 'landscape';
  margin: number;
  gap: number;
  cropMarks: boolean;
  duplexMirrorBack: boolean;
}

export interface ImpositionLayout {
  sheetWidth: number;
  sheetHeight: number;
  cardWidth: number;
  cardHeight: number;
  cols: number;
  rows: number;
  perSheet: number;
  marginX: number;
  marginY: number;
  gap: number;
  slots: Array<{ col: number; row: number; x: number; y: number }>;
}

/**
 * RFC-4180 aware CSV parser supporting quoted fields, escaped quotes, and CRLF/LF.
 */
export function parseCsvText(input: string): ParsedCsv {
  const clean = input.replace(/^\uFEFF/, '');
  if (!clean.trim()) return { headers: [], rows: [] };

  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) records.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) records.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) records.push(row);

  if (records.length === 0) return { headers: [], rows: [] };
  const headers = records[0].map((h, idx) => h || `Column ${idx + 1}`);
  const rows = records.slice(1).map((cols) => {
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = cols[idx] ?? '';
    });
    return rec;
  });
  return { headers, rows };
}

/**
 * Matches CSV column headers to template text field object IDs automatically.
 */
export function suggestCsvColumnMap(
  headers: string[],
  fields: TemplateTextField[]
): Record<string, string> {
  const map: Record<string, string> = {};
  const usedCols = new Set<string>();

  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

  const synonyms: Record<string, string[]> = {
    name: ['name', 'fullname', 'holder', 'employee', 'student', 'member', 'recipient', 'person'],
    role: ['role', 'title', 'designation', 'position', 'job', 'department', 'dept'],
    company: ['company', 'org', 'organization', 'business', 'studio', 'brand', 'school'],
    phone: ['phone', 'tel', 'mobile', 'cell', 'contact', 'number'],
    email: ['email', 'mail', 'emailaddress'],
    website: ['website', 'web', 'url', 'site', 'domain'],
    address: ['address', 'location', 'city', 'office', 'street'],
    idNumber: ['id', 'idnumber', 'empid', 'badge', 'roll', 'code', 'serial', 'invoice'],
    date: ['date', 'issued', 'valid', 'expires'],
  };

  for (const field of fields) {
    const fNorm = norm(field.label);
    const exact = headers.find((h) => !usedCols.has(h) && norm(h) === fNorm);
    if (exact) {
      map[field.objectId] = exact;
      usedCols.add(exact);
      continue;
    }
    const roleSyns = synonyms[field.role] ?? [];
    const synMatch = headers.find((h) => {
      if (usedCols.has(h)) return false;
      const hn = norm(h);
      return roleSyns.some((syn) => hn === syn || hn.includes(syn));
    });
    if (synMatch) {
      map[field.objectId] = synMatch;
      usedCols.add(synMatch);
    }
  }
  return map;
}

/**
 * Generates a single multi-artboard document containing one personalized copy of
 * the base artboard per CSV row, ready for immediate review or multi-page PDF export.
 */
export function generateBatchMultiArtboardDoc(
  baseDoc: VectorDocument,
  rows: Record<string, string>[],
  fieldToColMap: Record<string, string>,
  options: { maxRows?: number; nameColumn?: string } = {}
): VectorDocument {
  const srcAb = baseDoc.artboards.find((a) => a.id === baseDoc.activeArtboardId) ?? baseDoc.artboards[0];
  const primaryLayer = baseDoc.layers[0];
  if (!srcAb || !primaryLayer || rows.length === 0) return baseDoc;

  const limit = Math.max(1, Math.min(options.maxRows ?? 100, rows.length));
  const slice = rows.slice(0, limit);
  const gap = 80;

  // Identify objects belonging to the source artboard
  const srcObjects = Object.values(baseDoc.objects).filter((o) => {
    const cx = o.x + o.width / 2;
    const cy = o.y + o.height / 2;
    return cx >= srcAb.x && cx <= srcAb.x + srcAb.width && cy >= srcAb.y && cy <= srcAb.y + srcAb.height;
  });

  // Preserve original layer ordering
  const orderMap = new Map<string, number>();
  let orderIdx = 0;
  for (const layer of baseDoc.layers) {
    for (const oid of layer.objectIds) {
      orderMap.set(oid, orderIdx++);
    }
  }
  srcObjects.sort((a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0));

  const newLayerId = nextId('layer');
  const newArtboards: Artboard[] = [];
  const newObjects: Record<string, VectorObject> = {};
  const newObjectIds: string[] = [];

  slice.forEach((row, rIdx) => {
    const abId = nextId('ab');
    const colPos = rIdx % 4;
    const rowPos = Math.floor(rIdx / 4);
    const abX = colPos * (srcAb.width + gap);
    const abY = rowPos * (srcAb.height + gap);
    const dx = abX - srcAb.x;
    const dy = abY - srcAb.y;
    const rowLabel =
      (options.nameColumn && row[options.nameColumn]) ||
      Object.values(row).find((v) => v.trim().length > 0) ||
      `Record ${rIdx + 1}`;

    newArtboards.push({
      id: abId,
      name: `${rIdx + 1} — ${rowLabel.slice(0, 28)}`,
      x: abX,
      y: abY,
      width: srcAb.width,
      height: srcAb.height,
      background: srcAb.background,
    });

    for (const orig of srcObjects) {
      const clonedId = nextId('obj');
      const mappedCol = fieldToColMap[orig.id];
      const nextText =
        orig.type === 'text' && mappedCol && mappedCol in row
          ? row[mappedCol]
          : orig.text;
      const cloned: VectorObject = {
        ...structuredClone(orig),
        id: clonedId,
        layerId: newLayerId,
        x: orig.x + dx,
        y: orig.y + dy,
        ...(orig.type === 'text' ? { text: nextText } : {}),
      };
      newObjects[clonedId] = cloned;
      newObjectIds.push(clonedId);
    }
  });

  return {
    ...baseDoc,
    id: nextId('doc'),
    name: `${baseDoc.name} — Batch (${slice.length})`,
    artboards: newArtboards,
    activeArtboardId: newArtboards[0].id,
    layers: [
      {
        id: newLayerId,
        name: `Batch Records (${slice.length})`,
        visible: true,
        locked: false,
        color: '#38bdf8',
        expanded: true,
        objectIds: newObjectIds,
      },
    ],
    activeLayerId: newLayerId,
    objects: newObjects,
    updatedAt: new Date().toISOString(),
  };
}

export function computeImpositionLayout(
  cardWidth: number,
  cardHeight: number,
  config: ImpositionConfig
): ImpositionLayout {
  const sheet = IMPOSITION_SHEETS.find((s) => s.id === config.sheetId) ?? IMPOSITION_SHEETS[0];
  // Auto-scale 96-DPI sheet dimensions to 300 DPI when laying out print-res cards (e.g., 1050×600 visiting cards)
  const dpiScale = Math.max(cardWidth, cardHeight) > 650 ? 300 / 96 : 1;
  const baseW = Math.round(sheet.width * dpiScale);
  const baseH = Math.round(sheet.height * dpiScale);
  const sheetWidth = config.orientation === 'landscape' ? Math.max(baseW, baseH) : Math.min(baseW, baseH);
  const sheetHeight = config.orientation === 'landscape' ? Math.min(baseW, baseH) : Math.max(baseW, baseH);
  const margin = Math.max(0, Math.round(config.margin * dpiScale));
  const gap = Math.max(0, Math.round(config.gap * dpiScale));
  const safeCW = Math.max(1, cardWidth);
  const safeCH = Math.max(1, cardHeight);

  const availW = Math.max(safeCW, sheetWidth - margin * 2);
  const availH = Math.max(safeCH, sheetHeight - margin * 2);
  const cols = Math.max(1, Math.floor((availW + gap) / (safeCW + gap)));
  const rows = Math.max(1, Math.floor((availH + gap) / (safeCH + gap)));

  const gridW = cols * safeCW + (cols - 1) * gap;
  const gridH = rows * safeCH + (rows - 1) * gap;
  const marginX = Math.round((sheetWidth - gridW) / 2);
  const marginY = Math.round((sheetHeight - gridH) / 2);

  const slots: Array<{ col: number; row: number; x: number; y: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      slots.push({
        col: c,
        row: r,
        x: Math.round(marginX + c * (safeCW + gap)),
        y: Math.round(marginY + r * (safeCH + gap)),
      });
    }
  }

  return {
    sheetWidth,
    sheetHeight,
    cardWidth: safeCW,
    cardHeight: safeCH,
    cols,
    rows,
    perSheet: cols * rows,
    marginX,
    marginY,
    gap,
    slots,
  };
}

function buildCropMarksForSlot(
  layerId: string,
  x: number,
  y: number,
  w: number,
  h: number
): VectorObject[] {
  const len = 10;
  const off = 3;
  const mkStroke = createDefaultStroke({ color: '#0F172A', width: 0.75 });
  const mkFill = createDefaultFill({ type: 'none' });
  const lines: Array<[number, number, number, number]> = [
    [x - off - len, y, x - off, y],
    [x, y - off - len, x, y - off],
    [x + w + off, y, x + w + off + len, y],
    [x + w, y - off - len, x + w, y - off],
    [x - off - len, y + h, x - off, y + h],
    [x, y + h + off, x, y + h + off + len],
    [x + w + off, y + h, x + w + off + len, y + h],
    [x + w, y + h + off, x + w, y + h + off + len],
  ];
  return lines.map(([x1, y1, x2, y2], idx) =>
    createVectorObject('line', layerId, {
      id: nextId('cm'),
      name: `Crop Mark ${idx + 1}`,
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      width: Math.max(1, Math.abs(x2 - x1)),
      height: Math.max(1, Math.abs(y2 - y1)),
      fill: mkFill,
      stroke: mkStroke,
      pathData: {
        closed: false,
        points: [
          { id: nextId('a'), x: x1, y: y1, pointType: 'corner' },
          { id: nextId('a'), x: x2, y: y2, pointType: 'corner' },
        ],
      },
    })
  );
}

/**
 * Generates an N-up press-ready imposition sheet document (e.g., 10 visiting cards on A4)
 * with optional duplex back-page horizontal mirroring and crop marks.
 */
export function generateImpositionSheetDoc(
  baseDoc: VectorDocument,
  config: ImpositionConfig
): { doc: VectorDocument; layout: ImpositionLayout; sheets: number } {
  const firstAb = baseDoc.artboards[0];
  if (!firstAb) {
    throw new Error('Document must have at least one artboard for imposition.');
  }

  const layout = computeImpositionLayout(firstAb.width, firstAb.height, config);
  const sheetGap = 120;
  const layerId = nextId('layer');
  const markLayerId = nextId('layer');
  const artboards: Artboard[] = [];
  const objects: Record<string, VectorObject> = {};
  const objIds: string[] = [];
  const markIds: string[] = [];

  const orderMap = new Map<string, number>();
  let orderIdx = 0;
  for (const layer of baseDoc.layers) {
    for (const oid of layer.objectIds) orderMap.set(oid, orderIdx++);
  }

  // Place each source artboard onto its own sheet (e.g., Sheet 1 = Front, Sheet 2 = Back mirrored)
  const sourceArtboards = baseDoc.artboards.slice(0, 2);
  sourceArtboards.forEach((srcAb, sIdx) => {
    const sheetAbId = nextId('ab');
    const sheetX = sIdx * (layout.sheetWidth + sheetGap);
    const sheetY = 0;

    artboards.push({
      id: sheetAbId,
      name:
        sourceArtboards.length > 1
          ? sIdx === 0
            ? `Sheet Front (${layout.perSheet}-up)`
            : `Sheet Back (${layout.perSheet}-up${config.duplexMirrorBack ? ', mirrored' : ''})`
          : `Print Sheet (${layout.perSheet}-up)`,
      x: sheetX,
      y: sheetY,
      width: layout.sheetWidth,
      height: layout.sheetHeight,
      background: '#FFFFFF',
    });

    const srcObjs = Object.values(baseDoc.objects)
      .filter((o) => {
        const cx = o.x + o.width / 2;
        const cy = o.y + o.height / 2;
        return cx >= srcAb.x && cx <= srcAb.x + srcAb.width && cy >= srcAb.y && cy <= srcAb.y + srcAb.height;
      })
      .sort((a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0));

    for (const slot of layout.slots) {
      const targetCol = sIdx === 1 && config.duplexMirrorBack ? layout.cols - 1 - slot.col : slot.col;
      const targetX = sheetX + layout.marginX + targetCol * (layout.cardWidth + layout.gap);
      const targetY = sheetY + slot.y;
      const dx = targetX - srcAb.x;
      const dy = targetY - srcAb.y;

      for (const orig of srcObjs) {
        const id = nextId('imp');
        const clone: VectorObject = {
          ...structuredClone(orig),
          id,
          layerId,
          x: orig.x + dx,
          y: orig.y + dy,
        };
        objects[id] = clone;
        objIds.push(id);
      }

      if (config.cropMarks) {
        const marks = buildCropMarksForSlot(markLayerId, targetX, targetY, layout.cardWidth, layout.cardHeight);
        for (const m of marks) {
          objects[m.id] = m;
          markIds.push(m.id);
        }
      }
    }
  });

  const layers = [
    {
      id: layerId,
      name: `Imposed Items (${layout.perSheet}/sheet)`,
      visible: true,
      locked: false,
      color: '#0284c7',
      expanded: true,
      objectIds: objIds,
    },
  ];
  if (markIds.length > 0) {
    layers.push({
      id: markLayerId,
      name: 'Crop Marks',
      visible: true,
      locked: true,
      color: '#64748b',
      expanded: false,
      objectIds: markIds,
    });
  }

  return {
    layout,
    sheets: artboards.length,
    doc: {
      ...baseDoc,
      id: nextId('doc'),
      name: `${baseDoc.name} — ${layout.perSheet}-up Sheet`,
      artboards,
      activeArtboardId: artboards[0].id,
      layers,
      activeLayerId: layerId,
      objects,
      updatedAt: new Date().toISOString(),
    },
  };
}

/**
 * Tiles distinct artboards from a batch mail-merge document across multi-page
 * N-up press sheets (e.g., 24 personalized ID cards across 3 A4 sheets with crop marks).
 */
export function generateBatchImposedSheetDoc(
  batchDoc: VectorDocument,
  config: ImpositionConfig
): { doc: VectorDocument; layout: ImpositionLayout; sheets: number; totalItems: number } {
  const firstAb = batchDoc.artboards[0];
  if (!firstAb) {
    throw new Error('Batch document must have at least one artboard.');
  }

  const layout = computeImpositionLayout(firstAb.width, firstAb.height, config);
  const perSheet = Math.max(1, layout.perSheet);
  const sheetCount = Math.ceil(batchDoc.artboards.length / perSheet);
  const sheetGap = 120;
  const layerId = nextId('layer');
  const markLayerId = nextId('layer');
  const artboards: Artboard[] = [];
  const objects: Record<string, VectorObject> = {};
  const objIds: string[] = [];
  const markIds: string[] = [];

  const orderMap = new Map<string, number>();
  let orderIdx = 0;
  for (const layer of batchDoc.layers) {
    for (const oid of layer.objectIds) orderMap.set(oid, orderIdx++);
  }

  for (let sIdx = 0; sIdx < sheetCount; sIdx++) {
    const sheetAbId = nextId('ab');
    const sheetX = sIdx * (layout.sheetWidth + sheetGap);
    const sheetY = 0;

    artboards.push({
      id: sheetAbId,
      name: `Batch Sheet ${sIdx + 1}/${sheetCount} (${layout.perSheet}-up)`,
      x: sheetX,
      y: sheetY,
      width: layout.sheetWidth,
      height: layout.sheetHeight,
      background: '#FFFFFF',
    });

    const pageItems = batchDoc.artboards.slice(sIdx * perSheet, (sIdx + 1) * perSheet);
    pageItems.forEach((srcAb, idxOnSheet) => {
      const slot = layout.slots[idxOnSheet];
      if (!slot) return;
      const targetX = sheetX + slot.x;
      const targetY = sheetY + slot.y;
      const dx = targetX - srcAb.x;
      const dy = targetY - srcAb.y;

      const srcObjs = Object.values(batchDoc.objects)
        .filter((o) => {
          const cx = o.x + o.width / 2;
          const cy = o.y + o.height / 2;
          return cx >= srcAb.x && cx <= srcAb.x + srcAb.width && cy >= srcAb.y && cy <= srcAb.y + srcAb.height;
        })
        .sort((a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0));

      for (const orig of srcObjs) {
        const id = nextId('bimp');
        objects[id] = {
          ...structuredClone(orig),
          id,
          layerId,
          x: orig.x + dx,
          y: orig.y + dy,
        };
        objIds.push(id);
      }

      if (config.cropMarks) {
        const marks = buildCropMarksForSlot(markLayerId, targetX, targetY, layout.cardWidth, layout.cardHeight);
        for (const m of marks) {
          objects[m.id] = m;
          markIds.push(m.id);
        }
      }
    });
  }

  const layers = [
    {
      id: layerId,
      name: `Merged Items (${batchDoc.artboards.length})`,
      visible: true,
      locked: false,
      color: '#0284c7',
      expanded: true,
      objectIds: objIds,
    },
  ];
  if (markIds.length > 0) {
    layers.push({
      id: markLayerId,
      name: 'Crop Marks',
      visible: true,
      locked: true,
      color: '#64748b',
      expanded: false,
      objectIds: markIds,
    });
  }

  return {
    layout,
    sheets: sheetCount,
    totalItems: batchDoc.artboards.length,
    doc: {
      ...batchDoc,
      id: nextId('doc'),
      name: `${batchDoc.name} — ${layout.perSheet}-up (${sheetCount} sheet${sheetCount === 1 ? '' : 's'})`,
      artboards,
      activeArtboardId: artboards[0].id,
      layers,
      activeLayerId: layerId,
      objects,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function extractCsvSampleFromFields(doc: VectorDocument): string {
  const fields = extractTemplateFields(doc).slice(0, 5);
  if (fields.length === 0) return 'Name,Role,Email,Phone\nAda Lovelace,Lead Engineer,ada@example.com,+1 555-0101\nGrace Hopper,Director,grace@example.com,+1 555-0102';
  const headers = fields.map((f) => `"${f.label.replace(/"/g, '""')}"`);
  const row1 = fields.map((f) => `"${(f.value || 'Sample 1').replace(/"/g, '""')}"`);
  const row2 = fields.map((f) => `"${(f.value ? `${f.value} (2)` : 'Sample 2').replace(/"/g, '""')}"`);
  return [headers.join(','), row1.join(','), row2.join(',')].join('\n');
}
