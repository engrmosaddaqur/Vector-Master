import type {
  Artboard,
  ColorValue,
  LayerNode,
  PaintRef,
  PathCommand,
  PathNode,
  RasterNode,
  SceneNode,
  SwatchesFile,
  SwatchItem,
  TextNode,
  Transform2D,
  VmPackDocument,
  VmPackManifest,
} from '../engine/vmpack.types';

export interface SvgExportOptions {
  artboardId?: string;          // defaults to first artboard
  includeBleed: boolean;        // true expands viewBox with bleed
  clipToArtboard: boolean;      // true applies <clipPath>
  precision?: number;           // default 2 decimals
  minify?: boolean;             // true collapses inter-tag whitespace
  includeHiddenLayers?: boolean;
  backgroundColor?: string;     // e.g. "#FFFFFF", omit for transparent
}

export interface EmbeddedAssetPayload {
  mimeType: string;
  base64: string; // raw base64 without "data:...;base64," prefix
}

export type RasterAssetLookup = (assetRefId: string) => EmbeddedAssetPayload | undefined;

export interface SvgExportOptionsExtended extends SvgExportOptions {
  manifest?: VmPackManifest;
  resolveRasterAsset?: RasterAssetLookup;
  onWarning?: (warning: string) => void;
  /** Default true when resolveRasterAsset is provided; set false to emit external asset href */
  embedRasterAsBase64?: boolean;
}

function round(n: number, precision: number): string {
  const factor = Math.pow(10, precision);
  const val = Math.round(n * factor) / factor;
  return Object.is(val, -0) ? '0' : String(val);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colorToCss(color: ColorValue): { css: string; opacity: number } {
  const alpha = Math.max(0, Math.min(1, color.alpha ?? 1));
  if (color.hex) {
    return { css: color.hex, opacity: alpha };
  }
  if (color.rgba) {
    const [r, g, b, a] = color.rgba;
    const hex = `#${[r, g, b]
      .map((c) =>
        Math.round(Math.max(0, Math.min(1, c)) * 255)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')}`;
    return { css: hex, opacity: Math.max(0, Math.min(1, a * alpha)) };
  }
  if (color.cmyk) {
    // sRGB approximation fallback for SVG preview
    const [c, m, y, k] = color.cmyk.map((v) => v / 100);
    const r = Math.round(255 * (1 - c) * (1 - k));
    const g = Math.round(255 * (1 - m) * (1 - k));
    const b = Math.round(255 * (1 - y) * (1 - k));
    return {
      css: `rgb(${r},${g},${b})`,
      opacity: alpha,
    };
  }
  return { css: '#000000', opacity: alpha };
}

function formatTransform(t: Transform2D, precision: number): string {
  const parts: string[] = [];
  if (t.tx !== 0 || t.ty !== 0) {
    parts.push(`translate(${round(t.tx, precision)} ${round(t.ty, precision)})`);
  }
  if (t.rotationDeg !== 0) {
    parts.push(`rotate(${round(t.rotationDeg, precision)})`);
  }
  if (t.sx !== 1 || t.sy !== 1) {
    parts.push(`scale(${round(t.sx, precision)} ${round(t.sy, precision)})`);
  }
  return parts.join(' ');
}

function pathCommandsToD(commands: PathCommand[], precision: number): string {
  const tokens: string[] = [];
  for (const cmd of commands) {
    if (cmd.op === 'M' || cmd.op === 'L') {
      tokens.push(`${cmd.op}${round(cmd.x, precision)} ${round(cmd.y, precision)}`);
    } else if (cmd.op === 'C') {
      tokens.push(
        `C${round(cmd.x1, precision)} ${round(cmd.y1, precision)} ` +
          `${round(cmd.x2, precision)} ${round(cmd.y2, precision)} ` +
          `${round(cmd.x, precision)} ${round(cmd.y, precision)}`
      );
    } else if (cmd.op === 'Z') {
      tokens.push('Z');
    }
  }
  return tokens.join(' ');
}

function buildSwatchMap(swatches: SwatchesFile): Map<string, SwatchItem> {
  const map = new Map<string, SwatchItem>();
  for (const group of swatches.groups ?? []) {
    for (const item of group.items ?? []) {
      map.set(item.id, item);
    }
  }
  return map;
}

class SvgDefsBuilder {
  private readonly gradients = new Map<string, string>();
  private readonly clipPaths = new Map<string, string>();

  constructor(
    private readonly swatchMap: Map<string, SwatchItem>,
    private readonly precision: number
  ) {}

  registerClipRect(id: string, x: number, y: number, w: number, h: number): void {
    const p = this.precision;
    this.clipPaths.set(
      id,
      `<clipPath id="${escapeXml(id)}"><rect x="${round(x, p)}" y="${round(y, p)}" width="${round(w, p)}" height="${round(h, p)}"/></clipPath>`
    );
  }

  resolvePaint(paint: PaintRef | undefined): { value: string; opacity?: number } {
    if (!paint || paint.type === 'none') {
      return { value: 'none' };
    }
    if (paint.type === 'color') {
      const { css, opacity } = colorToCss(paint.color);
      return { value: css, opacity: opacity < 1 ? opacity : undefined };
    }

    // swatchRef
    const swatch = this.swatchMap.get(paint.refId);
    if (!swatch) {
      return { value: 'none' };
    }
    if (swatch.type === 'solid') {
      const { css, opacity } = colorToCss(swatch.color);
      return { value: css, opacity: opacity < 1 ? opacity : undefined };
    }

    // linearGradient / radialGradient (deduplicated)
    const gradId = `vm_grad_${swatch.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    if (!this.gradients.has(gradId)) {
      this.gradients.set(gradId, this.buildGradientDef(gradId, swatch));
    }
    return { value: `url(#${gradId})` };
  }

  private buildGradientDef(
    gradId: string,
    swatch: Extract<SwatchItem, { type: 'linearGradient' | 'radialGradient' }>
  ): string {
    const p = this.precision;
    const stopsXml = swatch.stops
      .map((s) => {
        const { css, opacity } = colorToCss(s.color);
        const offsetPct = `${round(Math.max(0, Math.min(1, s.offset)) * 100, p)}%`;
        const opAttr = opacity < 1 ? ` stop-opacity="${round(opacity, 3)}"` : '';
        return `<stop offset="${offsetPct}" stop-color="${escapeXml(css)}"${opAttr}/>`;
      })
      .join('');

    if (swatch.type === 'linearGradient') {
      const rad = ((swatch.angleDeg ?? 0) * Math.PI) / 180;
      const x1 = 50 - Math.cos(rad) * 50;
      const y1 = 50 - Math.sin(rad) * 50;
      const x2 = 50 + Math.cos(rad) * 50;
      const y2 = 50 + Math.sin(rad) * 50;
      return `<linearGradient id="${escapeXml(gradId)}" x1="${round(x1, p)}%" y1="${round(y1, p)}%" x2="${round(x2, p)}%" y2="${round(y2, p)}%">${stopsXml}</linearGradient>`;
    }

    return `<radialGradient id="${escapeXml(gradId)}" cx="50%" cy="50%" r="50%">${stopsXml}</radialGradient>`;
  }

  render(): string {
    const all = [...this.clipPaths.values(), ...this.gradients.values()];
    return all.length > 0 ? `<defs>${all.join('')}</defs>` : '';
  }
}

function renderPathNode(
  node: PathNode,
  defs: SvgDefsBuilder,
  precision: number
): string {
  const fill = defs.resolvePaint(node.appearance.fill);
  const stroke = node.appearance.stroke
    ? defs.resolvePaint(node.appearance.stroke.color)
    : { value: 'none' };

  const attrs: string[] = [
    `id="${escapeXml(node.id)}"`,
    `d="${pathCommandsToD(node.geometry.commands, precision)}"`,
    `fill="${escapeXml(fill.value)}"`,
  ];

  if (fill.opacity !== undefined) attrs.push(`fill-opacity="${round(fill.opacity, 3)}"`);
  if (node.geometry.fillRule) attrs.push(`fill-rule="${node.geometry.fillRule}"`);

  if (node.appearance.stroke && stroke.value !== 'none') {
    const st = node.appearance.stroke;
    attrs.push(`stroke="${escapeXml(stroke.value)}"`);
    attrs.push(`stroke-width="${round(st.width, precision)}"`);
    attrs.push(`stroke-linecap="${st.cap}"`);
    attrs.push(`stroke-linejoin="${st.join}"`);
    if (stroke.opacity !== undefined) attrs.push(`stroke-opacity="${round(stroke.opacity, 3)}"`);
    if (st.miterLimit !== undefined) attrs.push(`stroke-miterlimit="${round(st.miterLimit, precision)}"`);
    if (st.dashArray?.length) {
      attrs.push(`stroke-dasharray="${st.dashArray.map((n) => round(n, precision)).join(' ')}"`);
      if (st.dashOffset !== undefined) attrs.push(`stroke-dashoffset="${round(st.dashOffset, precision)}"`);
    }
  } else {
    attrs.push(`stroke="none"`);
  }

  if (node.opacity < 1) attrs.push(`opacity="${round(node.opacity, 3)}"`);
  if (node.blendMode !== 'normal') attrs.push(`style="mix-blend-mode:${node.blendMode}"`);
  const tr = formatTransform(node.transform, precision);
  if (tr) attrs.push(`transform="${tr}"`);

  return `<path ${attrs.join(' ')}/>`;
}

function renderTextNode(
  node: TextNode,
  defs: SvgDefsBuilder,
  precision: number
): string {
  const fill = defs.resolvePaint(node.appearance.fill);
  const anchor =
    node.text.align === 'center' ? 'middle' : node.text.align === 'right' ? 'end' : 'start';

  const attrs: string[] = [
    `id="${escapeXml(node.id)}"`,
    `font-family="${escapeXml(node.text.fontFamily)}"`,
    `font-size="${round(node.text.fontSize, precision)}"`,
    `text-anchor="${anchor}"`,
    `fill="${escapeXml(fill.value)}"`,
  ];

  if (fill.opacity !== undefined) attrs.push(`fill-opacity="${round(fill.opacity, 3)}"`);
  if (node.text.letterSpacing !== undefined) {
    attrs.push(`letter-spacing="${round(node.text.letterSpacing, precision)}"`);
  }
  if (node.opacity < 1) attrs.push(`opacity="${round(node.opacity, 3)}"`);
  const tr = formatTransform(node.transform, precision);
  if (tr) attrs.push(`transform="${tr}"`);

  return `<text ${attrs.join(' ')}>${escapeXml(node.text.content)}</text>`;
}

function renderRasterNode(
  node: RasterNode,
  options: SvgExportOptionsExtended,
  precision: number
): string {
  const manifestAsset = options.manifest?.assets.find((a) => a.id === node.assetRefId);

  if (options.embedRasterAsBase64 === false) {
    if (!manifestAsset?.path) {
      options.onWarning?.(
        `Missing manifest asset path for assetRefId "${node.assetRefId}" on node "${node.id}".`
      );
      return '';
    }
    const attrs: string[] = [
      `id="${escapeXml(node.id)}"`,
      `x="0"`,
      `y="0"`,
      `width="${round(node.naturalWidth, precision)}"`,
      `height="${round(node.naturalHeight, precision)}"`,
      `href="${escapeXml(manifestAsset.path)}"`,
    ];
    if (node.opacity < 1) attrs.push(`opacity="${round(node.opacity, 3)}"`);
    if (node.blendMode !== 'normal') attrs.push(`style="mix-blend-mode:${node.blendMode}"`);
    const tr = formatTransform(node.transform, precision);
    if (tr) attrs.push(`transform="${tr}"`);
    return `<image ${attrs.join(' ')}/>`;
  }

  const payload = options.resolveRasterAsset?.(node.assetRefId);
  const mimeType = payload?.mimeType ?? manifestAsset?.mimeType ?? 'image/png';

  if (!payload?.base64) {
    options.onWarning?.(
      `Missing embedded raster payload for assetRefId "${node.assetRefId}" on node "${node.id}".`
    );
    return '';
  }

  const cleanBase64 = payload.base64.replace(/^data:[^;]+;base64,/, '').trim();
  const dataUri = `data:${mimeType};base64,${cleanBase64}`;

  const attrs: string[] = [
    `id="${escapeXml(node.id)}"`,
    `x="0"`,
    `y="0"`,
    `width="${round(node.naturalWidth, precision)}"`,
    `height="${round(node.naturalHeight, precision)}"`,
    `href="${escapeXml(dataUri)}"`,
  ];

  if (node.opacity < 1) attrs.push(`opacity="${round(node.opacity, 3)}"`);
  if (node.blendMode !== 'normal') attrs.push(`style="mix-blend-mode:${node.blendMode}"`);
  const tr = formatTransform(node.transform, precision);
  if (tr) attrs.push(`transform="${tr}"`);

  return `<image ${attrs.join(' ')}/>`;
}

function renderSceneNode(
  node: SceneNode,
  defs: SvgDefsBuilder,
  options: SvgExportOptionsExtended,
  precision: number
): string {
  if (!node.visible) return '';

  if (node.type === 'path') return renderPathNode(node, defs, precision);
  if (node.type === 'text') return renderTextNode(node, defs, precision);
  if (node.type === 'raster') return renderRasterNode(node, options, precision);

  if (node.type === 'group') {
    const inner = node.children.map((c) => renderSceneNode(c, defs, options, precision)).join('');
    const tr = formatTransform(node.transform, precision);
    const op = node.opacity < 1 ? ` opacity="${round(node.opacity, 3)}"` : '';
    const blend = node.blendMode !== 'normal' ? ` style="mix-blend-mode:${node.blendMode}"` : '';
    const tf = tr ? ` transform="${tr}"` : '';
    return `<g id="${escapeXml(node.id)}"${op}${blend}${tf}>${inner}</g>`;
  }

  return '';
}

function renderLayer(
  layer: LayerNode,
  defs: SvgDefsBuilder,
  options: SvgExportOptionsExtended,
  precision: number,
  includeHidden: boolean
): string {
  if (!layer.visible && !includeHidden) return '';
  const body = layer.children.map((c) => renderSceneNode(c, defs, options, precision)).join('');
  const op = layer.opacity < 1 ? ` opacity="${round(layer.opacity, 3)}"` : '';
  const blend = layer.blendMode !== 'normal' ? ` style="mix-blend-mode:${layer.blendMode}"` : '';
  const vis = !layer.visible ? ` display="none"` : '';
  return `<g id="layer_${escapeXml(layer.id)}" data-name="${escapeXml(layer.name)}"${op}${blend}${vis}>${body}</g>`;
}

export function exportArtboardToSvg(
  doc: VmPackDocument,
  swatches: SwatchesFile,
  options: SvgExportOptionsExtended
): string {
  const precision = options.precision ?? 2;
  const artboard: Artboard | undefined = options.artboardId
    ? doc.document.artboards.find((a) => a.id === options.artboardId)
    : doc.document.artboards[0];

  if (!artboard) {
    throw new Error('No matching artboard found for SVG export.');
  }

  const boxX = options.includeBleed ? artboard.x - artboard.bleed.left : artboard.x;
  const boxY = options.includeBleed ? artboard.y - artboard.bleed.top : artboard.y;
  const boxW = options.includeBleed
    ? artboard.width + artboard.bleed.left + artboard.bleed.right
    : artboard.width;
  const boxH = options.includeBleed
    ? artboard.height + artboard.bleed.top + artboard.bleed.bottom
    : artboard.height;

  const defs = new SvgDefsBuilder(buildSwatchMap(swatches), precision);
  const clipId = `vm_clip_${artboard.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

  if (options.clipToArtboard) {
    // Clip to Trim Box (or Bleed Box if includeBleed is true)
    defs.registerClipRect(clipId, 0, 0, boxW, boxH);
  }

  const layersXml = doc.layers
    .map((layer) =>
      renderLayer(layer, defs, options, precision, Boolean(options.includeHiddenLayers))
    )
    .join('');

  const bgRect = options.backgroundColor
    ? `<rect x="0" y="0" width="${round(boxW, precision)}" height="${round(boxH, precision)}" fill="${escapeXml(options.backgroundColor)}"/>`
    : '';

  const shiftX = -boxX;
  const shiftY = -boxY;
  const clipAttr = options.clipToArtboard ? ` clip-path="url(#${escapeXml(clipId)})"` : '';

  const svg =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<svg xmlns="http://www.w3.org/2000/svg" ` +
    `viewBox="0 0 ${round(boxW, precision)} ${round(boxH, precision)}" ` +
    `width="${round(boxW, precision)}" height="${round(boxH, precision)}">` +
    defs.render() +
    bgRect +
    `<g${clipAttr}><g transform="translate(${round(shiftX, precision)} ${round(shiftY, precision)})">` +
    layersXml +
    `</g></g></svg>`;

  return options.minify ? svg.replace(/>\s+</g, '><').trim() : svg;
}
