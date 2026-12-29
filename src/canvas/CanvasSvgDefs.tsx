import React from 'react';
import { hasActiveObjectEffects } from '../engine/effectsEngine';
import { expandPatternPrimitivesForTileMode, resolvePatternTileSize } from '../engine/patternEngine';
import { pathDataToSvgD, shapeToPathData } from '../engine/pathEngine';
import { Artboard, VectorDocument, ViewSettings } from '../engine/types';

export interface CanvasSvgDefsProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  view: ViewSettings;
  visibleCulledSet: Set<string> | null;
}

/**
 * Shared SVG <defs> registry for the active canvas: gradients, seamless patterns,
 * inside-stroke clip paths, pixel/document grids, arrow markers, effects filters,
 * clipping masks, and opacity masks.
 */
export const CanvasSvgDefs: React.FC<CanvasSvgDefsProps> = React.memo(
  ({ doc, activeArtboard, view, visibleCulledSet }) => (
    <defs>
      {/* Gradients (Linear, Radial, Freeform) */}
      {Object.values(doc.gradients).map((g) => {
        if (g.type === 'freeform' && g.freeformPoints?.length) {
          return (
            <pattern
              key={g.id}
              id={g.id}
              patternUnits="objectBoundingBox"
              width="1"
              height="1"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <rect width="100" height="100" fill={g.freeformPoints[0].color} />
              {g.freeformPoints.map((fp) => {
                const fid = `ff_${g.id}_${fp.id}`;
                const rPct = Math.round((fp.radius ?? 0.55) * 100);
                return (
                  <React.Fragment key={fid}>
                    <radialGradient id={fid} cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor={fp.color} stopOpacity={fp.opacity ?? 0.95} />
                      <stop offset="100%" stopColor={fp.color} stopOpacity={0} />
                    </radialGradient>
                    <rect
                      x={fp.xRatio * 100 - rPct}
                      y={fp.yRatio * 100 - rPct}
                      width={rPct * 2}
                      height={rPct * 2}
                      fill={`url(#${fid})`}
                    />
                  </React.Fragment>
                );
              })}
            </pattern>
          );
        }
        if (g.type === 'radial') {
          return (
            <radialGradient key={g.id} id={g.id} cx={g.cx ?? 0.5} cy={g.cy ?? 0.5} r={g.r ?? 0.65}>
              {g.stops.map((s) => (
                <stop key={s.id} offset={`${s.offset * 100}%`} stopColor={s.color} stopOpacity={s.opacity} />
              ))}
            </radialGradient>
          );
        }
        const rad = ((g.angle ?? 0) * Math.PI) / 180;
        const x1 = 50 - Math.cos(rad) * 50;
        const y1 = 50 - Math.sin(rad) * 50;
        const x2 = 50 + Math.cos(rad) * 50;
        const y2 = 50 + Math.sin(rad) * 50;
        return (
          <linearGradient key={g.id} id={g.id} x1={`${x1}%`} y1={`${y1}%`} x2={`${x2}%`} y2={`${y2}%`}>
            {g.stops.map((s) => (
              <stop key={s.id} offset={`${s.offset * 100}%`} stopColor={s.color} stopOpacity={s.opacity} />
            ))}
          </linearGradient>
        );
      })}

      {/* Seamless Vector Pattern Swatches */}
      {doc.patterns &&
        Object.values(doc.patterns).map((pat) => {
          const tile = resolvePatternTileSize(pat);
          const offsets = expandPatternPrimitivesForTileMode(pat);
          return (
            <pattern
              key={pat.id}
              id={`pat_${pat.id}`}
              width={tile.width}
              height={tile.height}
              patternUnits="userSpaceOnUse"
            >
              {pat.background && pat.background !== 'transparent' && (
                <rect width={tile.width} height={tile.height} fill={pat.background} />
              )}
              {offsets.map((off, oIdx) =>
                pat.primitives.map((pr, pIdx) => {
                  const key = `${pat.id}_${oIdx}_${pIdx}`;
                  if (pr.kind === 'circle') {
                    return (
                      <circle
                        key={key}
                        cx={pr.x + off.offsetX}
                        cy={pr.y + off.offsetY}
                        r={pr.r ?? 4}
                        fill={pr.fill ?? 'none'}
                        stroke={pr.stroke ?? 'none'}
                        strokeWidth={pr.strokeWidth ?? 1}
                      />
                    );
                  }
                  if (pr.kind === 'rect') {
                    return (
                      <rect
                        key={key}
                        x={pr.x + off.offsetX}
                        y={pr.y + off.offsetY}
                        width={pr.width ?? 10}
                        height={pr.height ?? 10}
                        fill={pr.fill ?? 'none'}
                        stroke={pr.stroke ?? 'none'}
                        strokeWidth={pr.strokeWidth ?? 1}
                      />
                    );
                  }
                  if (pr.kind === 'line') {
                    return (
                      <line
                        key={key}
                        x1={pr.x + off.offsetX}
                        y1={pr.y + off.offsetY}
                        x2={(pr.x2 ?? pr.x) + off.offsetX}
                        y2={(pr.y2 ?? pr.y) + off.offsetY}
                        stroke={pr.stroke ?? '#0F172A'}
                        strokeWidth={pr.strokeWidth ?? 1}
                        strokeLinecap="round"
                      />
                    );
                  }
                  if (pr.kind === 'polygon' && pr.points) {
                    return (
                      <polygon
                        key={key}
                        points={pr.points}
                        transform={`translate(${off.offsetX}, ${off.offsetY})`}
                        fill={pr.fill ?? 'none'}
                        stroke={pr.stroke ?? 'none'}
                        strokeWidth={pr.strokeWidth ?? 1}
                      />
                    );
                  }
                  return null;
                })
              )}
            </pattern>
          );
        })}

      {/* Inside-Stroke Clipping Paths */}
      {Object.values(doc.objects).map((obj) => {
        if (obj.stroke.align !== 'inside' || obj.type === 'group' || obj.type === 'image' || obj.type === 'text') return null;
        if (visibleCulledSet && !obj.parentId && !visibleCulledSet.has(obj.id)) return null;
        const d = obj.isCompoundPath && obj.compoundPaths?.length
          ? obj.compoundPaths.map(pathDataToSvgD).join(' ')
          : pathDataToSvgD(shapeToPathData(obj));
        return (
          <clipPath key={`in_clip_${obj.id}`} id={`inside_clip_${obj.id}`}>
            <path d={d} clipRule={obj.isCompoundPath ? 'evenodd' : 'nonzero'} />
          </clipPath>
        );
      })}

      {/* High-Zoom Pixel Preview Grid */}
      <pattern id="vm_pixel_grid" width="1" height="1" patternUnits="userSpaceOnUse">
        <path d="M 1 0 L 0 0 0 1" fill="none" stroke="rgba(148,163,184,0.28)" strokeWidth={0.08} />
      </pattern>

      {/* Mesh Gradient Patterns (Viewport-culled on large scenes) */}
      {Object.values(doc.objects).map((obj) => {
        if (obj.fill.type !== 'mesh' || !obj.fill.mesh?.nodes.length) return null;
        if (visibleCulledSet && !obj.parentId && !visibleCulledSet.has(obj.id)) return null;
        return (
          <pattern
            key={`mesh_pat_${obj.id}`}
            id={`mesh_pat_${obj.id}`}
            patternUnits="objectBoundingBox"
            width="1"
            height="1"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <rect width="100" height="100" fill={obj.fill.mesh.nodes[0]?.color ?? obj.fill.color} />
            {obj.fill.mesh.nodes.map((node) => {
              const gid = `mg_${obj.id}_${node.id}`;
              return (
                <React.Fragment key={gid}>
                  <radialGradient id={gid} cx="50%" cy="50%" r="68%">
                    <stop offset="0%" stopColor={node.color} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={node.color} stopOpacity={0} />
                  </radialGradient>
                  <rect
                    x={node.xRatio * 100 - 70}
                    y={node.yRatio * 100 - 70}
                    width="140"
                    height="140"
                    fill={`url(#${gid})`}
                  />
                </React.Fragment>
              );
            })}
          </pattern>
        );
      })}

      {/* Calibrated Grid Pattern anchored to active artboard origin with intersection ticks */}
      <pattern
        id="vm_grid_pattern"
        x={activeArtboard.x}
        y={activeArtboard.y}
        width={doc.gridSize}
        height={doc.gridSize}
        patternUnits="userSpaceOnUse"
      >
        <path
          d={`M ${doc.gridSize} 0 L 0 0 0 ${doc.gridSize}`}
          fill="none"
          stroke={view.snapToGrid ? 'rgba(56,189,248,0.28)' : 'rgba(148,163,184,0.22)'}
          strokeWidth={1 / view.zoom}
        />
        {view.snapToGrid && (
          <circle cx={0} cy={0} r={1.6 / view.zoom} fill="rgba(56,189,248,0.55)" />
        )}
      </pattern>

      {/* Checkerboard for transparent artboards */}
      <pattern id="vm_checker" width="24" height="24" patternUnits="userSpaceOnUse">
        <rect width="24" height="24" fill="#ffffff" />
        <rect width="12" height="12" fill="#e2e8f0" />
        <rect x="12" y="12" width="12" height="12" fill="#e2e8f0" />
      </pattern>

      {/* Arrow Markers */}
      <marker id="mk_arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke" />
      </marker>
      <marker id="mk_circle" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5">
        <circle cx="5" cy="5" r="4" fill="context-stroke" />
      </marker>
      <marker id="mk_diamond" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 5 0 L 10 5 L 5 10 L 0 5 z" fill="context-stroke" />
      </marker>

      {/* Object Effects Filters (Viewport-culled + Inner Shadow support) */}
      {Object.values(doc.objects).map((obj) => {
        if (!hasActiveObjectEffects(obj.effects)) return null;
        if (visibleCulledSet && !obj.parentId && !visibleCulledSet.has(obj.id)) return null;
        const hasBlur = Boolean(obj.effects.blur?.enabled);
        const hasShadow = Boolean(obj.effects.dropShadow?.enabled);
        const hasGlow = Boolean(obj.effects.glow?.enabled);
        const hasInnerShadow = Boolean(obj.effects.innerShadow?.enabled);
        const baseInput = hasBlur ? 'fxBlurBase' : 'SourceGraphic';

        if (hasBlur && !hasShadow && !hasGlow && !hasInnerShadow) {
          return (
            <filter key={`fx_${obj.id}`} id={`fx_${obj.id}`} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation={obj.effects.blur!.radius} />
            </filter>
          );
        }

        return (
          <filter key={`fx_${obj.id}`} id={`fx_${obj.id}`} x="-60%" y="-60%" width="220%" height="220%">
            {hasBlur && (
              <feGaussianBlur
                in="SourceGraphic"
                stdDeviation={obj.effects.blur!.radius}
                result="fxBlurBase"
              />
            )}
            {hasShadow && obj.effects.dropShadow && (
              <>
                <feGaussianBlur
                  in={baseInput}
                  stdDeviation={obj.effects.dropShadow.blur}
                  result="fxShadowBlur"
                />
                <feFlood
                  floodColor={obj.effects.dropShadow.color}
                  floodOpacity={obj.effects.dropShadow.opacity}
                  result="fxShadowColor"
                />
                <feComposite in="fxShadowColor" in2="fxShadowBlur" operator="in" result="fxShadowMasked" />
                <feOffset
                  in="fxShadowMasked"
                  dx={obj.effects.dropShadow.dx}
                  dy={obj.effects.dropShadow.dy}
                  result="fxShadowOut"
                />
              </>
            )}
            {hasGlow && obj.effects.glow && (
              <>
                <feGaussianBlur
                  in={baseInput}
                  stdDeviation={obj.effects.glow.radius}
                  result="fxGlowBlur"
                />
                <feFlood
                  floodColor={obj.effects.glow.color}
                  floodOpacity={obj.effects.glow.opacity}
                  result="fxGlowColor"
                />
                <feComposite in="fxGlowColor" in2="fxGlowBlur" operator="in" result="fxGlowMasked" />
                <feOffset
                  in="fxGlowMasked"
                  dx={obj.effects.glow.dx ?? 0}
                  dy={obj.effects.glow.dy ?? 0}
                  result="fxGlowOut"
                />
              </>
            )}
            {hasInnerShadow && obj.effects.innerShadow && (
              <>
                <feFlood
                  floodColor={obj.effects.innerShadow.color}
                  floodOpacity={obj.effects.innerShadow.opacity}
                  result="fxInnerFlood"
                />
                <feComposite
                  in="fxInnerFlood"
                  in2="SourceAlpha"
                  operator="out"
                  result="fxInnerInverse"
                />
                <feGaussianBlur
                  in="fxInnerInverse"
                  stdDeviation={obj.effects.innerShadow.blur}
                  result="fxInnerBlur"
                />
                <feOffset
                  in="fxInnerBlur"
                  dx={obj.effects.innerShadow.dx}
                  dy={obj.effects.innerShadow.dy}
                  result="fxInnerOffset"
                />
                <feComposite
                  in="fxInnerOffset"
                  in2="SourceAlpha"
                  operator="in"
                  result="fxInnerShadowOut"
                />
              </>
            )}
            <feMerge>
              {hasShadow && <feMergeNode in="fxShadowOut" />}
              {hasGlow && <feMergeNode in="fxGlowOut" />}
              <feMergeNode in={baseInput} />
              {hasInnerShadow && <feMergeNode in="fxInnerShadowOut" />}
            </feMerge>
          </filter>
        );
      })}

      {/* Clipping Mask Definitions */}
      {Object.values(doc.objects).map((grp) => {
        if (grp.type !== 'group' || !grp.isClippingMask || !grp.childrenIds || grp.childrenIds.length < 2) return null;
        if (visibleCulledSet && !grp.parentId && !visibleCulledSet.has(grp.id)) return null;
        const maskObj = doc.objects[grp.childrenIds[grp.childrenIds.length - 1]];
        if (!maskObj) return null;
        const mcx = maskObj.width / 2;
        const mcy = maskObj.height / 2;
        const mTrans = [`translate(${maskObj.x}, ${maskObj.y})`];
        if (maskObj.rotation) mTrans.push(`rotate(${maskObj.rotation}, ${mcx}, ${mcy})`);
        if (maskObj.scaleX !== 1 || maskObj.scaleY !== 1) {
          mTrans.push(`translate(${mcx}, ${mcy}) scale(${maskObj.scaleX}, ${maskObj.scaleY}) translate(${-mcx}, ${-mcy})`);
        }
        const mAttr = mTrans.join(' ');
        return (
          <clipPath key={`clip_${grp.id}`} id={`clip_${grp.id}`}>
            {maskObj.type === 'rect' ? (
              <rect x={0} y={0} width={maskObj.width} height={maskObj.height} rx={maskObj.rx ?? 0} ry={maskObj.ry ?? 0} transform={mAttr} />
            ) : maskObj.type === 'ellipse' ? (
              <ellipse cx={mcx} cy={mcy} rx={mcx} ry={mcy} transform={mAttr} />
            ) : (
              <path
                d={
                  maskObj.isCompoundPath && maskObj.compoundPaths?.length
                    ? maskObj.compoundPaths.map(pathDataToSvgD).join(' ')
                    : pathDataToSvgD(shapeToPathData(maskObj))
                }
                transform={mAttr}
              />
            )}
          </clipPath>
        );
      })}

      {/* Opacity Mask Definitions (Luminance / Alpha Gradient Masks) */}
      {Object.values(doc.objects).map((obj) => {
        if (!obj.opacityMask?.enabled) return null;
        if (visibleCulledSet && !obj.parentId && !visibleCulledSet.has(obj.id)) return null;
        const om = obj.opacityMask;
        const rad = ((om.gradientAngle ?? 0) * Math.PI) / 180;
        const x1 = 50 - Math.cos(rad) * 50;
        const y1 = 50 - Math.sin(rad) * 50;
        const x2 = 50 + Math.cos(rad) * 50;
        const y2 = 50 + Math.sin(rad) * 50;
        const s0 = om.invert ? om.endOpacity : om.startOpacity;
        const s1 = om.invert ? om.startOpacity : om.endOpacity;
        return (
          <mask
            key={`opmask_${obj.id}`}
            id={`opmask_${obj.id}`}
            maskContentUnits="objectBoundingBox"
            style={{ maskType: om.mode === 'alpha' ? 'alpha' : 'luminance' }}
          >
            <linearGradient id={`opm_g_${obj.id}`} x1={`${x1}%`} y1={`${y1}%`} x2={`${x2}%`} y2={`${y2}%`}>
              <stop offset="0%" stopColor={om.mode === 'alpha' ? '#ffffff' : `rgb(${Math.round(s0 * 255)},${Math.round(s0 * 255)},${Math.round(s0 * 255)})`} stopOpacity={om.mode === 'alpha' ? s0 : 1} />
              <stop offset="100%" stopColor={om.mode === 'alpha' ? '#ffffff' : `rgb(${Math.round(s1 * 255)},${Math.round(s1 * 255)},${Math.round(s1 * 255)})`} stopOpacity={om.mode === 'alpha' ? s1 : 1} />
            </linearGradient>
            <rect x={0} y={0} width={1} height={1} fill={`url(#opm_g_${obj.id})`} />
          </mask>
        );
      })}
    </defs>
  )
);
