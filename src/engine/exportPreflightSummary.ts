import type { Artboard, VectorDocument } from './types';

export type PreflightIssueKind = 'bleed' | 'low-res-image' | 'transparency' | 'overprint' | 'missing-font';

export interface PreflightIssueItem {
  id: string;
  objectId: string;
  objectName: string;
  kind: PreflightIssueKind;
  severity: 'warn' | 'info';
  detail: string;
}

export interface ExportPreflightReport {
  bleedCount: number;
  lowResImageCount: number;
  transparencyCount: number;
  overprintCount: number;
  missingFontCount: number;
  totalWarnings: number;
  issues: PreflightIssueItem[];
}

export interface AnalyzeExportPreflightOptions {
  artboard: Artboard | null | undefined;
  targetDpi: number;
  includeBleed: boolean;
  /** Optional lowercase list of available custom/loaded font families */
  knownFontFamilies?: string[];
}

const DEFAULT_CSS_FONTS = new Set([
  'inter',
  'arial',
  'helvetica',
  'times new roman',
  'georgia',
  'courier new',
  'verdana',
  'trebuchet ms',
  'roboto',
  'poppins',
  'montserrat',
  'playfair display',
  'lato',
  'open sans',
  'jetbrains mono',
  'noto sans',
  'noto sans bengali',
  'hind siliguri',
  'noto serif bengali',
  'sans-serif',
  'serif',
  'monospace',
]);

/**
 * Computes effective placed DPI for a raster image object relative to 72pt/96px-per-inch artboard coordinates.
 * Uses 96 CSS px per inch as the studio coordinate baseline.
 */
export function computeEffectiveImageDpi(
  naturalWidth: number,
  naturalHeight: number,
  placedWidthPx: number,
  placedHeightPx: number
): number {
  if (placedWidthPx <= 0 || placedHeightPx <= 0 || naturalWidth <= 0 || naturalHeight <= 0) {
    return 0;
  }
  const dpiX = naturalWidth / (placedWidthPx / 96);
  const dpiY = naturalHeight / (placedHeightPx / 96);
  return Math.round(Math.min(dpiX, dpiY));
}

export function analyzeExportPreflight(
  doc: VectorDocument,
  options: AnalyzeExportPreflightOptions
): ExportPreflightReport {
  const { artboard, targetDpi, includeBleed, knownFontFamilies = [] } = options;
  const issues: PreflightIssueItem[] = [];
  const visibleLayers = new Set(doc.layers.filter((l) => l.visible).map((l) => l.id));
  const bleedPx = Math.max(0, doc.bleed ?? 0);
  const fontSet = new Set(DEFAULT_CSS_FONTS);
  for (const f of knownFontFamilies) fontSet.add(f.trim().toLowerCase());

  let bleedCount = 0;
  let lowResImageCount = 0;
  let transparencyCount = 0;
  let overprintCount = 0;
  let missingFontCount = 0;

  for (const obj of Object.values(doc.objects)) {
    if (!obj.visible || !visibleLayers.has(obj.layerId)) continue;
    const name = obj.name || obj.id;

    // 1. Bleed / Trim edge overflow check (relative to active artboard)
    if (artboard && obj.width > 0 && obj.height > 0) {
      const ox1 = obj.x;
      const oy1 = obj.y;
      const ox2 = obj.x + obj.width;
      const oy2 = obj.y + obj.height;
      const ax1 = artboard.x;
      const ay1 = artboard.y;
      const ax2 = artboard.x + artboard.width;
      const ay2 = artboard.y + artboard.height;

      const overlapsArtboard = ox2 > ax1 && ox1 < ax2 && oy2 > ay1 && oy1 < ay2;
      const crossesTrimEdge =
        overlapsArtboard && (ox1 < ax1 || oy1 < ay1 || ox2 > ax2 || oy2 > ay2);

      if (crossesTrimEdge) {
        const clearsBleed =
          includeBleed &&
          bleedPx > 0 &&
          (ox1 >= ax1 - bleedPx ? ox1 <= ax1 : true) &&
          (ox1 < ax1 ? ax1 - ox1 >= bleedPx : true) &&
          (oy1 < ay1 ? ay1 - oy1 >= bleedPx : true) &&
          (ox2 > ax2 ? ox2 - ax2 >= bleedPx : true) &&
          (oy2 > ay2 ? oy2 - ay2 >= bleedPx : true);

        if (!clearsBleed) {
          bleedCount += 1;
          issues.push({
            id: `bleed_${obj.id}`,
            objectId: obj.id,
            objectName: name,
            kind: 'bleed',
            severity: 'warn',
            detail:
              !includeBleed || bleedPx <= 0
                ? 'Crosses trim edge without bleed enabled'
                : `Stops short of ${bleedPx}px bleed box`,
          });
        }
      }
    }

    // 2. Low-resolution raster image check
    if (obj.type === 'image' && obj.linkInfo?.dimensions) {
      const { width: natW, height: natH } = obj.linkInfo.dimensions;
      const effDpi = computeEffectiveImageDpi(natW, natH, obj.width, obj.height);
      const minThreshold = targetDpi >= 300 ? 150 : Math.min(72, targetDpi);
      if (effDpi > 0 && effDpi < minThreshold) {
        lowResImageCount += 1;
        issues.push({
          id: `dpi_${obj.id}`,
          objectId: obj.id,
          objectName: name,
          kind: 'low-res-image',
          severity: 'warn',
          detail: `${effDpi} DPI placed (target ${targetDpi} DPI)`,
        });
      }
    }

    // 3. Transparency / non-normal blend mode notice
    const hasOpacity = (obj.opacity ?? 1) < 0.999;
    const hasBlend = Boolean(obj.blendMode && obj.blendMode !== 'normal');
    if (hasOpacity || hasBlend) {
      transparencyCount += 1;
      issues.push({
        id: `trans_${obj.id}`,
        objectId: obj.id,
        objectName: name,
        kind: 'transparency',
        severity: 'info',
        detail: [
          hasOpacity ? `${Math.round((obj.opacity ?? 1) * 100)}% opacity` : null,
          hasBlend ? `${obj.blendMode} blend` : null,
        ]
          .filter(Boolean)
          .join(' · '),
      });
    }

    // 4. Overprint notice
    if (obj.overprintFill || obj.overprintStroke) {
      overprintCount += 1;
      issues.push({
        id: `op_${obj.id}`,
        objectId: obj.id,
        objectName: name,
        kind: 'overprint',
        severity: 'info',
        detail: [
          obj.overprintFill ? 'Overprint fill' : null,
          obj.overprintStroke ? 'Overprint stroke' : null,
        ]
          .filter(Boolean)
          .join(' · '),
      });
    }

    // 5. Unrecognized / non-bundled font check
    if (obj.type === 'text' && obj.fontFamily?.trim()) {
      const fam = obj.fontFamily.trim().split(',')[0].replace(/['"]/g, '').trim();
      if (fam && !fontSet.has(fam.toLowerCase()) && !/bengali|siliguri/i.test(fam)) {
        missingFontCount += 1;
        issues.push({
          id: `font_${obj.id}`,
          objectId: obj.id,
          objectName: name,
          kind: 'missing-font',
          severity: 'warn',
          detail: `Font "${fam}" may substitute on export`,
        });
      }
    }
  }

  const totalWarnings = bleedCount + lowResImageCount + missingFontCount;
  return {
    bleedCount,
    lowResImageCount,
    transparencyCount,
    overprintCount,
    missingFontCount,
    totalWarnings,
    issues,
  };
}

export interface FormatPreflightReportOptions {
  artboardName?: string;
  artboardWidth?: number;
  artboardHeight?: number;
  format?: string;
  targetDpi: number;
  includeBleed: boolean;
  gamutOutOfGamutCount?: number;
  generatedAtIso?: string;
}

/**
 * Formats an export preflight report into a structured JSON handoff document
 * suitable for clipboard copy or file download.
 */
export function formatPreflightReportJson(
  docName: string,
  report: ExportPreflightReport,
  options: FormatPreflightReportOptions
): string {
  const payload = {
    schema: 'vector-master-preflight-v1',
    generatedAt: options.generatedAtIso ?? new Date().toISOString(),
    document: docName || 'Untitled',
    artboard: options.artboardName
      ? {
          name: options.artboardName,
          width: options.artboardWidth ?? null,
          height: options.artboardHeight ?? null,
        }
      : null,
    exportSettings: {
      format: options.format ?? 'pdf',
      targetDpi: options.targetDpi,
      includeBleed: options.includeBleed,
    },
    summary: {
      totalWarnings: report.totalWarnings,
      bleedCount: report.bleedCount,
      lowResImageCount: report.lowResImageCount,
      missingFontCount: report.missingFontCount,
      transparencyCount: report.transparencyCount,
      overprintCount: report.overprintCount,
      cmykOutOfGamutCount: options.gamutOutOfGamutCount ?? 0,
    },
    issues: report.issues.map((item) => ({
      id: item.id,
      objectId: item.objectId,
      objectName: item.objectName,
      kind: item.kind,
      severity: item.severity,
      detail: item.detail,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export interface PrintReadinessScore {
  score: number;
  label: 'Ready' | 'Review' | 'Action Needed';
}

/**
 * Computes a deterministic 0-100 print readiness score from preflight and CMYK gamut counts.
 */
export function computePrintReadinessScore(
  report: Pick<
    ExportPreflightReport,
    'bleedCount' | 'lowResImageCount' | 'missingFontCount' | 'transparencyCount' | 'overprintCount'
  >,
  gamutOutOfGamutCount = 0
): PrintReadinessScore {
  const penalty =
    report.bleedCount * 12 +
    report.lowResImageCount * 18 +
    report.missingFontCount * 15 +
    Math.min(20, gamutOutOfGamutCount * 4) +
    Math.min(6, report.transparencyCount * 1) +
    Math.min(4, report.overprintCount * 1);
  const score = Math.max(0, Math.min(100, 100 - penalty));
  const label: PrintReadinessScore['label'] =
    score >= 90 ? 'Ready' : score >= 70 ? 'Review' : 'Action Needed';
  return { score, label };
}


