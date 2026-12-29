import React from 'react';
import { runPathfinderOperation } from '../engine/booleanOps';
import { hasActiveObjectEffects } from '../engine/effectsEngine';
import { buildFontFeatureStyleStrings, wrapTextLines } from '../engine/fontOutlineEngine';
import { layoutMultiColumnAreaText } from '../engine/advancedToolsEngine';
import {
  computeRepeatInstanceTransforms,
  formatDimensionMeasurement,
} from '../engine/universalStudioEngine';
import { buildRoundedRectPathD, hasPerCornerRadii } from '../engine/liveDistortEngine';
import { evaluateObjectAppearanceStack } from '../engine/appearanceStackEngine';
import { buildBrushRenderPaths } from '../engine/brushEngine';
import { formatTextWithListStyle, layoutTextWithWrapObstructions } from '../engine/editorialTextEngine';
import {
  buildVariableWidthOutlinePathData,
  pathDataToSvgD,
  shapeToPathData,
} from '../engine/pathEngine';
import { GradientDef, PatternDef, VectorObject } from '../engine/types';

export function renderStyledLineTspans(
  lineText: string,
  lineStartOffset: number,
  spans: VectorObject['textSpans'],
  defaultFill: string
): React.ReactNode {
  if (!spans || spans.length === 0) return lineText || ' ';
  const lineEnd = lineStartOffset + lineText.length;
  const intersecting = spans.filter((s) => s.end > lineStartOffset && s.start < lineEnd);
  if (intersecting.length === 0) return lineText || ' ';

  const breaks = new Set<number>([0, lineText.length]);
  for (const s of intersecting) {
    breaks.add(Math.max(0, s.start - lineStartOffset));
    breaks.add(Math.min(lineText.length, s.end - lineStartOffset));
  }
  const sorted = Array.from(breaks).sort((a, b) => a - b);
  const parts: React.ReactNode[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const segStart = sorted[i];
    const segEnd = sorted[i + 1];
    if (segEnd <= segStart) continue;
    const globalMid = lineStartOffset + (segStart + segEnd) / 2;
    const active = intersecting.filter((s) => globalMid >= s.start && globalMid <= s.end);
    const merged = active[active.length - 1];
    const slice = lineText.slice(segStart, segEnd);
    if (!merged) {
      parts.push(<React.Fragment key={segStart}>{slice}</React.Fragment>);
    } else {
      parts.push(
        <tspan
          key={segStart}
          fill={merged.color ?? defaultFill}
          fontWeight={merged.fontWeight}
          fontStyle={merged.fontStyle}
          fontSize={merged.fontSize}
        >
          {slice}
        </tspan>
      );
    }
  }
  return parts.length > 0 ? parts : lineText || ' ';
}

export interface MemoVectorObjectProps {
  obj: VectorObject;
  objectsMap: Record<string, VectorObject>;
  gradients: Record<string, GradientDef>;
  patterns?: Record<string, PatternDef>;
  viewMode?: 'preview' | 'outline' | 'pixel' | 'overprint';
  threadedLinesMap?: Record<string, string[]>;
  wrapObstructions?: VectorObject[];
  isolatedGroupId: string | null;
  visibleCulledSet: Set<string> | null;
  insideIsolatedTree?: boolean;
  editingTextId?: string | null;
  onEditText: (id: string) => void;
  onEnterIsolation: (id: string, name: string) => void;
}

export const MemoVectorObject: React.FC<MemoVectorObjectProps> = React.memo(
  ({
    obj,
    objectsMap,
    gradients,
    patterns,
    viewMode = 'preview',
    threadedLinesMap,
    wrapObstructions,
    isolatedGroupId,
    visibleCulledSet,
    insideIsolatedTree = false,
    editingTextId = null,
    onEditText,
    onEnterIsolation,
  }) => {
    if (!obj.visible) return null;
    if (!insideIsolatedTree && !obj.parentId && visibleCulledSet && !visibleCulledSet.has(obj.id)) {
      return null;
    }

    const isOutline = viewMode === 'outline';
    const isOverprint = viewMode === 'overprint';

    const cx = obj.width / 2;
    const cy = obj.height / 2;
    const transformParts = [`translate(${obj.x}, ${obj.y})`];
    if (obj.rotation) transformParts.push(`rotate(${obj.rotation}, ${cx}, ${cy})`);
    if (obj.scaleX !== 1 || obj.scaleY !== 1) {
      transformParts.push(`translate(${cx}, ${cy}) scale(${obj.scaleX}, ${obj.scaleY}) translate(${-cx}, ${-cy})`);
    }
    if (obj.skewX) transformParts.push(`skewX(${obj.skewX})`);
    if (obj.skewY) transformParts.push(`skewY(${obj.skewY})`);

    const rawFillVal =
      obj.fill.type === 'none'
        ? 'none'
        : obj.fill.type === 'pattern' && obj.fill.patternId && patterns?.[obj.fill.patternId]
          ? `url(#pat_${obj.fill.patternId})`
          : obj.fill.type === 'mesh' && obj.fill.mesh?.nodes.length
            ? `url(#mesh_pat_${obj.id})`
            : obj.fill.type === 'gradient' && obj.fill.gradientId && gradients[obj.fill.gradientId]
              ? `url(#${obj.fill.gradientId})`
              : obj.fill.color;

    const rawStrokeVal =
      obj.stroke.type === 'none' || obj.stroke.width <= 0
        ? 'none'
        : obj.stroke.type === 'gradient' && obj.stroke.gradientId && gradients[obj.stroke.gradientId]
          ? `url(#${obj.stroke.gradientId})`
          : obj.stroke.color;

    const isDimmedByIsolation = Boolean(isolatedGroupId) && !insideIsolatedTree && obj.id !== isolatedGroupId;
    const isNowInIsolatedSubtree = insideIsolatedTree || obj.id === isolatedGroupId;

    const fillVal = isOutline ? 'none' : rawFillVal;
    const strokeVal = isOutline ? (isDimmedByIsolation ? '#475569' : '#38BDF8') : rawStrokeVal;
    const strokeAlign = obj.stroke.align ?? 'center';
    const hasBrush = !isOutline && rawStrokeVal !== 'none' && Boolean(obj.stroke.brush && obj.stroke.brush.type !== 'none');

    const hasLiveEffects = !isOutline && Boolean(obj.liveEffects?.some((e) => e.enabled));
    const evaluatedAppearance = hasLiveEffects ? evaluateObjectAppearanceStack(obj) : null;
    const activeBasePathData = evaluatedAppearance ? evaluatedAppearance.primaryPath : null;

    const hasVariableWidth =
      !isOutline &&
      !hasBrush &&
      strokeVal !== 'none' &&
      obj.stroke.width > 0 &&
      Boolean(obj.stroke.widthProfile && obj.stroke.widthProfile.length >= 2) &&
      (obj.type === 'path' || obj.type === 'polygon' || obj.type === 'star' || obj.type === 'line' || obj.type === 'rect' || obj.type === 'ellipse');

    const effectivePathForStroke =
      activeBasePathData ??
      (obj.type === 'path' || obj.type === 'polygon' || obj.type === 'star' || obj.type === 'line' || obj.type === 'rect' || obj.type === 'ellipse'
        ? shapeToPathData(obj)
        : null);

    const variableWidthOutline =
      hasVariableWidth && effectivePathForStroke
        ? buildVariableWidthOutlinePathData(effectivePathForStroke, obj.stroke.width, obj.stroke.widthProfile ?? [])
        : null;
    const variableWidthRibbonD = variableWidthOutline ? pathDataToSvgD(variableWidthOutline) : null;

    const brushRenderShapes =
      hasBrush && effectivePathForStroke
        ? buildBrushRenderPaths(effectivePathForStroke, obj.stroke.brush, obj.stroke.width, obj.id)
        : null;

    const filterAttr = !isOutline && hasActiveObjectEffects(obj.effects) ? `url(#fx_${obj.id})` : undefined;

    const delegateStrokeToSpecialRender =
      !isOutline && (hasVariableWidth || hasBrush || strokeAlign === 'inside' || strokeAlign === 'outside');

    const commonProps = {
      fill: fillVal,
      stroke: isOutline ? strokeVal : delegateStrokeToSpecialRender ? 'none' : strokeVal,
      strokeWidth: isOutline ? 1 : strokeVal === 'none' || delegateStrokeToSpecialRender ? 0 : obj.stroke.width,
      strokeDasharray: !isOutline && obj.stroke.dashArray.length ? obj.stroke.dashArray.join(' ') : undefined,
      strokeLinecap: obj.stroke.lineCap,
      strokeLinejoin: obj.stroke.lineJoin,
      strokeMiterlimit: obj.stroke.miterLimit,
      markerStart: !isOutline && obj.stroke.startArrow !== 'none' ? `url(#mk_${obj.stroke.startArrow})` : undefined,
      markerEnd: !isOutline && obj.stroke.endArrow !== 'none' ? `url(#mk_${obj.stroke.endArrow})` : undefined,
    };

    const shapePathD =
      evaluatedAppearance
        ? pathDataToSvgD(evaluatedAppearance.primaryPath)
        : obj.type === 'polygon' || obj.type === 'star' || obj.type === 'path' || obj.type === 'line' || obj.type === 'rect' || obj.type === 'ellipse'
          ? obj.isCompoundPath && obj.compoundPaths?.length
            ? obj.compoundPaths.map(pathDataToSvgD).join(' ')
            : pathDataToSvgD(shapeToPathData(obj))
          : null;

    // Non-destructive Live Compound Boolean group rendering (unless isolated for source editing)
    const liveCompoundResults = (() => {
      if (obj.type !== 'group' || !obj.compoundOp || !obj.childrenIds?.length || obj.id === isolatedGroupId || insideIsolatedTree) {
        return null;
      }
      const children = obj.childrenIds
        .map((cid) => objectsMap[cid])
        .filter((c): c is VectorObject => Boolean(c && c.visible));
      if (children.length < 2) return null;
      const mappedOp = obj.compoundOp === 'subtract' ? 'minus-front' : obj.compoundOp;
      const results = runPathfinderOperation(children, mappedOp);
      if (results.length === 0) return null;
      const first = children[0];
      return { results, fallbackStyle: first };
    })();

    const isKnockoutIsolated = Boolean(obj.knockoutGroup || obj.isolateBlending);
    const hasOpacityMask = !isOutline && Boolean(obj.opacityMask?.enabled);

    return (
      <g
        transform={transformParts.join(' ')}
        opacity={isOutline ? (isDimmedByIsolation ? 0.25 : 1) : isDimmedByIsolation ? (obj.opacity ?? 1) * 0.18 : obj.opacity}
        mask={hasOpacityMask ? `url(#opmask_${obj.id})` : undefined}
        style={{
          mixBlendMode: isOutline ? 'normal' : isOverprint && obj.overprintFill ? 'multiply' : obj.blendMode,
          isolation: isKnockoutIsolated ? 'isolate' : undefined,
          pointerEvents: isDimmedByIsolation ? 'none' : undefined,
        }}
        filter={filterAttr}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (obj.type === 'text') onEditText(obj.id);
          else if (obj.type === 'group') onEnterIsolation(obj.id, obj.name);
        }}
      >
        {/* Live 3D Extrude facets behind main shape */}
        {evaluatedAppearance?.extrudeFacets.map((facet, fIdx) => (
          <path
            key={`ext_${obj.id}_${fIdx}`}
            d={facet.d}
            fill={facet.fill}
            fillOpacity={facet.opacity}
            stroke={facet.fill}
            strokeWidth={0.5}
          />
        ))}

        {/* Outside Stroke rendered behind main fill */}
        {!isOutline && strokeAlign === 'outside' && !hasBrush && !hasVariableWidth && strokeVal !== 'none' && shapePathD && (
          <path
            d={shapePathD}
            fill="none"
            stroke={strokeVal}
            strokeWidth={obj.stroke.width * 2}
            strokeLinecap={obj.stroke.lineCap}
            strokeLinejoin={obj.stroke.lineJoin}
            strokeMiterlimit={obj.stroke.miterLimit}
            strokeDasharray={obj.stroke.dashArray.length ? obj.stroke.dashArray.join(' ') : undefined}
          />
        )}

        {/* Extra Fills layered behind primary fill */}
        {!isOutline &&
          shapePathD &&
          obj.extraFills?.map((ef) => (
            <path
              key={ef.id}
              d={shapePathD}
              fill={ef.fill.type === 'none' ? 'none' : ef.fill.color}
              fillRule={obj.isCompoundPath ? 'evenodd' : 'nonzero'}
              stroke="none"
              opacity={ef.opacity}
            />
          ))}

        {liveCompoundResults ? (
          <g>
            {liveCompoundResults.results.map((res, idx) => {
              const fb = liveCompoundResults.fallbackStyle;
              const useFill = isOutline
                ? 'none'
                : obj.fill.type !== 'none'
                  ? fillVal
                  : fb.fill.type === 'gradient' && fb.fill.gradientId && gradients[fb.fill.gradientId]
                    ? `url(#${fb.fill.gradientId})`
                    : fb.fill.type === 'none'
                      ? 'none'
                      : fb.fill.color;
              const useStroke = isOutline
                ? strokeVal
                : obj.stroke.type !== 'none' && obj.stroke.width > 0
                  ? strokeVal
                  : fb.stroke.type === 'none' || fb.stroke.width <= 0
                    ? 'none'
                    : fb.stroke.color;
              const useSw = isOutline ? 1 : obj.stroke.type !== 'none' && obj.stroke.width > 0 ? obj.stroke.width : fb.stroke.width;
              return (
                <path
                  key={`lcb_${obj.id}_${idx}`}
                  d={pathDataToSvgD(res.pathData)}
                  transform={`translate(${res.x}, ${res.y})`}
                  fill={useFill}
                  stroke={useStroke}
                  strokeWidth={useStroke === 'none' ? 0 : useSw}
                  fillRule="evenodd"
                />
              );
            })}
          </g>
        ) : (
          obj.type === 'group' &&
          obj.childrenIds &&
          (obj.isClippingMask && obj.childrenIds.length >= 2 ? (
            <>
              <g clipPath={`url(#clip_${obj.id})`}>
                {obj.childrenIds
                  .slice(0, -1)
                  .map((cid) => objectsMap[cid])
                  .filter(Boolean)
                  .map((child) => (
                    <MemoVectorObject
                      key={child.id}
                      obj={child}
                      objectsMap={objectsMap}
                      gradients={gradients}
                      patterns={patterns}
                      viewMode={viewMode}
                      threadedLinesMap={threadedLinesMap}
                      wrapObstructions={wrapObstructions}
                      isolatedGroupId={isolatedGroupId}
                      visibleCulledSet={visibleCulledSet}
                      insideIsolatedTree={isNowInIsolatedSubtree}
                      onEditText={onEditText}
                      onEnterIsolation={onEnterIsolation}
                    />
                  ))}
              </g>
              {(() => {
                const maskObj = objectsMap[obj.childrenIds[obj.childrenIds.length - 1]];
                if (!maskObj || !maskObj.visible || maskObj.stroke.type === 'none' || maskObj.stroke.width <= 0) return null;
                return (
                  <MemoVectorObject
                    obj={{ ...maskObj, fill: { type: 'none', color: '#000000' } }}
                    objectsMap={objectsMap}
                    gradients={gradients}
                    patterns={patterns}
                    viewMode={viewMode}
                    threadedLinesMap={threadedLinesMap}
                    wrapObstructions={wrapObstructions}
                    isolatedGroupId={isolatedGroupId}
                    visibleCulledSet={visibleCulledSet}
                    insideIsolatedTree={isNowInIsolatedSubtree}
                    onEditText={onEditText}
                    onEnterIsolation={onEnterIsolation}
                  />
                );
              })()}
            </>
          ) : (
            <g>
              {/* Live Paint fillable region faces rendered behind child boundaries */}
              {!isOutline &&
                obj.livePaint?.regions.map((reg) =>
                  reg.fillColor && reg.fillColor !== 'none' ? (
                    <path
                      key={`lp_reg_${reg.id}`}
                      d={pathDataToSvgD(reg.pathData)}
                      fill={reg.fillColor}
                      stroke="none"
                    />
                  ) : null
                )}
              {obj.repeatMode && obj.repeatMode !== 'none' && !(obj.id === isolatedGroupId || insideIsolatedTree) ? (
                computeRepeatInstanceTransforms(obj).map((inst) => (
                  <g
                    key={`rep_${obj.id}_${inst.index}`}
                    transform={`translate(${inst.translateX}, ${inst.translateY}) translate(${inst.pivotX}, ${inst.pivotY}) rotate(${inst.rotateDeg}) scale(${inst.scaleX}, ${inst.scaleY}) translate(${-inst.pivotX}, ${-inst.pivotY})`}
                  >
                    {(obj.childrenIds ?? [])
                      .map((cid) => objectsMap[cid])
                      .filter(Boolean)
                      .map((child) => (
                        <MemoVectorObject
                          key={`${inst.index}_${child.id}`}
                          obj={child}
                          objectsMap={objectsMap}
                          gradients={gradients}
                          patterns={patterns}
                          viewMode={viewMode}
                          threadedLinesMap={threadedLinesMap}
                          wrapObstructions={wrapObstructions}
                          isolatedGroupId={isolatedGroupId}
                          visibleCulledSet={visibleCulledSet}
                          insideIsolatedTree={isNowInIsolatedSubtree}
                          onEditText={onEditText}
                          onEnterIsolation={onEnterIsolation}
                        />
                      ))}
                  </g>
                ))
              ) : (
                <>
                  {obj.childrenIds
                    .map((cid) => objectsMap[cid])
                    .filter(Boolean)
                    .map((child) => (
                      <MemoVectorObject
                        key={child.id}
                        obj={child}
                        objectsMap={objectsMap}
                        gradients={gradients}
                        patterns={patterns}
                        viewMode={viewMode}
                        threadedLinesMap={threadedLinesMap}
                        wrapObstructions={wrapObstructions}
                        isolatedGroupId={isolatedGroupId}
                        visibleCulledSet={visibleCulledSet}
                        insideIsolatedTree={isNowInIsolatedSubtree}
                        onEditText={onEditText}
                        onEnterIsolation={onEnterIsolation}
                      />
                    ))}
                  {!isOutline &&
                    obj.intertwineCrossings &&
                    obj.intertwineCrossings.length > 0 &&
                    obj.intertwineCrossings.map((cr) => {
                      const frontChild = objectsMap[cr.frontChildId];
                      if (!frontChild) return null;
                      const clipId = `iw_${obj.id}_${cr.id}`;
                      return (
                        <React.Fragment key={clipId}>
                          <defs>
                            <clipPath id={clipId}>
                              <circle cx={cr.x} cy={cr.y} r={Math.max(6, cr.radius)} />
                            </clipPath>
                          </defs>
                          <g clipPath={`url(#${clipId})`} pointerEvents="none">
                            <MemoVectorObject
                              obj={frontChild}
                              objectsMap={objectsMap}
                              gradients={gradients}
                              patterns={patterns}
                              viewMode={viewMode}
                              threadedLinesMap={threadedLinesMap}
                              wrapObstructions={wrapObstructions}
                              isolatedGroupId={isolatedGroupId}
                              visibleCulledSet={visibleCulledSet}
                              insideIsolatedTree={isNowInIsolatedSubtree}
                              onEditText={onEditText}
                              onEnterIsolation={onEnterIsolation}
                            />
                          </g>
                        </React.Fragment>
                      );
                    })}
                </>
              )}
            </g>
          ))
        )}

        {evaluatedAppearance && shapePathD ? (
          <path d={shapePathD} fillRule={obj.isCompoundPath ? 'evenodd' : 'nonzero'} {...commonProps} />
        ) : obj.dimensionData ? (
          (() => {
            const d = obj.dimensionData;
            const lax = d.ax - obj.x;
            const lay = d.ay - obj.y;
            const lbx = d.bx - obj.x;
            const lby = d.by - obj.y;
            const mx = (lax + lbx) / 2;
            const my = (lay + lby) / 2;
            const meas = formatDimensionMeasurement(d.ax, d.ay, d.bx, d.by, d.unit);
            const dx = lbx - lax;
            const dy = lby - lay;
            const len = Math.max(1, Math.hypot(dx, dy));
            const nx = (-dy / len) * 9;
            const ny = (dx / len) * 9;
            const labelW = Math.max(46, meas.label.length * 6.8 + 14);
            const dimCol = strokeVal !== 'none' ? strokeVal : '#0EA5E9';
            return (
              <g>
                <line x1={lax - nx} y1={lay - ny} x2={lax + nx} y2={lay + ny} stroke={dimCol} strokeWidth={1.2} />
                <line x1={lbx - nx} y1={lby - ny} x2={lbx + nx} y2={lby + ny} stroke={dimCol} strokeWidth={1.2} />
                <line
                  x1={lax}
                  y1={lay}
                  x2={lbx}
                  y2={lby}
                  stroke={dimCol}
                  strokeWidth={Math.max(1.2, obj.stroke.width || 1.5)}
                  markerStart="url(#mk_arrow)"
                  markerEnd="url(#mk_arrow)"
                />
                <rect x={mx - labelW / 2} y={my - 10} width={labelW} height={19} rx={3} fill="#0F172A" stroke={dimCol} strokeWidth={1} />
                <text x={mx} y={my + 3.5} textAnchor="middle" fill="#E0F2FE" fontSize={10.5} fontFamily="JetBrains Mono, monospace" fontWeight={600}>
                  {meas.label}
                </text>
              </g>
            );
          })()
        ) : (
          <>
            {obj.type === 'rect' && (
              hasPerCornerRadii(obj.cornerRadii) && obj.cornerRadii ? (
                <path
                  d={buildRoundedRectPathD(0, 0, obj.width, obj.height, obj.cornerRadii)}
                  {...commonProps}
                />
              ) : (
                <rect x={0} y={0} width={obj.width} height={obj.height} rx={obj.rx ?? 0} ry={obj.ry ?? 0} {...commonProps} />
              )
            )}

            {obj.type === 'ellipse' && <ellipse cx={cx} cy={cy} rx={cx} ry={cy} {...commonProps} />}

            {(obj.type === 'polygon' || obj.type === 'star' || obj.type === 'path' || obj.type === 'line') && (
              <path d={shapePathD ?? ''} fillRule={obj.isCompoundPath ? 'evenodd' : 'nonzero'} {...commonProps} />
            )}
          </>
        )}

        {/* Non-destructive Transform Effect Copies */}
        {!isOutline &&
          shapePathD &&
          evaluatedAppearance?.transformCopies.map((cp, cIdx) => (
            <path
              key={`trcp_${obj.id}_${cIdx}`}
              d={shapePathD}
              transform={`translate(${cp.dx}, ${cp.dy}) translate(${cx}, ${cy}) rotate(${cp.rotate}) scale(${cp.scaleX}, ${cp.scaleY}) translate(${-cx}, ${-cy})`}
              opacity={cp.opacity}
              fillRule={obj.isCompoundPath ? 'evenodd' : 'nonzero'}
              {...commonProps}
            />
          ))}

        {/* Inside Stroke clipped inside object boundary */}
        {!isOutline && strokeAlign === 'inside' && !hasBrush && !hasVariableWidth && strokeVal !== 'none' && shapePathD && (
          <g clipPath={`url(#inside_clip_${obj.id})`} pointerEvents="none">
            <path
              d={shapePathD}
              fill="none"
              stroke={strokeVal}
              strokeWidth={obj.stroke.width * 2}
              strokeLinecap={obj.stroke.lineCap}
              strokeLinejoin={obj.stroke.lineJoin}
              strokeMiterlimit={obj.stroke.miterLimit}
              strokeDasharray={obj.stroke.dashArray.length ? obj.stroke.dashArray.join(' ') : undefined}
            />
          </g>
        )}

        {/* Vector Brush Rendering */}
        {brushRenderShapes &&
          brushRenderShapes.map((bs, bIdx) => (
            <path
              key={`br_${obj.id}_${bIdx}`}
              d={pathDataToSvgD(bs.pathData)}
              fill={bs.filled ? strokeVal : 'none'}
              stroke={bs.filled ? 'none' : strokeVal}
              opacity={bs.opacity ?? 1}
              pointerEvents="none"
            />
          ))}

        {variableWidthRibbonD && <path d={variableWidthRibbonD} fill={strokeVal} stroke="none" pointerEvents="none" />}

        {obj.type === 'image' && obj.src && (
          isOutline ? (
            <g>
              <rect x={0} y={0} width={obj.width} height={obj.height} fill="none" stroke={strokeVal} strokeWidth={1} />
              <line x1={0} y1={0} x2={obj.width} y2={obj.height} stroke={strokeVal} strokeWidth={0.8} />
              <line x1={obj.width} y1={0} x2={0} y2={obj.height} stroke={strokeVal} strokeWidth={0.8} />
            </g>
          ) : (
            <image href={obj.src} x={0} y={0} width={obj.width} height={obj.height} preserveAspectRatio="none" />
          )
        )}

        {obj.type === 'text' && !obj.textOnPathData && (() => {
          const otStyles = buildFontFeatureStyleStrings(obj);
          const inset = obj.textBoxMode === 'area' ? (obj.textInset ?? 0) : 0;
          const innerW = Math.max(16, obj.width - inset * 2);
          const fs = obj.fontSize ?? 24;
          const lh = fs * (obj.lineHeight ?? 1.3);
          const approxLines = Math.max(1, (obj.text ?? '').split('\n').length);
          const contentH = approxLines * lh;
          const vOffset =
            obj.textBoxMode === 'area'
              ? obj.textVerticalAlign === 'middle'
                ? Math.max(inset, (obj.height - contentH) / 2)
                : obj.textVerticalAlign === 'bottom'
                  ? Math.max(inset, obj.height - inset - contentH)
                  : inset
              : 0;
          return (
            <text
              x={inset}
              y={(obj.baselineShift ?? 0) + vOffset}
              fill={isOutline ? 'none' : fillVal}
              stroke={isOutline ? strokeVal : strokeVal}
              strokeWidth={isOutline ? 0.8 : strokeVal === 'none' ? 0 : obj.stroke.width}
              fontFamily={obj.fontFamily ?? 'Plus Jakarta Sans'}
              fontSize={fs}
              fontWeight={obj.fontVariationAxes?.wght ?? obj.fontWeight ?? 400}
              fontStyle={obj.fontStyle ?? 'normal'}
              textDecoration={obj.textDecoration ?? 'none'}
              letterSpacing={obj.letterSpacing ?? 0}
              textAnchor={obj.textAlign === 'center' ? 'middle' : obj.textAlign === 'right' ? 'end' : 'start'}
              style={{
                writingMode: obj.verticalText ? 'vertical-rl' : 'horizontal-tb',
                fontKerning: obj.opticalKerning ? 'normal' : 'none',
                fontVariationSettings: otStyles.fontVariationSettings,
                fontFeatureSettings: otStyles.fontFeatureSettings,
                fontVariantCaps: obj.openTypeFeatures?.smallCaps ? 'small-caps' : undefined,
                userSelect: 'none',
                opacity: editingTextId === obj.id ? 0 : 1,
              }}
            >
              {(() => {
                const isArea = obj.textBoxMode === 'area' && innerW > 12;
                const cols = Math.max(1, Math.min(4, obj.textColumns ?? 1));
                const threadedLines = threadedLinesMap?.[obj.id];

                if (threadedLines) {
                  const tx = inset + (obj.textAlign === 'center' ? innerW / 2 : obj.textAlign === 'right' ? innerW : 0);
                  return threadedLines.map((line, lIdx) => (
                    <tspan
                      key={`th_${lIdx}`}
                      x={tx}
                      y={fs + lIdx * lh}
                      textLength={obj.textAlign === 'justify' && lIdx < threadedLines.length - 1 && line.trim().includes(' ') ? Math.max(20, obj.width - 4) : undefined}
                      lengthAdjust={obj.textAlign === 'justify' ? 'spacing' : undefined}
                    >
                      {line || ' '}
                    </tspan>
                  ));
                }

                const formattedRaw = formatTextWithListStyle(obj.text ?? '', obj.listStyle);

                if (isArea && cols > 1) {
                  const colLayouts = layoutMultiColumnAreaText(
                    formattedRaw,
                    obj.width,
                    fs,
                    obj.letterSpacing ?? 0,
                    cols,
                    obj.textColumnGap ?? 24
                  );
                  return colLayouts.flatMap((col) => {
                    const anchorOffset =
                      obj.textAlign === 'center' ? col.colWidth / 2 : obj.textAlign === 'right' ? col.colWidth : 0;
                    return col.lines.map((lineText, lineIdx) => (
                      <tspan key={`${col.colIndex}_${lineIdx}`} x={col.xOffset + anchorOffset} y={fs + lineIdx * lh}>
                        {lineText || ' '}
                      </tspan>
                    ));
                  });
                }

                if (isArea && wrapObstructions && wrapObstructions.length > 0 && !obj.textWrap?.enabled) {
                  const wrappedPlacements = layoutTextWithWrapObstructions(obj, wrapObstructions);
                  return wrappedPlacements.map((wp, wIdx) => (
                    <tspan
                      key={`wp_${wIdx}`}
                      x={wp.xOffset}
                      y={wp.y}
                      textLength={obj.textAlign === 'justify' && wIdx < wrappedPlacements.length - 1 && wp.text.trim().includes(' ') ? Math.max(20, wp.maxWidth - 4) : undefined}
                      lengthAdjust={obj.textAlign === 'justify' ? 'spacing' : undefined}
                    >
                      {wp.text || ' '}
                    </tspan>
                  ));
                }

                // Per-character Touch Type overrides when present
                if (obj.letterTransforms && obj.letterTransforms.length > 0 && !isArea) {
                  const chars = Array.from(formattedRaw);
                  const ltMap = new Map(obj.letterTransforms.map((lt) => [lt.index, lt]));
                  return chars.map((ch, cIdx) => {
                    const lt = ltMap.get(cIdx);
                    return (
                      <tspan
                        key={`lt_${cIdx}`}
                        y={fs + (lt?.dy ?? 0)}
                        dx={cIdx === 0 ? lt?.dx ?? 0 : lt?.dx ?? 0}
                        fontSize={lt?.scale ? Math.round(fs * lt.scale) : undefined}
                        rotate={lt?.rotate ? String(lt.rotate) : undefined}
                      >
                        {ch}
                      </tspan>
                    );
                  });
                }

                const tx = inset + (obj.textAlign === 'center' ? innerW / 2 : obj.textAlign === 'right' ? innerW : 0);
                const renderedLines = isArea
                  ? wrapTextLines(formattedRaw, innerW, fs, obj.letterSpacing ?? 0)
                  : formattedRaw.split('\n');
                let offsetCursor = 0;
                const fullText = formattedRaw;
                return renderedLines.map((line, idx) => {
                  const foundIdx = fullText.indexOf(line, offsetCursor);
                  const lineStart = foundIdx >= 0 ? foundIdx : offsetCursor;
                  offsetCursor = lineStart + line.length;
                  const justifyW =
                    isArea && obj.textAlign === 'justify' && idx < renderedLines.length - 1 && line.trim().includes(' ')
                      ? Math.max(20, innerW - 4)
                      : undefined;
                  return (
                    <tspan key={idx} x={tx} dy={idx === 0 ? fs : lh} textLength={justifyW} lengthAdjust={justifyW ? 'spacing' : undefined}>
                      {renderStyledLineTspans(line, lineStart, obj.textSpans, fillVal)}
                    </tspan>
                  );
                });
              })()}
            </text>
          );
        })()}

        {obj.type === 'text' && obj.textOnPathData && (
          <>
            <path
              id={`tpath_${obj.id}`}
              d={pathDataToSvgD(obj.textOnPathData)}
              fill="none"
              stroke="rgba(56,189,248,0.35)"
              strokeDasharray="4 4"
            />
            <text
              fill={isOutline ? 'none' : fillVal}
              stroke={isOutline ? strokeVal : undefined}
              strokeWidth={isOutline ? 0.8 : undefined}
              fontFamily={obj.fontFamily ?? 'Plus Jakarta Sans'}
              fontSize={obj.fontSize ?? 24}
              fontWeight={obj.fontWeight ?? 600}
            >
              <textPath href={`#tpath_${obj.id}`} startOffset={`${Math.max(0, Math.min(95, obj.textPathStartOffset ?? 5))}%`}>
                {obj.text}
              </textPath>
            </text>
          </>
        )}

        {/* Extra appearances (Appearance panel) */}
        {!isOutline &&
          shapePathD &&
          obj.extraStrokes?.map((es) => (
            <path
              key={es.id}
              d={shapePathD}
              fill="none"
              stroke={es.stroke.color}
              strokeWidth={es.stroke.width}
              strokeLinecap={es.stroke.lineCap}
              strokeLinejoin={es.stroke.lineJoin}
              strokeDasharray={es.stroke.dashArray.length ? es.stroke.dashArray.join(' ') : undefined}
              opacity={es.opacity}
            />
          ))}
      </g>
    );
  },
  (prev, next) =>
    prev.obj === next.obj &&
    prev.gradients === next.gradients &&
    prev.patterns === next.patterns &&
    prev.viewMode === next.viewMode &&
    prev.threadedLinesMap === next.threadedLinesMap &&
    prev.wrapObstructions === next.wrapObstructions &&
    prev.isolatedGroupId === next.isolatedGroupId &&
    prev.visibleCulledSet === next.visibleCulledSet &&
    prev.insideIsolatedTree === next.insideIsolatedTree &&
    prev.editingTextId === next.editingTextId &&
    (prev.obj.type !== 'group' || prev.objectsMap === next.objectsMap)
);
