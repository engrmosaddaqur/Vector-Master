import type { SwatchesFile, VmPackDocument, VmPackManifest } from '../engine/vmpack.types';
import { exportArtboardToSvg, type EmbeddedAssetPayload } from './svgExporter';
import { exportArtboardToRaster, type RasterFormat } from './rasterExporter';
import { exportDocumentToPdf, type PdfExportOptions } from './pdfExporter';
import { PdfLibWriterAdapter, createPdfRasterFallbackRenderer } from './pdfLibWriter';

export type ExportWorkerRequest =
  | {
      id: string;
      kind: 'svg';
      doc: VmPackDocument;
      swatches: SwatchesFile;
      manifest?: VmPackManifest;
      assets: Record<string, EmbeddedAssetPayload>;
      artboardId?: string;
      includeBleed: boolean;
      clipToArtboard: boolean;
    }
  | {
      id: string;
      kind: 'raster';
      doc: VmPackDocument;
      swatches: SwatchesFile;
      assets: Record<string, EmbeddedAssetPayload>;
      artboardId?: string;
      format: RasterFormat;
      scale: number;
      quality?: number;
      includeBleed: boolean;
      clipToArtboard: boolean;
      transparentBg: boolean;
      backgroundHex?: string;
      maxPixels?: number;
    }
  | {
      id: string;
      kind: 'pdf';
      doc: VmPackDocument;
      swatches: SwatchesFile;
      assets: Record<string, EmbeddedAssetPayload>;
      options: PdfExportOptions;
      useRasterFallback?: boolean;
      outlineBengaliWithHarfBuzz?: boolean;
    };

export type ExportWorkerResponse =
  | {
      id: string;
      ok: true;
      kind: 'svg';
      svg: string;
      warnings: string[];
    }
  | {
      id: string;
      ok: true;
      kind: 'raster';
      bytes: Uint8Array;
      mimeType: string;
      width: number;
      height: number;
      clamped: boolean;
      warnings: string[];
    }
  | {
      id: string;
      ok: true;
      kind: 'pdf';
      bytes: Uint8Array;
    }
  | {
      id: string;
      ok: false;
      error: string;
    };

export async function executeExportJob(req: ExportWorkerRequest): Promise<ExportWorkerResponse> {
  try {
    const assetLookup = (assetRefId: string) => req.assets[assetRefId];

    if (req.kind === 'svg') {
      const warnings: string[] = [];
      const svg = exportArtboardToSvg(req.doc, req.swatches, {
        artboardId: req.artboardId,
        includeBleed: req.includeBleed,
        clipToArtboard: req.clipToArtboard,
        manifest: req.manifest,
        resolveRasterAsset: assetLookup,
        onWarning: (w) => warnings.push(w),
      });
      return { id: req.id, ok: true, kind: 'svg', svg, warnings };
    }

    if (req.kind === 'raster') {
      const warnings: string[] = [];
      const res = await exportArtboardToRaster(req.doc, req.swatches, {
        artboardId: req.artboardId,
        format: req.format,
        scale: req.scale,
        quality: req.quality,
        includeBleed: req.includeBleed,
        clipToArtboard: req.clipToArtboard,
        transparentBg: req.transparentBg,
        backgroundColor: req.backgroundHex,
        maxPixels: req.maxPixels,
        onWarning: (w) => warnings.push(w),
      });
      const buf = new Uint8Array(await res.blob.arrayBuffer());
      return {
        id: req.id,
        ok: true,
        kind: 'raster',
        bytes: buf,
        mimeType: res.blob.type || (req.format === 'webp' ? 'image/webp' : 'image/png'),
        width: res.width,
        height: res.height,
        clamped: res.scaleUsed < req.scale,
        warnings,
      };
    }

    const writer = new PdfLibWriterAdapter({
      resolveRasterAsset: assetLookup,
      outlineBengaliWithHarfBuzz: req.outlineBengaliWithHarfBuzz ?? true,
      renderPageRasterFallback: req.useRasterFallback
        ? createPdfRasterFallbackRenderer(req.doc, { resolveRasterAsset: assetLookup })
        : undefined,
    });
    const bytes = await exportDocumentToPdf(req.doc, req.swatches, req.options, writer);
    return { id: req.id, ok: true, kind: 'pdf', bytes };
  } catch (err) {
    return {
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Export job failed.',
    };
  }
}

// Worker runtime listener (only active inside a Web Worker global scope)
const workerSelf = globalThis as unknown as {
  onmessage?: ((ev: MessageEvent<ExportWorkerRequest>) => void) | null;
  postMessage?: (message: ExportWorkerResponse, transfer?: Transferable[]) => void;
  importScripts?: unknown;
};

if (
  typeof window === 'undefined' &&
  typeof workerSelf.postMessage === 'function' &&
  typeof globalThis.process === 'undefined'
) {
  workerSelf.onmessage = (ev: MessageEvent<ExportWorkerRequest>) => {
    void executeExportJob(ev.data).then((res) => {
      const transfers: Transferable[] = [];
      if (res.ok && (res.kind === 'pdf' || res.kind === 'raster')) {
        transfers.push(res.bytes.buffer);
      }
      workerSelf.postMessage?.(res, transfers);
    });
  };
}
