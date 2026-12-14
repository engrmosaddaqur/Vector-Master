import { jsPDF } from 'jspdf';
import { Artboard, VectorDocument } from './types';
import {
  canExportNativePdfVectors,
  PrintMarksOptions,
  renderArtboardNativePdf,
  serializeArtboardToSvg,
} from '../export/exportEngine';

export type PrintPaperSizeId =
  | 'match-artboard'
  | 'a4'
  | 'a3'
  | 'a5'
  | 'letter'
  | 'legal'
  | 'tabloid'
  | 'custom';

export type PrintOrientation = 'auto' | 'portrait' | 'landscape';
export type PrintScalingMode = 'fit' | 'actual' | 'fill' | 'custom';
export type PrintScope = 'active' | 'all' | 'range' | 'selection';
export type PrintColorProfile = 'color' | 'grayscale' | 'cmyk-proof';
export type PrintMarginPreset = 'none' | 'minimal' | 'standard';

export interface PrintPaperPreset {
  id: PrintPaperSizeId;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const PRINT_PAPER_PRESETS: PrintPaperPreset[] = [
  { id: 'match-artboard', label: 'Match Artboard Size', widthMm: 0, heightMm: 0 },
  { id: 'a4', label: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297 },
  { id: 'a3', label: 'A3 (297 × 420 mm)', widthMm: 297, heightMm: 420 },
  { id: 'a5', label: 'A5 (148 × 210 mm)', widthMm: 148, heightMm: 210 },
  { id: 'letter', label: 'US Letter (8.5 × 11 in)', widthMm: 215.9, heightMm: 279.4 },
  { id: 'legal', label: 'US Legal (8.5 × 14 in)', widthMm: 215.9, heightMm: 355.6 },
  { id: 'tabloid', label: 'Tabloid / Ledger (11 × 17 in)', widthMm: 279.4, heightMm: 431.8 },
  { id: 'custom', label: 'Custom Paper Size (mm)', widthMm: 210, heightMm: 297 },
];

export interface PrintJobSettings {
  scope: PrintScope;
  pageRange: string;
  paperSize: PrintPaperSizeId;
  customWidthMm: number;
  customHeightMm: number;
  orientation: PrintOrientation;
  scalingMode: PrintScalingMode;
  customScalePct: number;
  copies: number;
  colorProfile: PrintColorProfile;
  marginPreset: PrintMarginPreset;
  includeBackground: boolean;
  tileOversized: boolean;
  printerName: string;
  printMarks: PrintMarksOptions;
}

export interface SystemPrinterInfo {
  name: string;
  displayName?: string;
  isDefault?: boolean;
  status?: number;
}

export interface PrintSheetLayout {
  sheetIndex: number;
  artboard: Artboard;
  artboardIndex: number;
  paperWidthMm: number;
  paperHeightMm: number;
  orientation: 'portrait' | 'landscape';
  marginMm: number;
  printableWidthMm: number;
  printableHeightMm: number;
  scaleRatio: number;
  scaledWidthMm: number;
  scaledHeightMm: number;
  drawXMm: number;
  drawYMm: number;
  tileCol: number;
  tileRow: number;
  tileCols: number;
  tileRows: number;
  totalTiles: number;
}

export interface PrintRuntimeInfo {
  platform: 'electron' | 'capacitor' | 'browser';
  label: string;
  supportsPrinterList: boolean;
}

export function createDefaultPrintSettings(doc: VectorDocument): PrintJobSettings {
  return {
    scope: 'active',
    pageRange: doc.artboards.length > 1 ? `1-${doc.artboards.length}` : '1',
    paperSize: 'a4',
    customWidthMm: 210,
    customHeightMm: 297,
    orientation: 'auto',
    scalingMode: 'fit',
    customScalePct: 100,
    copies: 1,
    colorProfile: doc.colorMode === 'CMYK' ? 'cmyk-proof' : 'color',
    marginPreset: 'minimal',
    includeBackground: true,
    tileOversized: false,
    printerName: '',
    printMarks: {
      cropMarks: false,
      bleedBox: (doc.bleed ?? 0) > 0,
      registrationMarks: false,
      colorBars: false,
      outlineTextForPrint: false,
    },
  };
}

export function pxToMm(px: number): number {
  return (px / 96) * 25.4;
}

export function getMarginMmForPreset(preset: PrintMarginPreset): number {
  if (preset === 'none') return 0;
  if (preset === 'standard') return 12.7;
  return 5;
}

export function hasActivePrintMarks(marks?: PrintMarksOptions): boolean {
  return Boolean(
    marks && (marks.cropMarks || marks.bleedBox || marks.registrationMarks || marks.colorBars)
  );
}

export function parseArtboardRange(rangeStr: string, totalCount: number): number[] {
  if (totalCount <= 0) return [];
  const clean = (rangeStr || '').trim();
  if (!clean) return [0];
  const indices = new Set<number>();
  for (const part of clean.split(',')) {
    const seg = part.trim();
    if (!seg) continue;
    const dashMatch = /^(\d+)\s*-\s*(\d+)$/.exec(seg);
    if (dashMatch) {
      const a = Math.max(1, Math.min(totalCount, Number(dashMatch[1])));
      const b = Math.max(1, Math.min(totalCount, Number(dashMatch[2])));
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let i = start; i <= end; i++) indices.add(i - 1);
    } else if (/^\d+$/.test(seg)) {
      const n = Number(seg);
      if (n >= 1 && n <= totalCount) indices.add(n - 1);
    }
  }
  if (indices.size === 0) return [0];
  return Array.from(indices).sort((a, b) => a - b);
}

export function resolvePaperSizeMm(
  settings: PrintJobSettings,
  artboard: Artboard,
  marksMarginPx = 0
): { widthMm: number; heightMm: number; orientation: 'portrait' | 'landscape' } {
  const artTotalW = pxToMm(artboard.width + marksMarginPx * 2);
  const artTotalH = pxToMm(artboard.height + marksMarginPx * 2);

  let baseW = artTotalW;
  let baseH = artTotalH;

  if (settings.paperSize === 'custom') {
    baseW = Math.max(20, settings.customWidthMm || 210);
    baseH = Math.max(20, settings.customHeightMm || 297);
  } else if (settings.paperSize !== 'match-artboard') {
    const preset = PRINT_PAPER_PRESETS.find((p) => p.id === settings.paperSize) ?? PRINT_PAPER_PRESETS[1];
    baseW = preset.widthMm;
    baseH = preset.heightMm;
  }

  let resolvedOrient: 'portrait' | 'landscape';
  if (settings.orientation === 'portrait') {
    resolvedOrient = 'portrait';
  } else if (settings.orientation === 'landscape') {
    resolvedOrient = 'landscape';
  } else {
    resolvedOrient = artTotalW > artTotalH ? 'landscape' : 'portrait';
  }

  const shortSide = Math.min(baseW, baseH);
  const longSide = Math.max(baseW, baseH);
  const widthMm = resolvedOrient === 'landscape' ? longSide : shortSide;
  const heightMm = resolvedOrient === 'landscape' ? shortSide : longSide;

  return {
    widthMm: Math.round(widthMm * 100) / 100,
    heightMm: Math.round(heightMm * 100) / 100,
    orientation: resolvedOrient,
  };
}

export function computePrintSheetLayouts(
  doc: VectorDocument,
  settings: PrintJobSettings
): PrintSheetLayout[] {
  const activeAb = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
  if (!activeAb) return [];

  let targetIndices: number[] = [];
  if (settings.scope === 'all') {
    targetIndices = doc.artboards.map((_, i) => i);
  } else if (settings.scope === 'range') {
    targetIndices = parseArtboardRange(settings.pageRange, doc.artboards.length);
  } else {
    const activeIdx = Math.max(
      0,
      doc.artboards.findIndex((a) => a.id === activeAb.id)
    );
    targetIndices = [activeIdx];
  }

  const hasMarks = hasActivePrintMarks(settings.printMarks);
  const marksMarginPx = hasMarks ? Math.max(36, (doc.bleed ?? 0) + 28) : 0;
  const marginMm = settings.paperSize === 'match-artboard' && settings.marginPreset === 'none'
    ? 0
    : getMarginMmForPreset(settings.marginPreset);

  const sheets: PrintSheetLayout[] = [];

  for (const abIdx of targetIndices) {
    const ab = doc.artboards[abIdx];
    const paper = resolvePaperSizeMm(settings, ab, marksMarginPx);
    const printableW = Math.max(10, paper.widthMm - marginMm * 2);
    const printableH = Math.max(10, paper.heightMm - marginMm * 2);

    const artMmW = Math.max(1, pxToMm(ab.width + marksMarginPx * 2));
    const artMmH = Math.max(1, pxToMm(ab.height + marksMarginPx * 2));

    let scaleRatio = 1;
    if (settings.scalingMode === 'fit') {
      scaleRatio = Math.min(printableW / artMmW, printableH / artMmH);
    } else if (settings.scalingMode === 'fill') {
      scaleRatio = Math.max(printableW / artMmW, printableH / artMmH);
    } else if (settings.scalingMode === 'custom') {
      scaleRatio = Math.max(0.05, Math.min(10, (settings.customScalePct || 100) / 100));
    }

    const scaledW = artMmW * scaleRatio;
    const scaledH = artMmH * scaleRatio;

    const shouldTile =
      settings.tileOversized && (scaledW > printableW + 0.5 || scaledH > printableH + 0.5);

    if (shouldTile) {
      const tileCols = Math.max(1, Math.ceil(scaledW / printableW));
      const tileRows = Math.max(1, Math.ceil(scaledH / printableH));
      const totalTiles = tileCols * tileRows;
      for (let row = 0; row < tileRows; row++) {
        for (let col = 0; col < tileCols; col++) {
          const drawXMm = marginMm - col * printableW;
          const drawYMm = marginMm - row * printableH;
          sheets.push({
            sheetIndex: sheets.length,
            artboard: ab,
            artboardIndex: abIdx,
            paperWidthMm: paper.widthMm,
            paperHeightMm: paper.heightMm,
            orientation: paper.orientation,
            marginMm,
            printableWidthMm: printableW,
            printableHeightMm: printableH,
            scaleRatio,
            scaledWidthMm: scaledW,
            scaledHeightMm: scaledH,
            drawXMm,
            drawYMm,
            tileCol: col,
            tileRow: row,
            tileCols,
            tileRows,
            totalTiles,
          });
        }
      }
    } else {
      const drawXMm = marginMm + (printableW - scaledW) / 2;
      const drawYMm = marginMm + (printableH - scaledH) / 2;
      sheets.push({
        sheetIndex: sheets.length,
        artboard: ab,
        artboardIndex: abIdx,
        paperWidthMm: paper.widthMm,
        paperHeightMm: paper.heightMm,
        orientation: paper.orientation,
        marginMm,
        printableWidthMm: printableW,
        printableHeightMm: printableH,
        scaleRatio,
        scaledWidthMm: scaledW,
        scaledHeightMm: scaledH,
        drawXMm,
        drawYMm,
        tileCol: 0,
        tileRow: 0,
        tileCols: 1,
        tileRows: 1,
        totalTiles: 1,
      });
    }
  }

  return sheets;
}

function scopeSvgIds(svgMarkup: string, ns: string): string {
  return svgMarkup
    .replace(/<\?xml[^?]*\?>\s*/i, '')
    .replace(/id="(grad_|fx_|clip_|mk_|exp_tpath_|mesh_)/g, `id="${ns}$1`)
    .replace(/url\(#(grad_|fx_|clip_|mk_|mesh_)/g, `url(#${ns}$1`)
    .replace(/href="#(exp_tpath_)/g, `href="#${ns}$1`);
}

export function buildPrintableSheetSvg(
  doc: VectorDocument,
  sheet: PrintSheetLayout,
  selectedIds: string[],
  settings: PrintJobSettings,
  options?: { forPreview?: boolean }
): string {
  const onlySelection = settings.scope === 'selection' && selectedIds.length > 0;
  const bgOverride = settings.includeBackground ? undefined : 'transparent';
  const rawArtSvg = serializeArtboardToSvg(
    doc,
    sheet.artboard,
    selectedIds,
    onlySelection,
    bgOverride,
    settings.printMarks
  );

  const ns = `prt_${sheet.sheetIndex}_`;
  const innerSvg = scopeSvgIds(rawArtSvg, ns)
    .replace(/\swidth="[^"]*"\s+height="[^"]*"/, '')
    .replace(
      /<svg\b/,
      `<svg x="${sheet.drawXMm.toFixed(3)}" y="${sheet.drawYMm.toFixed(3)}" width="${sheet.scaledWidthMm.toFixed(3)}" height="${sheet.scaledHeightMm.toFixed(3)}" preserveAspectRatio="xMidYMid meet"`
    );

  const isGray = settings.colorProfile === 'grayscale';
  const filterDef = isGray
    ? `<filter id="${ns}gray"><feColorMatrix type="saturate" values="0" /></filter>`
    : '';
  const clipId = `${ns}printable_clip`;
  const forPreview = Boolean(options?.forPreview);

  const widthAttr = forPreview ? '100%' : `${sheet.paperWidthMm}mm`;
  const heightAttr = forPreview ? '100%' : `${sheet.paperHeightMm}mm`;

  const marginGuide =
    forPreview && sheet.marginMm > 0
      ? `<rect x="${sheet.marginMm}" y="${sheet.marginMm}" width="${sheet.printableWidthMm}" height="${sheet.printableHeightMm}" fill="none" stroke="#94A3B8" stroke-width="0.35" stroke-dasharray="1.8 1.5" />`
      : '';

  const tileLabel =
    sheet.totalTiles > 1
      ? `<text x="${sheet.paperWidthMm - Math.max(3, sheet.marginMm)}" y="${Math.max(4, sheet.marginMm - 1.2)}" text-anchor="end" fill="#64748B" font-size="2.6" font-family="monospace">Tile ${sheet.tileCol + 1},${sheet.tileRow + 1} (${sheet.tileCols}×${sheet.tileRows})</text>`
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheet.paperWidthMm} ${sheet.paperHeightMm}" width="${widthAttr}" height="${heightAttr}" style="display:block;background:#FFFFFF;">
  <defs>
    ${filterDef}
    <clipPath id="${clipId}">
      <rect x="${sheet.marginMm}" y="${sheet.marginMm}" width="${sheet.printableWidthMm}" height="${sheet.printableHeightMm}" />
    </clipPath>
  </defs>
  <rect x="0" y="0" width="${sheet.paperWidthMm}" height="${sheet.paperHeightMm}" fill="#FFFFFF" />
  <g clip-path="url(#${clipId})"${isGray ? ` filter="url(#${ns}gray)"` : ''}>
    ${innerSvg}
  </g>
  ${marginGuide}
  ${tileLabel}
</svg>`;
}

export function buildPrintableHtmlDocument(
  doc: VectorDocument,
  selectedIds: string[],
  settings: PrintJobSettings
): string {
  const sheets = computePrintSheetLayouts(doc, settings);
  if (sheets.length === 0) return '<!doctype html><html><body></body></html>';

  const first = sheets[0];
  const copies = Math.max(1, Math.min(99, Math.round(settings.copies || 1)));
  const pageBlocks: string[] = [];

  for (let c = 0; c < copies; c++) {
    for (const sheet of sheets) {
      const sheetSvg = buildPrintableSheetSvg(doc, sheet, selectedIds, settings, { forPreview: false });
      pageBlocks.push(
        `<section class="vm-print-sheet" style="width:${sheet.paperWidthMm}mm;height:${sheet.paperHeightMm}mm;">${sheetSvg}</section>`
      );
    }
  }

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${doc.name || 'VECTOR MASTER Print'}</title>
    <style>
      @page {
        size: ${first.paperWidthMm}mm ${first.paperHeightMm}mm;
        margin: 0;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .vm-print-sheet {
        position: relative;
        overflow: hidden;
        page-break-after: always;
        break-after: page;
        background: #ffffff;
      }
      .vm-print-sheet:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      .vm-print-sheet svg {
        width: 100%;
        height: 100%;
        display: block;
      }
    </style>
  </head>
  <body>
    ${pageBlocks.join('\n')}
  </body>
</html>`;
}

export function detectPrintRuntime(): PrintRuntimeInfo {
  if (typeof window !== 'undefined') {
    const api = (window as unknown as { electronAPI?: { printHtml?: unknown; getPrinters?: unknown } }).electronAPI;
    if (api?.printHtml) {
      return {
        platform: 'electron',
        label: 'Desktop System Spooler',
        supportsPrinterList: Boolean(api.getPrinters),
      };
    }
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.()) {
      return {
        platform: 'capacitor',
        label: 'Mobile System Print / PDF Share',
        supportsPrinterList: false,
      };
    }
  }
  return {
    platform: 'browser',
    label: 'Universal Browser Print Spooler',
    supportsPrinterList: false,
  };
}

export async function listSystemPrinters(): Promise<SystemPrinterInfo[]> {
  if (typeof window === 'undefined') return [];
  const api = (window as unknown as { electronAPI?: { getPrinters?: () => Promise<SystemPrinterInfo[]> } }).electronAPI;
  if (!api?.getPrinters) return [];
  try {
    const list = await api.getPrinters();
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function svgStringToPngDataUrl(svgStr: string, pxW: number, pxH: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(pxW));
      canvas.height = Math.max(1, Math.round(pxH));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas 2D unavailable'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png', 1));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to rasterize print sheet'));
    };
    img.src = url;
  });
}

export async function buildUniversalPrintPdfBytes(
  doc: VectorDocument,
  selectedIds: string[],
  settings: PrintJobSettings
): Promise<Uint8Array> {
  const sheets = computePrintSheetLayouts(doc, settings);
  if (sheets.length === 0) {
    throw new Error('No artboard available to print.');
  }

  const first = sheets[0];
  const pdf = new jsPDF({
    orientation: first.orientation,
    unit: 'mm',
    format: [first.paperWidthMm, first.paperHeightMm],
  });

  const copies = Math.max(1, Math.min(99, Math.round(settings.copies || 1)));
  const useNativeVector =
    copies === 1 &&
    sheets.length === 1 &&
    sheets[0].totalTiles === 1 &&
    settings.colorProfile !== 'grayscale' &&
    settings.paperSize === 'match-artboard' &&
    settings.marginPreset === 'none' &&
    canExportNativePdfVectors(doc, selectedIds, settings.scope === 'selection');

  let pageCount = 0;
  for (let c = 0; c < copies; c++) {
    for (const sheet of sheets) {
      if (pageCount > 0) {
        pdf.addPage([sheet.paperWidthMm, sheet.paperHeightMm], sheet.orientation);
      }
      pageCount += 1;

      if (useNativeVector) {
        const pxW = sheet.artboard.width;
        const pxH = sheet.artboard.height;
        const vecPdf = new jsPDF({
          orientation: pxW >= pxH ? 'landscape' : 'portrait',
          unit: 'px',
          format: [pxW, pxH],
        });
        renderArtboardNativePdf(
          vecPdf,
          doc,
          sheet.artboard,
          selectedIds,
          settings.scope === 'selection',
          settings.includeBackground ? sheet.artboard.background : '#FFFFFF',
          settings.printMarks
        );
        return new Uint8Array(vecPdf.output('arraybuffer'));
      }

      const sheetSvg = buildPrintableSheetSvg(doc, sheet, selectedIds, settings, { forPreview: false });
      const dpiScale = Math.max(150, Math.min(300, doc.resolution || 300)) / 25.4;
      const pngData = await svgStringToPngDataUrl(
        sheetSvg,
        Math.round(sheet.paperWidthMm * dpiScale),
        Math.round(sheet.paperHeightMm * dpiScale)
      );
      pdf.addImage(pngData, 'PNG', 0, 0, sheet.paperWidthMm, sheet.paperHeightMm);
    }
  }

  return new Uint8Array(pdf.output('arraybuffer'));
}

async function dispatchPrintPdfBlob(bytes: Uint8Array, filename: string): Promise<void> {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const api = (window as unknown as {
    electronAPI?: { saveExportFile?: (name: string, b64: string) => Promise<boolean> };
  }).electronAPI;

  if (api?.saveExportFile) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    const ok = await api.saveExportFile(filename, btoa(binary));
    if (ok) return;
  }

  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.() && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], filename, { type: 'application/pdf' });
    await navigator.share({ files: [file], title: filename });
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveUniversalPrintPdf(
  doc: VectorDocument,
  selectedIds: string[],
  settings: PrintJobSettings
): Promise<void> {
  const bytes = await buildUniversalPrintPdfBytes(doc, selectedIds, settings);
  const baseName = (doc.name || 'vector-master-design').replace(/[^\w.-]+/g, '-').toLowerCase();
  await dispatchPrintPdfBlob(bytes, `${baseName}-print.pdf`);
}

export async function executeUniversalPrint(
  doc: VectorDocument,
  selectedIds: string[],
  settings: PrintJobSettings
): Promise<{ mode: 'electron' | 'browser-iframe' | 'mobile-pdf' }> {
  const runtime = detectPrintRuntime();
  const sheets = computePrintSheetLayouts(doc, settings);
  if (sheets.length === 0) {
    throw new Error('No artboard available to print.');
  }

  if (runtime.platform === 'electron') {
    const api = (window as unknown as {
      electronAPI: {
        printHtml: (opts: {
          html: string;
          deviceName?: string;
          copies?: number;
          color?: boolean;
          landscape?: boolean;
          widthMicrons?: number;
          heightMicrons?: number;
        }) => Promise<{ ok: boolean; error?: string }>;
      };
    }).electronAPI;

    // For Electron, emit 1 copy per sheet in HTML and pass `copies` to native print spooler
    const htmlSingleCopy = buildPrintableHtmlDocument(doc, selectedIds, { ...settings, copies: 1 });
    const first = sheets[0];
    const res = await api.printHtml({
      html: htmlSingleCopy,
      deviceName: settings.printerName || undefined,
      copies: Math.max(1, Math.round(settings.copies || 1)),
      color: settings.colorProfile !== 'grayscale',
      landscape: first.orientation === 'landscape',
      widthMicrons: Math.round(first.paperWidthMm * 1000),
      heightMicrons: Math.round(first.paperHeightMm * 1000),
    });
    if (!res?.ok) {
      throw new Error(res?.error || 'System print dialog cancelled or failed.');
    }
    return { mode: 'electron' };
  }

  if (runtime.platform === 'capacitor') {
    await saveUniversalPrintPdf(doc, selectedIds, settings);
    return { mode: 'mobile-pdf' };
  }

  // Universal Browser Printing: isolated hidden iframe with exact @page CSS dimensions
  const html = buildPrintableHtmlDocument(doc, selectedIds, settings);
  await new Promise<void>((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.border = '0';

    const cleanup = () => {
      setTimeout(() => {
        iframe.remove();
      }, 1500);
    };

    let triggered = false;
    const triggerPrint = () => {
      if (triggered) return;
      triggered = true;
      try {
        const win = iframe.contentWindow;
        if (!win) {
          cleanup();
          reject(new Error('Print frame unavailable.'));
          return;
        }
        win.focus();
        setTimeout(() => {
          try {
            win.print();
            cleanup();
            resolve();
          } catch (err) {
            cleanup();
            reject(err instanceof Error ? err : new Error('Browser print failed.'));
          }
        }, 140);
      } catch (err) {
        cleanup();
        reject(err instanceof Error ? err : new Error('Browser print failed.'));
      }
    };

    iframe.onload = triggerPrint;
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });

  return { mode: 'browser-iframe' };
}
