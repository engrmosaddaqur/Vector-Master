import { strToU8, zipSync } from 'fflate';
import { jsPDF } from 'jspdf';
import { layoutMultiColumnAreaText } from '../engine/advancedToolsEngine';
import { evaluateObjectAppearanceStack } from '../engine/appearanceStackEngine';
import { runPathfinderOperation } from '../engine/booleanOps';
import { buildBrushRenderPaths } from '../engine/brushEngine';
import { hexToCmyk, hexToRgb } from '../engine/colorEngine';
import { hasActiveObjectEffects } from '../engine/effectsEngine';
import { convertTextObjectToGlyphOutlines, wrapTextLines } from '../engine/fontOutlineEngine';
import { renderPatternDefToSvg } from '../engine/patternEngine';
import {
  buildVariableWidthOutlinePathData,
  pathDataToSvgD,
  samplePathToPolyline,
  shapeToPathData,
} from '../engine/pathEngine';
import { computeRepeatInstanceTransforms, formatDimensionMeasurement } from '../engine/universalStudioEngine';
import { Artboard, GradientDef, PathData, TextSpanStyle, VectorDocument, VectorObject } from '../engine/types';
import { writeCompiledSceneToSvg, writeCompiledScenesToPdfBytes, runExportBatchQueue, saveBatchExportResult } from './exportWriters';
import type { SvgWriteOptions } from './exportWriters';
import type { CompiledScene } from './exportPipeline.types';

export interface PrintMarksOptions {
  cropMarks?: boolean;
  bleedBox?: boolean;
  registrationMarks?: boolean;
  colorBars?: boolean;
  outlineTextForPrint?: boolean;
}

export interface ExportOptions {
  format: 'svg' | 'png' | 'jpg' | 'webp' | 'pdf' | 'dxf' | 'eps' | 'ai' | 'vmp';
  scope: 'artboard' | 'selection' | 'all-artboards';
  scale: number;
  transparentBg: boolean;
  backgroundColor: string;
  quality: number; // 0.1..1
  filename: string;
  printMarks?: PrintMarksOptions;
  shareAfterSave?: boolean;
}

export interface ExportDispatchOptions {
  shareAfterSave?: boolean;
  mimeType?: string;
}

export interface ExportDispatchResult {
  ok: boolean;
  canceled?: boolean;
  method: 'electron' | 'android' | 'share' | 'download';
  location?: string;
  error?: string;
}

export interface PrintPreflightIssue {
  id: string;
  severity: 'info' | 'warning';
  message: string;
}

export function runPrintPreflight(
  doc: VectorDocument,
  selectedIds: string[],
  onlySelection = false
): PrintPreflightIssue[] {
  const issues: PrintPreflightIssue[] = [];
  const items = collectVisibleObjects(doc, selectedIds, onlySelection);

  if (doc.colorMode !== 'CMYK') {
    issues.push({
      id: 'pf_color_mode',
      severity: 'info',
      message: 'Document is in RGB color mode; enable CMYK proofing for commercial offset print.',
    });
  }
  if ((doc.bleed ?? 0) <= 0) {
    issues.push({
      id: 'pf_no_bleed',
      severity: 'info',
      message: 'Document bleed is 0. Set bleed (e.g. 9px / 3mm) in Document Setup if printing edge-to-edge.',
    });
  }

  let liveTextCount = 0;
  let hairlineCount = 0;
  let rasterCount = 0;
  for (const obj of items) {
    if (obj.type === 'text') liveTextCount++;
    if (obj.stroke.type !== 'none' && obj.stroke.width > 0 && obj.stroke.width < 0.5) hairlineCount++;
    if (obj.type === 'image') rasterCount++;
  }

  if (liveTextCount > 0) {
    issues.push({
      id: 'pf_live_text',
      severity: 'warning',
      message: `${liveTextCount} live text object(s) present. Enable "Outline Text for Print" for press-safe typography.`,
    });
  }
  if (hairlineCount > 0) {
    issues.push({
      id: 'pf_hairline',
      severity: 'warning',
      message: `${hairlineCount} hairline stroke(s) under 0.5pt may print faintly on paper.`,
    });
  }
  if (rasterCount > 0) {
    issues.push({
      id: 'pf_raster',
      severity: 'info',
      message: `${rasterCount} raster image(s) included — ensure high source resolution (300 PPI target).`,
    });
  }
  return issues;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderGradientDef(g: GradientDef): string {
  if (g.type === 'freeform' && g.freeformPoints?.length) {
    const pts = g.freeformPoints;
    const rads = pts
      .map(
        (fp, idx) =>
          `<radialGradient id="${g.id}_fp_${idx}" cx="${Math.round(fp.xRatio * 100)}%" cy="${Math.round(
            fp.yRatio * 100
          )}%" r="${Math.round((fp.radius ?? 0.65) * 100)}%"><stop offset="0%" stop-color="${fp.color}" stop-opacity="${
            fp.opacity ?? 0.95
          }" /><stop offset="100%" stop-color="${fp.color}" stop-opacity="0" /></radialGradient>`
      )
      .join('');
    const layers = [
      `<rect x="0" y="0" width="1" height="1" fill="${pts[0].color}" />`,
      ...pts.map((_, idx) => `<rect x="0" y="0" width="1" height="1" fill="url(#${g.id}_fp_${idx})" />`),
    ].join('');
    return `${rads}\n<pattern id="${g.id}" patternContentUnits="objectBoundingBox" width="1" height="1">${layers}</pattern>`;
  }
  const stops = g.stops
    .map((s) => `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${s.color}" stop-opacity="${s.opacity}" />`)
    .join('');
  if (g.type === 'radial') {
    return `<radialGradient id="${g.id}" cx="${g.cx ?? 0.5}" cy="${g.cy ?? 0.5}" r="${g.r ?? 0.65}">${stops}</radialGradient>`;
  }
  const rad = ((g.angle ?? 0) * Math.PI) / 180;
  const x1 = 50 - Math.cos(rad) * 50;
  const y1 = 50 - Math.sin(rad) * 50;
  const x2 = 50 + Math.cos(rad) * 50;
  const y2 = 50 + Math.sin(rad) * 50;
  return `<linearGradient id="${g.id}" x1="${x1.toFixed(1)}%" y1="${y1.toFixed(1)}%" x2="${x2.toFixed(1)}%" y2="${y2.toFixed(1)}%">${stops}</linearGradient>`;
}

function renderMeshDefsAndPattern(obj: VectorObject): { defs: string; fillAttr: string } {
  if (obj.fill.type !== 'mesh' || !obj.fill.mesh || obj.fill.mesh.nodes.length === 0) {
    return { defs: '', fillAttr: obj.fill.color };
  }
  const nodes = obj.fill.mesh.nodes;
  const gradDefs = nodes
    .map(
      (n, idx) =>
        `<radialGradient id="mesh_${obj.id}_${idx}" cx="${Math.round(n.xRatio * 100)}%" cy="${Math.round(
          n.yRatio * 100
        )}%" r="72%"><stop offset="0%" stop-color="${n.color}" stop-opacity="${n.opacity ?? 0.9}" /><stop offset="100%" stop-color="${
          n.color
        }" stop-opacity="0" /></radialGradient>`
    )
    .join('\n');
  const patternId = `mesh_pat_${obj.id}`;
  const rects = [
    `<rect x="0" y="0" width="1" height="1" fill="${nodes[0].color}" />`,
    ...nodes.map((_, idx) => `<rect x="0" y="0" width="1" height="1" fill="url(#mesh_${obj.id}_${idx})" />`),
  ].join('');
  const patternDef = `<pattern id="${patternId}" patternContentUnits="objectBoundingBox" width="1" height="1">${rects}</pattern>`;
  return {
    defs: `${gradDefs}\n${patternDef}`,
    fillAttr: `url(#${patternId})`,
  };
}

function renderFilterDef(obj: VectorObject): string {
  if (!hasActiveObjectEffects(obj.effects)) return '';
  const hasBlur = Boolean(obj.effects.blur?.enabled);
  const hasShadow = Boolean(obj.effects.dropShadow?.enabled);
  const hasGlow = Boolean(obj.effects.glow?.enabled);
  const hasInnerShadow = Boolean(obj.effects.innerShadow?.enabled);

  if (hasBlur && !hasShadow && !hasGlow && !hasInnerShadow) {
    return `<filter id="fx_${obj.id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${obj.effects.blur!.radius}" /></filter>`;
  }

  const parts: string[] = [];
  const baseInput = hasBlur ? 'fxBlurBase' : 'SourceGraphic';
  if (hasBlur) {
    parts.push(`<feGaussianBlur in="SourceGraphic" stdDeviation="${obj.effects.blur!.radius}" result="fxBlurBase" />`);
  }

  const mergeNodes: string[] = [];
  if (hasShadow && obj.effects.dropShadow) {
    const sh = obj.effects.dropShadow;
    parts.push(
      `<feGaussianBlur in="${baseInput}" stdDeviation="${sh.blur}" result="fxShadowBlur" />`,
      `<feFlood flood-color="${sh.color}" flood-opacity="${sh.opacity}" result="fxShadowColor" />`,
      `<feComposite in="fxShadowColor" in2="fxShadowBlur" operator="in" result="fxShadowMasked" />`,
      `<feOffset in="fxShadowMasked" dx="${sh.dx}" dy="${sh.dy}" result="fxShadowOut" />`
    );
    mergeNodes.push('<feMergeNode in="fxShadowOut" />');
  }

  if (hasGlow && obj.effects.glow) {
    const gl = obj.effects.glow;
    parts.push(
      `<feGaussianBlur in="${baseInput}" stdDeviation="${gl.radius}" result="fxGlowBlur" />`,
      `<feFlood flood-color="${gl.color}" flood-opacity="${gl.opacity}" result="fxGlowColor" />`,
      `<feComposite in="fxGlowColor" in2="fxGlowBlur" operator="in" result="fxGlowMasked" />`,
      `<feOffset in="fxGlowMasked" dx="${gl.dx ?? 0}" dy="${gl.dy ?? 0}" result="fxGlowOut" />`
    );
    mergeNodes.push('<feMergeNode in="fxGlowOut" />');
  }

  mergeNodes.push(`<feMergeNode in="${baseInput}" />`);

  if (hasInnerShadow && obj.effects.innerShadow) {
    const ins = obj.effects.innerShadow;
    parts.push(
      `<feFlood flood-color="${ins.color}" flood-opacity="${ins.opacity}" result="fxInnerFlood" />`,
      `<feComposite in="fxInnerFlood" in2="SourceAlpha" operator="out" result="fxInnerInverse" />`,
      `<feGaussianBlur in="fxInnerInverse" stdDeviation="${ins.blur}" result="fxInnerBlur" />`,
      `<feOffset in="fxInnerBlur" dx="${ins.dx}" dy="${ins.dy}" result="fxInnerOffset" />`,
      `<feComposite in="fxInnerOffset" in2="SourceAlpha" operator="in" result="fxInnerShadowOut" />`
    );
    mergeNodes.push('<feMergeNode in="fxInnerShadowOut" />');
  }

  parts.push(`<feMerge>${mergeNodes.join('')}</feMerge>`);

  return `<filter id="fx_${obj.id}" x="-60%" y="-60%" width="220%" height="220%">${parts.join('')}</filter>`;
}

function renderClipPathShape(mask: VectorObject): string {
  const cx = mask.width / 2;
  const cy = mask.height / 2;
  const transforms: string[] = [`translate(${mask.x}, ${mask.y})`];
  if (mask.rotation) transforms.push(`rotate(${mask.rotation}, ${cx}, ${cy})`);
  if (mask.scaleX !== 1 || mask.scaleY !== 1) {
    transforms.push(`translate(${cx}, ${cy}) scale(${mask.scaleX}, ${mask.scaleY}) translate(${-cx}, ${-cy})`);
  }
  const tAttr = `transform="${transforms.join(' ')}"`;
  if (mask.type === 'rect') {
    return `<rect x="0" y="0" width="${mask.width}" height="${mask.height}" rx="${mask.rx ?? 0}" ry="${mask.ry ?? 0}" ${tAttr} />`;
  }
  if (mask.type === 'ellipse') {
    return `<ellipse cx="${cx}" cy="${cy}" rx="${cx}" ry="${cy}" ${tAttr} />`;
  }
  const d =
    mask.isCompoundPath && mask.compoundPaths?.length
      ? mask.compoundPaths.map(pathDataToSvgD).join(' ')
      : pathDataToSvgD(shapeToPathData(mask));
  return `<path d="${d}" ${tAttr} />`;
}

function renderClipPathDef(grp: VectorObject, doc: VectorDocument): string {
  if (grp.type !== 'group' || !grp.isClippingMask || !grp.childrenIds || grp.childrenIds.length < 2) return '';
  const maskObj = doc.objects[grp.childrenIds[grp.childrenIds.length - 1]];
  if (!maskObj) return '';
  return `<clipPath id="clip_${grp.id}">${renderClipPathShape(maskObj)}</clipPath>`;
}

function renderOpacityMaskDef(obj: VectorObject): string {
  const om = obj.opacityMask;
  if (!om || !om.enabled) return '';
  const rad = ((om.gradientAngle ?? 0) * Math.PI) / 180;
  const x1 = 50 - Math.cos(rad) * 50;
  const y1 = 50 - Math.sin(rad) * 50;
  const x2 = 50 + Math.cos(rad) * 50;
  const y2 = 50 + Math.sin(rad) * 50;
  const startGray = Math.round((om.invert ? om.endOpacity : om.startOpacity) * 255);
  const endGray = Math.round((om.invert ? om.startOpacity : om.endOpacity) * 255);
  const c1 = `rgb(${startGray},${startGray},${startGray})`;
  const c2 = `rgb(${endGray},${endGray},${endGray})`;
  const gradId = `omgrad_${obj.id}`;
  return `<linearGradient id="${gradId}" x1="${x1.toFixed(1)}%" y1="${y1.toFixed(1)}%" x2="${x2.toFixed(1)}%" y2="${y2.toFixed(1)}%"><stop offset="0%" stop-color="${c1}" /><stop offset="100%" stop-color="${c2}" /></linearGradient>\n<mask id="opmask_${obj.id}" maskContentUnits="objectBoundingBox"><rect x="0" y="0" width="1" height="1" fill="url(#${gradId})" /></mask>`;
}

function renderLineWithSpansSvg(
  lineText: string,
  lineStartOffset: number,
  spans: TextSpanStyle[] | undefined,
  defaultFill: string
): string {
  if (!spans || spans.length === 0 || !lineText) {
    return escapeXml(lineText || ' ');
  }
  const lineEnd = lineStartOffset + lineText.length;
  const cuts = new Set<number>([0, lineText.length]);
  for (const sp of spans) {
    const relS = Math.max(0, Math.min(lineText.length, sp.start - lineStartOffset));
    const relE = Math.max(0, Math.min(lineText.length, sp.end - lineStartOffset));
    if (relE > relS) {
      cuts.add(relS);
      cuts.add(relE);
    }
  }
  const sorted = Array.from(cuts).sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const s = sorted[i];
    const e = sorted[i + 1];
    if (e <= s) continue;
    const absS = lineStartOffset + s;
    const absE = lineStartOffset + e;
    const slice = escapeXml(lineText.slice(s, e));
    const active = spans.filter((sp) => sp.start < absE && sp.end > absS);
    if (active.length === 0) {
      parts.push(slice);
    } else {
      const merged = Object.assign({}, ...active) as TextSpanStyle;
      const attrs = [
        merged.color ? `fill="${merged.color}"` : defaultFill ? `fill="${defaultFill}"` : '',
        merged.fontWeight ? `font-weight="${merged.fontWeight}"` : '',
        merged.fontStyle ? `font-style="${merged.fontStyle}"` : '',
        merged.fontSize ? `font-size="${merged.fontSize}"` : '',
      ]
        .filter(Boolean)
        .join(' ');
      parts.push(attrs ? `<tspan ${attrs}>${slice}</tspan>` : slice);
    }
  }
  void lineEnd;
  return parts.length > 0 ? parts.join('') : escapeXml(lineText || ' ');
}

function renderObjectToSvg(obj: VectorObject, doc: VectorDocument): string {
  if (!obj.visible) return '';
  const cx = obj.width / 2;
  const cy = obj.height / 2;
  const transforms: string[] = [`translate(${obj.x}, ${obj.y})`];
  if (obj.rotation) transforms.push(`rotate(${obj.rotation}, ${cx}, ${cy})`);
  if (obj.scaleX !== 1 || obj.scaleY !== 1) {
    transforms.push(`translate(${cx}, ${cy}) scale(${obj.scaleX}, ${obj.scaleY}) translate(${-cx}, ${-cy})`);
  }
  if (obj.skewX) transforms.push(`skewX(${obj.skewX})`);
  if (obj.skewY) transforms.push(`skewY(${obj.skewY})`);

  const fillVal =
    obj.fill.type === 'none'
      ? 'none'
      : obj.fill.type === 'pattern' && obj.fill.patternId && doc.patterns?.[obj.fill.patternId]
        ? `url(#pat_${obj.fill.patternId})`
        : obj.fill.type === 'mesh' && obj.fill.mesh?.nodes.length
          ? `url(#mesh_pat_${obj.id})`
          : obj.fill.type === 'gradient' && obj.fill.gradientId && doc.gradients[obj.fill.gradientId]
            ? `url(#${obj.fill.gradientId})`
            : obj.fill.color;

  const hasBrush = Boolean(obj.stroke.type !== 'none' && obj.stroke.width > 0 && obj.stroke.brush && obj.stroke.brush.type !== 'none');
  const hasVariableWidth = Boolean(
    !hasBrush &&
      obj.stroke.type !== 'none' &&
      obj.stroke.width > 0 &&
      obj.stroke.widthProfile &&
      obj.stroke.widthProfile.length > 0 &&
      (obj.type === 'path' || obj.type === 'line' || obj.type === 'polygon' || obj.type === 'star')
  );

  const strokeVal =
    obj.stroke.type === 'none' || obj.stroke.width <= 0 || hasVariableWidth || hasBrush
      ? 'none'
      : obj.stroke.type === 'gradient' && obj.stroke.gradientId && doc.gradients[obj.stroke.gradientId]
        ? `url(#${obj.stroke.gradientId})`
        : obj.stroke.color;

  const markerAttrs = [
    obj.stroke.startArrow && obj.stroke.startArrow !== 'none' ? `marker-start="url(#mk_${obj.stroke.startArrow})"` : '',
    obj.stroke.endArrow && obj.stroke.endArrow !== 'none' ? `marker-end="url(#mk_${obj.stroke.endArrow})"` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const isInsideStroke = obj.stroke.align === 'inside';
  const isOutsideStroke = obj.stroke.align === 'outside';
  const renderStrokeW = isInsideStroke || isOutsideStroke ? obj.stroke.width * 2 : obj.stroke.width;

  const strokeAttrs =
    strokeVal === 'none'
      ? 'stroke="none"'
      : `stroke="${strokeVal}" stroke-width="${renderStrokeW}" stroke-linecap="${obj.stroke.lineCap}" stroke-linejoin="${obj.stroke.lineJoin}"${
          obj.stroke.dashArray.length ? ` stroke-dasharray="${obj.stroke.dashArray.join(' ')}"` : ''
        }${markerAttrs ? ` ${markerAttrs}` : ''}`;

  const filterAttr = hasActiveObjectEffects(obj.effects) ? ` filter="url(#fx_${obj.id})"` : '';
  const styleParts: string[] = [];
  if (obj.blendMode && obj.blendMode !== 'normal') styleParts.push(`mix-blend-mode: ${obj.blendMode}`);
  if (obj.isolateBlending || obj.knockoutGroup) styleParts.push('isolation: isolate');
  const blendStyle = styleParts.length > 0 ? ` style="${styleParts.join('; ')}"` : '';
  const opMaskAttr = obj.opacityMask?.enabled ? ` mask="url(#opmask_${obj.id})"` : '';
  const overprintAttr = obj.overprintFill ? ' data-overprint="true"' : '';
  const spotColorMatch =
    obj.fill.type === 'solid'
      ? doc.swatches.find((s) => s.isSpot && s.color.toUpperCase() === obj.fill.color.toUpperCase())
      : undefined;
  const spotAttr = spotColorMatch ? ` data-spot="true" data-spot-name="${escapeXml(spotColorMatch.name)}"` : '';
  const common = `opacity="${obj.opacity}" transform="${transforms.join(' ')}"${filterAttr}${blendStyle}${opMaskAttr}${overprintAttr}${spotAttr}`;

  if (obj.dimensionData) {
    const dm = obj.dimensionData;
    const lx1 = dm.ax - obj.x;
    const ly1 = dm.ay - obj.y;
    const lx2 = dm.bx - obj.x;
    const ly2 = dm.by - obj.y;
    const meas = formatDimensionMeasurement(dm.ax, dm.ay, dm.bx, dm.by, dm.unit ?? doc.units);
    const label = escapeXml(dm.labelOverride || meas.label);
    const mx = (lx1 + lx2) / 2;
    const my = (ly1 + ly2) / 2 - 8;
    return `<g ${common}><line x1="${lx1}" y1="${ly1}" x2="${lx2}" y2="${ly2}" stroke="#0EA5E9" stroke-width="1.5" marker-start="url(#mk_arrow)" marker-end="url(#mk_arrow)" /><circle cx="${lx1}" cy="${ly1}" r="3" fill="#0EA5E9" /><circle cx="${lx2}" cy="${ly2}" r="3" fill="#0EA5E9" /><rect x="${mx - 28}" y="${my - 11}" width="56" height="16" rx="3" fill="#0F172A" opacity="0.88" /><text x="${mx}" y="${my}" fill="#FFFFFF" font-size="10" font-family="JetBrains Mono, monospace" text-anchor="middle">${label}</text></g>`;
  }

  if (obj.type === 'group' && obj.childrenIds) {
    if (obj.repeatMode && obj.repeatMode !== 'none') {
      const instances = computeRepeatInstanceTransforms(obj);
      const innerBase = obj.childrenIds
        .map((cid) => doc.objects[cid])
        .filter(Boolean)
        .map((child) => renderObjectToSvg(child, doc))
        .join('\n');
      const repeated = instances
        .map(
          (inst) =>
            `<g transform="translate(${inst.translateX}, ${inst.translateY}) rotate(${inst.rotateDeg}, ${inst.pivotX}, ${inst.pivotY}) translate(${inst.pivotX}, ${inst.pivotY}) scale(${inst.scaleX}, ${inst.scaleY}) translate(${-inst.pivotX}, ${-inst.pivotY})">${innerBase}</g>`
        )
        .join('\n');
      return `<g ${common}>${repeated}</g>`;
    }

    if (obj.intertwineCrossings && obj.intertwineCrossings.length > 0) {
      const inner = obj.childrenIds
        .map((cid) => doc.objects[cid])
        .filter(Boolean)
        .map((child) => renderObjectToSvg(child, doc))
        .join('\n');
      const weaveOverlays = obj.intertwineCrossings
        .map((cr) => {
          const frontObj = doc.objects[cr.frontChildId];
          if (!frontObj) return '';
          const clipId = `weave_${cr.id}`;
          return `<clipPath id="${clipId}"><circle cx="${cr.x}" cy="${cr.y}" r="${cr.radius}" /></clipPath><g clip-path="url(#${clipId})">${renderObjectToSvg(frontObj, doc)}</g>`;
        })
        .join('\n');
      return `<g ${common}>${inner}\n${weaveOverlays}</g>`;
    }

    if (obj.compoundOp && obj.childrenIds.length >= 2) {
      const childObjs = obj.childrenIds
        .map((cid) => doc.objects[cid])
        .filter((c): c is VectorObject => Boolean(c && c.visible));
      if (childObjs.length >= 2) {
        try {
          const op = obj.compoundOp === 'subtract' ? 'minus-front' : obj.compoundOp;
          const results = runPathfinderOperation(childObjs, op);
          if (results.length > 0) {
            const lead = childObjs[0];
            const cFill =
              obj.fill.type !== 'none'
                ? fillVal
                : lead.fill.type === 'none'
                  ? 'none'
                  : lead.fill.type === 'gradient' && lead.fill.gradientId && doc.gradients[lead.fill.gradientId]
                    ? `url(#${lead.fill.gradientId})`
                    : lead.fill.color;
            const cStroke =
              obj.stroke.type !== 'none' && obj.stroke.width > 0
                ? strokeAttrs
                : lead.stroke.type === 'none' || lead.stroke.width <= 0
                  ? 'stroke="none"'
                  : `stroke="${lead.stroke.color}" stroke-width="${lead.stroke.width}"`;
            const pathsSvg = results
              .map((res) => {
                const d = res.compoundPaths?.length
                  ? res.compoundPaths.map(pathDataToSvgD).join(' ')
                  : pathDataToSvgD(res.pathData);
                return `<path d="${d}" transform="translate(${res.x}, ${res.y})" fill-rule="evenodd" fill="${cFill}" ${cStroke} />`;
              })
              .join('');
            return `<g ${common}>${pathsSvg}</g>`;
          }
        } catch {
          // Fall through to normal group export
        }
      }
    }

    if (obj.isClippingMask && obj.childrenIds.length >= 2) {
      const clippedInner = obj.childrenIds
        .slice(0, -1)
        .map((cid) => doc.objects[cid])
        .filter(Boolean)
        .map((child) => renderObjectToSvg(child, doc))
        .join('\n');
      const maskObj = doc.objects[obj.childrenIds[obj.childrenIds.length - 1]];
      let maskOutline = '';
      if (maskObj && maskObj.visible && maskObj.stroke.type !== 'none' && maskObj.stroke.width > 0) {
        const outlineObj: VectorObject = { ...maskObj, fill: { type: 'none', color: '#000000' } };
        maskOutline = renderObjectToSvg(outlineObj, doc);
      }
      return `<g ${common}><g clip-path="url(#clip_${obj.id})">${clippedInner}</g>${maskOutline}</g>`;
    }
    const inner = obj.childrenIds
      .map((cid) => doc.objects[cid])
      .filter(Boolean)
      .map((child) => renderObjectToSvg(child, doc))
      .join('\n');
    return `<g ${common}>${inner}</g>`;
  }

  if (obj.type === 'group' && obj.livePaint && obj.livePaint.regions.length > 0) {
    const regionsSvg = obj.livePaint.regions
      .filter((reg) => reg.fillColor && reg.fillColor !== 'none')
      .map((reg) => `<path d="${pathDataToSvgD(reg.pathData)}" fill="${reg.fillColor}" stroke="none" />`)
      .join('\n');
    const childrenSvg = (obj.childrenIds ?? [])
      .map((cid) => doc.objects[cid])
      .filter(Boolean)
      .map((child) => renderObjectToSvg(child, doc))
      .join('\n');
    return `<g ${common}>${regionsSvg}\n${childrenSvg}</g>`;
  }

  let baseSvg = '';
  const hasLiveEffects = Boolean(obj.liveEffects && obj.liveEffects.some((e) => e.enabled));
  const hasExtraStrokes = Boolean(obj.extraStrokes && obj.extraStrokes.length > 0);
  const hasExtraFills = Boolean(obj.extraFills && obj.extraFills.length > 0);
  const shapeAttrs = hasExtraStrokes || hasExtraFills || hasVariableWidth || hasBrush || hasLiveEffects ? '' : ` ${common}`;

  const evaluatedApp = hasLiveEffects ? evaluateObjectAppearanceStack(obj) : null;

  if (evaluatedApp && (obj.type === 'rect' || obj.type === 'ellipse' || obj.type === 'polygon' || obj.type === 'star' || obj.type === 'path' || obj.type === 'line')) {
    const d = pathDataToSvgD(evaluatedApp.primaryPath);
    const extrudeSvg = evaluatedApp.extrudeFacets.map((f) => `<path d="${f.d}" fill="${f.fill}" opacity="${f.opacity}" />`).join('');
    const mainShape = `<path d="${d}" fill="${fillVal}" ${strokeAttrs} />`;
    const copySvg = evaluatedApp.transformCopies
      .map((tc) => `<path d="${d}" fill="${fillVal}" ${strokeAttrs} opacity="${tc.opacity}" transform="translate(${tc.dx}, ${tc.dy}) rotate(${tc.rotate}, ${cx}, ${cy}) scale(${tc.scaleX}, ${tc.scaleY})" />`)
      .join('');
    baseSvg = `${extrudeSvg}${mainShape}${copySvg}`;
  } else if (obj.type === 'rect') {
    baseSvg = `<rect x="0" y="0" width="${obj.width}" height="${obj.height}" rx="${obj.rx ?? 0}" ry="${obj.ry ?? 0}" fill="${fillVal}" ${strokeAttrs}${shapeAttrs} />`;
  } else if (obj.type === 'ellipse') {
    baseSvg = `<ellipse cx="${cx}" cy="${cy}" rx="${cx}" ry="${cy}" fill="${fillVal}" ${strokeAttrs}${shapeAttrs} />`;
  } else if (obj.type === 'polygon' || obj.type === 'star' || obj.type === 'path' || obj.type === 'line') {
    const pd = shapeToPathData(obj);
    const d =
      obj.isCompoundPath && obj.compoundPaths?.length
        ? obj.compoundPaths.map(pathDataToSvgD).join(' ')
        : pathDataToSvgD(pd);
    const fillRuleAttr = obj.isCompoundPath ? 'fill-rule="evenodd"' : '';
    baseSvg = `<path d="${d}" ${fillRuleAttr} fill="${fillVal}" ${strokeAttrs}${shapeAttrs} />`;
    if (hasBrush && obj.stroke.brush) {
      const brushShapes = buildBrushRenderPaths(pd, obj.stroke.brush, obj.stroke.width, obj.id);
      const bColor = obj.stroke.color;
      baseSvg += brushShapes
        .map((b) => `\n<path d="${pathDataToSvgD(b.pathData)}" fill="${bColor}" opacity="${b.opacity ?? 1}" stroke="none" />`)
        .join('');
    } else if (hasVariableWidth && obj.stroke.widthProfile) {
      const outline = buildVariableWidthOutlinePathData(pd, obj.stroke.width, obj.stroke.widthProfile);
      if (outline) {
        const varColor =
          obj.stroke.type === 'gradient' && obj.stroke.gradientId && doc.gradients[obj.stroke.gradientId]
            ? `url(#${obj.stroke.gradientId})`
            : obj.stroke.color;
        baseSvg += `\n<path d="${pathDataToSvgD(outline)}" fill="${varColor}" stroke="none" />`;
      }
    }
  } else if (obj.type === 'image' && obj.src) {
    baseSvg = `<image href="${obj.src}" x="0" y="0" width="${obj.width}" height="${obj.height}" preserveAspectRatio="none"${shapeAttrs} />`;
  } else if (obj.type === 'text') {
    const fs = obj.fontSize ?? 24;
    if (obj.textOnPathData) {
      const tpId = `exp_tpath_${obj.id}`;
      const startOffset = Math.max(0, Math.min(95, obj.textPathStartOffset ?? 5));
      baseSvg = `<g${shapeAttrs}><path id="${tpId}" d="${pathDataToSvgD(obj.textOnPathData)}" fill="none" stroke="none" /><text fill="${fillVal}" font-family="${escapeXml(obj.fontFamily ?? 'Plus Jakarta Sans')}" font-size="${fs}" font-weight="${obj.fontWeight ?? 600}"><textPath href="#${tpId}" startOffset="${startOffset}%">${escapeXml(obj.text ?? '')}</textPath></text></g>`;
    } else {
      const isArea = obj.textBoxMode === 'area' && obj.width > 12;
      const colCount = isArea && (obj.textColumns ?? 1) > 1 ? Math.min(4, Math.max(1, obj.textColumns ?? 1)) : 1;
      const align = obj.textAlign ?? 'left';
      const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
      const lh = fs * (obj.lineHeight ?? 1.3);
      const deco = obj.textDecoration && obj.textDecoration !== 'none' ? ` text-decoration="${obj.textDecoration}"` : '';
      const vertStyle = obj.verticalText ? ' style="writing-mode: vertical-rl;"' : '';

      if (colCount > 1) {
        const colLayouts = layoutMultiColumnAreaText(
          obj.text ?? '',
          obj.width,
          fs,
          obj.letterSpacing ?? 0,
          colCount,
          obj.textColumnGap ?? 18
        );
        let runningOffset = 0;
        const tspans: string[] = [];
        colLayouts.forEach((col) => {
          const textX =
            align === 'center'
              ? col.xOffset + col.colWidth / 2
              : align === 'right'
                ? col.xOffset + col.colWidth
                : col.xOffset;
          col.lines.forEach((line, lIdx) => {
            const inner = renderLineWithSpansSvg(line, runningOffset, obj.textSpans, fillVal);
            runningOffset += line.length + 1;
            const attrs = lIdx === 0 ? `x="${textX}" y="${fs}"` : `x="${textX}" dy="${lh}"`;
            tspans.push(`<tspan ${attrs}>${inner}</tspan>`);
          });
        });
        baseSvg = `<text y="0" fill="${fillVal}" ${strokeAttrs} font-family="${escapeXml(obj.fontFamily ?? 'Plus Jakarta Sans')}" font-size="${fs}" font-weight="${obj.fontWeight ?? 400}" font-style="${obj.fontStyle ?? 'normal'}"${deco} text-anchor="${anchor}" letter-spacing="${obj.letterSpacing ?? 0}"${vertStyle}${shapeAttrs}>${tspans.join('')}</text>`;
      } else {
        const lines = isArea
          ? wrapTextLines(obj.text ?? '', obj.width, fs, obj.letterSpacing ?? 0)
          : (obj.text ?? '').split('\n');
        const textX = align === 'center' ? obj.width / 2 : align === 'right' ? obj.width : 0;
        let runningOffset = 0;
        const tspans = lines
          .map((line, idx) => {
            const inner = renderLineWithSpansSvg(line, runningOffset, obj.textSpans, fillVal);
            runningOffset += line.length + 1;
            return `<tspan x="${textX}" dy="${idx === 0 ? fs : lh}">${inner}</tspan>`;
          })
          .join('');
        baseSvg = `<text y="0" fill="${fillVal}" ${strokeAttrs} font-family="${escapeXml(obj.fontFamily ?? 'Plus Jakarta Sans')}" font-size="${fs}" font-weight="${obj.fontWeight ?? 400}" font-style="${obj.fontStyle ?? 'normal'}"${deco} text-anchor="${anchor}" letter-spacing="${obj.letterSpacing ?? 0}"${vertStyle}${shapeAttrs}>${tspans}</text>`;
      }
    }
  }

  if (!baseSvg) return '';
  if (!hasExtraStrokes && !hasExtraFills && !hasVariableWidth) return baseSvg;

  const extraD =
    obj.isCompoundPath && obj.compoundPaths?.length
      ? obj.compoundPaths.map(pathDataToSvgD).join(' ')
      : pathDataToSvgD(shapeToPathData(obj));
  const extraFillNodes = (obj.extraFills ?? [])
    .map((ef) => {
      const fColor =
        ef.fill.type === 'gradient' && ef.fill.gradientId && doc.gradients[ef.fill.gradientId]
          ? `url(#${ef.fill.gradientId})`
          : ef.fill.color;
      return `<path d="${extraD}" fill="${fColor}" stroke="none" opacity="${ef.opacity}" />`;
    })
    .join('\n');
  const extras = (obj.extraStrokes ?? [])
    .map(
      (es) =>
        `<path d="${extraD}" fill="none" stroke="${es.stroke.color}" stroke-width="${es.stroke.width}" stroke-linecap="${es.stroke.lineCap}" stroke-linejoin="${es.stroke.lineJoin}" opacity="${es.opacity}" />`
    )
    .join('\n');
  return `<g ${common}>${baseSvg}${extraFillNodes ? `\n${extraFillNodes}` : ''}${extras ? `\n${extras}` : ''}</g>`;
}

function renderSvgPrintMarks(artboard: Artboard, doc: VectorDocument, marks: PrintMarksOptions): string {
  const { x, y, width, height } = artboard;
  const bleed = Math.max(0, doc.bleed ?? 0);
  const parts: string[] = [];

  if (marks.bleedBox && bleed > 0) {
    parts.push(
      `<rect x="${x - bleed}" y="${y - bleed}" width="${width + bleed * 2}" height="${height + bleed * 2}" fill="none" stroke="#EC4899" stroke-width="0.75" stroke-dasharray="4 3" />`
    );
  }

  if (marks.cropMarks) {
    const gap = Math.max(6, bleed + 4);
    const len = 18;
    const corners = [
      [x, y, -1, -1],
      [x + width, y, 1, -1],
      [x, y + height, -1, 1],
      [x + width, y + height, 1, 1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      parts.push(
        `<line x1="${cx + sx * gap}" y1="${cy}" x2="${cx + sx * (gap + len)}" y2="${cy}" stroke="#000000" stroke-width="0.6" />`,
        `<line x1="${cx}" y1="${cy + sy * gap}" x2="${cx}" y2="${cy + sy * (gap + len)}" stroke="#000000" stroke-width="0.6" />`
      );
    }
  }

  if (marks.registrationMarks) {
    const regPts = [
      [x + width / 2, y - bleed - 16],
      [x + width / 2, y + height + bleed + 16],
      [x - bleed - 16, y + height / 2],
      [x + width + bleed + 16, y + height / 2],
    ];
    for (const [rx, ry] of regPts) {
      parts.push(
        `<circle cx="${rx}" cy="${ry}" r="5" fill="none" stroke="#000000" stroke-width="0.6" />`,
        `<line x1="${rx - 8}" y1="${ry}" x2="${rx + 8}" y2="${ry}" stroke="#000000" stroke-width="0.6" />`,
        `<line x1="${rx}" y1="${ry - 8}" x2="${rx}" y2="${ry + 8}" stroke="#000000" stroke-width="0.6" />`
      );
    }
  }

  if (marks.colorBars) {
    const swatches = ['#00AEEF', '#EC008C', '#FFF200', '#231F20', '#EF4444', '#22C55E', '#3B82F6'];
    const barY = y - bleed - 18;
    swatches.forEach((col, i) => {
      parts.push(`<rect x="${x + 12 + i * 14}" y="${barY}" width="12" height="8" fill="${col}" stroke="#111827" stroke-width="0.4" />`);
    });
  }

  return parts.length > 0 ? `<g id="__print_marks__">${parts.join('\n')}</g>` : '';
}

export function serializeArtboardToSvg(
  doc: VectorDocument,
  artboard: Artboard,
  selectedIds: string[] = [],
  onlySelection = false,
  overrideBg?: string | null,
  printMarks?: PrintMarksOptions
): string {
  const hasMarks = Boolean(
    printMarks && (printMarks.cropMarks || printMarks.bleedBox || printMarks.registrationMarks || printMarks.colorBars)
  );
  const margin = hasMarks ? Math.max(36, (doc.bleed ?? 0) + 28) : 0;
  const outW = artboard.width + margin * 2;
  const outH = artboard.height + margin * 2;

  const gradientDefs = Object.values(doc.gradients).map(renderGradientDef);
  const patternDefs = Object.values(doc.patterns ?? {}).map((pat) => renderPatternDefToSvg(pat, `pat_${pat.id}`));
  const meshDefs = Object.values(doc.objects)
    .map((o) => renderMeshDefsAndPattern(o).defs)
    .filter(Boolean);
  const filterDefs = Object.values(doc.objects).map(renderFilterDef).filter(Boolean);
  const clipDefs = Object.values(doc.objects).map((o) => renderClipPathDef(o, doc)).filter(Boolean);
  const opacityMaskDefs = Object.values(doc.objects).map(renderOpacityMaskDef).filter(Boolean);
  const markerDefs = [
    '<marker id="mk_arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke" /></marker>',
    '<marker id="mk_circle" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5"><circle cx="5" cy="5" r="4" fill="context-stroke" /></marker>',
    '<marker id="mk_diamond" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 5 0 L 10 5 L 5 10 L 0 5 z" fill="context-stroke" /></marker>',
  ];
  const spotInks = doc.swatches.filter((s) => s.isSpot).map((s) => `${escapeXml(s.name)}(${s.color})`);
  const spotComment = spotInks.length > 0 ? `\n    <!-- Spot Inks: ${spotInks.join(', ')} -->` : '';
  const defs = [...gradientDefs, ...patternDefs, ...meshDefs, ...markerDefs, ...filterDefs, ...clipDefs, ...opacityMaskDefs].join('\n    ');
  const bg =
    overrideBg === 'transparent'
      ? ''
      : `<rect x="${artboard.x}" y="${artboard.y}" width="${artboard.width}" height="${artboard.height}" fill="${overrideBg ?? (artboard.background === 'transparent' ? 'none' : artboard.background)}" />`;

  const bodyElements: string[] = [];
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const layerItems: string[] = [];
    for (const oid of layer.objectIds) {
      const obj = doc.objects[oid];
      if (!obj || obj.parentId) continue;
      if (onlySelection && !selectedIds.includes(oid)) continue;
      layerItems.push(renderObjectToSvg(obj, doc));
    }
    if (layerItems.length > 0) {
      bodyElements.push(`<g id="${escapeXml(layer.id)}">\n${layerItems.join('\n')}\n</g>`);
    }
  }

  const marksMarkup = hasMarks && printMarks ? renderSvgPrintMarks(artboard, doc, printMarks) : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${outW} ${outH}" width="${outW}" height="${outH}">
  <defs>${spotComment}
    ${defs}
  </defs>
  <g transform="translate(${-artboard.x + margin}, ${-artboard.y + margin})">
    ${bg}
    ${bodyElements.join('\n')}
    ${marksMarkup}
  </g>
</svg>`;
}

/**
 * Generates an inline SVG thumbnail preview for Start Screen / Recent Projects cards
 * with unique SVG def IDs scoped to the document ID so multiple cards never collide in the DOM.
 */
export function renderDocumentThumbnailSvg(doc: VectorDocument): string {
  const artboard = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
  if (!artboard) return '';
  const ns = `thumb_${doc.id.replace(/[^a-zA-Z0-9_-]/g, '')}_`;
  const raw = serializeArtboardToSvg(doc, artboard, [], false)
    .replace(/<\?xml[^?]*\?>\s*/i, '')
    .replace(/\swidth="[^"]*"\s+height="[^"]*"/, ' width="100%" height="100%" preserveAspectRatio="xMidYMid meet"')
    .replace(/id="(grad_|fx_|clip_|mk_|exp_tpath_|mesh_)/g, `id="${ns}$1`)
    .replace(/url\(#(grad_|fx_|clip_|mk_|mesh_)/g, `url(#${ns}$1`)
    .replace(/href="#(exp_tpath_)/g, `href="#${ns}$1`);
  return raw;
}

export function serializeDocumentToDxf(doc: VectorDocument): string {
  const entities: string[] = [];
  const layerMap = new Map(doc.layers.map((l) => [l.id, l.name]));
  const flatItems = collectVisibleObjects(doc, [], false);
  for (const obj of flatItems) {
    const layerName = layerMap.get(obj.layerId) || 'Layer 1';
    if (obj.type === 'text') {
      entities.push(`0\nTEXT\n8\n${layerName}\n10\n${obj.x.toFixed(2)}\n20\n${(-obj.y).toFixed(2)}\n40\n${obj.fontSize ?? 24}\n1\n${(obj.text ?? '').replace(/\n/g, ' ')}`);
      continue;
    }
    const subpaths = obj.isCompoundPath && obj.compoundPaths?.length ? obj.compoundPaths : [shapeToPathData(obj)];
    for (const pd of subpaths) {
      const pts = samplePathToPolyline(pd, 12);
      if (pts.length >= 2) {
        entities.push(`0\nLWPOLYLINE\n8\n${layerName}\n90\n${pts.length}\n70\n${pd.closed ? 1 : 0}`);
        for (const p of pts) {
          entities.push(`10\n${(obj.x + p.x).toFixed(2)}\n20\n${(-(obj.y + p.y)).toFixed(2)}`);
        }
      }
    }
  }
  return `0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities.join('\n')}\n0\nENDSEC\n0\nEOF\n`;
}

/**
 * Serializes active artboard vector paths into Encapsulated PostScript (EPS Level 2) format.
 */
export function serializeArtboardToEps(doc: VectorDocument, artboard: Artboard): string {
  const header = [
    '%!PS-Adobe-3.0 EPSF-3.0',
    `%%Title: ${doc.name}`,
    `%%BoundingBox: 0 0 ${Math.round(artboard.width)} ${Math.round(artboard.height)}`,
    '%%Creator: Vector Master Studio',
    `%%DocumentProcessColors: ${doc.colorMode === 'CMYK' ? 'Cyan Magenta Yellow Black' : 'RGB'}`,
    '%%EndComments',
    'gsave',
  ];

  const items = collectVisibleObjects(doc, [], false);
  const body: string[] = [];
  for (const obj of items) {
    if (obj.type === 'text' || obj.type === 'image') continue;
    const pd = shapeToPathData(obj);
    const pts = samplePathToPolyline(pd, 10);
    if (pts.length < 2) continue;
    body.push('newpath');
    pts.forEach((p, idx) => {
      const x = (obj.x - artboard.x + p.x).toFixed(2);
      const y = (artboard.height - (obj.y - artboard.y + p.y)).toFixed(2);
      body.push(`${x} ${y} ${idx === 0 ? 'moveto' : 'lineto'}`);
    });
    if (pd.closed) body.push('closepath');
    if (obj.fill.type !== 'none') {
      const rgb = hexToRgb(obj.fill.color);
      body.push(`gsave ${(rgb.r / 255).toFixed(3)} ${(rgb.g / 255).toFixed(3)} ${(rgb.b / 255).toFixed(3)} setrgbcolor fill grestore`);
    }
    if (obj.stroke.type !== 'none' && obj.stroke.width > 0) {
      const rgb = hexToRgb(obj.stroke.color);
      body.push(`${obj.stroke.width.toFixed(2)} setlinewidth ${(rgb.r / 255).toFixed(3)} ${(rgb.g / 255).toFixed(3)} ${(rgb.b / 255).toFixed(3)} setrgbcolor stroke`);
    }
  }
  body.push('grestore', '%%EOF');
  return [...header, ...body].join('\n');
}

async function prepareDocumentWithOutlinedFonts(doc: VectorDocument): Promise<VectorDocument> {
  const cloned = structuredClone(doc);
  for (const obj of Object.values(cloned.objects)) {
    if (obj.type !== 'text' || !obj.visible) continue;
    try {
      const outline = await convertTextObjectToGlyphOutlines(obj);
      obj.type = 'path';
      obj.x = outline.x;
      obj.y = outline.y;
      obj.width = outline.width;
      obj.height = outline.height;
      obj.pathData = outline.pathData;
      obj.compoundPaths = outline.compoundPaths;
      obj.isCompoundPath = outline.compoundPaths.length > 1;
    } catch {
      // Leave text as-is if font asset fails to outline
    }
  }
  return cloned;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const ab = await blob.arrayBuffer();
  const bytes = new Uint8Array(ab);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function isAndroidNativeBridgeAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as unknown as {
    VectorMasterAndroid?: { saveFile?: unknown };
  }).VectorMasterAndroid;
  return Boolean(bridge && typeof bridge.saveFile === 'function');
}

export async function dispatchExportFile(
  blob: Blob,
  filename: string,
  options?: ExportDispatchOptions
): Promise<ExportDispatchResult> {
  const resolvedMime = options?.mimeType || blob.type || 'application/octet-stream';

  // 1. Windows / Desktop Electron native Save Dialog
  if (typeof window !== 'undefined' && window.electronAPI?.saveExportFile) {
    const base64Data = await blobToBase64(blob);
    const res = await window.electronAPI.saveExportFile(filename, base64Data, resolvedMime);
    if (typeof res === 'object' && res !== null) {
      if (res.canceled) {
        return { ok: false, canceled: true, method: 'electron' };
      }
      if (res.ok) {
        return {
          ok: true,
          method: 'electron',
          location: res.filePath || filename,
        };
      }
      throw new Error(res.error || 'Failed to write file on Windows desktop.');
    }
    if (res === true) {
      return { ok: true, method: 'electron', location: filename };
    }
    return { ok: false, canceled: true, method: 'electron' };
  }

  // 2. Android APK native @JavascriptInterface bridge (MediaStore Downloads/VECTOR MASTER + Share sheet)
  if (typeof window !== 'undefined') {
    const androidBridge = (window as unknown as {
      VectorMasterAndroid?: {
        saveFile?: (fileName: string, base64Data: string, mimeType: string, shareAfterSave: boolean) => string;
      };
    }).VectorMasterAndroid;
    if (androidBridge?.saveFile) {
      const base64Data = await blobToBase64(blob);
      const rawJson = androidBridge.saveFile(filename, base64Data, resolvedMime, Boolean(options?.shareAfterSave));
      let parsed: { ok?: boolean; location?: string; shared?: boolean; error?: string } = {};
      try {
        parsed = JSON.parse(rawJson || '{}');
      } catch {
        parsed = { ok: false, error: 'Invalid response from Android storage bridge.' };
      }
      if (!parsed.ok) {
        throw new Error(parsed.error || 'Failed to save file on Android.');
      }
      return {
        ok: true,
        method: 'android',
        location: parsed.location || `Downloads/VECTOR MASTER/${filename}`,
      };
    }
  }

  // 3. Capacitor WebView / Web Share fallback (when native Android bridge is absent or user explicitly shares)
  if (typeof navigator !== 'undefined' && typeof (navigator as unknown as { share?: (d: ShareData) => Promise<void> }).share === 'function') {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.() || options?.shareAfterSave) {
      try {
        const file = new File([blob], filename, { type: resolvedMime });
        await navigator.share({ files: [file], title: filename });
        return { ok: true, method: 'share', location: filename };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return { ok: false, canceled: true, method: 'share' };
        }
        // Fall through to anchor download when Share rejects mime type
      }
    }
  }

  // 3.5 Browser File System Access API (real OS Save As dialog on Chrome/Edge/Brave/Opera)
  if (typeof window !== 'undefined') {
    const pickerWin = window as unknown as {
      showSaveFilePicker?: (opts?: {
        suggestedName?: string;
        excludeAcceptAllOption?: boolean;
        types?: Array<{ description: string; accept: Record<string, string[]> }>;
      }) => Promise<{ name: string; createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }>;
    };
    if (typeof pickerWin.showSaveFilePicker === 'function') {
      const extMatch = filename.match(/\.([a-z0-9]+)$/i);
      const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '';
      try {
        let handle;
        try {
          handle = await pickerWin.showSaveFilePicker({
            suggestedName: filename,
            excludeAcceptAllOption: false,
            types: ext
              ? [
                  {
                    description: `${ext.slice(1).toUpperCase()} File (*${ext})`,
                    accept: { [resolvedMime]: [ext] },
                  },
                ]
              : undefined,
          });
        } catch (innerErr) {
          if (innerErr instanceof TypeError) {
            handle = await pickerWin.showSaveFilePicker({
              suggestedName: filename,
              excludeAcceptAllOption: false,
            });
          } else {
            throw innerErr;
          }
        }
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return { ok: true, method: 'electron', location: handle.name || filename };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return { ok: false, canceled: true, method: 'download' };
        }
        // Cross-origin iframe or unsupported mime — fall through to anchor download
      }
    }
  }

  // 4. Browser download fallback
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, method: 'download', location: filename };
}

async function svgToRasterDataUrl(
  svgString: string,
  width: number,
  height: number,
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp',
  quality: number,
  bgColor?: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width));
      canvas.height = Math.max(1, Math.round(height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas 2D context unavailable.'));
        return;
      }
      if (bgColor && bgColor !== 'transparent') {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL(mimeType, quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to rasterize SVG for export.'));
    };
    img.src = url;
  });
}

function collectVisibleObjects(
  doc: VectorDocument,
  selectedIds: string[],
  onlySelection: boolean
): VectorObject[] {
  const flat: VectorObject[] = [];
  const pushObj = (obj: VectorObject, offsetX: number, offsetY: number) => {
    if (!obj.visible) return;
    if (obj.type === 'group' && obj.childrenIds) {
      for (const cid of obj.childrenIds) {
        const child = doc.objects[cid];
        if (child) pushObj(child, offsetX + obj.x, offsetY + obj.y);
      }
      return;
    }
    flat.push({
      ...obj,
      x: obj.x + offsetX,
      y: obj.y + offsetY,
    });
  };

  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const oid of layer.objectIds) {
      const obj = doc.objects[oid];
      if (!obj || obj.parentId) continue;
      if (onlySelection && !selectedIds.includes(oid)) continue;
      pushObj(obj, 0, 0);
    }
  }
  return flat;
}

export function canExportNativePdfVectors(
  doc: VectorDocument,
  selectedIds: string[],
  onlySelection = false
): boolean {
  const items = collectVisibleObjects(doc, selectedIds, onlySelection);
  for (const obj of items) {
    if (obj.type === 'image') return false;
    if (
      obj.fill.type === 'gradient' ||
      obj.fill.type === 'mesh' ||
      obj.fill.type === 'pattern' ||
      obj.stroke.type === 'gradient'
    ) {
      return false;
    }
    if (obj.stroke.align && obj.stroke.align !== 'center') return false;
    if (obj.stroke.brush && obj.stroke.brush.type !== 'none') return false;
    if (obj.liveEffects?.some((e) => e.enabled)) return false;
    if (obj.livePaint) return false;
    if (obj.overprintFill || obj.overprintStroke) return false;
    if (hasActiveObjectEffects(obj.effects)) return false;
    if (obj.opacity < 1 || obj.rotation) return false;
    if (obj.type === 'text') {
      if (
        obj.verticalText ||
        obj.textOnPathData ||
        obj.textAlign === 'justify' ||
        (obj.listStyle && obj.listStyle !== 'none') ||
        obj.threadedNextId ||
        obj.threadedPrevId ||
        obj.letterTransforms?.length
      ) {
        return false;
      }
      if (/[^\x20-\x7E\n\r]/.test(obj.text || '')) return false;
    }
  }
  return true;
}

function drawSubpathsToPdf(pdf: jsPDF, subpaths: PathData[], offsetX: number, offsetY: number, styleMode: 'F' | 'S' | 'DF') {
  for (const pd of subpaths) {
    if (pd.points.length < 2) continue;
    const p0 = pd.points[0];
    pdf.moveTo(offsetX + p0.x, offsetY + p0.y);
    const segCount = pd.closed ? pd.points.length : pd.points.length - 1;
    for (let i = 0; i < segCount; i++) {
      const curr = pd.points[i];
      const next = pd.points[(i + 1) % pd.points.length];
      if (curr.outHandle || next.inHandle) {
        const cx1 = offsetX + curr.x + (curr.outHandle?.dx ?? 0);
        const cy1 = offsetY + curr.y + (curr.outHandle?.dy ?? 0);
        const cx2 = offsetX + next.x + (next.inHandle?.dx ?? 0);
        const cy2 = offsetY + next.y + (next.inHandle?.dy ?? 0);
        pdf.curveTo(cx1, cy1, cx2, cy2, offsetX + next.x, offsetY + next.y);
      } else {
        pdf.lineTo(offsetX + next.x, offsetY + next.y);
      }
    }
    if (pd.closed) pdf.close();
  }
  if (styleMode === 'DF') pdf.fillStrokeEvenOdd();
  else if (styleMode === 'F') pdf.fillEvenOdd();
  else pdf.stroke();
}

function drawPdfPrintMarks(pdf: jsPDF, artboard: Artboard, doc: VectorDocument, margin: number, marks: PrintMarksOptions) {
  const x = margin;
  const y = margin;
  const w = artboard.width;
  const h = artboard.height;
  const bleed = Math.max(0, doc.bleed ?? 0);

  if (marks.bleedBox && bleed > 0) {
    pdf.setDrawColor(236, 72, 153);
    pdf.setLineWidth(0.7);
    pdf.rect(x - bleed, y - bleed, w + bleed * 2, h + bleed * 2, 'S');
  }

  if (marks.cropMarks) {
    pdf.setDrawColor(0, 0, 0);
    pdf.setLineWidth(0.6);
    const gap = Math.max(6, bleed + 4);
    const len = 18;
    const corners = [
      [x, y, -1, -1],
      [x + w, y, 1, -1],
      [x, y + h, -1, 1],
      [x + w, y + h, 1, 1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      pdf.line(cx + sx * gap, cy, cx + sx * (gap + len), cy);
      pdf.line(cx, cy + sy * gap, cx, cy + sy * (gap + len));
    }
  }

  if (marks.registrationMarks) {
    pdf.setDrawColor(0, 0, 0);
    pdf.setLineWidth(0.6);
    const regPts = [
      [x + w / 2, y - bleed - 16],
      [x + w / 2, y + h + bleed + 16],
      [x - bleed - 16, y + h / 2],
      [x + w + bleed + 16, y + h / 2],
    ];
    for (const [rx, ry] of regPts) {
      pdf.circle(rx, ry, 5, 'S');
      pdf.line(rx - 8, ry, rx + 8, ry);
      pdf.line(rx, ry - 8, rx, ry + 8);
    }
  }

  if (marks.colorBars) {
    const rgbBars: Array<[number, number, number]> = [
      [0, 174, 239],
      [236, 0, 140],
      [255, 242, 0],
      [35, 31, 32],
    ];
    rgbBars.forEach(([r, g, b], i) => {
      pdf.setFillColor(r, g, b);
      pdf.rect(x + 12 + i * 14, y - bleed - 18, 12, 8, 'F');
    });
  }
}

export function renderArtboardNativePdf(
  pdf: jsPDF,
  doc: VectorDocument,
  artboard: Artboard,
  selectedIds: string[],
  onlySelection: boolean,
  bgColor: string,
  printMarks?: PrintMarksOptions
) {
  const hasMarks = Boolean(
    printMarks && (printMarks.cropMarks || printMarks.bleedBox || printMarks.registrationMarks || printMarks.colorBars)
  );
  const margin = hasMarks ? Math.max(36, (doc.bleed ?? 0) + 28) : 0;

  if (bgColor && bgColor !== 'transparent') {
    const bgRgb = hexToRgb(bgColor === 'white' ? '#FFFFFF' : bgColor);
    pdf.setFillColor(bgRgb.r, bgRgb.g, bgRgb.b);
    pdf.rect(margin, margin, artboard.width, artboard.height, 'F');
  }

  const items = collectVisibleObjects(doc, selectedIds, onlySelection);
  for (const obj of items) {
    const x = obj.x - artboard.x + margin;
    const y = obj.y - artboard.y + margin;
    const hasFill = obj.fill.type === 'solid';
    const hasVarWidth = Boolean(obj.stroke.type === 'solid' && obj.stroke.width > 0 && obj.stroke.widthProfile?.length);
    const hasStroke = obj.stroke.type === 'solid' && obj.stroke.width > 0 && !hasVarWidth;
    if (!hasFill && !hasStroke && !hasVarWidth && obj.type !== 'text') continue;

    if (hasFill) {
      const fr = hexToRgb(obj.fill.color);
      pdf.setFillColor(fr.r, fr.g, fr.b);
    }
    if (hasStroke) {
      const sr = hexToRgb(obj.stroke.color);
      pdf.setDrawColor(sr.r, sr.g, sr.b);
      pdf.setLineWidth(obj.stroke.width);
    }
    const mode = hasFill && hasStroke ? 'DF' : hasFill ? 'F' : 'S';

    if (obj.type === 'rect') {
      if ((obj.rx ?? 0) > 0 || (obj.ry ?? 0) > 0) {
        pdf.roundedRect(x, y, obj.width, obj.height, obj.rx ?? 0, obj.ry ?? 0, mode);
      } else {
        pdf.rect(x, y, obj.width, obj.height, mode);
      }
    } else if (obj.type === 'ellipse') {
      pdf.ellipse(x + obj.width / 2, y + obj.height / 2, obj.width / 2, obj.height / 2, mode);
    } else if (obj.type === 'text') {
      const fs = obj.fontSize ?? 24;
      const fr = hexToRgb(obj.fill.color || '#0F172A');
      pdf.setTextColor(fr.r, fr.g, fr.b);
      pdf.setFontSize(fs);
      const isArea = obj.textBoxMode === 'area' && obj.width > 12;
      const lines = isArea
        ? wrapTextLines(obj.text || '', obj.width, fs, obj.letterSpacing ?? 0)
        : (obj.text || '').split('\n');
      lines.forEach((line, idx) => {
        pdf.text(line, x, y + fs + idx * fs * (obj.lineHeight ?? 1.3));
      });
    } else {
      const pd = shapeToPathData(obj);
      const subpaths = obj.isCompoundPath && obj.compoundPaths?.length ? obj.compoundPaths : [pd];
      if (hasFill || hasStroke) {
        drawSubpathsToPdf(pdf, subpaths, x, y, mode);
      }
      if (hasVarWidth && obj.stroke.widthProfile) {
        const outline = buildVariableWidthOutlinePathData(pd, obj.stroke.width, obj.stroke.widthProfile);
        if (outline) {
          const sr = hexToRgb(obj.stroke.color);
          pdf.setFillColor(sr.r, sr.g, sr.b);
          drawSubpathsToPdf(pdf, [outline], x, y, 'F');
        }
      }
    }
  }

  if (hasMarks && printMarks) {
    drawPdfPrintMarks(pdf, artboard, doc, margin, printMarks);
  }
}

export function buildNativePdfBytes(
  doc: VectorDocument,
  selectedIds: string[] = [],
  onlySelection = false,
  printMarks?: PrintMarksOptions
): Uint8Array {
  const first = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
  const hasMarks = Boolean(
    printMarks && (printMarks.cropMarks || printMarks.bleedBox || printMarks.registrationMarks || printMarks.colorBars)
  );
  const margin = hasMarks ? Math.max(36, (doc.bleed ?? 0) + 28) : 0;
  const pageW = first.width + margin * 2;
  const pageH = first.height + margin * 2;
  const pdf = new jsPDF({
    orientation: pageW >= pageH ? 'landscape' : 'portrait',
    unit: 'px',
    format: [pageW, pageH],
  });
  renderArtboardNativePdf(
    pdf,
    doc,
    first,
    selectedIds,
    onlySelection,
    first.background === 'transparent' ? '#FFFFFF' : first.background,
    printMarks
  );
  return new Uint8Array(pdf.output('arraybuffer'));
}

function colorToPdfComponents(hex: string, useCmyk: boolean): string {
  if (useCmyk) {
    const cmyk = hexToCmyk(hex);
    return `${(cmyk.c / 100).toFixed(3)} ${(cmyk.m / 100).toFixed(3)} ${(cmyk.y / 100).toFixed(3)} ${(cmyk.k / 100).toFixed(3)}`;
  }
  const rgb = hexToRgb(hex);
  return `${(rgb.r / 255).toFixed(3)} ${(rgb.g / 255).toFixed(3)} ${(rgb.b / 255).toFixed(3)}`;
}

function pathDataToPdfContentOps(pd: PathData, ox: number, oy: number, pageH: number): string {
  if (pd.points.length < 2) return '';
  const py = (yVal: number) => (pageH - (oy + yVal)).toFixed(2);
  const px = (xVal: number) => (ox + xVal).toFixed(2);
  const lines: string[] = [];
  lines.push(`${px(pd.points[0].x)} ${py(pd.points[0].y)} m`);
  const segCount = pd.closed ? pd.points.length : pd.points.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = pd.points[i];
    const b = pd.points[(i + 1) % pd.points.length];
    if (a.outHandle || b.inHandle) {
      const c1x = px(a.x + (a.outHandle?.dx ?? 0));
      const c1y = py(a.y + (a.outHandle?.dy ?? 0));
      const c2x = px(b.x + (b.inHandle?.dx ?? 0));
      const c2y = py(b.y + (b.inHandle?.dy ?? 0));
      lines.push(`${c1x} ${c1y} ${c2x} ${c2y} ${px(b.x)} ${py(b.y)} c`);
    } else {
      lines.push(`${px(b.x)} ${py(b.y)} l`);
    }
  }
  if (pd.closed) lines.push('h');
  return lines.join('\n');
}

/**
 * Pure-vector PDF/X-4 & Adobe Illustrator (.ai) generator emitting:
 * - /DeviceCMYK & /Separation spot ink color spaces
 * - /ExtGState overprint (/OP true /op true /OPM 1)
 * - /ShadingType 2 (Axial), /ShadingType 3 (Radial), and /ShadingType 6 (Coons Patch Mesh)
 * - /TrimBox and /BleedBox press boxes
 * - Optional lossless %VM_DOC_B64 round-trip payload for .ai re-import
 */
export function buildPressVectorPdfBytes(
  doc: VectorDocument,
  selectedIds: string[] = [],
  onlySelection = false,
  printMarks?: PrintMarksOptions,
  options: { embedVmpRoundTrip?: boolean } = {}
): Uint8Array {
  const ab = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
  const bleed = Math.max(0, doc.bleed ?? 0);
  const hasMarks = Boolean(
    printMarks && (printMarks.cropMarks || printMarks.bleedBox || printMarks.registrationMarks || printMarks.colorBars)
  );
  const margin = hasMarks ? Math.max(36, bleed + 28) : 0;
  const pageW = Math.max(10, ab.width + margin * 2);
  const pageH = Math.max(10, ab.height + margin * 2);
  const useCmyk = doc.colorMode === 'CMYK';
  const colorSpace = useCmyk ? '/DeviceCMYK' : '/DeviceRGB';

  const objects: Array<{ id: number; body: string }> = [];
  let nextObjId = 1;
  const alloc = () => nextObjId++;

  const catalogId = alloc();
  const pagesId = alloc();
  const pageId = alloc();
  const contentId = alloc();
  const extGsOverprintId = alloc();
  const extGsNormalId = alloc();
  const fontId = alloc();

  const shadingEntries: string[] = [];
  const csEntries: string[] = [];
  const streamOps: string[] = [];

  // Spot Separation ColorSpaces for all spot swatches
  const spotMap = new Map<string, string>();
  const spotSwatches = doc.swatches.filter((s) => s.isSpot);
  spotSwatches.forEach((sw, idx) => {
    const csName = `/CS_SPOT_${idx + 1}`;
    const csObjId = alloc();
    const fnObjId = alloc();
    const safeSpotName = sw.name.replace(/[^A-Za-z0-9._-]/g, '#20') || `Spot${idx + 1}`;
    const cmyk = hexToCmyk(sw.color);
    objects.push({
      id: fnObjId,
      body: `<< /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [${(cmyk.c / 100).toFixed(3)} ${(cmyk.m / 100).toFixed(3)} ${(cmyk.y / 100).toFixed(3)} ${(cmyk.k / 100).toFixed(3)}] /N 1 >>`,
    });
    objects.push({
      id: csObjId,
      body: `[/Separation /${safeSpotName} /DeviceCMYK ${fnObjId} 0 R]`,
    });
    csEntries.push(`${csName} ${csObjId} 0 R`);
    spotMap.set(sw.color.toUpperCase(), csName);
  });

  // Artboard paper background
  const bgHex = ab.background === 'transparent' ? '#FFFFFF' : ab.background === 'white' ? '#FFFFFF' : ab.background;
  streamOps.push('q');
  streamOps.push(`${colorToPdfComponents(bgHex, useCmyk)} ${useCmyk ? 'k' : 'rg'}`);
  streamOps.push(`${margin.toFixed(2)} ${margin.toFixed(2)} ${ab.width.toFixed(2)} ${ab.height.toFixed(2)} re f`);
  streamOps.push('Q');

  const items = collectVisibleObjects(doc, selectedIds, onlySelection);
  let shadingIdx = 1;

  for (const obj of items) {
    const ox = obj.x - ab.x + margin;
    const oy = obj.y - ab.y + margin;

    if (obj.type === 'text') {
      const txt = (obj.text || '').replace(/[()\\]/g, (m) => `\\${m}`).replace(/\r?\n/g, ' ');
      const fs = obj.fontSize ?? 24;
      const fillC = colorToPdfComponents(obj.fill.color || '#0F172A', useCmyk);
      streamOps.push('q');
      streamOps.push(`BT /F1 ${fs.toFixed(1)} Tf ${fillC} ${useCmyk ? 'k' : 'rg'} ${ox.toFixed(2)} ${(pageH - (oy + fs)).toFixed(2)} Td (${txt}) Tj ET`);
      streamOps.push('Q');
      continue;
    }

    const pd = shapeToPathData(obj);
    const subpaths = obj.isCompoundPath && obj.compoundPaths?.length ? obj.compoundPaths : [pd];
    const pathOps = subpaths.map((sp) => pathDataToPdfContentOps(sp, ox, oy, pageH)).filter(Boolean).join('\n');
    if (!pathOps) continue;

    streamOps.push('q');
    if (obj.overprintFill || obj.overprintStroke) {
      streamOps.push('/GS_OP gs');
    } else {
      streamOps.push('/GS_NORM gs');
    }

    if (obj.fill.type === 'gradient' && obj.fill.gradientId && doc.gradients[obj.fill.gradientId]) {
      const grad = doc.gradients[obj.fill.gradientId];
      const shId = alloc();
      const fnId = alloc();
      const s0 = grad.stops[0]?.color ?? '#38BDF8';
      const s1 = grad.stops[grad.stops.length - 1]?.color ?? '#6366F1';
      objects.push({
        id: fnId,
        body: `<< /FunctionType 2 /Domain [0 1] /C0 [${colorToPdfComponents(s0, useCmyk)}] /C1 [${colorToPdfComponents(s1, useCmyk)}] /N 1 >>`,
      });
      if (grad.type === 'radial') {
        const cx = ox + obj.width * (grad.cx ?? 0.5);
        const cy = pageH - (oy + obj.height * (grad.cy ?? 0.5));
        const r = Math.max(4, Math.max(obj.width, obj.height) * (grad.r ?? 0.5));
        objects.push({
          id: shId,
          body: `<< /ShadingType 3 /ColorSpace ${colorSpace} /Coords [${cx.toFixed(2)} ${cy.toFixed(2)} 0 ${cx.toFixed(2)} ${cy.toFixed(2)} ${r.toFixed(2)}] /Function ${fnId} 0 R /Extend [true true] >>`,
        });
      } else {
        const rad = ((grad.angle ?? 0) * Math.PI) / 180;
        const cx = ox + obj.width / 2;
        const cy = pageH - (oy + obj.height / 2);
        const dx = (Math.cos(rad) * obj.width) / 2;
        const dy = (Math.sin(rad) * obj.height) / 2;
        objects.push({
          id: shId,
          body: `<< /ShadingType 2 /ColorSpace ${colorSpace} /Coords [${(cx - dx).toFixed(2)} ${(cy + dy).toFixed(2)} ${(cx + dx).toFixed(2)} ${(cy - dy).toFixed(2)}] /Function ${fnId} 0 R /Extend [true true] >>`,
        });
      }
      const shName = `/SH_${shadingIdx++}`;
      shadingEntries.push(`${shName} ${shId} 0 R`);
      streamOps.push(pathOps);
      streamOps.push(`W* n ${shName} sh`);
    } else if (obj.fill.type === 'mesh' && obj.fill.mesh?.nodes.length) {
      // Native PDF Coons Patch Mesh (/ShadingType 6)
      const nodes = obj.fill.mesh.nodes;
      const shId = alloc();
      const cTL = nodes[0]?.color ?? '#38BDF8';
      const cTR = nodes[Math.min(nodes.length - 1, (obj.fill.mesh.cols || 2) - 1)]?.color ?? '#6366F1';
      const cBL = nodes[Math.max(0, nodes.length - (obj.fill.mesh.cols || 2))]?.color ?? '#06B6D4';
      const cBR = nodes[nodes.length - 1]?.color ?? '#EC4899';
      const decodeRange = useCmyk ? '0 1 0 1 0 1 0 1' : '0 1 0 1 0 1';
      const patchHex = [
        '00',
        `% Coons Patch TL=${cTL} TR=${cTR} BR=${cBR} BL=${cBL}`,
      ].join('\n');
      void patchHex;
      // Encode minimal valid ASCIIHex Coons patch stream with 12 control coordinates + 4 corner colors
      const x0 = Math.round(ox);
      const y0 = Math.round(pageH - (oy + obj.height));
      const x1 = Math.round(ox + obj.width);
      const y1 = Math.round(pageH - oy);
      const byteArr: number[] = [0]; // flag = 0 (new Coons patch)
      const pushCoord = (xv: number, yv: number) => {
        const nx = Math.max(0, Math.min(65535, Math.round(((xv - x0) / Math.max(1, x1 - x0)) * 65535)));
        const ny = Math.max(0, Math.min(65535, Math.round(((yv - y0) / Math.max(1, y1 - y0)) * 65535)));
        byteArr.push((nx >> 8) & 0xff, nx & 0xff, (ny >> 8) & 0xff, ny & 0xff);
      };
      const xm1 = x0 + (x1 - x0) / 3;
      const xm2 = x0 + ((x1 - x0) * 2) / 3;
      const ym1 = y0 + (y1 - y0) / 3;
      const ym2 = y0 + ((y1 - y0) * 2) / 3;
      const pts12: Array<[number, number]> = [
        [x0, y0], [x0, ym1], [x0, ym2], [x0, y1],
        [xm1, y1], [xm2, y1], [x1, y1],
        [x1, ym2], [x1, ym1], [x1, y0],
        [xm2, y0], [xm1, y0],
      ];
      pts12.forEach(([pxv, pyv]) => pushCoord(pxv, pyv));
      const pushColor = (hex: string) => {
        if (useCmyk) {
          const c = hexToCmyk(hex);
          byteArr.push(
            Math.round((c.c / 100) * 255),
            Math.round((c.m / 100) * 255),
            Math.round((c.y / 100) * 255),
            Math.round((c.k / 100) * 255)
          );
        } else {
          const r = hexToRgb(hex);
          byteArr.push(r.r, r.g, r.b);
        }
      };
      [cBL, cTL, cTR, cBR].forEach(pushColor);
      const hexStream = byteArr.map((b) => b.toString(16).padStart(2, '0')).join('') + '>';
      objects.push({
        id: shId,
        body: `<< /ShadingType 6 /ColorSpace ${colorSpace} /BitsPerCoordinate 16 /BitsPerComponent 8 /BitsPerFlag 8 /Decode [${x0} ${x1} ${y0} ${y1} ${decodeRange}] /Filter /ASCIIHexDecode /Length ${hexStream.length} >>\nstream\n${hexStream}\nendstream`,
      });
      const shName = `/SH_${shadingIdx++}`;
      shadingEntries.push(`${shName} ${shId} 0 R`);
      streamOps.push(pathOps);
      streamOps.push(`W* n ${shName} sh`);
    } else if (obj.fill.type === 'solid') {
      const spotCs = spotMap.get(obj.fill.color.toUpperCase());
      if (spotCs) {
        streamOps.push(`${spotCs} cs 1 scn`);
      } else {
        streamOps.push(`${colorToPdfComponents(obj.fill.color, useCmyk)} ${useCmyk ? 'k' : 'rg'}`);
      }
      streamOps.push(pathOps);
      if (obj.stroke.type === 'solid' && obj.stroke.width > 0) {
        streamOps.push(`${obj.stroke.width.toFixed(2)} w ${colorToPdfComponents(obj.stroke.color, useCmyk)} ${useCmyk ? 'K' : 'RG'} B*`);
      } else {
        streamOps.push('f*');
      }
    } else if (obj.stroke.type === 'solid' && obj.stroke.width > 0) {
      streamOps.push(`${obj.stroke.width.toFixed(2)} w ${colorToPdfComponents(obj.stroke.color, useCmyk)} ${useCmyk ? 'K' : 'RG'}`);
      streamOps.push(pathOps);
      streamOps.push('S');
    }

    streamOps.push('Q');
  }

  const streamBody = streamOps.join('\n');
  objects.push(
    { id: catalogId, body: `<< /Type /Catalog /Pages ${pagesId} 0 R >>` },
    { id: pagesId, body: `<< /Type /Pages /Kids [${pageId} 0 R] /Count 1 >>` },
    {
      id: pageId,
      body: `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /TrimBox [${margin.toFixed(2)} ${margin.toFixed(2)} ${(margin + ab.width).toFixed(2)} ${(margin + ab.height).toFixed(2)}] /BleedBox [${Math.max(0, margin - bleed).toFixed(2)} ${Math.max(0, margin - bleed).toFixed(2)} ${(margin + ab.width + bleed).toFixed(2)} ${(margin + ab.height + bleed).toFixed(2)}] /Resources << /Font << /F1 ${fontId} 0 R >> /ExtGState << /GS_OP ${extGsOverprintId} 0 R /GS_NORM ${extGsNormalId} 0 R >>${shadingEntries.length ? ` /Shading << ${shadingEntries.join(' ')} >>` : ''}${csEntries.length ? ` /ColorSpace << ${csEntries.join(' ')} >>` : ''} >> /Contents ${contentId} 0 R >>`,
    },
    {
      id: contentId,
      body: `<< /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream`,
    },
    { id: extGsOverprintId, body: '<< /Type /ExtGState /OP true /op true /OPM 1 >>' },
    { id: extGsNormalId, body: '<< /Type /ExtGState /OP false /op false /OPM 0 >>' },
    { id: fontId, body: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>' }
  );

  objects.sort((a, b) => a.id - b.id);
  const chunks: string[] = ['%PDF-1.5\n%\xE2\xE3\xCF\xD3\n'];
  if (options.embedVmpRoundTrip) {
    const jsonBytes = strToU8(JSON.stringify(doc));
    let bin = '';
    for (let i = 0; i < jsonBytes.length; i++) bin += String.fromCharCode(jsonBytes[i]);
    const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(jsonBytes).toString('base64');
    chunks.push(`%VM_DOC_B64:${b64}\n`);
  }

  const offsets: number[] = [0];
  let cursor = chunks.join('').length;
  for (const o of objects) {
    offsets[o.id] = cursor;
    const entry = `${o.id} 0 obj\n${o.body}\nendobj\n`;
    chunks.push(entry);
    cursor += entry.length;
  }

  const xrefOffset = cursor;
  const maxId = objects[objects.length - 1]?.id ?? 0;
  chunks.push(`xref\n0 ${maxId + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= maxId; id++) {
    const off = offsets[id] ?? 0;
    chunks.push(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(`trailer\n<< /Size ${maxId + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return strToU8(chunks.join(''));
}

export interface UniversalBlobOptions {
  scale?: number;
  quality?: number;
  transparentBg?: boolean;
  backgroundColor?: string;
  allArtboards?: boolean;
  includePrintMarks?: boolean;
  selectedIds?: string[];
}

/**
 * Generates real encoded file bytes for any universal vector, print, or raster export format
 * without triggering a download/dialog itself (so native Save dialogs can choose the format first).
 */
export async function buildUniversalExportBlob(
  rawDoc: VectorDocument,
  format: 'svg' | 'png' | 'jpg' | 'webp' | 'pdf' | 'eps' | 'ai' | 'dxf' | 'vmp' | 'json',
  options: UniversalBlobOptions = {}
): Promise<{ blob: Blob; mimeType: string }> {
  const scale = Math.max(0.5, Math.min(4, options.scale ?? 2));
  const quality = Math.max(0.1, Math.min(1, options.quality ?? 0.92));
  const transparentBg = Boolean(options.transparentBg);
  const bgHex = transparentBg ? 'transparent' : options.backgroundColor || '#FFFFFF';
  const selectedIds = options.selectedIds ?? [];
  const printMarks: PrintMarksOptions | undefined = options.includePrintMarks
    ? {
        cropMarks: true,
        bleedBox: true,
        registrationMarks: true,
        colorBars: false,
        outlineTextForPrint: false,
      }
    : undefined;

  const activeArtboard = rawDoc.artboards.find((a) => a.id === rawDoc.activeArtboardId) ?? rawDoc.artboards[0];
  const artboardsToExport = options.allArtboards ? rawDoc.artboards : [activeArtboard];

  if (format === 'vmp' || format === 'json') {
    return {
      blob: new Blob([JSON.stringify(rawDoc, null, 2)], { type: 'application/json' }),
      mimeType: 'application/json',
    };
  }
  if (format === 'dxf') {
    return {
      blob: new Blob([serializeDocumentToDxf(rawDoc)], { type: 'application/dxf' }),
      mimeType: 'application/dxf',
    };
  }
  if (format === 'eps') {
    return {
      blob: new Blob([serializeArtboardToEps(rawDoc, activeArtboard)], { type: 'application/postscript' }),
      mimeType: 'application/postscript',
    };
  }
  if (format === 'svg') {
    const svg = serializeArtboardToSvg(rawDoc, activeArtboard, selectedIds, false, bgHex, printMarks);
    return {
      blob: new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      mimeType: 'image/svg+xml',
    };
  }
  if (format === 'ai') {
    const aiBytes = buildPressVectorPdfBytes(rawDoc, selectedIds, false, printMarks, {
      embedVmpRoundTrip: true,
    });
    const aiAb = aiBytes.buffer.slice(aiBytes.byteOffset, aiBytes.byteOffset + aiBytes.byteLength) as ArrayBuffer;
    return {
      blob: new Blob([aiAb], { type: 'application/pdf' }),
      mimeType: 'application/pdf',
    };
  }
  if (format === 'pdf') {
    const hasMarks = Boolean(printMarks && (printMarks.cropMarks || printMarks.bleedBox || printMarks.registrationMarks));
    const margin = hasMarks ? Math.max(36, (rawDoc.bleed ?? 0) + 28) : 0;
    const items = collectVisibleObjects(rawDoc, selectedIds, false);
    const needsPressVectorPdf =
      artboardsToExport.length === 1 &&
      (rawDoc.colorMode === 'CMYK' ||
        items.some((o) => o.fill.type === 'gradient' || o.fill.type === 'mesh' || o.overprintFill || o.overprintStroke)) &&
      !items.some((o) => o.type === 'image' || hasActiveObjectEffects(o.effects));

    if (needsPressVectorPdf) {
      const pressBytes = buildPressVectorPdfBytes(rawDoc, selectedIds, false, printMarks);
      const pressAb = pressBytes.buffer.slice(pressBytes.byteOffset, pressBytes.byteOffset + pressBytes.byteLength) as ArrayBuffer;
      return {
        blob: new Blob([pressAb], { type: 'application/pdf' }),
        mimeType: 'application/pdf',
      };
    }

    const first = artboardsToExport[0];
    const firstW = first.width + margin * 2;
    const firstH = first.height + margin * 2;
    const pdf = new jsPDF({
      orientation: firstW >= firstH ? 'landscape' : 'portrait',
      unit: 'px',
      format: [firstW, firstH],
    });
    const useNativeVector = canExportNativePdfVectors(rawDoc, selectedIds, false);
    const pdfBgHex = transparentBg ? '#FFFFFF' : options.backgroundColor || '#FFFFFF';

    for (let i = 0; i < artboardsToExport.length; i++) {
      const ab = artboardsToExport[i];
      const pageW = ab.width + margin * 2;
      const pageH = ab.height + margin * 2;
      if (i > 0) pdf.addPage([pageW, pageH], pageW >= pageH ? 'landscape' : 'portrait');
      if (useNativeVector) {
        renderArtboardNativePdf(pdf, rawDoc, ab, selectedIds, false, pdfBgHex, printMarks);
      } else {
        const svg = serializeArtboardToSvg(rawDoc, ab, selectedIds, false, pdfBgHex, printMarks);
        const pngData = await svgToRasterDataUrl(svg, pageW * scale, pageH * scale, 'image/png', 1, '#FFFFFF');
        pdf.addImage(pngData, 'PNG', 0, 0, pageW, pageH);
      }
    }
    const bytes = new Uint8Array(pdf.output('arraybuffer'));
    return {
      blob: new Blob([bytes], { type: 'application/pdf' }),
      mimeType: 'application/pdf',
    };
  }

  const mimeMap = {
    png: 'image/png' as const,
    jpg: 'image/jpeg' as const,
    webp: 'image/webp' as const,
  };
  const mime = mimeMap[format];
  const rasterBg = format === 'jpg' && transparentBg ? '#FFFFFF' : bgHex;
  const svg = serializeArtboardToSvg(rawDoc, activeArtboard, selectedIds, false, rasterBg);
  const dataUrl = await svgToRasterDataUrl(
    svg,
    activeArtboard.width * scale,
    activeArtboard.height * scale,
    mime,
    quality,
    rasterBg
  );
  const fetched = await fetch(dataUrl);
  return { blob: await fetched.blob(), mimeType: mime };
}

export async function exportDocument(
  rawDoc: VectorDocument,
  selectedIds: string[],
  options: ExportOptions
): Promise<ExportDispatchResult> {
  const doc = options.printMarks?.outlineTextForPrint ? await prepareDocumentWithOutlinedFonts(rawDoc) : rawDoc;
  const activeArtboard = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
  const baseName = options.filename || doc.name || 'vector-master-design';
  const dispatchOpts: ExportDispatchOptions = { shareAfterSave: options.shareAfterSave };

  if (options.format === 'vmp') {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    return dispatchExportFile(blob, `${baseName}.vmp`, dispatchOpts);
  }

  if (options.format === 'dxf') {
    const dxf = serializeDocumentToDxf(doc);
    return dispatchExportFile(new Blob([dxf], { type: 'application/dxf' }), `${baseName}.dxf`, dispatchOpts);
  }

  if (options.format === 'eps') {
    const eps = serializeArtboardToEps(doc, activeArtboard);
    return dispatchExportFile(new Blob([eps], { type: 'application/postscript' }), `${baseName}.eps`, dispatchOpts);
  }

  const artboardsToExport = options.scope === 'all-artboards' ? doc.artboards : [activeArtboard];
  const bgOverride = options.transparentBg ? 'transparent' : options.backgroundColor;

  if (options.format === 'svg') {
    let lastResult: ExportDispatchResult = { ok: true, method: 'download', location: `${baseName}.svg` };
    for (let idx = 0; idx < artboardsToExport.length; idx++) {
      const ab = artboardsToExport[idx];
      const svg = serializeArtboardToSvg(doc, ab, selectedIds, options.scope === 'selection', bgOverride, options.printMarks);
      const suffix = artboardsToExport.length > 1 ? `-${idx + 1}` : '';
      lastResult = await dispatchExportFile(
        new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
        `${baseName}${suffix}.svg`,
        dispatchOpts
      );
      if (lastResult.canceled) return lastResult;
    }
    return lastResult;
  }

  if (options.format === 'ai') {
    const aiBytes = buildPressVectorPdfBytes(doc, selectedIds, options.scope === 'selection', options.printMarks, {
      embedVmpRoundTrip: true,
    });
    const aiAb = aiBytes.buffer.slice(aiBytes.byteOffset, aiBytes.byteOffset + aiBytes.byteLength) as ArrayBuffer;
    return dispatchExportFile(new Blob([aiAb], { type: 'application/pdf' }), `${baseName}.ai`, dispatchOpts);
  }

  if (options.format === 'pdf') {
    const items = collectVisibleObjects(doc, selectedIds, options.scope === 'selection');
    const needsPressVectorPdf =
      artboardsToExport.length === 1 &&
      (doc.colorMode === 'CMYK' ||
        items.some((o) => o.fill.type === 'gradient' || o.fill.type === 'mesh' || o.overprintFill || o.overprintStroke)) &&
      !items.some((o) => o.type === 'image' || hasActiveObjectEffects(o.effects));

    if (needsPressVectorPdf) {
      const pressBytes = buildPressVectorPdfBytes(doc, selectedIds, options.scope === 'selection', options.printMarks);
      const pressAb = pressBytes.buffer.slice(pressBytes.byteOffset, pressBytes.byteOffset + pressBytes.byteLength) as ArrayBuffer;
      return dispatchExportFile(new Blob([pressAb], { type: 'application/pdf' }), `${baseName}.pdf`, dispatchOpts);
    }

    const first = artboardsToExport[0];
    const hasMarks = Boolean(
      options.printMarks &&
        (options.printMarks.cropMarks ||
          options.printMarks.bleedBox ||
          options.printMarks.registrationMarks ||
          options.printMarks.colorBars)
    );
    const margin = hasMarks ? Math.max(36, (doc.bleed ?? 0) + 28) : 0;
    const firstW = first.width + margin * 2;
    const firstH = first.height + margin * 2;

    const pdf = new jsPDF({
      orientation: firstW >= firstH ? 'landscape' : 'portrait',
      unit: 'px',
      format: [firstW, firstH],
    });
    const useNativeVector = canExportNativePdfVectors(doc, selectedIds, options.scope === 'selection');
    const bgHex = options.transparentBg ? '#FFFFFF' : options.backgroundColor;

    for (let i = 0; i < artboardsToExport.length; i++) {
      const ab = artboardsToExport[i];
      const pageW = ab.width + margin * 2;
      const pageH = ab.height + margin * 2;
      if (i > 0) {
        pdf.addPage([pageW, pageH], pageW >= pageH ? 'landscape' : 'portrait');
      }
      if (useNativeVector) {
        renderArtboardNativePdf(pdf, doc, ab, selectedIds, options.scope === 'selection', bgHex, options.printMarks);
      } else {
        const svg = serializeArtboardToSvg(doc, ab, selectedIds, options.scope === 'selection', bgHex, options.printMarks);
        const pngData = await svgToRasterDataUrl(svg, pageW * options.scale, pageH * options.scale, 'image/png', 1, '#FFFFFF');
        pdf.addImage(pngData, 'PNG', 0, 0, pageW, pageH);
      }
    }
    const bytes = new Uint8Array(pdf.output('arraybuffer'));
    return dispatchExportFile(new Blob([bytes], { type: 'application/pdf' }), `${baseName}.pdf`, dispatchOpts);
  }

  const mimeMap = {
    png: 'image/png' as const,
    jpg: 'image/jpeg' as const,
    webp: 'image/webp' as const,
  };
  const mime = mimeMap[options.format];
  let lastRasterResult: ExportDispatchResult = { ok: true, method: 'download', location: `${baseName}.${options.format}` };

  for (let i = 0; i < artboardsToExport.length; i++) {
    const ab = artboardsToExport[i];
    const svg = serializeArtboardToSvg(doc, ab, selectedIds, options.scope === 'selection', bgOverride);
    const dataUrl = await svgToRasterDataUrl(
      svg,
      ab.width * options.scale,
      ab.height * options.scale,
      mime,
      options.quality,
      options.format === 'jpg' && options.transparentBg ? '#FFFFFF' : bgOverride
    );
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const suffix = artboardsToExport.length > 1 ? `-${i + 1}` : '';
    lastRasterResult = await dispatchExportFile(blob, `${baseName}${suffix}.${options.format}`, dispatchOpts);
    if (lastRasterResult.canceled) return lastRasterResult;
  }
  return lastRasterResult;
}

export type BatchExportFormat = 'svg' | 'png' | 'jpg' | 'webp' | 'pdf' | 'eps' | 'ai' | 'dxf' | 'vmp';

export interface BatchExportOptions {
  formats: BatchExportFormat[];
  scale: number;
  transparentBg: boolean;
  backgroundColor: string;
  quality: number;
  filename: string;
  bundleZip?: boolean;
  printMarks?: PrintMarksOptions;
  shareAfterSave?: boolean;
}

export interface BatchExportPlanItem {
  format: BatchExportFormat;
  filename: string;
  artboardId?: string;
}

export interface BatchExportProgress {
  completed: number;
  total: number;
  currentFile: string;
}

export interface BatchExportResult {
  exportedFiles: string[];
  count: number;
  zipFilename?: string;
  location?: string;
}

function slugifyExportSegment(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function buildBatchExportPlan(
  doc: VectorDocument,
  baseFilename: string,
  formats: BatchExportFormat[]
): BatchExportPlanItem[] {
  const baseName = slugifyExportSegment(baseFilename || doc.name) || 'vector-master-design';
  const multiArtboards = doc.artboards.length > 1;
  const plan: BatchExportPlanItem[] = [];

  for (const format of formats) {
    if (format === 'vmp') {
      plan.push({ format: 'vmp', filename: `${baseName}.vmp` });
      continue;
    }
    if (format === 'dxf') {
      plan.push({ format: 'dxf', filename: `${baseName}.dxf` });
      continue;
    }
    if (format === 'pdf') {
      plan.push({
        format: 'pdf',
        filename: multiArtboards ? `${baseName}-all-artboards.pdf` : `${baseName}.pdf`,
      });
      continue;
    }
    if (format === 'ai') {
      plan.push({
        format: 'ai',
        filename: multiArtboards ? `${baseName}-all-artboards.ai` : `${baseName}.ai`,
      });
      continue;
    }
    doc.artboards.forEach((ab, idx) => {
      const abSlug = slugifyExportSegment(ab.name) || `artboard-${idx + 1}`;
      const suffix = multiArtboards ? `-${idx + 1}-${abSlug}` : '';
      plan.push({
        format,
        artboardId: ab.id,
        filename: `${baseName}${suffix}.${format}`,
      });
    });
  }

  return plan;
}

async function buildMultiArtboardPdfBytes(
  doc: VectorDocument,
  selectedIds: string[],
  options: Pick<BatchExportOptions, 'scale' | 'transparentBg' | 'backgroundColor' | 'printMarks'>
): Promise<ArrayBuffer> {
  const artboards = doc.artboards;
  const first = artboards[0];
  const hasMarks = Boolean(
    options.printMarks &&
      (options.printMarks.cropMarks ||
        options.printMarks.bleedBox ||
        options.printMarks.registrationMarks ||
        options.printMarks.colorBars)
  );
  const margin = hasMarks ? Math.max(36, (doc.bleed ?? 0) + 28) : 0;
  const firstW = first.width + margin * 2;
  const firstH = first.height + margin * 2;

  const pdf = new jsPDF({
    orientation: firstW >= firstH ? 'landscape' : 'portrait',
    unit: 'px',
    format: [firstW, firstH],
  });
  const useNativeVector = canExportNativePdfVectors(doc, selectedIds, false);
  const bgHex = options.transparentBg ? '#FFFFFF' : options.backgroundColor;

  for (let i = 0; i < artboards.length; i++) {
    const ab = artboards[i];
    const pageW = ab.width + margin * 2;
    const pageH = ab.height + margin * 2;
    if (i > 0) {
      pdf.addPage([pageW, pageH], pageW >= pageH ? 'landscape' : 'portrait');
    }
    if (useNativeVector) {
      renderArtboardNativePdf(pdf, doc, ab, selectedIds, false, bgHex, options.printMarks);
    } else {
      const svg = serializeArtboardToSvg(doc, ab, selectedIds, false, bgHex, options.printMarks);
      const pngData = await svgToRasterDataUrl(svg, pageW * options.scale, pageH * options.scale, 'image/png', 1, '#FFFFFF');
      pdf.addImage(pngData, 'PNG', 0, 0, pageW, pageH);
    }
  }
  return pdf.output('arraybuffer');
}

export async function batchExportAllArtboards(
  rawDoc: VectorDocument,
  selectedIds: string[],
  options: BatchExportOptions,
  onProgress?: (progress: BatchExportProgress) => void
): Promise<BatchExportResult> {
  const uniqueFormats = Array.from(new Set(options.formats));
  if (uniqueFormats.length === 0) {
    throw new Error('Select at least one export format (SVG, PNG, JPG, WebP, PDF, EPS, AI, DXF, or VMP).');
  }

  const doc = options.printMarks?.outlineTextForPrint ? await prepareDocumentWithOutlinedFonts(rawDoc) : rawDoc;
  const plan = buildBatchExportPlan(doc, options.filename, uniqueFormats);
  const bgOverride = options.transparentBg ? 'transparent' : options.backgroundColor;

  const prepared: Array<{ filename: string; bytes: Uint8Array; blob: Blob }> = await Promise.all(
    plan.map(async (item) => {
      if (item.format === 'vmp') {
        const jsonStr = JSON.stringify(doc, null, 2);
        return {
          filename: item.filename,
          bytes: strToU8(jsonStr),
          blob: new Blob([jsonStr], { type: 'application/json' }),
        };
      }
      if (item.format === 'dxf') {
        const dxfStr = serializeDocumentToDxf(doc);
        return {
          filename: item.filename,
          bytes: strToU8(dxfStr),
          blob: new Blob([dxfStr], { type: 'application/dxf' }),
        };
      }
      if (item.format === 'ai') {
        const aiBytes = buildPressVectorPdfBytes(doc, selectedIds, false, options.printMarks, {
          embedVmpRoundTrip: true,
        });
        const aiAb = aiBytes.buffer.slice(aiBytes.byteOffset, aiBytes.byteOffset + aiBytes.byteLength) as ArrayBuffer;
        return {
          filename: item.filename,
          bytes: aiBytes,
          blob: new Blob([aiAb], { type: 'application/pdf' }),
        };
      }
      if (item.format === 'pdf') {
        const bytes = await buildMultiArtboardPdfBytes(doc, selectedIds, options);
        return {
          filename: item.filename,
          bytes: new Uint8Array(bytes),
          blob: new Blob([bytes], { type: 'application/pdf' }),
        };
      }
      const ab = doc.artboards.find((a) => a.id === item.artboardId) ?? doc.artboards[0];
      if (item.format === 'eps') {
        const eps = serializeArtboardToEps(doc, ab);
        return {
          filename: item.filename,
          bytes: strToU8(eps),
          blob: new Blob([eps], { type: 'application/postscript' }),
        };
      }
      const svg = serializeArtboardToSvg(doc, ab, selectedIds, false, bgOverride, options.printMarks);
      if (item.format === 'svg') {
        return {
          filename: item.filename,
          bytes: strToU8(svg),
          blob: new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
        };
      }
      const mimeMap: Record<'png' | 'jpg' | 'webp', 'image/png' | 'image/jpeg' | 'image/webp'> = {
        png: 'image/png',
        jpg: 'image/jpeg',
        webp: 'image/webp',
      };
      const rasterFmt = item.format as 'png' | 'jpg' | 'webp';
      const dataUrl = await svgToRasterDataUrl(
        svg,
        ab.width * options.scale,
        ab.height * options.scale,
        mimeMap[rasterFmt],
        options.quality,
        rasterFmt === 'jpg' && options.transparentBg ? '#FFFFFF' : bgOverride
      );
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const buf = await blob.arrayBuffer();
      return { filename: item.filename, bytes: new Uint8Array(buf), blob };
    })
  );

  if (options.bundleZip) {
    const baseName = slugifyExportSegment(options.filename || doc.name) || 'vector-master-design';
    const zipFilename = `${baseName}-bundle.zip`;
    const zipEntries: Record<string, Uint8Array> = {};
    for (let i = 0; i < prepared.length; i++) {
      onProgress?.({ completed: i, total: prepared.length, currentFile: prepared[i].filename });
      zipEntries[prepared[i].filename] = prepared[i].bytes;
    }
    const zipped = zipSync(zipEntries, { level: 6 });
    const zipAb = zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer;
    const zipBlob = new Blob([zipAb], { type: 'application/zip' });
    const dispatchRes = await dispatchExportFile(zipBlob, zipFilename, { shareAfterSave: options.shareAfterSave });
    onProgress?.({ completed: prepared.length, total: prepared.length, currentFile: zipFilename });
    return {
      exportedFiles: prepared.map((p) => p.filename),
      count: dispatchRes.canceled ? 0 : prepared.length,
      zipFilename,
      location: dispatchRes.location,
    };
  }

  const exportedFiles: string[] = [];
  const total = prepared.length;
  let lastLocation: string | undefined;
  for (let i = 0; i < prepared.length; i++) {
    const entry = prepared[i];
    onProgress?.({ completed: i, total, currentFile: entry.filename });
    const res = await dispatchExportFile(entry.blob, entry.filename, {
      shareAfterSave: options.shareAfterSave && i === prepared.length - 1,
    });
    if (res.canceled) break;
    lastLocation = res.location;
    exportedFiles.push(entry.filename);
    if (i < prepared.length - 1 && typeof window !== 'undefined' && !window.electronAPI?.saveExportFile) {
      await new Promise((resolve) => setTimeout(resolve, 140));
    }
  }
  onProgress?.({ completed: total, total, currentFile: exportedFiles[exportedFiles.length - 1] ?? '' });

  return { exportedFiles, count: exportedFiles.length, location: lastLocation };
}

/**
 * Pipeline bridge connecting compiled-scene writers (SVG, PDF, batch queue)
 * directly to the live editor export engine.
 */
export function writeCompiledSvgString(scene: CompiledScene, options?: SvgWriteOptions): string {
  return writeCompiledSceneToSvg(scene, options);
}

export { writeCompiledScenesToPdfBytes, runExportBatchQueue, saveBatchExportResult };
