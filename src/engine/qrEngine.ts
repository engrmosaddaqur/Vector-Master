import QRCode from 'qrcode';
import { createDefaultFill, createDefaultStroke, createVectorObject } from './documentFactory';
import { nextId, pathDataToSvgD } from './pathEngine';
import { AnchorPoint, PathData, VectorObject } from './types';

export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';
export type QrModuleStyle = 'square' | 'rounded' | 'dots';
export type QrPayloadKind = 'url' | 'wifi' | 'email' | 'phone';

export interface QrPayloadFields {
  text?: string;
  wifiSsid?: string;
  wifiPassword?: string;
  wifiSecurity?: 'WPA' | 'WEP' | 'nopass';
  email?: string;
  subject?: string;
  phone?: string;
}

export interface QrGeneratorOptions {
  text: string;
  errorCorrectionLevel?: QrErrorCorrectionLevel;
  moduleStyle?: QrModuleStyle;
  marginModules?: number;
  fgColor?: string;
  bgColor?: string;
  transparentBg?: boolean;
  x?: number;
  y?: number;
  size?: number;
  layerId: string;
  name?: string;
}

export interface QrGenerationResult {
  objects: VectorObject[];
  rootGroup: VectorObject;
  moduleCount: number;
  version: number;
}

const KAPPA = 0.5522847498;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

export function buildQrPayload(kind: QrPayloadKind, fields: QrPayloadFields): string {
  if (kind === 'wifi') {
    const sec = fields.wifiSecurity ?? 'WPA';
    const ssid = escapeWifiField((fields.wifiSsid ?? '').trim() || 'StudioGuest');
    const pass = sec === 'nopass' ? '' : escapeWifiField(fields.wifiPassword ?? '');
    return `WIFI:T:${sec};S:${ssid};P:${pass};;`;
  }
  if (kind === 'email') {
    const addr = (fields.email ?? '').trim() || 'hello@vectormaster.studio';
    const subj = (fields.subject ?? '').trim();
    return subj ? `mailto:${addr}?subject=${encodeURIComponent(subj)}` : `mailto:${addr}`;
  }
  if (kind === 'phone') {
    const tel = (fields.phone ?? '').trim().replace(/\s+/g, '') || '+15550100';
    return `tel:${tel}`;
  }
  return (fields.text ?? '').trim() || 'https://vectormaster.studio';
}

export function getQrMatrix(
  text: string,
  errorCorrectionLevel: QrErrorCorrectionLevel = 'M'
): {
  size: number;
  version: number;
  isDark: (row: number, col: number) => boolean;
} {
  const safePayload = text && text.trim().length > 0 ? text.trim() : 'https://vectormaster.studio';
  const qr = QRCode.create(safePayload, { errorCorrectionLevel });
  const size = qr.modules.size;
  return {
    size,
    version: qr.version,
    isDark: (row: number, col: number) => Boolean(qr.modules.get(row, col)),
  };
}

function makeRectPathData(x: number, y: number, w: number, h: number): PathData {
  const x0 = round2(x);
  const y0 = round2(y);
  const x1 = round2(x + w);
  const y1 = round2(y + h);
  return {
    closed: true,
    points: [
      { id: nextId('qp'), x: x0, y: y0, pointType: 'corner' },
      { id: nextId('qp'), x: x1, y: y0, pointType: 'corner' },
      { id: nextId('qp'), x: x1, y: y1, pointType: 'corner' },
      { id: nextId('qp'), x: x0, y: y1, pointType: 'corner' },
    ],
  };
}

function makeRoundedRectPathData(x: number, y: number, w: number, h: number, radius: number): PathData {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  if (r < 0.05) return makeRectPathData(x, y, w, h);
  const k = round2(r * KAPPA);
  const x0 = round2(x);
  const y0 = round2(y);
  const x1 = round2(x + w);
  const y1 = round2(y + h);
  const pts: AnchorPoint[] = [
    { id: nextId('qp'), x: round2(x0 + r), y: y0, inHandle: { dx: -k, dy: 0 }, pointType: 'smooth' },
    { id: nextId('qp'), x: round2(x1 - r), y: y0, outHandle: { dx: k, dy: 0 }, pointType: 'smooth' },
    { id: nextId('qp'), x: x1, y: round2(y0 + r), inHandle: { dx: 0, dy: -k }, pointType: 'smooth' },
    { id: nextId('qp'), x: x1, y: round2(y1 - r), outHandle: { dx: 0, dy: k }, pointType: 'smooth' },
    { id: nextId('qp'), x: round2(x1 - r), y: y1, inHandle: { dx: k, dy: 0 }, pointType: 'smooth' },
    { id: nextId('qp'), x: round2(x0 + r), y: y1, outHandle: { dx: -k, dy: 0 }, pointType: 'smooth' },
    { id: nextId('qp'), x: x0, y: round2(y1 - r), inHandle: { dx: 0, dy: k }, pointType: 'smooth' },
    { id: nextId('qp'), x: x0, y: round2(y0 + r), outHandle: { dx: 0, dy: -k }, pointType: 'smooth' },
  ];
  return { closed: true, points: pts };
}

function makeCirclePathData(cx: number, cy: number, radius: number): PathData {
  const r = Math.max(0.2, radius);
  const k = round2(r * KAPPA);
  const ccx = round2(cx);
  const ccy = round2(cy);
  return {
    closed: true,
    points: [
      { id: nextId('qp'), x: ccx, y: round2(ccy - r), inHandle: { dx: -k, dy: 0 }, outHandle: { dx: k, dy: 0 }, pointType: 'symmetric' },
      { id: nextId('qp'), x: round2(ccx + r), y: ccy, inHandle: { dx: 0, dy: -k }, outHandle: { dx: 0, dy: k }, pointType: 'symmetric' },
      { id: nextId('qp'), x: ccx, y: round2(ccy + r), inHandle: { dx: k, dy: 0 }, outHandle: { dx: -k, dy: 0 }, pointType: 'symmetric' },
      { id: nextId('qp'), x: round2(ccx - r), y: ccy, inHandle: { dx: 0, dy: k }, outHandle: { dx: 0, dy: -k }, pointType: 'symmetric' },
    ],
  };
}

function isInFinderZone(row: number, col: number, matrixSize: number): boolean {
  if (row < 7 && col < 7) return true;
  if (row < 7 && col >= matrixSize - 7) return true;
  if (row >= matrixSize - 7 && col < 7) return true;
  return false;
}

export function buildQrCompoundPaths(
  text: string,
  options: {
    errorCorrectionLevel?: QrErrorCorrectionLevel;
    moduleStyle?: QrModuleStyle;
    marginModules?: number;
    size?: number;
  } = {}
): {
  paths: PathData[];
  moduleCount: number;
  version: number;
  totalSize: number;
} {
  const ecc = options.errorCorrectionLevel ?? 'M';
  const style = options.moduleStyle ?? 'square';
  const marginModules = Math.max(0, Math.min(6, Math.round(options.marginModules ?? 2)));
  const totalSize = Math.max(48, Math.round(options.size ?? 220));

  const matrix = getQrMatrix(text, ecc);
  const n = matrix.size;
  const totalGridModules = n + marginModules * 2;
  const modSize = totalSize / totalGridModules;
  const paths: PathData[] = [];

  if (style === 'square') {
    // Merge horizontal dark runs per row into crisp rectangles to eliminate seam hairlines
    for (let r = 0; r < n; r++) {
      let c = 0;
      while (c < n) {
        if (!matrix.isDark(r, c)) {
          c += 1;
          continue;
        }
        const startC = c;
        while (c < n && matrix.isDark(r, c)) {
          c += 1;
        }
        const runLen = c - startC;
        const px = (marginModules + startC) * modSize;
        const py = (marginModules + r) * modSize;
        paths.push(makeRectPathData(px, py, runLen * modSize, modSize));
      }
    }
  } else {
    // 1. Crisp Finder Eyes (Top-Left, Top-Right, Bottom-Left) using evenodd outer + cutout hole
    const finderOrigins: Array<[number, number]> = [
      [0, 0],
      [0, n - 7],
      [n - 7, 0],
    ];
    for (const [fr, fc] of finderOrigins) {
      const fx = (marginModules + fc) * modSize;
      const fy = (marginModules + fr) * modSize;
      const outerRadius = style === 'dots' ? modSize * 2.1 : modSize * 1.4;
      const holeRadius = style === 'dots' ? modSize * 1.5 : modSize * 0.9;
      const eyeRadius = style === 'dots' ? modSize * 1.5 : modSize * 0.7;

      // Outer 7x7 ring with 5x5 cutout (evenodd punches inner white border cleanly)
      paths.push(makeRoundedRectPathData(fx, fy, 7 * modSize, 7 * modSize, outerRadius));
      paths.push(makeRoundedRectPathData(fx + modSize, fy + modSize, 5 * modSize, 5 * modSize, holeRadius));
      // Center 3x3 eye
      if (style === 'dots') {
        paths.push(makeCirclePathData(fx + 3.5 * modSize, fy + 3.5 * modSize, 1.5 * modSize));
      } else {
        paths.push(makeRoundedRectPathData(fx + 2 * modSize, fy + 2 * modSize, 3 * modSize, 3 * modSize, eyeRadius));
      }
    }

    // 2. Data & Timing & Alignment Modules outside finder zones
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (isInFinderZone(r, c, n)) continue;
        if (!matrix.isDark(r, c)) continue;
        const px = (marginModules + c) * modSize;
        const py = (marginModules + r) * modSize;
        if (style === 'dots') {
          paths.push(makeCirclePathData(px + modSize / 2, py + modSize / 2, modSize * 0.43));
        } else {
          const inset = modSize * 0.06;
          const mSide = modSize - inset * 2;
          paths.push(makeRoundedRectPathData(px + inset, py + inset, mSide, mSide, mSide * 0.34));
        }
      }
    }
  }

  return { paths, moduleCount: n, version: matrix.version, totalSize };
}

export function generateVectorQrObjects(options: QrGeneratorOptions): QrGenerationResult {
  const size = Math.max(48, Math.round(options.size ?? 220));
  const x = Math.round(options.x ?? 120);
  const y = Math.round(options.y ?? 120);
  const fgColor = options.fgColor || '#0F172A';
  const bgColor = options.bgColor || '#FFFFFF';
  const transparentBg = Boolean(options.transparentBg);
  const style = options.moduleStyle ?? 'square';
  const ecc = options.errorCorrectionLevel ?? 'M';

  const { paths, moduleCount, version } = buildQrCompoundPaths(options.text, {
    errorCorrectionLevel: ecc,
    moduleStyle: style,
    marginModules: options.marginModules ?? 2,
    size,
  });

  const grpId = nextId('grp');
  const children: VectorObject[] = [];

  if (!transparentBg) {
    const bgCorner = style === 'square' ? 0 : Math.max(6, Math.round(size * 0.045));
    const bgRect = createVectorObject('rect', options.layerId, {
      name: 'QR Background',
      parentId: grpId,
      x: 0,
      y: 0,
      width: size,
      height: size,
      rx: bgCorner,
      ry: bgCorner,
      fill: createDefaultFill({ color: bgColor }),
      stroke: createDefaultStroke({ type: 'none', width: 0 }),
    });
    children.push(bgRect);
  }

  const qrModulesPath = createVectorObject('path', options.layerId, {
    name: 'QR Vector Modules',
    parentId: grpId,
    x: 0,
    y: 0,
    width: size,
    height: size,
    isCompoundPath: true,
    compoundPaths: paths,
    pathData: paths[0],
    fill: createDefaultFill({ color: fgColor }),
    stroke: createDefaultStroke({ type: 'none', width: 0 }),
  });
  children.push(qrModulesPath);

  const label = options.name ?? `QR Code (${moduleCount}×${moduleCount})`;
  const rootGroup = createVectorObject('group', options.layerId, {
    id: grpId,
    name: label,
    x,
    y,
    width: size,
    height: size,
    fill: createDefaultFill({ type: 'none' }),
    stroke: createDefaultStroke({ type: 'none', width: 0 }),
    childrenIds: children.map((c) => c.id),
  });

  return {
    objects: [rootGroup, ...children],
    rootGroup,
    moduleCount,
    version,
  };
}

export function generateQrPreviewSvgData(options: {
  text: string;
  errorCorrectionLevel?: QrErrorCorrectionLevel;
  moduleStyle?: QrModuleStyle;
  marginModules?: number;
  size?: number;
}): {
  d: string;
  moduleCount: number;
  version: number;
  size: number;
} {
  const size = Math.max(80, Math.round(options.size ?? 220));
  const { paths, moduleCount, version } = buildQrCompoundPaths(options.text, {
    errorCorrectionLevel: options.errorCorrectionLevel ?? 'M',
    moduleStyle: options.moduleStyle ?? 'square',
    marginModules: options.marginModules ?? 2,
    size,
  });
  return {
    d: paths.map(pathDataToSvgD).join(' '),
    moduleCount,
    version,
    size,
  };
}
