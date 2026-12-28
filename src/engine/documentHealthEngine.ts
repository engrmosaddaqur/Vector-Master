import { VectorDocument } from './types';

export type HealthSeverity = 'error' | 'warning' | 'info';

export interface DocumentHealthIssue {
  id: string;
  severity: HealthSeverity;
  category: 'image' | 'path' | 'font' | 'geometry' | 'size';
  objectId?: string;
  message: string;
}

export interface DocumentHealthReport {
  objectCount: number;
  layerCount: number;
  artboardCount: number;
  totalAnchorPoints: number;
  embeddedAssetBytes: number;
  issues: DocumentHealthIssue[];
  score: number; // 0..100 health score
}

const HIGH_POINT_THRESHOLD = 400;
const OVERSIZED_DATA_URL_BYTES = 2 * 1024 * 1024; // 2 MB

/**
 * Runs a fast, offline-safe structural health audit on a VectorDocument.
 * Flags broken/empty image sources, extreme anchor-point paths, oversized
 * embedded assets, zero-area visible geometry, and empty font families.
 */
export function analyzeDocumentHealth(doc: VectorDocument): DocumentHealthReport {
  const issues: DocumentHealthIssue[] = [];
  let totalAnchorPoints = 0;
  let embeddedAssetBytes = 0;

  for (const obj of Object.values(doc.objects)) {
    if (!obj.visible) continue;

    // 1. Image source checks
    if (obj.type === 'image') {
      const src = (obj.src || '').trim();
      if (!src) {
        issues.push({
          id: `img_missing_${obj.id}`,
          severity: 'error',
          category: 'image',
          objectId: obj.id,
          message: `Image "${obj.name || obj.id}" has an empty source URL.`,
        });
      } else if (src.startsWith('data:')) {
        const approxBytes = Math.round((src.length * 3) / 4);
        embeddedAssetBytes += approxBytes;
        if (approxBytes > OVERSIZED_DATA_URL_BYTES) {
          issues.push({
            id: `img_large_${obj.id}`,
            severity: 'warning',
            category: 'size',
            objectId: obj.id,
            message: `Embedded image "${obj.name || obj.id}" is ${(approxBytes / (1024 * 1024)).toFixed(1)} MB; consider optimizing for faster saves.`,
          });
        }
      }
    }

    // 2. Path complexity checks
    const pts = obj.pathData?.points?.length ?? 0;
    const compoundPts = (obj.compoundPaths ?? []).reduce((sum, p) => sum + (p.points?.length ?? 0), 0);
    const objPoints = pts + compoundPts;
    totalAnchorPoints += objPoints;
    if (objPoints > HIGH_POINT_THRESHOLD) {
      issues.push({
        id: `path_heavy_${obj.id}`,
        severity: 'warning',
        category: 'path',
        objectId: obj.id,
        message: `Path "${obj.name || obj.id}" has ${objPoints} anchor points; Simplify can improve responsiveness.`,
      });
    }

    // 3. Text font checks
    if (obj.type === 'text') {
      if (!obj.fontFamily || !obj.fontFamily.trim()) {
        issues.push({
          id: `font_missing_${obj.id}`,
          severity: 'warning',
          category: 'font',
          objectId: obj.id,
          message: `Text "${obj.name || obj.id}" has no font family specified.`,
        });
      }
    }

    // 4. Zero-area visible shapes (excluding lines)
    if (obj.type !== 'line' && obj.type !== 'group' && obj.type !== 'path') {
      if (!Number.isFinite(obj.width) || !Number.isFinite(obj.height) || obj.width <= 0 || obj.height <= 0) {
        issues.push({
          id: `geom_zero_${obj.id}`,
          severity: 'info',
          category: 'geometry',
          objectId: obj.id,
          message: `Object "${obj.name || obj.id}" has zero or invalid dimensions.`,
        });
      }
    }
  }

  let penalty = 0;
  for (const issue of issues) {
    if (issue.severity === 'error') penalty += 15;
    else if (issue.severity === 'warning') penalty += 6;
    else penalty += 2;
  }

  return {
    objectCount: Object.keys(doc.objects).length,
    layerCount: doc.layers.length,
    artboardCount: doc.artboards.length,
    totalAnchorPoints,
    embeddedAssetBytes,
    issues,
    score: Math.max(0, 100 - penalty),
  };
}
