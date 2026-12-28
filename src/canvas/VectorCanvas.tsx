import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InlineTextEditor } from '../components/InlineTextEditor';
import {
  computeAutoFitTextBoxHeight,
  convertTextObjectMode,
  cycleTextCase,
  getSampleText,
  getStickyTypeStyle,
  measureTextFrameOverflow,
} from '../engine/typeToolHelpers';
import { getToolCursor, isArrowAdjustableShapeTool } from '../tools/universalToolSystem';
import { doesObjectMatchMarquee } from '../engine/toolStateSchema';
import { PathfinderResult, runPathfinderOperation } from '../engine/booleanOps';
import {
  applyShapeBuilderAction,
  computeShapeBuilderRegions,
  findShapeBuilderRegionAtPoint,
  ShapeBuilderMode,
  ShapeBuilderRegion,
} from '../engine/shapeBuilderEngine';
import { getSelectionBounds } from '../engine/documentFactory';
import { createDefaultFill, createDefaultStroke, createVectorObject } from '../engine/documentFactory';
import { hasActiveObjectEffects } from '../engine/effectsEngine';
import { applyEraserStrokeToDoc } from '../engine/eraserEngine';
import { buildFontFeatureStyleStrings, wrapTextLines } from '../engine/fontOutlineEngine';
import { exportDocument } from '../export/exportEngine';
import {
  computeCatmullRomHandles,
  computeReflectedTransform,
  createMeshGridNodes,
  createSymbolStampObject,
  findMagicWandMatches,
  findObjectsInsideLasso,
  layoutMultiColumnAreaText,
  sliceObjectAlongWorldLine,
} from '../engine/advancedToolsEngine';
import {
  applyLiquifyBrushToPath,
  computeRepeatInstanceTransforms,
  createLiveDimensionObject,
  createRichDataGraphObjects,
  formatDimensionMeasurement,
  parseDelimitedGraphData,
} from '../engine/universalStudioEngine';
import {
  applyPathEraserToPathData,
  applySymbolismBrushToDoc,
  arrangeObjectsAlongPath,
  createFlareObjects,
  createPolarGridObjects,
  createRectangularGridObjects,
  FreeDistortQuad,
  freeDistortQuadToPath,
  isGraphTool,
  isLiquifyVariantTool,
  isSymbolismTool,
  joinTwoOpenPaths,
  normalizeSliceRect,
  recognizeShaperGesture,
  reshapePathWithDrag,
  snapRotateViewAngle,
  TOOL_ID_TO_GRAPH_TYPE,
  TOOL_ID_TO_LIQUIFY_MODE,
} from '../engine/illustratorToolsEngine';
import {
  computeLiveCornerRadiusFromDrag,
  computePolygonSidesFromDrag,
  computeRepeatRadiusFromDrag,
  computeStarInnerRatioFromDrag,
  computeStarSpikesFromDrag,
  getLiveCornerWidgetPositions,
  getPolygonSidesWidgetPosition,
  getRepeatRadiusWidgetPosition,
  getStarInnerRadiusWidgetPosition,
  getStarSpikesWidgetPosition,
  RectCornerKey,
} from '../engine/dynamicWidgetsEngine';
import {
  applyNonDestructiveFreeDistort,
  buildRoundedRectPathD,
  hasPerCornerRadii,
  setSingleCornerRadius,
} from '../engine/liveDistortEngine';
import { CollabPeer } from '../engine/collabClient';
import { CanvasStatusOverlays } from './CanvasStatusOverlays';
import {
  evaluateObjectAppearanceStack,
} from '../engine/appearanceStackEngine';
import { buildBrushRenderPaths } from '../engine/brushEngine';
import { computeThreadedTextLayout, formatTextWithListStyle, layoutTextWithWrapObstructions } from '../engine/editorialTextEngine';
import { buildLivePaintRegionsFromObjects, paintLivePaintRegionAtPoint } from '../engine/livePaintEngine';
import { expandPatternPrimitivesForTileMode, resolvePatternTileSize } from '../engine/patternEngine';
import { deformPathWithPuppetPins } from '../engine/puppetWarpEngine';
import {
  applyCornerRadiusToPath,
  applyCustomHandleToAnchor,
  applySmoothToAnchor,
  buildVariableWidthOutlinePathData,
  computeAnchorCornerInfo,
  createArcPathData,
  createSpiralPathData,
  findClosestSegmentOnPath,
  generateBlendObjects,
  nextId,
  normalizePathToOrigin,
  pathDataToSvgD,
  shapeToPathData,
  smoothPathPoints,
  svgDToPathData,
} from '../engine/pathEngine';
import { pxToUnit, unitToPx } from '../engine/documentFactory';
import {
  buildPerspectiveGridGeometry,
  buildPerspectiveQuadFromDrag,
  DEFAULT_PERSPECTIVE_SETTINGS,
} from '../engine/perspectiveEngine';
import {
  AlignmentGuideLine,
  EqualSpacingIndicator,
  RotationSmartSnapResult,
  computeAnchorAlignmentGuides,
  computeDynamicSmartGuides,
  computeResizeSmartGuides,
  computeRotationSmartSnap,
  snapDraggedGuidePosition,
} from '../engine/smartGuides';
import { generateVectorQrObjects } from '../engine/qrEngine';
import { buildVectorGridPreviewPrimitives, generateVectorGridObjects } from '../engine/vectorGridEngine';
import {
  buildSnapGeometryIndex,
  PolarGuideRay,
  resolvePrecisionSnap,
  SnapCandidate,
  SnapReferenceLine,
} from '../engine/snapEngine';
import { BBox, buildSpatialIndexFromBounds } from '../engine/spatialIndex';
import { computeCenteredArtboardView } from '../engine/viewportCulling';
import {
  AnchorPoint,
  Artboard,
  GradientDef,
  LiquifyMode,
  PathData,
  PatternDef,
  Point2D,
  ToolId,
  UnitType,
  VectorDocument,
  VectorObject,
  ViewSettings,
} from '../engine/types';
import { ToolOptions } from '../app/useVectorEditor';
import { GRADIENT_PRESETS, SHAPE_LIBRARY } from '../presets/presetsData';
import { PerspectiveHandleTarget, PerspectiveOverlay, PerspectivePlaneHud } from './PerspectiveOverlay';
import { RulersOverlay } from './RulersOverlay';
import { collectSubtreeIds } from './canvasGeometry';

function renderStyledLineTspans(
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

interface MemoVectorObjectProps {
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

const MemoVectorObject: React.FC<MemoVectorObjectProps> = React.memo(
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

interface VectorCanvasProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedIds: string[];
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  selectedAnchor: { objId: string; pointIndex: number } | null;
  setSelectedAnchor: (anchor: { objId: string; pointIndex: number } | null) => void;
  selectedAnchors: Array<{ objId: string; pointIndex: number }>;
  setSelectedAnchors: (anchors: Array<{ objId: string; pointIndex: number }>) => void;
  activeTool: ToolId;
  setActiveTool: (tool: ToolId) => void;
  toolOptions: ToolOptions;
  onUpdateToolOptions?: React.Dispatch<React.SetStateAction<ToolOptions>>;
  view: ViewSettings;
  setView: React.Dispatch<React.SetStateAction<ViewSettings>>;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onMutateSilent: (updater: (draft: VectorDocument) => void) => void;
  onPushSnapshot: (label: string) => void;
  onAddObjects: (items: VectorObject[], selectNew?: boolean, label?: string) => void;
  onModifyAnchor: (action: 'add' | 'delete' | 'convert' | 'smooth' | 'split', objId: string, idx: number, tParam?: number) => void;
  onRoundAnchorCorners?: (objId: string, pointIndices: number[], radius: number) => void;
  onSmoothAnchorPoint?: (objId: string, pointIndices: number[], tension?: number) => void;
  onUpdateSelectedVertex?: (
    objId: string,
    pointIndex: number,
    patch: {
      worldX?: number;
      worldY?: number;
      pointType?: AnchorPoint['pointType'];
      inHandle?: { dx: number; dy: number } | null;
      outHandle?: { dx: number; dy: number } | null;
      retractHandles?: boolean;
    }
  ) => void;
  onSetAnchorsPointType?: (pointType: AnchorPoint['pointType'], retractHandles?: boolean) => void;
  onDeleteSelectedAnchors?: () => void;
  onAlignSelectedAnchors?: (
    mode:
      | 'left'
      | 'center'
      | 'right'
      | 'top'
      | 'middle'
      | 'bottom'
      | 'average-h'
      | 'average-v'
      | 'average-both'
      | 'distribute-h'
      | 'distribute-v'
  ) => void;
  onTransformPathTopology?: (op: 'reverse' | 'toggle-closed' | 'set-start' | 'split-at-vertex') => void;
  onSelectAdjacentVertex?: (delta: -1 | 1) => void;
  onApplyRepeatGrid?: (rows: number, cols: number, gap: number, radialCount?: number) => void;
  onRequestOpenQrModal?: (x?: number, y?: number) => void;
  onApplyPathfinderUnite: (explicitIds?: string[]) => void;
  onApplyPathfinderOp?: (op: 'unite' | 'minus-front' | 'intersect' | 'divide', explicitIds?: string[]) => void;
  onApplyShapeBuilderPieces?: (sourceIds: string[], pieces: PathfinderResult[], actionLabel?: string) => void;
  isolatedGroupId?: string | null;
  onSetIsolatedGroupId?: (groupId: string | null) => void;
  virtualShift?: boolean;
  virtualAlt?: boolean;
  onDeleteSelected: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onArrange: (dir: 'front' | 'forward' | 'backward' | 'back') => void;
  onExpandToPaths: () => void | Promise<void>;
  onSetStatus: (msg: string) => void;
  isTouchLayout: boolean;
  collabPeers?: CollabPeer[];
  onCollabCursor?: (x: number, y: number) => void;
  gamutWarningIds?: string[];
  spatialQueryPoint?: (x: number, y: number, tol?: number) => string[];
}

type DragMode =
  | { kind: 'none' }
  | { kind: 'pan'; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
  | { kind: 'move'; startWorld: Point2D; origPositions: Record<string, { x: number; y: number }> }
  | {
      kind: 'resize';
      handle: string;
      startWorld: Point2D;
      origBox: { x: number; y: number; width: number; height: number };
      rootIds: string[];
      origObjects: Record<string, VectorObject>;
    }
  | {
      kind: 'shear';
      edge: 'n' | 'e' | 's' | 'w';
      startWorld: Point2D;
      origBox: { x: number; y: number; width: number; height: number };
      rootIds: string[];
      origObjects: Record<string, { skewX: number; skewY: number }>;
    }
  | {
      kind: 'rotate';
      center: Point2D;
      startAngle: number;
      origRotations: Record<string, number>;
      rotatingBox: { x: number; y: number; width: number; height: number };
    }
  | { kind: 'marquee'; startWorld: Point2D; currWorld: Point2D }
  | { kind: 'anchor-marquee'; startWorld: Point2D; currWorld: Point2D }
  | { kind: 'lasso'; points: Point2D[] }
  | { kind: 'draw-shape'; tool: ToolId; startWorld: Point2D; currWorld: Point2D }
  | { kind: 'freehand'; tool: ToolId; points: Point2D[] }
  | { kind: 'pen-handle'; index: number; startWorld: Point2D }
  | {
      kind: 'anchor-drag';
      objId: string;
      pointIndex: number;
      part: 'point' | 'in' | 'out';
      startWorld: Point2D;
      origObjects: Record<string, VectorObject>;
    }
  | { kind: 'gradient-gizmo'; gradientId: string; objId: string; handle: 'start' | 'end' | 'center' | 'radius'; origGradient: GradientDef }
  | {
      kind: 'transform-tool';
      tool: ToolId;
      startWorld: Point2D;
      rootIds: string[];
      origObjects: Record<string, VectorObject>;
      center?: Point2D;
      startAngle?: number;
      rotatingBox?: { x: number; y: number; width: number; height: number };
    }
  | { kind: 'knife'; startWorld: Point2D; currWorld: Point2D }
  | { kind: 'erase'; points: Point2D[]; radius: number; erasedIds: string[]; wholeObjectMode?: boolean }
  | {
      kind: 'shape-builder';
      mode: ShapeBuilderMode;
      regions: ShapeBuilderRegion[];
      sourceIds: string[];
      selectedRegionIds: string[];
      trail: Point2D[];
    }
  | {
      kind: 'guide-drag';
      guideId: string | null;
      orientation: 'horizontal' | 'vertical';
      position: number;
      isNew: boolean;
      overRuler: boolean;
    }
  | {
      kind: 'corner-radius';
      objId: string;
      objX: number;
      objY: number;
      pointIndices: number[];
      basePath: PathData;
      bisector: Point2D;
      anchorWorld: Point2D;
      radius: number;
      maxRadius: number;
      previewPath: PathData;
    }
  | {
      kind: 'anchor-smooth';
      objId: string;
      objX: number;
      objY: number;
      pointIndex: number;
      basePath: PathData;
      anchorWorld: Point2D;
      previewPath: PathData;
      outDx: number;
      outDy: number;
      hasDragged: boolean;
    }
  | { kind: 'measure'; startWorld: Point2D; currWorld: Point2D }
  | { kind: 'perspective-handle'; target: PerspectiveHandleTarget }
  | { kind: 'mesh-node'; objId: string; nodeId: string }
  | {
      kind: 'width-profile';
      objId: string;
      t: number;
      startWorld: Point2D;
      baseWidth: number;
      origProfile: Array<{ t: number; scale: number }>;
    }
  | {
      kind: 'live-rect-corner';
      objId: string;
      cornerX: number;
      cornerY: number;
      dirX: number;
      dirY: number;
      maxRadius: number;
      radius: number;
    }
  | {
      kind: 'text-path-offset';
      objId: string;
      startPt: Point2D;
      endPt: Point2D;
      offsetPct: number;
    }
  | {
      kind: 'reflect-axis';
      axisStart: Point2D;
      axisEnd: Point2D;
      rootIds: string[];
      origObjects: Record<string, VectorObject>;
      duplicate: boolean;
      hasDragged: boolean;
    }
  | {
      kind: 'symbol-spray';
      lastStampWorld: Point2D;
      stampedCount: number;
    }
  | {
      kind: 'gradient-draw';
      objId: string;
      gradientId: string;
      startWorld: Point2D;
      currWorld: Point2D;
      hasDragged: boolean;
    }
  | {
      kind: 'artboard-move';
      artboardId: string;
      startWorld: Point2D;
      origX: number;
      origY: number;
    }
  | {
      kind: 'artboard-resize';
      artboardId: string;
      handle: string;
      startWorld: Point2D;
      origBox: { x: number; y: number; width: number; height: number };
    }
  | { kind: 'puppet-pin'; objId: string; pinId: string }
  | { kind: 'freeform-point'; gradientId: string; pointId: string; objId: string }
  | { kind: 'mesh-tangent'; objId: string; nodeId: string; tangent: 'in' | 'out' }
  | { kind: 'touch-type-drag'; objId: string; charIndex: number; startWorld: Point2D; origDx: number; origDy: number }
  | {
      kind: 'liquify';
      targetIds: string[];
      lastWorld: Point2D;
      changed: boolean;
      mode?: LiquifyMode;
    }
  | {
      kind: 'free-distort';
      corner: 'tl' | 'tr' | 'br' | 'bl';
      origBounds: { x: number; y: number; width: number; height: number };
      origQuad: FreeDistortQuad;
      currQuad: FreeDistortQuad;
      origWorldPaths: Record<string, PathData>;
      changed: boolean;
    }
  | {
      kind: 'live-widget';
      widget: 'corner' | 'poly-sides' | 'star-inner' | 'star-spikes' | 'repeat-radius';
      objId: string;
      corner?: RectCornerKey;
      startWorld: Point2D;
      startVal: number;
      currVal: number;
      hudPos: Point2D;
      changed: boolean;
    }
  | { kind: 'dimension'; startWorld: Point2D; currWorld: Point2D }
  | { kind: 'scrub-zoom'; startClientX: number; origZoom: number; hasDragged: boolean; altHeld: boolean }
  | { kind: 'rotate-view'; startClientX: number; origAngle: number; currAngle: number }
  | { kind: 'print-tiling'; startWorld: Point2D; origOrigin: Point2D }
  | { kind: 'slice-move'; sliceId: string; startWorld: Point2D; origX: number; origY: number }
  | { kind: 'path-eraser'; targetIds: string[]; points: Point2D[]; radius: number }
  | { kind: 'join-stroke'; points: Point2D[] }
  | {
      kind: 'reshape';
      objId: string;
      anchorLocal: Point2D;
      startWorld: Point2D;
      basePath: PathData;
      hasDragged: boolean;
    }
  | { kind: 'symbolism'; tool: ToolId; lastWorld: Point2D; affectedCount: number };

export const VectorCanvas: React.FC<VectorCanvasProps> = ({
  doc,
  activeArtboard,
  selectedIds,
  setSelectedIds,
  selectedAnchor,
  setSelectedAnchor,
  selectedAnchors,
  setSelectedAnchors,
  activeTool,
  setActiveTool,
  toolOptions,
  onUpdateToolOptions,
  view,
  setView,
  onCommitDoc,
  onMutateSilent,
  onPushSnapshot,
  onAddObjects,
  onModifyAnchor,
  onRoundAnchorCorners,
  onSmoothAnchorPoint,
  onUpdateSelectedVertex,
  onSetAnchorsPointType,
  onDeleteSelectedAnchors,
  onAlignSelectedAnchors,
  onTransformPathTopology,
  onSelectAdjacentVertex,
  onApplyRepeatGrid,
  onRequestOpenQrModal,
  onApplyPathfinderUnite,
  onApplyPathfinderOp,
  onApplyShapeBuilderPieces,
  isolatedGroupId = null,
  onSetIsolatedGroupId,
  virtualShift = false,
  virtualAlt = false,
  onDeleteSelected,
  onCopy,
  onCut,
  onPaste,
  onDuplicate,
  onGroup,
  onUngroup,
  onArrange,
  onExpandToPaths,
  onSetStatus,
  isTouchLayout,
  collabPeers = [],
  onCollabCursor,
  gamutWarningIds = [],
  spatialQueryPoint,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragMode>({ kind: 'none' });
  const [spacePressed, setSpacePressed] = useState(false);
  const [altPressed, setAltPressed] = useState(false);
  const [penPoints, setPenPoints] = useState<AnchorPoint[]>([]);
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);
  const [liveGridCols, setLiveGridCols] = useState(4);
  const [liveGridRows, setLiveGridRows] = useState(4);
  const [livePolarRings, setLivePolarRings] = useState(4);
  const [livePolarDividers, setLivePolarDividers] = useState(8);
  const [liveSpiralTurns, setLiveSpiralTurns] = useState(3);
  const [cursorWorld, setCursorWorld] = useState<Point2D>({ x: 0, y: 0 });
  const [cursorScreen, setCursorScreen] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [smartGuides, setSmartGuides] = useState<{
    lines: AlignmentGuideLine[];
    spacing: EqualSpacingIndicator[];
    matchedObjectIds: string[];
  }>({ lines: [], spacing: [], matchedObjectIds: [] });
  const [rotationTelemetry, setRotationTelemetry] = useState<{
    center: Point2D;
    startHandleAngleDeg: number;
    currHandleAngleDeg: number;
    cursorWorld: Point2D;
    snapResult: RotationSmartSnapResult;
  } | null>(null);
  const [shapeBuilderPreview, setShapeBuilderPreview] = useState<{
    d: string;
    mode: 'unite' | 'subtract' | 'extract';
    targetIds: string[];
    regionId?: string;
  } | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [selectAllEditingText, setSelectAllEditingText] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const [guideEditor, setGuideEditor] = useState<{
    guideId: string;
    orientation: 'horizontal' | 'vertical';
    valueStr: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const handleOutside = (e: PointerEvent) => {
      if (contextMenuRef.current && contextMenuRef.current.contains(e.target as Node)) return;
      setContextMenu(null);
    };
    const handleClose = () => setContextMenu(null);
    window.addEventListener('pointerdown', handleOutside);
    window.addEventListener('blur', handleClose);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('blur', handleClose);
    };
  }, [contextMenu]);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({ width: 960, height: 640 });
  const [activeSnap, setActiveSnap] = useState<SnapCandidate | null>(null);
  const [activePolarRay, setActivePolarRay] = useState<PolarGuideRay | null>(null);
  const [snapRefLines, setSnapRefLines] = useState<SnapReferenceLine[]>([]);
  const [lastMeasure, setLastMeasure] = useState<{ start: Point2D; end: Point2D } | null>(null);
  const [activeMeshNodeId, setActiveMeshNodeId] = useState<string | null>(null);
  const [touchTypeTarget, setTouchTypeTarget] = useState<{ objId: string; charIndex: number } | null>(null);
  const [addAnchorHover, setAddAnchorHover] = useState<{
    objId: string;
    wx: number;
    wy: number;
    segmentIndex: number;
    t: number;
  } | null>(null);

  const threadedLinesMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const o of Object.values(doc.objects)) {
      if (o.type === 'text' && o.threadedNextId && !o.threadedPrevId) {
        const res = computeThreadedTextLayout(doc, o.id);
        for (const [fid, layout] of Object.entries(res)) {
          map[fid] = layout.lines;
        }
      }
    }
    return map;
  }, [doc]);

  const wrapObstructions = useMemo(
    () => Object.values(doc.objects).filter((o) => o.visible && Boolean(o.textWrap?.enabled)),
    [doc.objects]
  );

  // Touch pinch-to-zoom, 2-finger pan, stylus palm rejection & pressure tracking
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number; midX: number; midY: number; panX: number; panY: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const activePenPointerIdRef = useRef<number | null>(null);
  const strokePressuresRef = useRef<number[]>([]);
  const rafHoverRef = useRef<number | null>(null);
  const cachedSnapIndexRef = useRef<ReturnType<typeof buildSnapGeometryIndex> | null>(null);

  useEffect(() => {
    return () => {
      if (rafHoverRef.current !== null) cancelAnimationFrame(rafHoverRef.current);
    };
  }, []);

  useEffect(() => {
    if (activeTool !== 'add-anchor') {
      setAddAnchorHover((prev) => (prev === null ? prev : null));
    }
  }, [activeTool]);

  const activeArtboardRef = useRef(activeArtboard);
  activeArtboardRef.current = activeArtboard;
  const showRulersRef = useRef(view.showRulers);
  showRulersRef.current = view.showRulers;
  const prevArtboardIdRef = useRef<string | null>(activeArtboard.id);

  useEffect(() => {
    if (prevArtboardIdRef.current === activeArtboard.id) return;
    prevArtboardIdRef.current = activeArtboard.id;
    const el = containerRef.current;
    if (!el) {
      setView((v) => ({ ...v, panX: 0, panY: 0 }));
      return;
    }
    const r = el.getBoundingClientRect();
    const rulerOffset = showRulersRef.current ? 24 : 0;
    const vpW = Math.max(120, r.width - rulerOffset);
    const vpH = Math.max(120, r.height - rulerOffset);
    const centered = computeCenteredArtboardView(activeArtboard, vpW, vpH);
    setView((v) => ({ ...v, zoom: centered.zoom, panX: 0, panY: 0 }));
  }, [activeArtboard, setView]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let prevRect: { left: number; top: number; width: number; height: number; winW: number; winH: number } | null = null;
    let settled = false;
    const fitIfDefaultCentered = (width: number, height: number, forceInitialFit = false) => {
      const ab = activeArtboardRef.current;
      if (!ab || width < 120 || height < 120) return;
      const rulerOffset = showRulersRef.current ? 24 : 0;
      const centered = computeCenteredArtboardView(ab, Math.max(120, width - rulerOffset), Math.max(120, height - rulerOffset));
      setView((v) => {
        const isAtDefaultCenter = Math.abs(v.panX) < 0.5 && Math.abs(v.panY) < 0.5;
        if (!forceInitialFit && !isAtDefaultCenter) return v;
        if (Math.abs(v.zoom - centered.zoom) < 0.005 && v.panX === 0 && v.panY === 0) return v;
        return { ...v, zoom: centered.zoom, panX: 0, panY: 0 };
      });
    };
    const settleRaf = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      prevRect = { left: r.left, top: r.top, width: r.width, height: r.height, winW: window.innerWidth, winH: window.innerHeight };
      settled = true;
      fitIfDefaultCentered(r.width, r.height, true);
    });
    const measure = () => {
      const r = el.getBoundingClientRect();
      const nextW = Math.max(100, r.width);
      const nextH = Math.max(100, r.height);
      const winW = window.innerWidth;
      const winH = window.innerHeight;
      if (!settled || !prevRect || Math.abs(winW - prevRect.winW) >= 1 || Math.abs(winH - prevRect.winH) >= 1) {
        const sizeChanged = !prevRect || Math.abs(r.width - prevRect.width) >= 1 || Math.abs(r.height - prevRect.height) >= 1;
        prevRect = { left: r.left, top: r.top, width: r.width, height: r.height, winW, winH };
        if (settled && sizeChanged) {
          fitIfDefaultCentered(r.width, r.height, false);
        }
      } else {
        const dCenterX = r.left + r.width / 2 - (prevRect.left + prevRect.width / 2);
        const dCenterY = r.top + r.height / 2 - (prevRect.top + prevRect.height / 2);
        const sizeChanged = Math.abs(r.width - prevRect.width) >= 1 || Math.abs(r.height - prevRect.height) >= 1;
        prevRect = { left: r.left, top: r.top, width: r.width, height: r.height, winW, winH };
        if (Math.abs(dCenterX) >= 0.05 || Math.abs(dCenterY) >= 0.05) {
          setView((v) => {
            if (Math.abs(v.panX) < 0.5 && Math.abs(v.panY) < 0.5) {
              // Keep default-centered canvas strictly centered in the viewport
              return v;
            }
            return {
              ...v,
              panX: v.panX - dCenterX,
              panY: v.panY - dCenterY,
            };
          });
        }
        if (sizeChanged) {
          fitIfDefaultCentered(r.width, r.height, false);
        }
      }
      setViewportSize((prev) =>
        Math.abs(prev.width - nextW) < 0.01 && Math.abs(prev.height - nextH) < 0.01
          ? prev
          : { width: nextW, height: nextH }
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(settleRaf);
      ro.disconnect();
    };
  }, [setView]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Point2D => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const rulerOffset = view.showRulers ? 24 : 0;
      const centerX = (rect.width - rulerOffset) / 2;
      const centerY = (rect.height - rulerOffset) / 2;
      const sx = clientX - rect.left - rulerOffset - centerX - view.panX;
      const sy = clientY - rect.top - rulerOffset - centerY - view.panY;
      return {
        x: sx / view.zoom + activeArtboard.width / 2 + activeArtboard.x,
        y: sy / view.zoom + activeArtboard.height / 2 + activeArtboard.y,
      };
    },
    [activeArtboard, view.panX, view.panY, view.showRulers, view.zoom]
  );

  const worldToLocal = useCallback(
    (wx: number, wy: number): Point2D => {
      const rulerOffset = view.showRulers ? 24 : 0;
      const centerX = (viewportSize.width - rulerOffset) / 2;
      const centerY = (viewportSize.height - rulerOffset) / 2;
      return {
        x: (wx - activeArtboard.x - activeArtboard.width / 2) * view.zoom + rulerOffset + centerX + view.panX,
        y: (wy - activeArtboard.y - activeArtboard.height / 2) * view.zoom + rulerOffset + centerY + view.panY,
      };
    },
    [activeArtboard, view.panX, view.panY, view.showRulers, view.zoom, viewportSize.height, viewportSize.width]
  );

  const finishTextEditing = useCallback(
    (targetId?: string | null) => {
      const id = targetId ?? editingTextId;
      if (id && doc.objects[id]?.type === 'text' && !(doc.objects[id].text ?? '').trim()) {
        onCommitDoc((draft) => {
          delete draft.objects[id];
          for (const l of draft.layers) {
            l.objectIds = l.objectIds.filter((oid) => oid !== id);
          }
        }, 'Remove Empty Text');
        setSelectedIds((prev) => prev.filter((x) => x !== id));
      }
      setEditingTextId(null);
      setSelectAllEditingText(false);
    },
    [doc.objects, editingTextId, onCommitDoc, setSelectedIds]
  );

  const openTextForEditing = useCallback((id: string, selectAll = false) => {
    setSelectedIds([id]);
    setSelectAllEditingText(selectAll);
    setEditingTextId(id);
  }, [setSelectedIds]);

  // Geometry snap index excluding currently moving/resized objects; frozen during active 60fps geometry drags
  const excludeIdsForSnap = useMemo(() => {
    if (drag.kind === 'move' || drag.kind === 'resize' || drag.kind === 'anchor-drag' || drag.kind === 'reflect-axis') {
      return selectedIds;
    }
    return [];
  }, [drag.kind, selectedIds]);

  const isFrozenSnapDrag =
    drag.kind === 'move' ||
    drag.kind === 'resize' ||
    drag.kind === 'shear' ||
    drag.kind === 'rotate' ||
    drag.kind === 'transform-tool' ||
    drag.kind === 'anchor-drag' ||
    drag.kind === 'mesh-node' ||
    drag.kind === 'gradient-gizmo' ||
    drag.kind === 'reflect-axis' ||
    drag.kind === 'live-rect-corner' ||
    drag.kind === 'width-profile' ||
    drag.kind === 'text-path-offset';

  const snapIndex = useMemo(() => {
    if (isFrozenSnapDrag && cachedSnapIndexRef.current) {
      return cachedSnapIndexRef.current;
    }
    const built = buildSnapGeometryIndex(
      doc,
      excludeIdsForSnap,
      (view.snapToPoint || view.snapToObject) && (view.snapIntersections ?? true)
    );
    cachedSnapIndexRef.current = built;
    return built;
  }, [doc, excludeIdsForSnap, isFrozenSnapDrag, view.snapIntersections, view.snapToObject, view.snapToPoint]);

  const perspSettings = view.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS;

  const perspectiveGeo = useMemo(
    () => (perspSettings.mode !== 'off' ? buildPerspectiveGridGeometry(activeArtboard, perspSettings) : null),
    [activeArtboard, perspSettings]
  );

  const snapWorldPoint = useCallback(
    (world: Point2D, fromOrigin?: Point2D | null, forceShift = false) =>
      resolvePrecisionSnap({
        cursor: world,
        fromOrigin,
        doc,
        artboard: activeArtboard,
        view,
        index: snapIndex,
        forceOrthoShift: forceShift,
        perspectiveGeo,
      }),
    [activeArtboard, doc, perspectiveGeo, snapIndex, view]
  );

  // Finish Pen/Curvature path
  const commitPenPath = useCallback(
    (closePath = false, overridePoints?: AnchorPoint[]) => {
      const sourcePts = overridePoints ?? penPoints;
      if (sourcePts.length < 2) {
        setPenPoints([]);
        return;
      }
      const norm = normalizePathToOrigin({ closed: closePath, points: sourcePts });
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      const newObj = createVectorObject('path', layer.id, {
        name: closePath ? 'Closed Vector Path' : 'Open Vector Path',
        x: norm.offsetX,
        y: norm.offsetY,
        width: norm.width,
        height: norm.height,
        pathData: norm.normalized,
        opacity: toolOptions.defaultOpacity ?? 1,
        fill:
          closePath && !toolOptions.defaultFillNone
            ? createDefaultFill({ color: toolOptions.defaultFill })
            : createDefaultFill({ type: 'none' }),
        stroke: toolOptions.defaultStrokeNone
          ? createDefaultStroke({ type: 'none', width: 0 })
          : createDefaultStroke({
              color: toolOptions.defaultStroke,
              width: toolOptions.strokeWidth,
              dashArray: toolOptions.defaultDashArray ?? [],
              lineCap: toolOptions.defaultLineCap ?? 'round',
            }),
      });
      onAddObjects([newObj], true, 'Draw Pen Path');
      setPenPoints([]);
      onSetStatus('Path created');
    },
    [doc.activeLayerId, doc.layers, onAddObjects, onSetStatus, penPoints, toolOptions]
  );

  useEffect(() => {
    if (activeTool !== 'pen' && activeTool !== 'curvature') {
      setPenPoints((prev) => (prev.length === 0 ? prev : []));
    }
  }, [activeTool]);

  // Universal Illustrator keys: Spacebar pan, Alt modifier tracking, live ArrowUp/Down shape adjust, Enter/Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'Alt') {
        setAltPressed(true);
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      }
      // Live shape adjustments while dragging (Adobe Illustrator classic: ↑/↓/←/→ adjusts sides/points/radius/rows/cols/turns)
      if (
        drag.kind === 'draw-shape' &&
        isArrowAdjustableShapeTool(drag.tool) &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        if (drag.tool === 'rectangular-grid') {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            const delta = e.key === 'ArrowUp' ? 1 : -1;
            const next = Math.max(1, Math.min(24, liveGridRows + delta));
            setLiveGridRows(next);
            onSetStatus(`Rectangular Grid rows: ${next}`);
          } else {
            const delta = e.key === 'ArrowRight' ? 1 : -1;
            const next = Math.max(1, Math.min(24, liveGridCols + delta));
            setLiveGridCols(next);
            onSetStatus(`Rectangular Grid columns: ${next}`);
          }
          return;
        }
        if (drag.tool === 'polar-grid') {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            const delta = e.key === 'ArrowUp' ? 1 : -1;
            const next = Math.max(1, Math.min(20, livePolarRings + delta));
            setLivePolarRings(next);
            onSetStatus(`Polar Grid rings: ${next}`);
          } else {
            const delta = e.key === 'ArrowRight' ? 1 : -1;
            const next = Math.max(1, Math.min(36, livePolarDividers + delta));
            setLivePolarDividers(next);
            onSetStatus(`Polar Grid spokes: ${next}`);
          }
          return;
        }
        if (drag.tool === 'spiral' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
          e.preventDefault();
          e.stopPropagation();
          const delta = e.key === 'ArrowUp' ? 1 : -1;
          const next = Math.max(1, Math.min(12, liveSpiralTurns + delta));
          setLiveSpiralTurns(next);
          onSetStatus(`Spiral turns: ${next}`);
          return;
        }
        if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && onUpdateToolOptions) {
          e.preventDefault();
          e.stopPropagation();
          const delta = e.key === 'ArrowUp' ? 1 : -1;
          if (drag.tool === 'polygon') {
            const next = Math.max(3, Math.min(24, toolOptions.polygonSides + delta));
            onUpdateToolOptions((prev) => ({ ...prev, polygonSides: next }));
            onSetStatus(`Polygon sides: ${next}`);
          } else if (drag.tool === 'star') {
            const next = Math.max(3, Math.min(30, toolOptions.starSpikes + delta));
            onUpdateToolOptions((prev) => ({ ...prev, starSpikes: next }));
            onSetStatus(`Star points: ${next}`);
          } else if (drag.tool === 'rounded-rect') {
            const next = Math.max(0, Math.min(180, toolOptions.cornerRadius + delta * 4));
            onUpdateToolOptions((prev) => ({ ...prev, cornerRadius: next }));
            onSetStatus(`Corner radius: ${next}px`);
          } else if (drag.tool === 'vector-grid') {
            const next = Math.max(1, Math.min(24, toolOptions.vectorGridRows + delta));
            onUpdateToolOptions((prev) => ({ ...prev, vectorGridRows: next }));
            onSetStatus(`Grid rows: ${next}`);
          }
          return;
        }
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && activeTool === 'slice-select' && selectedSliceId) {
        e.preventDefault();
        e.stopPropagation();
        onCommitDoc((draft) => {
          draft.slices = (draft.slices ?? []).filter((s) => s.id !== selectedSliceId);
        }, 'Delete Slice');
        setSelectedSliceId(null);
        onSetStatus('Deleted export slice');
        return;
      }
      if (e.key === 'Enter' && penPoints.length >= 2) {
        commitPenPath(false);
      }
      if (e.key === 'Escape') {
        const hadActiveState =
          penPoints.length > 0 ||
          Boolean(contextMenu) ||
          Boolean(editingTextId) ||
          Boolean(lastMeasure) ||
          Boolean(shapeBuilderPreview) ||
          Boolean(isolatedGroupId) ||
          drag.kind !== 'none';
        setPenPoints([]);
        setContextMenu(null);
        setEditingTextId(null);
        setLastMeasure(null);
        setShapeBuilderPreview(null);
        if (drag.kind !== 'none') setDrag({ kind: 'none' });
        if (isolatedGroupId) {
          onSetIsolatedGroupId?.(null);
          setSelectedIds([]);
        } else if (!hadActiveState && activeTool !== 'select') {
          setActiveTool('select');
          onSetStatus('Selection Tool (V)');
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (e.key === 'Alt') setAltPressed(false);
    };
    const onBlur = () => {
      setSpacePressed(false);
      setAltPressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    activeTool,
    commitPenPath,
    contextMenu,
    drag,
    editingTextId,
    isolatedGroupId,
    lastMeasure,
    liveGridCols,
    liveGridRows,
    livePolarDividers,
    livePolarRings,
    liveSpiralTurns,
    onSetIsolatedGroupId,
    onSetStatus,
    onUpdateToolOptions,
    penPoints.length,
    setActiveTool,
    setSelectedIds,
    shapeBuilderPreview,
    toolOptions.cornerRadius,
    toolOptions.polygonSides,
    toolOptions.starSpikes,
    toolOptions.vectorGridRows,
  ]);

  const isolatedGroup = useMemo(
    () => (isolatedGroupId ? doc.objects[isolatedGroupId] ?? null : null),
    [doc.objects, isolatedGroupId]
  );

  const handleEnterIsolation = useCallback(
    (groupId: string, groupName: string) => {
      onSetIsolatedGroupId?.(groupId);
      setSelectedIds([]);
      onSetStatus(`Isolated "${groupName}" — Double-click empty canvas or press Esc to exit`);
    },
    [onSetIsolatedGroupId, onSetStatus, setSelectedIds]
  );

  const getParentWorldOffset = useCallback(
    (obj: VectorObject | null | undefined): Point2D => {
      let ox = 0;
      let oy = 0;
      let cur: VectorObject | undefined | null = obj;
      const seen = new Set<string>();
      while (cur?.parentId && !seen.has(cur.parentId)) {
        seen.add(cur.parentId);
        const parent = doc.objects[cur.parentId];
        if (!parent) break;
        ox += parent.x;
        oy += parent.y;
        cur = parent;
      }
      return { x: ox, y: oy };
    },
    [doc.objects]
  );

  const selectedObjects = useMemo(
    () => selectedIds.map((id) => doc.objects[id]).filter(Boolean),
    [doc.objects, selectedIds]
  );

  const selectionBounds = useMemo(() => {
    if (selectedObjects.length === 0) return null;
    const worldAdjusted = selectedObjects.map((o) => {
      const off = getParentWorldOffset(o);
      if (off.x === 0 && off.y === 0) return o;
      return { ...o, x: o.x + off.x, y: o.y + off.y };
    });
    return getSelectionBounds(worldAdjusted);
  }, [getParentWorldOffset, selectedObjects]);

  // Spatial Quadtree index & z-order table for fast hit-testing, marquee queries, and viewport culling
  const { spatialIndex, zOrderMap } = useMemo(() => {
    const entries: Array<{ id: string; bounds: BBox }> = [];
    const order = new Map<string, number>();
    let z = 0;

    if (isolatedGroup && isolatedGroup.childrenIds) {
      for (const cid of isolatedGroup.childrenIds) {
        const child = doc.objects[cid];
        if (!child || !child.visible) continue;
        order.set(child.id, z++);
        const pad = Math.max(8, child.stroke.width);
        entries.push({
          id: child.id,
          bounds: {
            x: isolatedGroup.x + child.x - pad,
            y: isolatedGroup.y + child.y - pad,
            width: Math.max(8, child.width + pad * 2),
            height: Math.max(8, child.height + pad * 2),
          },
        });
      }
    } else {
      for (let li = 0; li < doc.layers.length; li++) {
        const layer = doc.layers[li];
        if (!layer.visible) continue;
        for (const oid of layer.objectIds) {
          const obj = doc.objects[oid];
          if (!obj || !obj.visible || obj.parentId) continue;
          order.set(obj.id, z++);
          const pad = Math.max(8, obj.stroke.width);
          entries.push({
            id: obj.id,
            bounds: {
              x: obj.x - pad,
              y: obj.y - pad,
              width: Math.max(8, obj.width + pad * 2),
              height: Math.max(8, obj.height + pad * 2),
            },
          });
        }
      }
    }

    return {
      spatialIndex: buildSpatialIndexFromBounds(entries),
      zOrderMap: order,
    };
  }, [doc.layers, doc.objects, isolatedGroup]);

  // Viewport culling set for large scenes (>36 top-level objects)
  const visibleCulledSet = useMemo<Set<string> | null>(() => {
    if (zOrderMap.size <= 36) return null;
    const tl = clientToWorld(0, 0);
    const br = clientToWorld(viewportSize.width, viewportSize.height);
    const margin = 360 / Math.max(0.1, view.zoom);
    const hits = spatialIndex.queryRect({
      x: Math.min(tl.x, br.x) - margin,
      y: Math.min(tl.y, br.y) - margin,
      width: Math.abs(br.x - tl.x) + margin * 2,
      height: Math.abs(br.y - tl.y) + margin * 2,
    });
    const set = new Set<string>(hits.map((h) => h.id));
    selectedIds.forEach((id) => set.add(id));
    if (isolatedGroupId) set.add(isolatedGroupId);
    return set;
  }, [clientToWorld, isolatedGroupId, selectedIds, spatialIndex, view.zoom, viewportSize.height, viewportSize.width, zOrderMap.size]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setView((v) => ({
        ...v,
        zoom: Math.max(0.01, Math.min(64, Number((v.zoom * factor).toFixed(3)))),
      }));
    }
  };

  // Find topmost selectable object at world point using Quadtree + exact rotated hit check + Isolation Mode
  const hitTestWorld = useCallback(
    (pt: Point2D): VectorObject | null => {
      const pointInRotatedBox = (px: number, py: number, ox: number, oy: number, w: number, h: number, rotDeg: number, pad: number) => {
        let tx = px;
        let ty = py;
        if (rotDeg) {
          const cx = ox + w / 2;
          const cy = oy + h / 2;
          const rad = (-rotDeg * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const dx = px - cx;
          const dy = py - cy;
          tx = cx + dx * cos - dy * sin;
          ty = cy + dx * sin + dy * cos;
        }
        return tx >= ox - pad && tx <= ox + w + pad && ty >= oy - pad && ty <= oy + h + pad;
      };

      const testGroupChild = (grp: VectorObject, offsetX: number, offsetY: number): VectorObject | null => {
        if (!grp.childrenIds) return null;
        for (let ci = grp.childrenIds.length - 1; ci >= 0; ci--) {
          const child = doc.objects[grp.childrenIds[ci]];
          if (!child || !child.visible || child.locked) continue;
          const wx = offsetX + child.x;
          const wy = offsetY + child.y;
          if (child.type === 'group' && child.childrenIds) {
            const deepHit = testGroupChild(child, wx, wy);
            if (deepHit) return deepHit;
          } else {
            const pad = Math.max(6, child.stroke.width / 2);
            if (pointInRotatedBox(pt.x, pt.y, wx, wy, child.width, child.height, child.rotation || 0, pad)) {
              return child;
            }
          }
        }
        return null;
      };

      const rawCandidateIds = spatialQueryPoint
        ? spatialQueryPoint(pt.x, pt.y, 16)
        : spatialIndex.queryPoint(pt.x, pt.y, 16).map((e) => e.id);
      const candidates = rawCandidateIds
        .map((id) => ({ id }))
        .sort((a, b) => (zOrderMap.get(b.id) ?? 0) - (zOrderMap.get(a.id) ?? 0));

      for (const entry of candidates) {
        const obj = doc.objects[entry.id];
        if (!obj || !obj.visible || obj.locked) continue;
        const parentLayer = doc.layers.find((l) => l.id === obj.layerId);
        if (parentLayer && parentLayer.locked) continue;

        const wx = obj.x + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.x : 0);
        const wy = obj.y + (isolatedGroup && obj.parentId === isolatedGroup.id ? isolatedGroup.y : 0);

        if (
          (activeTool === 'group-select' ||
            activeTool === 'direct-select' ||
            activeTool === 'add-anchor' ||
            activeTool === 'delete-anchor' ||
            activeTool === 'convert-anchor' ||
            activeTool === 'scissors' ||
            activeTool === 'corner-radius' ||
            activeTool === 'smooth' ||
            activeTool === 'width' ||
            activeTool === 'eyedropper' ||
            activeTool === 'touch-type' ||
            activeTool === 'live-paint-select' ||
            activeTool === 'liquify' ||
            isLiquifyVariantTool(activeTool) ||
            activeTool === 'reshape' ||
            activeTool === 'path-eraser' ||
            activeTool === 'objects-on-path' ||
            activeTool === 'puppet-warp') &&
          obj.type === 'group' &&
          obj.childrenIds
        ) {
          const childHit = testGroupChild(obj, wx, wy);
          if (childHit) return childHit;
        }
        const pad = Math.max(6, obj.stroke.width / 2);
        if (pointInRotatedBox(pt.x, pt.y, wx, wy, obj.width, obj.height, obj.rotation || 0, pad)) {
          return obj;
        }
      }
      return null;
    },
    [activeTool, doc.layers, doc.objects, isolatedGroup, spatialIndex, zOrderMap]
  );

  const objectLocalToWorld = useCallback(
    (obj: VectorObject, localPt: Point2D): Point2D => {
      const pOff = getParentWorldOffset(obj);
      const ox = pOff.x + obj.x;
      const oy = pOff.y + obj.y;
      const cx = obj.width / 2;
      const cy = obj.height / 2;
      const sx = obj.scaleX || 1;
      const sy = obj.scaleY || 1;
      const lx = cx + (localPt.x - cx) * sx;
      const ly = cy + (localPt.y - cy) * sy;
      let rx = lx;
      let ry = ly;
      if (obj.rotation) {
        const rad = (obj.rotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const dx = lx - cx;
        const dy = ly - cy;
        rx = cx + dx * cos - dy * sin;
        ry = cy + dx * sin + dy * cos;
      }
      return { x: ox + rx, y: oy + ry };
    },
    [getParentWorldOffset]
  );

  const worldToObjectLocal = useCallback(
    (obj: VectorObject, pt: Point2D): Point2D => {
      const pOff = getParentWorldOffset(obj);
      const ox = pOff.x + obj.x;
      const oy = pOff.y + obj.y;
      let tx = pt.x - ox;
      let ty = pt.y - oy;
      const cx = obj.width / 2;
      const cy = obj.height / 2;
      if (obj.rotation) {
        const rad = (-obj.rotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const dx = tx - cx;
        const dy = ty - cy;
        tx = cx + dx * cos - dy * sin;
        ty = cy + dx * sin + dy * cos;
      }
      const sx = obj.scaleX || 1;
      const sy = obj.scaleY || 1;
      return {
        x: cx + (tx - cx) / sx,
        y: cy + (ty - cy) / sy,
      };
    },
    [getParentWorldOffset]
  );

  const worldDeltaToObjectLocal = useCallback((obj: VectorObject, dx: number, dy: number): Point2D => {
    let lx = dx;
    let ly = dy;
    if (obj.rotation) {
      const rad = (-obj.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      lx = dx * cos - dy * sin;
      ly = dx * sin + dy * cos;
    }
    return {
      x: lx / (obj.scaleX || 1),
      y: ly / (obj.scaleY || 1),
    };
  }, []);

  const getObjectOverlayTransform = useCallback(
    (obj: VectorObject): string => {
      const pOff = getParentWorldOffset(obj);
      const ox = pOff.x + obj.x;
      const oy = pOff.y + obj.y;
      const cx = obj.width / 2;
      const cy = obj.height / 2;
      const parts = [`translate(${ox}, ${oy})`];
      if (obj.rotation) parts.push(`rotate(${obj.rotation}, ${cx}, ${cy})`);
      if (obj.scaleX !== 1 || obj.scaleY !== 1) {
        parts.push(`translate(${cx}, ${cy}) scale(${obj.scaleX}, ${obj.scaleY}) translate(${-cx}, ${-cy})`);
      }
      if (obj.skewX) parts.push(`skewX(${obj.skewX})`);
      if (obj.skewY) parts.push(`skewY(${obj.skewY})`);
      return parts.join(' ');
    },
    [getParentWorldOffset]
  );

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Stylus palm rejection: ignore accidental palm/finger touches while pen is actively drawing
    if (e.pointerType === 'pen') {
      activePenPointerIdRef.current = e.pointerId;
    } else if (e.pointerType === 'touch' && activePenPointerIdRef.current !== null) {
      return;
    }

    const shiftHeld = e.shiftKey || virtualShift;
    const altHeld = e.altKey || virtualAlt;
    strokePressuresRef.current = e.pressure > 0 ? [e.pressure] : [];

    setContextMenu(null);
    setGuideEditor(null);
    if (editingTextId) {
      finishTextEditing(editingTextId);
    }

    if (e.pointerType === 'mouse' && e.button === 2) {
      const worldPt = clientToWorld(e.clientX, e.clientY);
      const hitObj = hitTestWorld(worldPt);
      if (hitObj && !selectedIds.includes(hitObj.id)) {
        setSelectedIds([hitObj.id]);
      }
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) {
      return;
    }

    // Track multi-touch for Android pinch/pan
    if (e.pointerType === 'touch') {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchesRef.current.size === 2) {
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        pinchStartRef.current = {
          dist: Math.max(1, dist),
          zoom: view.zoom,
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
          panX: view.panX,
          panY: view.panY,
        };
        setDrag({ kind: 'none' });
        return;
      }

      // Long press on touch opens context menu
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
      const cx = e.clientX;
      const cy = e.clientY;
      longPressTimerRef.current = window.setTimeout(() => {
        setContextMenu({ x: cx, y: cy });
      }, 650);
    }

    if (e.button === 1 || activeTool === 'hand' || spacePressed) {
      setDrag({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: view.panX,
        origPanY: view.panY,
      });
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);
    const penOrigin = (activeTool === 'pen' || activeTool === 'curvature') && penPoints.length > 0 ? penPoints[penPoints.length - 1] : null;
    const precision = snapWorldPoint(world, penOrigin, shiftHeld);
    const snapped = precision.point;

    if (activeTool === 'zoom') {
      setDrag({
        kind: 'scrub-zoom',
        startClientX: e.clientX,
        origZoom: view.zoom,
        hasDragged: false,
        altHeld,
      });
      return;
    }

    if (activeTool === 'rotate-view') {
      const origAngle = view.viewRotation ?? 0;
      setDrag({
        kind: 'rotate-view',
        startClientX: e.clientX,
        origAngle,
        currAngle: origAngle,
      });
      return;
    }

    if (activeTool === 'print-tiling') {
      const origin = view.printTileOrigin ?? { x: activeArtboard.x, y: activeArtboard.y };
      setView((v) => ({ ...v, showPrintTiling: true, printTileOrigin: origin }));
      setDrag({ kind: 'print-tiling', startWorld: world, origOrigin: origin });
      onSetStatus('Drag to reposition the printable page origin');
      return;
    }

    if (activeTool === 'slice-select') {
      const slices = doc.slices ?? [];
      const hitSlice = [...slices]
        .reverse()
        .find((s) => world.x >= s.x && world.x <= s.x + s.width && world.y >= s.y && world.y <= s.y + s.height);
      if (hitSlice) {
        setSelectedSliceId(hitSlice.id);
        setDrag({
          kind: 'slice-move',
          sliceId: hitSlice.id,
          startWorld: world,
          origX: hitSlice.x,
          origY: hitSlice.y,
        });
        onSetStatus(`Selected "${hitSlice.name}" (${hitSlice.width}×${hitSlice.height}px) — drag to move, Delete to remove`);
      } else {
        setSelectedSliceId(null);
        onSetStatus('Click an export slice to select or move it');
      }
      return;
    }

    // Text creation tools (click places editable text in-place; drag creates wrapping text box)
    if (
      activeTool === 'text' ||
      activeTool === 'vertical-text' ||
      activeTool === 'area-type' ||
      activeTool === 'vertical-area-type' ||
      activeTool === 'type-on-path' ||
      activeTool === 'vertical-type-on-path'
    ) {
      const isVertical =
        activeTool === 'vertical-text' ||
        activeTool === 'vertical-area-type' ||
        activeTool === 'vertical-type-on-path';
      const isPathType = activeTool === 'type-on-path' || activeTool === 'vertical-type-on-path';
      const hit = hitTestWorld(world);
      if (hit && hit.type === 'text') {
        openTextForEditing(hit.id, false);
        return;
      }
      if (activeTool === 'area-type' || activeTool === 'vertical-area-type' || activeTool === 'text') {
        setDrag({ kind: 'draw-shape', tool: activeTool, startWorld: snapped, currWorld: snapped });
        return;
      }
      const hitShapeForPath =
        isPathType && hit && hit.type !== 'group' && hit.type !== 'image' ? hit : null;
      const derivedPath = hitShapeForPath ? hitShapeForPath.pathData ?? shapeToPathData(hitShapeForPath) : null;
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      const sticky = getStickyTypeStyle();
      const preferredTextColor =
        !toolOptions.defaultFillNone && toolOptions.defaultFill && toolOptions.defaultFill.toLowerCase() !== '#ffffff'
          ? toolOptions.defaultFill
          : sticky.color || '#0F172A';
      const textObj = createVectorObject('text', layer.id, {
        name:
          activeTool === 'vertical-type-on-path'
            ? 'Vertical Path Type'
            : activeTool === 'vertical-text'
              ? 'Vertical Text'
              : hitShapeForPath
                ? `${hitShapeForPath.name} Text`
                : 'Text Layer',
        x: hitShapeForPath ? hitShapeForPath.x : snapped.x,
        y: hitShapeForPath ? hitShapeForPath.y : snapped.y,
        width: hitShapeForPath ? Math.max(120, hitShapeForPath.width) : 220,
        height: hitShapeForPath ? Math.max(80, hitShapeForPath.height) : 48,
        text: isPathType ? 'CURVED TEXT' : 'Type here',
        fontFamily: sticky.fontFamily,
        fontSize: isPathType ? 26 : sticky.fontSize,
        fontWeight: sticky.fontWeight,
        fontStyle: sticky.fontStyle,
        textAlign: sticky.textAlign,
        lineHeight: sticky.lineHeight,
        letterSpacing: sticky.letterSpacing,
        verticalText: isVertical,
        textBoxMode: 'point',
        textOnPathData: isPathType
          ? derivedPath ?? {
              closed: false,
              points: [
                { id: nextId(), x: 0, y: 80, outHandle: { dx: 90, dy: -90 }, pointType: 'smooth' },
                { id: nextId(), x: 260, y: 80, inHandle: { dx: -90, dy: -90 }, pointType: 'smooth' },
              ],
            }
          : undefined,
        fill: createDefaultFill({ color: preferredTextColor }),
      });
      onAddObjects([textObj], true, isVertical ? 'Create Vertical Text' : 'Create Text');
      openTextForEditing(textObj.id, true);
      setActiveTool('select');
      return;
    }

    // Pen & Curvature tools (click places corner or auto-smooths via Catmull-Rom; drag pulls symmetric handles)
    if (activeTool === 'pen' || activeTool === 'curvature') {
      if (penPoints.length >= 3) {
        const first = penPoints[0];
        if (Math.hypot(world.x - first.x, world.y - first.y) < 12 / view.zoom) {
          const closedPts =
            activeTool === 'curvature' ? computeCatmullRomHandles(penPoints, true, 0.22) : penPoints;
          commitPenPath(true, closedPts);
          return;
        }
      }
      const newPt: AnchorPoint = {
        id: nextId(),
        x: snapped.x,
        y: snapped.y,
        pointType: activeTool === 'curvature' ? 'smooth' : 'corner',
      };
      const nextIndex = penPoints.length;
      if (activeTool === 'curvature') {
        setPenPoints((prev) => computeCatmullRomHandles([...prev, newPt], false, 0.22));
      } else {
        setPenPoints((prev) => [...prev, newPt]);
      }
      setDrag({ kind: 'pen-handle', index: nextIndex, startWorld: snapped });
      return;
    }

    // Symbol Sprayer (click stamps preset symbol; drag sprays spaced trail)
    if (activeTool === 'symbol') {
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      const sym = createSymbolStampObject(
        toolOptions.symbolPreset,
        layer.id,
        snapped,
        toolOptions.symbolSize,
        toolOptions.defaultFill,
        toolOptions.defaultStroke
      );
      if (toolOptions.defaultFillNone) sym.fill = createDefaultFill({ type: 'none' });
      if (toolOptions.defaultStrokeNone) sym.stroke = createDefaultStroke({ type: 'none', width: 0 });
      sym.opacity = toolOptions.defaultOpacity ?? 1;
      onAddObjects([sym], true, 'Stamp Symbol');
      setDrag({ kind: 'symbol-spray', lastStampWorld: snapped, stampedCount: 1 });
      return;
    }

    // Perspective Grid tool auto-enables 2-point grid if currently off
    if (activeTool === 'perspective-grid' && perspSettings.mode === 'off') {
      setView((v) => ({
        ...v,
        perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), mode: '2-point' },
      }));
      onSetStatus('2-Point Perspective Grid active — select planes or drag VP handles');
      return;
    }

    // Measure & Dimension tool
    if (activeTool === 'measure') {
      setLastMeasure(null);
      setDrag({ kind: 'measure', startWorld: snapped, currWorld: snapped });
      return;
    }

    if (activeTool === 'objects-on-path') {
      const targetHit = hitTestWorld(world);
      if (!targetHit) {
        onSetStatus('Select objects to arrange, then click a target path or shape');
        return;
      }
      const otherIds = selectedIds.filter((id) => id !== targetHit.id);
      const targetIsPath =
        targetHit.type !== 'group' && targetHit.type !== 'text' && targetHit.type !== 'image';
      if (targetIsPath && otherIds.length > 0) {
        let count = 0;
        onCommitDoc((draft) => {
          count = arrangeObjectsAlongPath(draft, targetHit.id, otherIds, !shiftHeld);
        }, 'Objects on Path');
        onSetStatus(
          count > 0
            ? `Arranged ${count} object(s) along "${targetHit.name}"${shiftHeld ? ' (upright)' : ' (tangent aligned)'}`
            : 'Select unlocked objects first, then click a target path'
        );
      } else {
        setSelectedIds(shiftHeld ? [...selectedIds, targetHit.id] : [targetHit.id]);
        onSetStatus(
          otherIds.length === 0
            ? `Selected "${targetHit.name}" — Shift+click more objects, then click a target path`
            : 'Click a vector path or shape as the target curve'
        );
      }
      return;
    }

    if (activeTool === 'dimension') {
      setDrag({ kind: 'dimension', startWorld: snapped, currWorld: snapped });
      return;
    }

    if (activeTool === 'liquify' || isLiquifyVariantTool(activeTool)) {
      const resolvedLiquifyMode = TOOL_ID_TO_LIQUIFY_MODE[activeTool] ?? toolOptions.liquifyMode;
      const hitObj = hitTestWorld(world);
      const targets =
        selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text').length > 0
          ? selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text' && !o.locked)
          : hitObj && hitObj.type !== 'group' && hitObj.type !== 'image' && hitObj.type !== 'text' && !hitObj.locked
            ? [hitObj]
            : [];
      if (targets.length === 0) {
        onSetStatus(`Click or select a vector shape to sculpt with ${resolvedLiquifyMode} brush`);
        return;
      }
      const targetIds = targets.map((t) => t.id);
      if (selectedIds.length === 0) setSelectedIds(targetIds);
      onMutateSilent((draft) => {
        for (const tid of targetIds) {
          const obj = draft.objects[tid];
          if (!obj || obj.locked) continue;
          const localCenter = worldToObjectLocal(obj, world);
          const pd = obj.pathData ?? shapeToPathData(obj);
          const nextPd = applyLiquifyBrushToPath(
            pd,
            localCenter,
            toolOptions.liquifyRadius,
            resolvedLiquifyMode,
            toolOptions.liquifyStrength
          );
          const norm = normalizePathToOrigin(nextPd);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = Math.max(2, norm.width);
          obj.height = Math.max(2, norm.height);
          obj.pathData = norm.normalized;
        }
      });
      setDrag({ kind: 'liquify', targetIds, lastWorld: world, changed: true, mode: resolvedLiquifyMode });
      return;
    }

    if (isSymbolismTool(activeTool)) {
      let affectedCount = 0;
      onMutateSilent((draft) => {
        affectedCount = applySymbolismBrushToDoc(
          draft,
          activeTool,
          world,
          world,
          Math.max(36, toolOptions.liquifyRadius),
          {
            altKey: altHeld,
            activeFill: toolOptions.defaultFill,
            activeStroke: toolOptions.defaultStroke,
            strokeWidth: toolOptions.strokeWidth,
          }
        );
      });
      setDrag({ kind: 'symbolism', tool: activeTool, lastWorld: world, affectedCount });
      if (affectedCount === 0) {
        onSetStatus('Brush over stamped symbols or vector objects (hold Alt to reverse size/scrunch/opacity)');
      }
      return;
    }

    if (activeTool === 'path-eraser') {
      const hitObj = hitTestWorld(world);
      const targets =
        selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text' && !o.locked).length > 0
          ? selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text' && !o.locked)
          : hitObj && hitObj.type !== 'group' && hitObj.type !== 'image' && hitObj.type !== 'text' && !hitObj.locked
            ? [hitObj]
            : [];
      if (targets.length === 0) {
        onSetStatus('Select or drag across a vector path to erase vertices');
        return;
      }
      setDrag({
        kind: 'path-eraser',
        targetIds: targets.map((t) => t.id),
        points: [world],
        radius: Math.max(12, toolOptions.eraserSize || 20),
      });
      return;
    }

    if (activeTool === 'join') {
      setDrag({ kind: 'join-stroke', points: [world] });
      return;
    }

    if (activeTool === 'reshape') {
      const hitObj = hitTestWorld(world) ?? selectedObjects[0] ?? null;
      if (!hitObj || hitObj.type === 'group' || hitObj.type === 'image' || hitObj.type === 'text' || hitObj.locked) {
        onSetStatus('Click and drag on a vector path segment to reshape it smoothly');
        return;
      }
      const pd = hitObj.pathData ?? shapeToPathData(hitObj);
      setSelectedIds([hitObj.id]);
      setDrag({
        kind: 'reshape',
        objId: hitObj.id,
        anchorLocal: worldToObjectLocal(hitObj, world),
        startWorld: world,
        basePath: structuredClone(pd),
        hasDragged: false,
      });
      return;
    }

    // Artboard select/move on existing artboard OR drag to create new artboard
    if (activeTool === 'artboard') {
      const hitAb = [...doc.artboards]
        .reverse()
        .find((ab) => world.x >= ab.x && world.x <= ab.x + ab.width && world.y >= ab.y && world.y <= ab.y + ab.height);
      if (hitAb) {
        if (hitAb.id !== doc.activeArtboardId) {
          onMutateSilent((draft) => {
            draft.activeArtboardId = hitAb.id;
          });
        }
        setDrag({
          kind: 'artboard-move',
          artboardId: hitAb.id,
          startWorld: snapped,
          origX: hitAb.x,
          origY: hitAb.y,
        });
        onSetStatus(`Moving "${hitAb.name}" — drag corners to resize or drag empty space for new artboard`);
      } else {
        setDrag({ kind: 'draw-shape', tool: 'artboard', startWorld: snapped, currWorld: snapped });
      }
      return;
    }

    // Shape / Line / Callout / Grid / Flare / Slice / Preset Shape drawing tools
    const drawTools: ToolId[] = [
      'rect',
      'rounded-rect',
      'ellipse',
      'polygon',
      'star',
      'line',
      'arc',
      'spiral',
      'rectangular-grid',
      'polar-grid',
      'flare',
      'slice',
      'preset-shape',
      'vector-grid',
      'callout',
      'graph',
      'stacked-column-graph',
      'bar-graph',
      'stacked-bar-graph',
      'line-graph',
      'area-graph',
      'scatter-graph',
      'pie-graph',
      'radar-graph',
      'qr-code',
    ];
    if (drawTools.includes(activeTool)) {
      setDrag({ kind: 'draw-shape', tool: activeTool, startWorld: snapped, currWorld: snapped });
      return;
    }

    // Freehand drawing tools (always honor active OSNAP / Grid / Reference snaps on start)
    if (activeTool === 'pencil' || activeTool === 'paintbrush' || activeTool === 'blob-brush' || activeTool === 'shaper') {
      const startPt = precision.snapped ? snapped : world;
      setActiveSnap(precision.candidate);
      setActivePolarRay(precision.polarRay);
      setSnapRefLines(precision.referenceLines);
      setDrag({ kind: 'freehand', tool: activeTool, points: [startPt] });
      return;
    }

    // Knife tool
    if (activeTool === 'knife') {
      setDrag({ kind: 'knife', startWorld: snapped, currWorld: snapped });
      return;
    }

    // Lasso selection
    if (activeTool === 'lasso') {
      setDrag({ kind: 'lasso', points: [world] });
      return;
    }

    // Object click tools
    const hit = hitTestWorld(world);

    if (activeTool === 'eyedropper') {
      if (altHeld && hit) {
        onCommitDoc((draft) => {
          const target = draft.objects[hit.id];
          if (!target || target.locked) return;
          target.fill = toolOptions.defaultFillNone
            ? createDefaultFill({ type: 'none', color: toolOptions.defaultFill })
            : createDefaultFill({ color: toolOptions.defaultFill });
          target.stroke = toolOptions.defaultStrokeNone
            ? createDefaultStroke({ type: 'none', width: 0, color: toolOptions.defaultStroke })
            : createDefaultStroke({
                color: toolOptions.defaultStroke,
                width: toolOptions.strokeWidth,
                dashArray: toolOptions.defaultDashArray ?? [],
                lineCap: toolOptions.defaultLineCap ?? 'round',
              });
          target.opacity = toolOptions.defaultOpacity ?? 1;
        }, 'Apply Sampled Defaults');
        onSetStatus(`Applied active style onto "${hit.name}"`);
      } else if (hit && selectedIds.length > 0 && !selectedIds.includes(hit.id)) {
        onCommitDoc((draft) => {
          for (const sid of selectedIds) {
            const target = draft.objects[sid];
            if (target && !target.locked) {
              target.fill = structuredClone(hit.fill);
              target.stroke = structuredClone(hit.stroke);
              target.opacity = hit.opacity;
              target.blendMode = hit.blendMode;
              target.effects = structuredClone(hit.effects);
              if (target.type === 'rect' && hit.type === 'rect') {
                target.rx = hit.rx;
                target.ry = hit.ry;
              }
              if (target.type === 'text' && hit.type === 'text') {
                target.fontFamily = hit.fontFamily;
                target.fontSize = hit.fontSize;
                target.fontWeight = hit.fontWeight;
                target.textAlign = hit.textAlign;
              }
            }
          }
        }, 'Eyedropper Sample');
        onUpdateToolOptions?.((p) => ({
          ...p,
          defaultFill: hit.fill.type === 'none' ? p.defaultFill : hit.fill.color,
          defaultFillNone: hit.fill.type === 'none',
          defaultStroke: hit.stroke.type === 'none' ? p.defaultStroke : hit.stroke.color,
          defaultStrokeNone: hit.stroke.type === 'none',
          strokeWidth: hit.stroke.width,
          defaultDashArray: hit.stroke.dashArray ?? [],
          defaultLineCap: hit.stroke.lineCap ?? 'round',
          defaultOpacity: hit.opacity,
        }));
        onSetStatus(`Sampled appearance from "${hit.name}"`);
      } else if (hit) {
        setSelectedIds([hit.id]);
        onUpdateToolOptions?.((p) => ({
          ...p,
          defaultFill: hit.fill.type === 'none' ? p.defaultFill : hit.fill.color,
          defaultFillNone: hit.fill.type === 'none',
          defaultStroke: hit.stroke.type === 'none' ? p.defaultStroke : hit.stroke.color,
          defaultStrokeNone: hit.stroke.type === 'none',
          strokeWidth: hit.stroke.width,
          defaultDashArray: hit.stroke.dashArray ?? [],
          defaultLineCap: hit.stroke.lineCap ?? 'round',
          defaultOpacity: hit.opacity,
        }));
        onSetStatus(`Sampled defaults from "${hit.name}"`);
      }
      return;
    }

    if (activeTool === 'eraser') {
      const eraserR = Math.max(4, toolOptions.eraserSize ?? 16);
      if (altHeld) {
        const erasedIds: string[] = [];
        if (hit) {
          const treeIds = collectSubtreeIds(hit, doc.objects);
          erasedIds.push(...treeIds);
          const removeSet = new Set(treeIds);
          onMutateSilent((draft) => {
            for (const id of removeSet) delete draft.objects[id];
            for (const o of Object.values(draft.objects)) {
              if (o.childrenIds) o.childrenIds = o.childrenIds.filter((cid) => !removeSet.has(cid));
            }
            for (const l of draft.layers) {
              l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
            }
          });
          setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
        }
        setDrag({ kind: 'erase', points: [world], radius: eraserR, erasedIds, wholeObjectMode: true });
      } else {
        setDrag({ kind: 'erase', points: [world], radius: eraserR, erasedIds: [], wholeObjectMode: false });
      }
      return;
    }

    if (activeTool === 'magic-wand') {
      if (hit) {
        const matches = findMagicWandMatches(doc, hit, {
          tolerance: toolOptions.magicWandTolerance,
          matchStroke: toolOptions.magicWandMatchStroke,
          scopeParentId: isolatedGroupId,
        });
        setSelectedIds(matches);
        onSetStatus(`Magic Wand selected ${matches.length} matching object(s) (tol ${toolOptions.magicWandTolerance})`);
      }
      return;
    }

    if (activeTool === 'shape-builder') {
      const eligibleSelected = selectedObjects.filter(
        (o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text' && o.type !== 'line'
      );
      const effectiveCandidates =
        eligibleSelected.length >= 2
          ? eligibleSelected
          : eligibleSelected.length === 1 && hit && hit.id !== eligibleSelected[0].id && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text' && hit.type !== 'line'
            ? [eligibleSelected[0], hit]
            : [];

      const sbMode: ShapeBuilderMode = altHeld ? 'subtract' : toolOptions.shapeBuilderMode;

      if (effectiveCandidates.length >= 2) {
        const regions = computeShapeBuilderRegions(effectiveCandidates);
        const startRegion = findShapeBuilderRegionAtPoint(regions, world);
        if (regions.length > 0 && startRegion) {
          setDrag({
            kind: 'shape-builder',
            mode: sbMode,
            regions,
            sourceIds: effectiveCandidates.map((o) => o.id),
            selectedRegionIds: [startRegion.id],
            trail: [world],
          });
          setShapeBuilderPreview(null);
          return;
        }
        // Fallback: clicked empty space between selected shapes
        if (altHeld && onApplyPathfinderOp) {
          onApplyPathfinderOp('minus-front', effectiveCandidates.map((o) => o.id));
        } else {
          onApplyPathfinderUnite(effectiveCandidates.map((o) => o.id));
        }
        setShapeBuilderPreview(null);
      } else if (hit) {
        setSelectedIds([hit.id]);
        onSetStatus('Shift+Click a second overlapping shape, then click or drag across regions.');
      }
      return;
    }

    if (activeTool === 'live-paint') {
      const paintHex = toolOptions.defaultFillNone ? 'none' : toolOptions.defaultFill;
      const existingLp =
        hit && hit.livePaint
          ? hit
          : hit?.parentId && doc.objects[hit.parentId]?.livePaint
            ? doc.objects[hit.parentId]
            : selectedObjects.find((o) => Boolean(o.livePaint));
      if (existingLp && existingLp.livePaint) {
        const localPt = { x: world.x - existingLp.x, y: world.y - existingLp.y };
        const res = paintLivePaintRegionAtPoint(existingLp.livePaint, localPt, paintHex);
        if (res.hitRegionId) {
          onCommitDoc((draft) => {
            const target = draft.objects[existingLp.id];
            if (target) target.livePaint = res.updated;
          }, 'Live Paint Fill');
          setSelectedIds([existingLp.id]);
          onSetStatus(`Filled Live Paint face with ${paintHex}`);
        } else {
          onSetStatus('Click inside an enclosed region of the Live Paint group to fill.');
        }
        return;
      }
      const candidates =
        selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text').length > 0
          ? selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text')
          : hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text'
            ? [hit]
            : [];
      if (candidates.length > 0) {
        const lpData = buildLivePaintRegionsFromObjects(candidates, view.livePaintGapSize ?? 'medium');
        const box = getSelectionBounds(candidates);
        if (box) {
          const grpId = nextId('lp');
          const relRegions = lpData.regions.map((r) => ({
            ...r,
            pathData: {
              ...r.pathData,
              points: r.pathData.points.map((pt) => ({ ...pt, x: pt.x - box.x, y: pt.y - box.y })),
            },
            seedPoint: { x: r.seedPoint.x - box.x, y: r.seedPoint.y - box.y },
          }));
          const painted = paintLivePaintRegionAtPoint({ gapSize: lpData.gapSize, regions: relRegions }, { x: world.x - box.x, y: world.y - box.y }, paintHex);
          onCommitDoc((draft) => {
            const layer = draft.layers.find((l) => l.id === candidates[0].layerId) ?? draft.layers[0];
            for (const c of candidates) {
              const ch = draft.objects[c.id];
              if (ch) {
                ch.parentId = grpId;
                ch.x -= box.x;
                ch.y -= box.y;
              }
              for (const l of draft.layers) {
                l.objectIds = l.objectIds.filter((oid) => oid !== c.id);
              }
            }
            draft.objects[grpId] = createVectorObject('group', layer.id, {
              id: grpId,
              name: `Live Paint (${relRegions.length} faces)`,
              x: box.x,
              y: box.y,
              width: box.width,
              height: box.height,
              childrenIds: candidates.map((c) => c.id),
              fill: createDefaultFill({ type: 'none' }),
              stroke: createDefaultStroke({ type: 'none', width: 0 }),
              livePaint: painted.updated,
            });
            layer.objectIds.push(grpId);
          }, 'Live Paint Group & Fill');
          setSelectedIds([grpId]);
          onSetStatus(`Created Live Paint group (${relRegions.length} faces) — click faces to paint`);
        }
      } else {
        onSetStatus('Select overlapping shapes/paths and click an enclosed face to Live Paint.');
      }
      return;
    }

    if (activeTool === 'puppet-warp') {
      const target =
        selectedObjects.find((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text') ??
        (hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text' ? hit : null);
      if (!target || target.locked) {
        onSetStatus('Click on a shape or path to place Puppet Warp pins.');
        return;
      }
      setSelectedIds([target.id]);
      const localPt = worldToObjectLocal(target, world);
      const pinId = nextId('pin');
      onCommitDoc((draft) => {
        const obj = draft.objects[target.id];
        if (!obj) return;
        if (!obj.puppetBasePathData) {
          obj.puppetBasePathData = structuredClone(obj.pathData ?? shapeToPathData(obj));
        }
        const pins = obj.puppetPins ?? [];
        pins.push({
          id: pinId,
          x: localPt.x,
          y: localPt.y,
          origX: localPt.x,
          origY: localPt.y,
        });
        obj.puppetPins = pins;
      }, 'Add Puppet Warp Pin');
      setDrag({ kind: 'puppet-pin', objId: target.id, pinId });
      onSetStatus('Puppet pin placed — drag pin to deform artwork');
      return;
    }

    if (activeTool === 'touch-type') {
      if (hit && hit.type === 'text') {
        setSelectedIds([hit.id]);
        const fs = hit.fontSize ?? 24;
        const avgW = Math.max(6, fs * 0.54 + (hit.letterSpacing ?? 0));
        const localPt = worldToObjectLocal(hit, world);
        const chars = Array.from(hit.text ?? '');
        const approxIdx = Math.max(0, Math.min(Math.max(0, chars.length - 1), Math.floor(localPt.x / avgW)));
        setTouchTypeTarget({ objId: hit.id, charIndex: approxIdx });
        const existing = hit.letterTransforms?.find((lt) => lt.index === approxIdx);
        setDrag({
          kind: 'touch-type-drag',
          objId: hit.id,
          charIndex: approxIdx,
          startWorld: world,
          origDx: existing?.dx ?? 0,
          origDy: existing?.dy ?? 0,
        });
        onSetStatus(`Touch Type: character #${approxIdx + 1} ("${chars[approxIdx] ?? ''}") selected`);
      } else {
        setTouchTypeTarget(null);
        onSetStatus('Click any letter in a text object to adjust it with Touch Type.');
      }
      return;
    }

    if (activeTool === 'gradient' || activeTool === 'mesh') {
      const targetId = hit?.id ?? selectedIds[0];
      if (targetId) {
        const targetObj = doc.objects[targetId];
        if (activeTool === 'mesh') {
          if (targetObj && targetObj.fill.type !== 'mesh') {
            const c1 = targetObj.fill.type === 'solid' ? targetObj.fill.color : '#38BDF8';
            const gridN = Math.max(2, Math.min(4, toolOptions.meshGridSize || 2));
            onCommitDoc((draft) => {
              const obj = draft.objects[targetId];
              if (obj && !obj.locked) {
                obj.fill = {
                  type: 'mesh',
                  color: c1,
                  mesh: createMeshGridNodes(gridN, gridN, [c1, '#6366F1', '#06B6D4', '#EC4899']),
                };
              }
            }, `Create ${gridN}×${gridN} Mesh Fill`);
          }
          setSelectedIds([targetId]);
        } else if (targetObj && !targetObj.locked) {
          let gradId = targetObj.fill.type === 'gradient' ? targetObj.fill.gradientId : undefined;
          const isSharedOrMissing = !gradId || !doc.gradients[gradId] || gradId.startsWith('grad_');
          if (isSharedOrMissing) {
            const seedGrad =
              (gradId && doc.gradients[gradId]) ||
              GRADIENT_PRESETS.find((g) => g.id === 'grad_sky_ocean') ||
              GRADIENT_PRESETS[0];
            const newGradId = nextId('grad');
            onMutateSilent((draft) => {
              const obj = draft.objects[targetId];
              if (!obj || obj.locked) return;
              const cloned = structuredClone(seedGrad);
              cloned.id = newGradId;
              draft.gradients[newGradId] = cloned;
              obj.fill = { type: 'gradient', color: cloned.stops[0]?.color ?? '#38BDF8', gradientId: newGradId };
            });
            gradId = newGradId;
          }
          setSelectedIds([targetId]);
          if (gradId) {
            setDrag({
              kind: 'gradient-draw',
              objId: targetId,
              gradientId: gradId,
              startWorld: world,
              currWorld: world,
              hasDragged: false,
            });
          }
        }
      }
      return;
    }

    if (activeTool === 'blend') {
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      let sourceA: VectorObject | undefined;
      let sourceB: VectorObject | undefined;
      if (selectedObjects.length >= 2) {
        sourceA = selectedObjects[0];
        sourceB = selectedObjects[1];
      } else if (selectedObjects.length === 1 && hit && hit.id !== selectedObjects[0].id) {
        sourceA = selectedObjects[0];
        sourceB = hit;
      }

      if (sourceA && sourceB) {
        const steps = Math.max(1, Math.min(24, toolOptions.blendSteps || 5));
        const created = generateBlendObjects(sourceA, sourceB, steps, sourceA.layerId || layer.id);
        onAddObjects(created, true, 'Blend Objects');
        onSetStatus(`Created ${created.length}-step blend between "${sourceA.name}" & "${sourceB.name}"`);
      } else if (hit) {
        setSelectedIds([hit.id]);
        onSetStatus(`Selected "${hit.name}" — click a second object with Blend Tool to interpolate.`);
      } else {
        onSetStatus('Select 2 objects (or click 1st then 2nd object) with Blend Tool to create blend.');
      }
      return;
    }

    if (activeTool === 'repeat-grid') {
      if (hit && !selectedIds.includes(hit.id)) {
        setSelectedIds([hit.id]);
      }
      onApplyRepeatGrid?.(toolOptions.repeatRows, toolOptions.repeatCols, toolOptions.repeatGap);
      return;
    }

    if ((activeTool === 'smooth' || activeTool === 'corner-radius') && hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text') {
      if (!selectedIds.includes(hit.id)) {
        setSelectedIds([hit.id]);
        onSetStatus(
          activeTool === 'corner-radius'
            ? `Selected "${hit.name}" — drag corner widgets inward to round corners, or drag anchors to smooth`
            : `Selected "${hit.name}" — click or drag any anchor point to preview smooth handles`
        );
      } else if (activeTool === 'smooth') {
        const pd = hit.pathData ?? shapeToPathData(hit);
        const allIndices = pd.points.map((_, idx) => idx);
        onSmoothAnchorPoint?.(hit.id, allIndices, toolOptions.smoothTension);
      }
      return;
    }

    if (activeTool === 'width' && hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text') {
      const pd = hit.pathData ?? shapeToPathData(hit);
      const local = worldToObjectLocal(hit, world);
      const match = findClosestSegmentOnPath(pd, local);
      const totalSegs = Math.max(1, pd.closed ? pd.points.length : pd.points.length - 1);
      const normT = Math.max(0, Math.min(1, (match.segmentIndex + match.t) / totalSegs));
      setSelectedIds([hit.id]);
      setDrag({
        kind: 'width-profile',
        objId: hit.id,
        t: Number(normT.toFixed(3)),
        startWorld: world,
        baseWidth: Math.max(2, hit.stroke.width || 4),
        origProfile: structuredClone(hit.stroke.widthProfile ?? [{ t: 0, scale: 1 }, { t: 1, scale: 1 }]),
      });
      return;
    }

    if (activeTool === 'scissors' && hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text') {
      const pd = hit.pathData ?? shapeToPathData(hit);
      const local = worldToObjectLocal(hit, world);
      const match = findClosestSegmentOnPath(pd, local);
      onModifyAnchor('split', hit.id, match.segmentIndex, match.t);
      onSetStatus(`Split "${hit.name}" at segment ${match.segmentIndex + 1}`);
      return;
    }

    if (activeTool === 'add-anchor' && hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text') {
      const pd = hit.pathData ?? shapeToPathData(hit);
      const local = worldToObjectLocal(hit, world);
      const match = findClosestSegmentOnPath(pd, local);
      setSelectedIds([hit.id]);
      onModifyAnchor('add', hit.id, match.segmentIndex, match.t);
      onSetStatus(`Added anchor point on "${hit.name}"`);
      return;
    }

    if ((activeTool === 'delete-anchor' || activeTool === 'convert-anchor') && hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text') {
      setSelectedIds([hit.id]);
      const pd = hit.pathData ?? shapeToPathData(hit);
      const local = worldToObjectLocal(hit, world);
      let bestIdx = -1;
      let bestDist = 18 / Math.max(0.1, view.zoom);
      pd.points.forEach((pt, idx) => {
        const d = Math.hypot(pt.x - local.x, pt.y - local.y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      });
      if (bestIdx >= 0) {
        const clickedAnchor = { objId: hit.id, pointIndex: bestIdx };
        setSelectedAnchor(clickedAnchor);
        setSelectedAnchors([clickedAnchor]);
        if (activeTool === 'delete-anchor') {
          onModifyAnchor('delete', hit.id, bestIdx);
          onSetStatus(`Deleted anchor #${bestIdx + 1} from "${hit.name}"`);
        } else {
          const pOff = getParentWorldOffset(hit);
          const anchorWorld = objectLocalToWorld(hit, pd.points[bestIdx]);
          setDrag({
            kind: 'anchor-smooth',
            objId: hit.id,
            objX: pOff.x + hit.x,
            objY: pOff.y + hit.y,
            pointIndex: bestIdx,
            basePath: structuredClone(pd),
            anchorWorld,
            previewPath: structuredClone(pd),
            outDx: pd.points[bestIdx]?.outHandle?.dx ?? 0,
            outDy: pd.points[bestIdx]?.outHandle?.dy ?? 0,
            hasDragged: false,
          });
        }
      } else {
        onSetStatus(
          activeTool === 'delete-anchor'
            ? `Selected "${hit.name}" — click an anchor square to delete it`
            : `Selected "${hit.name}" — click or drag an anchor to convert corner/smooth`
        );
      }
      return;
    }

    if (activeTool === 'reflect' && (hit || selectedIds.length > 0)) {
      const targets = selectedObjects.length > 0 ? selectedObjects : hit ? [hit] : [];
      if (targets.length > 0) {
        if (selectedIds.length === 0 && hit) setSelectedIds([hit.id]);
        const origObjects: Record<string, VectorObject> = {};
        targets.forEach((t) => {
          origObjects[t.id] = structuredClone(t);
        });
        setDrag({
          kind: 'reflect-axis',
          axisStart: snapped,
          axisEnd: snapped,
          rootIds: targets.map((t) => t.id),
          origObjects,
          duplicate: altHeld,
          hasDragged: false,
        });
      }
      return;
    }

    if (activeTool === 'rotate' || activeTool === 'scale' || activeTool === 'shear') {
      const targets = selectedObjects.length > 0 ? selectedObjects : hit ? [hit] : [];
      if (targets.length > 0) {
        if (selectedIds.length === 0 && hit) setSelectedIds([hit.id]);
        const origObjects: Record<string, VectorObject> = {};
        const captureSubtree = (o: VectorObject) => {
          if (origObjects[o.id]) return;
          origObjects[o.id] = structuredClone(o);
          if (o.type === 'group' && o.childrenIds) {
            for (const cid of o.childrenIds) {
              const child = doc.objects[cid];
              if (child) captureSubtree(child);
            }
          }
        };
        targets.forEach(captureSubtree);
        const worldTargets = targets.map((t) => {
          const pOff = getParentWorldOffset(t);
          return { ...t, x: t.x + pOff.x, y: t.y + pOff.y };
        });
        const box = getSelectionBounds(worldTargets) ?? {
          x: worldTargets[0].x,
          y: worldTargets[0].y,
          width: worldTargets[0].width,
          height: worldTargets[0].height,
        };
        const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        const startAngle = (Math.atan2(world.y - center.y, world.x - center.x) * 180) / Math.PI;
        setDrag({
          kind: 'transform-tool',
          tool: activeTool,
          startWorld: world,
          rootIds: targets.map((t) => t.id),
          origObjects,
          center,
          startAngle,
          rotatingBox: box,
        });
        return;
      }
    }

    // Direct Selection empty drag rubber-band selects anchors if objects are selected
    if (hit) {
      let nextSelection: string[];
      if (shiftHeld) {
        nextSelection = selectedIds.includes(hit.id)
          ? selectedIds.filter((id) => id !== hit.id)
          : [...selectedIds, hit.id];
      } else {
        nextSelection = selectedIds.includes(hit.id) ? selectedIds : [hit.id];
      }
      setSelectedIds(nextSelection);

      if (
        activeTool === 'select' ||
        activeTool === 'free-transform' ||
        activeTool === 'free-distort' ||
        activeTool === 'group-select' ||
        activeTool === 'direct-select' ||
        activeTool === 'perspective-select'
      ) {
        if (activeTool === 'perspective-select' && perspSettings.mode === 'off') {
          setView((v) => ({
            ...v,
            perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), mode: '2-point' },
          }));
        }
        const origPositions: Record<string, { x: number; y: number }> = {};
        for (const id of nextSelection) {
          const obj = doc.objects[id];
          if (obj) origPositions[id] = { x: obj.x, y: obj.y };
        }
        setDrag({ kind: 'move', startWorld: world, origPositions });
      } else if (activeTool === 'live-paint-select') {
        onSetStatus(`Selected Live Paint face/object "${hit.name}"`);
      }
    } else {
      if (activeTool === 'direct-select' && selectedObjects.length > 0) {
        if (!shiftHeld) {
          setSelectedAnchor(null);
          setSelectedAnchors([]);
        }
        setDrag({ kind: 'anchor-marquee', startWorld: world, currWorld: world });
      } else {
        if (!shiftHeld) {
          setSelectedIds([]);
          setSelectedAnchor(null);
          setSelectedAnchors([]);
        }
        setDrag({ kind: 'marquee', startWorld: world, currWorld: world });
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && activePenPointerIdRef.current !== null) return;
    const shiftHeld = e.shiftKey || virtualShift;
    const altHeld = e.altKey || virtualAlt;
    if (onCollabCursor && e.pointerType !== 'touch') {
      const cw = clientToWorld(e.clientX, e.clientY);
      onCollabCursor(cw.x, cw.y);
    }

    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    // Update multi-touch tracking
    if (activeTouchesRef.current.has(e.pointerId)) {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchesRef.current.size === 2 && pinchStartRef.current) {
        const start = pinchStartRef.current;
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const ratio = dist / start.dist;
        const nextZoom = Number(Math.max(0.05, Math.min(32, start.zoom * ratio)).toFixed(3));
        const nextPanX = start.panX + (midX - start.midX);
        const nextPanY = start.panY + (midY - start.midY);
        setView((v) => ({
          ...v,
          zoom: nextZoom,
          panX: nextPanX,
          panY: nextPanY,
        }));
        return;
      }
    }

    const rect = containerRef.current?.getBoundingClientRect();
    const world = clientToWorld(e.clientX, e.clientY);

    if (drag.kind === 'none') {
      const clientPt = {
        x: rect ? e.clientX - rect.left : 0,
        y: rect ? e.clientY - rect.top : 0,
      };
      if (rafHoverRef.current !== null) cancelAnimationFrame(rafHoverRef.current);
      rafHoverRef.current = requestAnimationFrame(() => {
        rafHoverRef.current = null;
        if (rect) setCursorScreen(clientPt);
        setCursorWorld(world);

        if (activeTool === 'add-anchor') {
          const hovered = hitTestWorld(world) ?? selectedObjects[0] ?? null;
          if (hovered && hovered.type !== 'group' && hovered.type !== 'image' && hovered.type !== 'text') {
            const pd = hovered.pathData ?? shapeToPathData(hovered);
            const local = worldToObjectLocal(hovered, world);
            const match = findClosestSegmentOnPath(pd, local);
            const segP0 = pd.points[match.segmentIndex];
            const segP1 = pd.points[(match.segmentIndex + 1) % pd.points.length];
            let localHitX = local.x;
            let localHitY = local.y;
            if (segP0 && segP1) {
              const t = match.t;
              const mt = 1 - t;
              const c1x = segP0.x + (segP0.outHandle?.dx ?? 0);
              const c1y = segP0.y + (segP0.outHandle?.dy ?? 0);
              const c2x = segP1.x + (segP1.inHandle?.dx ?? 0);
              const c2y = segP1.y + (segP1.inHandle?.dy ?? 0);
              localHitX = mt * mt * mt * segP0.x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * segP1.x;
              localHitY = mt * mt * mt * segP0.y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * segP1.y;
            }
            const worldHit = objectLocalToWorld(hovered, { x: localHitX, y: localHitY });
            setAddAnchorHover({
              objId: hovered.id,
              wx: worldHit.x,
              wy: worldHit.y,
              segmentIndex: match.segmentIndex,
              t: match.t,
            });
          } else {
            setAddAnchorHover(null);
          }
        } else if (addAnchorHover) {
          setAddAnchorHover(null);
        }

        if (activeTool === 'shape-builder') {
          const candidatePool =
            selectedObjects.length >= 2
              ? selectedObjects.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text' && o.type !== 'line')
              : (() => {
                  const hit = hitTestWorld(world);
                  const pool = [...selectedObjects];
                  if (hit && !pool.some((p) => p.id === hit.id)) pool.push(hit);
                  return pool.filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text' && o.type !== 'line');
                })();

          if (candidatePool.length >= 2) {
            const regions = computeShapeBuilderRegions(candidatePool);
            const hoveredReg = findShapeBuilderRegionAtPoint(regions, world);
            if (hoveredReg) {
              const effMode = altHeld
                ? 'subtract'
                : toolOptions.shapeBuilderMode === 'extract'
                  ? 'extract'
                  : toolOptions.shapeBuilderMode === 'subtract'
                    ? 'subtract'
                    : 'unite';
              setShapeBuilderPreview({
                d: hoveredReg.svgD,
                mode: effMode,
                targetIds: candidatePool.map((c) => c.id),
                regionId: hoveredReg.id,
              });
            } else if (shapeBuilderPreview) {
              setShapeBuilderPreview(null);
            }
          } else if (shapeBuilderPreview) {
            setShapeBuilderPreview(null);
          }
          return;
        } else if (shapeBuilderPreview) {
          setShapeBuilderPreview(null);
        }

        const hoverPrecisionTools: ToolId[] = [
          'pen',
          'curvature',
          'add-anchor',
          'delete-anchor',
          'convert-anchor',
          'line',
          'callout',
          'measure',
          'rect',
          'rounded-rect',
          'ellipse',
          'polygon',
          'star',
          'arc',
          'spiral',
          'preset-shape',
          'vector-grid',
          'qr-code',
          'graph',
          'stacked-column-graph',
          'bar-graph',
          'stacked-bar-graph',
          'line-graph',
          'area-graph',
          'scatter-graph',
          'pie-graph',
          'radar-graph',
          'paintbrush',
          'blob-brush',
          'pencil',
          'direct-select',
          'group-select',
          'corner-radius',
          'smooth',
          'knife',
          'eraser',
          'scissors',
          'reflect',
          'text',
          'vertical-text',
          'area-type',
          'vertical-area-type',
          'vertical-type-on-path',
          'rectangular-grid',
          'polar-grid',
          'flare',
          'shaper',
          'path-eraser',
          'join',
          'reshape',
          'twirl',
          'pucker',
          'bloat',
          'scallop',
          'crystallize',
          'wrinkle',
          'symbol',
          'symbol-shifter',
          'symbol-scruncher',
          'symbol-sizer',
          'symbol-spinner',
          'symbol-stainer',
          'symbol-screener',
          'symbol-styler',
          'slice',
          'slice-select',
          'artboard',
          'dimension',
          'warp',
          'free-distort',
          'liquify',
        ];
        if (hoverPrecisionTools.includes(activeTool)) {
          const origin = (activeTool === 'pen' || activeTool === 'curvature') && penPoints.length > 0 ? penPoints[penPoints.length - 1] : null;
          const hoverRes = snapWorldPoint(world, origin, shiftHeld);
          setActiveSnap(hoverRes.candidate);
          setActivePolarRay(hoverRes.polarRay);
          setSnapRefLines(hoverRes.referenceLines);
          if (hoverRes.snapped) setCursorWorld(hoverRes.point);
        } else {
          setActiveSnap(null);
          setActivePolarRay(null);
          setSnapRefLines([]);
        }
      });
      return;
    }

    if (rect) {
      setCursorScreen({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
    setCursorWorld(world);

    if (drag.kind === 'symbol-spray') {
      const spacing = Math.max(18, (toolOptions.symbolSize || 56) * 1.15);
      if (Math.hypot(world.x - drag.lastStampWorld.x, world.y - drag.lastStampWorld.y) >= spacing) {
        const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
        const sym = createSymbolStampObject(
          toolOptions.symbolPreset,
          layer.id,
          world,
          toolOptions.symbolSize,
          toolOptions.defaultFill,
          toolOptions.defaultStroke
        );
        if (toolOptions.defaultFillNone) sym.fill = createDefaultFill({ type: 'none' });
        if (toolOptions.defaultStrokeNone) sym.stroke = createDefaultStroke({ type: 'none', width: 0 });
        sym.opacity = toolOptions.defaultOpacity ?? 1;
        onAddObjects([sym], false, 'Spray Symbol');
        setDrag({
          kind: 'symbol-spray',
          lastStampWorld: world,
          stampedCount: drag.stampedCount + 1,
        });
      }
      return;
    }

    if (drag.kind === 'reflect-axis') {
      const dx = world.x - drag.axisStart.x;
      const dy = world.y - drag.axisStart.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 5 / view.zoom || drag.hasDragged) {
        let endPt = world;
        if (shiftHeld && dist > 1) {
          const ang = Math.atan2(dy, dx);
          const snappedAng = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
          endPt = {
            x: drag.axisStart.x + Math.cos(snappedAng) * dist,
            y: drag.axisStart.y + Math.sin(snappedAng) * dist,
          };
        }
        onMutateSilent((draft) => {
          for (const rootId of drag.rootIds) {
            const orig = drag.origObjects[rootId];
            const obj = draft.objects[rootId];
            if (!orig || !obj || obj.locked) continue;
            const tr = computeReflectedTransform(orig, drag.axisStart, endPt);
            obj.x = tr.x;
            obj.y = tr.y;
            obj.rotation = tr.rotation;
            obj.scaleX = tr.scaleX;
          }
        });
        setDrag({ ...drag, axisEnd: endPt, hasDragged: true });
      }
      return;
    }

    if (drag.kind === 'guide-drag') {
      const rOff = view.showRulers ? 24 : 0;
      const overRuler = rect
        ? drag.orientation === 'horizontal'
          ? e.clientY - rect.top < rOff
          : e.clientX - rect.left < rOff
        : false;
      const rawCoord = drag.orientation === 'horizontal' ? world.y : world.x;
      const snappedGuide = snapDraggedGuidePosition({
        rawWorldPos: rawCoord,
        orientation: drag.orientation,
        doc,
        activeArtboard,
        units: doc.units,
        zoom: view.zoom,
        snapToObjects: view.showSmartGuides || view.snapToObject || view.snapToPoint,
        snapToGrid: view.snapToGrid,
        snapToRulerTicks: shiftHeld,
      });
      setActiveSnap(
        snappedGuide.label
          ? {
              kind: 'guide',
              x: drag.orientation === 'vertical' ? snappedGuide.position : world.x,
              y: drag.orientation === 'horizontal' ? snappedGuide.position : world.y,
              label: snappedGuide.label,
            }
          : null
      );
      setActivePolarRay(null);
      setDrag({ ...drag, position: snappedGuide.position, overRuler });
      return;
    }

    if (drag.kind === 'pen-handle') {
      const handleSnap = snapWorldPoint(world, drag.startWorld, shiftHeld);
      setActiveSnap(handleSnap.candidate);
      setActivePolarRay(handleSnap.polarRay);
      setSnapRefLines(handleSnap.referenceLines);
      const targetPt = shiftHeld || handleSnap.snapped ? handleSnap.point : world;
      const dx = targetPt.x - drag.startWorld.x;
      const dy = targetPt.y - drag.startWorld.y;
      if (Math.hypot(dx, dy) > 3 / view.zoom) {
        setPenPoints((prev) =>
          prev.map((pt, idx) =>
            idx === drag.index
              ? {
                  ...pt,
                  pointType: 'symmetric',
                  outHandle: { dx, dy },
                  inHandle: { dx: -dx, dy: -dy },
                }
              : pt
          )
        );
      }
      return;
    }

    if (drag.kind === 'gradient-draw') {
      const obj = doc.objects[drag.objId];
      if (!obj) return;
      const movedDist = Math.hypot(world.x - drag.startWorld.x, world.y - drag.startWorld.y);
      if (movedDist > 4 / view.zoom || drag.hasDragged) {
        const localStart = worldToObjectLocal(obj, drag.startWorld);
        const localEnd = worldToObjectLocal(obj, world);
        onMutateSilent((draft) => {
          const g = draft.gradients[drag.gradientId];
          if (!g) return;
          if (g.type === 'radial') {
            const cx = Math.max(0.02, Math.min(0.98, Number((localStart.x / Math.max(1, obj.width)).toFixed(3))));
            const cy = Math.max(0.02, Math.min(0.98, Number((localStart.y / Math.max(1, obj.height)).toFixed(3))));
            const dist = Math.hypot(localEnd.x - localStart.x, localEnd.y - localStart.y);
            const r = Math.max(0.1, Math.min(1.5, Number((dist / Math.max(1, Math.max(obj.width, obj.height))).toFixed(3))));
            g.cx = cx;
            g.cy = cy;
            g.r = r;
          } else {
            const ang = (Math.atan2(localEnd.y - localStart.y, localEnd.x - localStart.x) * 180) / Math.PI;
            g.angle = Math.round((ang + 360) % 360);
          }
        });
        if (!drag.hasDragged || movedDist > 0) {
          setDrag({ ...drag, currWorld: world, hasDragged: true });
        }
      }
      return;
    }

    if (drag.kind === 'artboard-move') {
      const dx = world.x - drag.startWorld.x;
      const dy = world.y - drag.startWorld.y;
      onMutateSilent((draft) => {
        const ab = draft.artboards.find((a) => a.id === drag.artboardId);
        if (ab) {
          ab.x = Math.round(drag.origX + dx);
          ab.y = Math.round(drag.origY + dy);
        }
      });
      return;
    }

    if (drag.kind === 'artboard-resize') {
      const snapped = snapWorldPoint(world, null, shiftHeld);
      const dx = snapped.point.x - drag.startWorld.x;
      const dy = snapped.point.y - drag.startWorld.y;
      const { handle, origBox } = drag;
      let nx = origBox.x;
      let ny = origBox.y;
      let nw = origBox.width;
      let nh = origBox.height;
      if (handle.includes('e')) nw = Math.max(100, origBox.width + dx);
      if (handle.includes('s')) nh = Math.max(100, origBox.height + dy);
      if (handle.includes('w')) {
        nw = Math.max(100, origBox.width - dx);
        nx = origBox.x + (origBox.width - nw);
      }
      if (handle.includes('n')) {
        nh = Math.max(100, origBox.height - dy);
        ny = origBox.y + (origBox.height - nh);
      }
      if (shiftHeld) {
        const aspect = origBox.width / Math.max(1, origBox.height);
        nh = Math.max(100, nw / aspect);
      }
      onMutateSilent((draft) => {
        const ab = draft.artboards.find((a) => a.id === drag.artboardId);
        if (ab) {
          ab.x = Math.round(nx);
          ab.y = Math.round(ny);
          ab.width = Math.round(nw);
          ab.height = Math.round(nh);
        }
      });
      return;
    }

    if (drag.kind === 'gradient-gizmo') {
      const obj = doc.objects[drag.objId];
      if (!obj) return;
      const centerW = objectLocalToWorld(obj, { x: obj.width / 2, y: obj.height / 2 });
      const localW = worldToObjectLocal(obj, world);
      onMutateSilent((draft) => {
        const g = draft.gradients[drag.gradientId];
        if (!g) return;
        if (g.type === 'linear') {
          if (drag.handle === 'end') {
            const ang = (Math.atan2(world.y - centerW.y, world.x - centerW.x) * 180) / Math.PI;
            g.angle = Math.round((ang + 360) % 360);
          } else if (drag.handle === 'start') {
            const ang = (Math.atan2(centerW.y - world.y, centerW.x - world.x) * 180) / Math.PI;
            g.angle = Math.round((ang + 360) % 360);
          }
        } else {
          if (drag.handle === 'center') {
            g.cx = Math.max(0.05, Math.min(0.95, Number((localW.x / Math.max(1, obj.width)).toFixed(2))));
            g.cy = Math.max(0.05, Math.min(0.95, Number((localW.y / Math.max(1, obj.height)).toFixed(2))));
          } else if (drag.handle === 'radius') {
            const gcx = (g.cx ?? 0.5) * obj.width;
            const gcy = (g.cy ?? 0.5) * obj.height;
            const dist = Math.hypot(localW.x - gcx, localW.y - gcy);
            g.r = Math.max(0.1, Math.min(1.5, Number((dist / Math.max(1, Math.max(obj.width, obj.height))).toFixed(2))));
          }
        }
      });
      return;
    }

    if (drag.kind === 'mesh-node') {
      const obj = doc.objects[drag.objId];
      if (!obj) return;
      const localPt = worldToObjectLocal(obj, world);
      const rx = Math.max(0, Math.min(1, Number((localPt.x / Math.max(1, obj.width)).toFixed(3))));
      const ry = Math.max(0, Math.min(1, Number((localPt.y / Math.max(1, obj.height)).toFixed(3))));
      onMutateSilent((draft) => {
        const target = draft.objects[drag.objId];
        const node = target?.fill.mesh?.nodes.find((n) => n.id === drag.nodeId);
        if (node) {
          node.xRatio = rx;
          node.yRatio = ry;
        }
      });
      return;
    }

    if (drag.kind === 'mesh-tangent') {
      const obj = doc.objects[drag.objId];
      if (!obj) return;
      const localPt = worldToObjectLocal(obj, world);
      const rx = localPt.x / Math.max(1, obj.width);
      const ry = localPt.y / Math.max(1, obj.height);
      onMutateSilent((draft) => {
        const target = draft.objects[drag.objId];
        const node = target?.fill.mesh?.nodes.find((n) => n.id === drag.nodeId);
        if (node) {
          const dx = Number((rx - node.xRatio).toFixed(3));
          const dy = Number((ry - node.yRatio).toFixed(3));
          if (drag.tangent === 'out') {
            node.txOut = dx;
            node.tyOut = dy;
          } else {
            node.txIn = dx;
            node.tyIn = dy;
          }
        }
      });
      return;
    }

    if (drag.kind === 'freeform-point') {
      const obj = doc.objects[drag.objId];
      if (!obj) return;
      const localPt = worldToObjectLocal(obj, world);
      const xRatio = Math.max(0.02, Math.min(0.98, Number((localPt.x / Math.max(1, obj.width)).toFixed(3))));
      const yRatio = Math.max(0.02, Math.min(0.98, Number((localPt.y / Math.max(1, obj.height)).toFixed(3))));
      onMutateSilent((draft) => {
        const g = draft.gradients[drag.gradientId];
        const pt = g?.freeformPoints?.find((p) => p.id === drag.pointId);
        if (pt) {
          pt.xRatio = xRatio;
          pt.yRatio = yRatio;
        }
      });
      return;
    }

    if (drag.kind === 'puppet-pin') {
      const obj = doc.objects[drag.objId];
      if (!obj) return;
      const localPt = worldToObjectLocal(obj, world);
      onMutateSilent((draft) => {
        const target = draft.objects[drag.objId];
        if (!target || !target.puppetPins || !target.puppetBasePathData) return;
        const pin = target.puppetPins.find((p) => p.id === drag.pinId);
        if (pin) {
          pin.x = Math.round(localPt.x * 100) / 100;
          pin.y = Math.round(localPt.y * 100) / 100;
        }
        target.type = 'path';
        target.pathData = deformPathWithPuppetPins(target.puppetBasePathData, target.puppetPins);
      });
      return;
    }

    if (drag.kind === 'touch-type-drag') {
      const dx = Math.round(world.x - drag.startWorld.x + drag.origDx);
      const dy = Math.round(world.y - drag.startWorld.y + drag.origDy);
      onMutateSilent((draft) => {
        const target = draft.objects[drag.objId];
        if (!target || target.locked) return;
        const list = [...(target.letterTransforms ?? [])];
        const idx = list.findIndex((lt) => lt.index === drag.charIndex);
        if (idx >= 0) {
          list[idx] = { ...list[idx], dx, dy };
        } else {
          list.push({ index: drag.charIndex, dx, dy });
        }
        target.letterTransforms = list;
      });
      return;
    }

    if (drag.kind === 'width-profile') {
      const dist = Math.hypot(world.x - drag.startWorld.x, world.y - drag.startWorld.y);
      const scale = Number(Math.max(0.25, Math.min(4.5, 1 + dist / Math.max(8, drag.baseWidth * 3))).toFixed(2));
      onMutateSilent((draft) => {
        const target = draft.objects[drag.objId];
        if (!target || target.locked) return;
        if (target.stroke.type === 'none') target.stroke.type = 'solid';
        target.stroke.width = Math.max(2, drag.baseWidth);
        const nextProfile = structuredClone(drag.origProfile);
        const existingIdx = nextProfile.findIndex((n) => Math.abs(n.t - drag.t) < 0.08);
        if (existingIdx >= 0) {
          nextProfile[existingIdx].scale = scale;
        } else {
          nextProfile.push({ t: drag.t, scale });
          nextProfile.sort((a, b) => a.t - b.t);
        }
        target.stroke.widthProfile = nextProfile;
      });
      return;
    }

    if (drag.kind === 'live-rect-corner') {
      const proj = ((world.x - drag.cornerX) * drag.dirX + (world.y - drag.cornerY) * drag.dirY) * Math.SQRT1_2;
      const radius = Math.max(0, Math.min(drag.maxRadius, Math.round(proj)));
      onMutateSilent((draft) => {
        const target = draft.objects[drag.objId];
        if (!target || target.locked) return;
        target.rx = radius;
        target.ry = radius;
      });
      setDrag({ ...drag, radius });
      return;
    }

    if (drag.kind === 'text-path-offset') {
      const vx = drag.endPt.x - drag.startPt.x;
      const vy = drag.endPt.y - drag.startPt.y;
      const lenSq = Math.max(1, vx * vx + vy * vy);
      const t = ((world.x - drag.startPt.x) * vx + (world.y - drag.startPt.y) * vy) / lenSq;
      const offsetPct = Math.max(0, Math.min(85, Math.round(t * 100)));
      onMutateSilent((draft) => {
        const target = draft.objects[drag.objId];
        if (!target || target.locked) return;
        target.textPathStartOffset = offsetPct;
      });
      setDrag({ ...drag, offsetPct });
      return;
    }

    if (drag.kind === 'pan') {
      const nextPanX = drag.origPanX + (e.clientX - drag.startClientX);
      const nextPanY = drag.origPanY + (e.clientY - drag.startClientY);
      setView((v) => ({
        ...v,
        panX: nextPanX,
        panY: nextPanY,
      }));
      return;
    }

    if (drag.kind === 'move') {
      const rawDx = world.x - drag.startWorld.x;
      const rawDy = world.y - drag.startWorld.y;

      const firstId = Object.keys(drag.origPositions)[0];
      const firstOrig = firstId ? drag.origPositions[firstId] : null;
      let dx = rawDx;
      let dy = rawDy;
      let moveSnap: SnapCandidate | null = null;
      let movePolar: PolarGuideRay | null = null;
      let moveRefLines: SnapReferenceLine[] = [];

      // Priority 1: Polar tracking / high-precision OSNAP points (Endpoint, Vertex, Midpoint, Intersection, Center, Perpendicular)
      const firstObj = firstId ? doc.objects[firstId] : null;
      const firstParentOff = getParentWorldOffset(firstObj);
      if (firstOrig) {
        const movedOrigin = { x: firstParentOff.x + firstOrig.x + rawDx, y: firstParentOff.y + firstOrig.y + rawDy };
        const polarRes = snapWorldPoint(world, drag.startWorld, shiftHeld);
        if (polarRes.polarRay && !polarRes.candidate?.kind.match(/endpoint|vertex|midpoint|center|intersection|perpendicular/)) {
          dx = polarRes.point.x - drag.startWorld.x;
          dy = polarRes.point.y - drag.startWorld.y;
          movePolar = polarRes.polarRay;
          moveSnap = polarRes.candidate;
          moveRefLines = polarRes.referenceLines;
        } else {
          const cornerRes = snapWorldPoint(movedOrigin, null, shiftHeld);
          if (
            cornerRes.snapped &&
            cornerRes.candidate?.kind !== 'grid' &&
            cornerRes.candidate?.kind !== 'guide'
          ) {
            dx = cornerRes.point.x - (firstParentOff.x + firstOrig.x);
            dy = cornerRes.point.y - (firstParentOff.y + firstOrig.y);
            moveSnap = cornerRes.candidate;
            moveRefLines = cornerRes.referenceLines;
          }
        }
      }

      // Priority 2: Dynamic Smart Guides (alignment across sibling objects, artboard, equal spacing & interactive guides)
      // Always evaluate when view.showSmartGuides is on so horizontal/vertical polar tracking never suppresses object alignment.
      let sgLines: AlignmentGuideLine[] = [];
      let sgSpacing: EqualSpacingIndicator[] = [];
      let sgMatchedIds: string[] = [];
      let sgSnappedX = false;
      let sgSnappedY = false;

      if (view.showSmartGuides) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        const movedIds = Object.keys(drag.origPositions);
        for (const id of movedIds) {
          const orig = drag.origPositions[id];
          const obj = doc.objects[id];
          if (!orig || !obj) continue;
          const pOff = getParentWorldOffset(obj);
          const ox = pOff.x + orig.x + dx;
          const oy = pOff.y + orig.y + dy;
          minX = Math.min(minX, ox);
          minY = Math.min(minY, oy);
          maxX = Math.max(maxX, ox + obj.width);
          maxY = Math.max(maxY, oy + obj.height);
        }
        if (Number.isFinite(minX)) {
          const movingBox = { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
          const includeGuides = view.showGuides && (view.snapToGuides ?? true);
          const sg = computeDynamicSmartGuides(
            movingBox,
            doc,
            activeArtboard,
            movedIds,
            7 / Math.max(0.1, view.zoom),
            isolatedGroup?.id ?? null,
            includeGuides
          );
          const polarMod = movePolar ? Math.round(((movePolar.angleDeg % 180) + 180) % 180) : -1;
          const allowSnapX = !shiftHeld || polarMod === 0;
          const allowSnapY = !shiftHeld || polarMod === 90;

          if (allowSnapX && Math.abs(sg.snappedX - movingBox.x) > 0.001) {
            dx += sg.snappedX - movingBox.x;
            sgSnappedX = true;
            if (movePolar && polarMod === 90) movePolar = null;
          }
          if (allowSnapY && Math.abs(sg.snappedY - movingBox.y) > 0.001) {
            dy += sg.snappedY - movingBox.y;
            sgSnappedY = true;
            if (movePolar && polarMod === 0) movePolar = null;
          }

          if (shiftHeld) {
            const finalLeft = minX + (sgSnappedX ? sg.snappedX - movingBox.x : 0);
            const finalCx = finalLeft + movingBox.width / 2;
            const finalRight = finalLeft + movingBox.width;
            const finalTop = minY + (sgSnappedY ? sg.snappedY - movingBox.y : 0);
            const finalCy = finalTop + movingBox.height / 2;
            const finalBottom = finalTop + movingBox.height;
            sgLines = sg.guides.filter((g) =>
              g.axis === 'x'
                ? Math.min(Math.abs(g.position - finalLeft), Math.abs(g.position - finalCx), Math.abs(g.position - finalRight)) <= 0.75
                : Math.min(Math.abs(g.position - finalTop), Math.abs(g.position - finalCy), Math.abs(g.position - finalBottom)) <= 0.75
            );
            const allowedIds = new Set<string>();
            for (const g of sgLines) g.matchedIds?.forEach((mid) => allowedIds.add(mid));
            sgMatchedIds = Array.from(allowedIds);
          } else {
            sgLines = sg.guides;
            sgSpacing = sg.spacing;
            sgMatchedIds = sg.matchedObjectIds ?? [];
          }
        }
      }

      // Priority 3: Fallback to interactive Guide / Magnetic Grid snap on axes not snapped by Smart Guides / OSNAP
      if (firstOrig && !moveSnap && !movePolar && (!sgSnappedX || !sgSnappedY)) {
        const movedOrigin = { x: firstParentOff.x + firstOrig.x + dx, y: firstParentOff.y + firstOrig.y + dy };
        const fallbackRes = snapWorldPoint(movedOrigin, null, shiftHeld);
        if (fallbackRes.snapped) {
          if (!sgSnappedX) dx = fallbackRes.point.x - (firstParentOff.x + firstOrig.x);
          if (!sgSnappedY) dy = fallbackRes.point.y - (firstParentOff.y + firstOrig.y);
          moveSnap = fallbackRes.candidate;
          moveRefLines = fallbackRes.referenceLines;
        }
      }

      setActiveSnap(moveSnap);
      setActivePolarRay(movePolar);
      setSnapRefLines(moveRefLines);

      onMutateSilent((draft) => {
        for (const [id, orig] of Object.entries(drag.origPositions)) {
          const obj = draft.objects[id];
          if (!obj || obj.locked) continue;
          obj.x = Math.round((orig.x + dx) * 100) / 100;
          obj.y = Math.round((orig.y + dy) * 100) / 100;
        }
      });
      setSmartGuides({ lines: sgLines, spacing: sgSpacing, matchedObjectIds: sgMatchedIds });
      return;
    }

    if (drag.kind === 'resize') {
      const { handle, startWorld, origBox, rootIds, origObjects } = drag;
      const snappedCursor = snapWorldPoint(world, null, shiftHeld);
      setActiveSnap(snappedCursor.candidate);
      setActivePolarRay(null);
      setSnapRefLines(snappedCursor.referenceLines);
      const dx = snappedCursor.point.x - startWorld.x;
      const dy = snappedCursor.point.y - startWorld.y;

      let nx = origBox.x;
      let ny = origBox.y;
      let nw = origBox.width;
      let nh = origBox.height;

      const altHeld = e.altKey || virtualAlt;
      if (handle.includes('e')) nw = Math.max(8, origBox.width + dx * (altHeld ? 2 : 1));
      if (handle.includes('s')) nh = Math.max(8, origBox.height + dy * (altHeld ? 2 : 1));
      if (handle.includes('w')) {
        nw = Math.max(8, origBox.width - dx * (altHeld ? 2 : 1));
        nx = origBox.x + (origBox.width - nw);
      }
      if (handle.includes('n')) {
        nh = Math.max(8, origBox.height - dy * (altHeld ? 2 : 1));
        ny = origBox.y + (origBox.height - nh);
      }

      if (shiftHeld) {
        const aspect = origBox.width / Math.max(1, origBox.height);
        nh = nw / aspect;
      }
      if (altHeld) {
        nx = origBox.x + (origBox.width - nw) / 2;
        ny = origBox.y + (origBox.height - nh) / 2;
      }

      if (view.showSmartGuides) {
        const sgResize = computeResizeSmartGuides(
          { x: nx, y: ny, width: nw, height: nh },
          {
            left: handle.includes('w'),
            right: handle.includes('e'),
            top: handle.includes('n'),
            bottom: handle.includes('s'),
          },
          doc,
          activeArtboard,
          rootIds,
          (altHeld || shiftHeld ? 2.5 : 7) / Math.max(0.1, view.zoom),
          isolatedGroup?.id ?? null,
          view.showGuides && (view.snapToGuides ?? true)
        );
        if (!altHeld && !shiftHeld) {
          nx = sgResize.snappedBox.x;
          ny = sgResize.snappedBox.y;
          nw = sgResize.snappedBox.width;
          nh = sgResize.snappedBox.height;
        }
        setSmartGuides({
          lines: sgResize.guides,
          spacing: sgResize.spacing,
          matchedObjectIds: sgResize.matchedObjectIds ?? [],
        });
      } else {
        setSmartGuides({ lines: [], spacing: [], matchedObjectIds: [] });
      }

      const sx = nw / Math.max(1, origBox.width);
      const sy = nh / Math.max(1, origBox.height);

      const scalePath = (pd: PathData, scalePtX: number, scalePtY: number): PathData => ({
        ...pd,
        points: pd.points.map((p) => ({
          ...p,
          x: p.x * scalePtX,
          y: p.y * scalePtY,
          inHandle: p.inHandle ? { dx: p.inHandle.dx * scalePtX, dy: p.inHandle.dy * scalePtY } : undefined,
          outHandle: p.outHandle ? { dx: p.outHandle.dx * scalePtX, dy: p.outHandle.dy * scalePtY } : undefined,
        })),
      });

      const scaleObjectRecursive = (
        draft: VectorDocument,
        id: string,
        isRoot: boolean
      ) => {
        const orig = origObjects[id];
        const obj = draft.objects[id];
        if (!orig || !obj || obj.locked) return;

        if (isRoot) {
          const pOff = getParentWorldOffset(orig);
          const relX = pOff.x + orig.x - origBox.x;
          const relY = pOff.y + orig.y - origBox.y;
          obj.x = Math.round(nx + relX * sx - pOff.x);
          obj.y = Math.round(ny + relY * sy - pOff.y);
        } else {
          obj.x = Math.round(orig.x * sx);
          obj.y = Math.round(orig.y * sy);
        }

        obj.width = Math.max(4, Math.round(orig.width * sx));
        obj.height = Math.max(4, Math.round(orig.height * sy));
        if (obj.type === 'text' && orig.fontSize && orig.textBoxMode !== 'area') {
          obj.fontSize = Math.max(8, Math.round(orig.fontSize * ((sx + sy) / 2)));
        }

        const scalePtX = obj.width / Math.max(1, orig.width);
        const scalePtY = obj.height / Math.max(1, orig.height);
        if (orig.pathData) {
          obj.pathData = scalePath(orig.pathData, scalePtX, scalePtY);
        }
        if (orig.compoundPaths?.length) {
          obj.compoundPaths = orig.compoundPaths.map((cp) => scalePath(cp, scalePtX, scalePtY));
        }

        if (obj.type === 'group' && obj.childrenIds) {
          for (const cid of obj.childrenIds) {
            scaleObjectRecursive(draft, cid, false);
          }
        }
      };

      onMutateSilent((draft) => {
        for (const rootId of rootIds) {
          scaleObjectRecursive(draft, rootId, true);
        }
      });
      return;
    }

    if (drag.kind === 'shear') {
      const dx = world.x - drag.startWorld.x;
      const dy = world.y - drag.startWorld.y;
      const isHoriz = drag.edge === 'n' || drag.edge === 's';
      const denom = isHoriz ? Math.max(24, drag.origBox.height) : Math.max(24, drag.origBox.width);
      const rawSigned = drag.edge === 'n' ? -dx : drag.edge === 's' ? dx : drag.edge === 'w' ? -dy : dy;
      let deltaDeg = (rawSigned / denom) * 45;
      if (shiftHeld) {
        deltaDeg = Math.round(deltaDeg / 5) * 5;
      }
      onMutateSilent((draft) => {
        for (const rootId of drag.rootIds) {
          const obj = draft.objects[rootId];
          const orig = drag.origObjects[rootId];
          if (!obj || !orig || obj.locked) continue;
          if (isHoriz) {
            obj.skewX = Math.max(-60, Math.min(60, Math.round(orig.skewX + deltaDeg)));
          } else {
            obj.skewY = Math.max(-60, Math.min(60, Math.round(orig.skewY + deltaDeg)));
          }
        }
      });
      return;
    }

    if (drag.kind === 'rotate') {
      const handleAngle = (Math.atan2(world.y - drag.center.y, world.x - drag.center.x) * 180) / Math.PI;
      const rawDelta = handleAngle - drag.startAngle;
      const ids = Object.keys(drag.origRotations);
      const primaryOrigRot = ids.length > 0 ? drag.origRotations[ids[0]] : 0;
      const rawRotation = primaryOrigRot + rawDelta;
      const snapResult = computeRotationSmartSnap({
        rawRotation,
        origRotation: primaryOrigRot,
        pivot: drag.center,
        cursorWorld: world,
        rotatingBox: drag.rotatingBox,
        doc,
        activeArtboard,
        excludeIds: ids,
        units: doc.units,
        shiftHeld,
        enableSmartSnap: view.showSmartGuides,
        polarEnabled: view.polarEnabled ?? true,
        polarPreset: view.polarPreset,
        scopeParentId: isolatedGroupId,
      });
      setRotationTelemetry({
        center: drag.center,
        startHandleAngleDeg: drag.startAngle,
        currHandleAngleDeg: drag.startAngle + snapResult.deltaRotation,
        cursorWorld: world,
        snapResult,
      });
      onMutateSilent((draft) => {
        for (const [id, origRot] of Object.entries(drag.origRotations)) {
          const obj = draft.objects[id];
          if (!obj || obj.locked) continue;
          const nextRot = origRot + snapResult.deltaRotation;
          obj.rotation = Math.abs(nextRot - Math.round(nextRot)) < 0.05 ? Math.round(nextRot) : Number(nextRot.toFixed(1));
        }
      });
      return;
    }

    if (drag.kind === 'anchor-drag') {
      let dx = world.x - drag.startWorld.x;
      let dy = world.y - drag.startWorld.y;

      if (drag.part === 'point') {
        const baseObj = drag.origObjects[drag.objId];
        const basePd = baseObj?.pathData ? baseObj.pathData : baseObj ? shapeToPathData(baseObj) : null;
        const basePt = basePd?.points[drag.pointIndex];
        if (baseObj && basePd && basePt) {
          const origAnchorWorld = objectLocalToWorld(baseObj, basePt);
          const prevIdx = (drag.pointIndex - 1 + basePd.points.length) % basePd.points.length;
          const prevPt = basePd.points.length > 1 ? basePd.points[prevIdx] : null;
          const polarOrigin = prevPt ? objectLocalToWorld(baseObj, prevPt) : origAnchorWorld;
          const targetCursorWorld = { x: origAnchorWorld.x + dx, y: origAnchorWorld.y + dy };
          const snappedRes = snapWorldPoint(targetCursorWorld, polarOrigin, shiftHeld);
          setActiveSnap(snappedRes.candidate);
          setActivePolarRay(snappedRes.polarRay);
          setSnapRefLines(snappedRes.referenceLines);
          if (snappedRes.snapped) {
            dx = snappedRes.point.x - origAnchorWorld.x;
            dy = snappedRes.point.y - origAnchorWorld.y;
          }

          if (view.showSmartGuides) {
            const samePathAnchors = basePd.points
              .filter((_, idx) => idx !== drag.pointIndex)
              .map((p) => objectLocalToWorld(baseObj, p));
            const anchorGuides = computeAnchorAlignmentGuides({
              point: { x: origAnchorWorld.x + dx, y: origAnchorWorld.y + dy },
              doc,
              activeArtboard,
              excludeIds: Object.keys(drag.origObjects),
              toleranceWorld: 7 / Math.max(0.1, view.zoom),
              scopeParentId: isolatedGroup?.id ?? null,
              includeDocGuides: view.showGuides && (view.snapToGuides ?? true),
              samePathAnchors,
            });
            const hardOsnap = Boolean(snappedRes.candidate?.kind.match(/endpoint|vertex|midpoint|center|intersection|perpendicular/));
            if (!hardOsnap && !shiftHeld) {
              if (anchorGuides.snappedX) dx = anchorGuides.snappedPoint.x - origAnchorWorld.x;
              if (anchorGuides.snappedY) dy = anchorGuides.snappedPoint.y - origAnchorWorld.y;
            }
            setSmartGuides({
              lines: anchorGuides.guides,
              spacing: [],
              matchedObjectIds: anchorGuides.matchedObjectIds,
            });
          } else {
            setSmartGuides({ lines: [], spacing: [], matchedObjectIds: [] });
          }
        }
      } else {
        setActiveSnap(null);
        setActivePolarRay(null);
        setSnapRefLines([]);
        setSmartGuides({ lines: [], spacing: [], matchedObjectIds: [] });
      }

      onMutateSilent((draft) => {
        if (drag.part === 'point') {
          const targets =
            selectedAnchors.length > 0 &&
            selectedAnchors.some((a) => a.objId === drag.objId && a.pointIndex === drag.pointIndex)
              ? selectedAnchors
              : [{ objId: drag.objId, pointIndex: drag.pointIndex }];

          const touchedObjIds = new Set(targets.map((t) => t.objId));
          for (const oid of touchedObjIds) {
            const orig = drag.origObjects[oid];
            const obj = draft.objects[oid];
            if (!orig || !obj) continue;
            const localDelta = worldDeltaToObjectLocal(orig, dx, dy);
            const pd = orig.pathData ? structuredClone(orig.pathData) : shapeToPathData(orig);
            for (const target of targets) {
              if (target.objId === oid && pd.points[target.pointIndex]) {
                pd.points[target.pointIndex].x += localDelta.x;
                pd.points[target.pointIndex].y += localDelta.y;
              }
            }
            obj.type = 'path';
            obj.pathData = pd;
          }
          return;
        }

        const orig = drag.origObjects[drag.objId];
        const obj = draft.objects[drag.objId];
        if (!orig || !obj) return;
        const pd = orig.pathData ? structuredClone(orig.pathData) : shapeToPathData(orig);
        const pt = pd.points[drag.pointIndex];
        if (!pt) return;
        const localPt = worldToObjectLocal(orig, world);
        let hdx = localPt.x - pt.x;
        let hdy = localPt.y - pt.y;
        if (shiftHeld) {
          const len = Math.hypot(hdx, hdy);
          const snapAng = Math.round(Math.atan2(hdy, hdx) / (Math.PI / 4)) * (Math.PI / 4);
          hdx = Math.cos(snapAng) * len;
          hdy = Math.sin(snapAng) * len;
        }
        if (altHeld) {
          pt.pointType = 'corner';
        }
        if (drag.part === 'in') {
          pt.inHandle = { dx: Number(hdx.toFixed(2)), dy: Number(hdy.toFixed(2)) };
          if (!altHeld) {
            if (pt.pointType === 'symmetric') {
              pt.outHandle = { dx: Number((-hdx).toFixed(2)), dy: Number((-hdy).toFixed(2)) };
            } else if (pt.pointType === 'smooth' && pt.outHandle) {
              const inLen = Math.hypot(hdx, hdy) || 1;
              const outLen = Math.hypot(pt.outHandle.dx, pt.outHandle.dy);
              if (outLen > 0.01) {
                pt.outHandle = {
                  dx: Number(((-hdx / inLen) * outLen).toFixed(2)),
                  dy: Number(((-hdy / inLen) * outLen).toFixed(2)),
                };
              }
            }
          }
        } else if (drag.part === 'out') {
          pt.outHandle = { dx: Number(hdx.toFixed(2)), dy: Number(hdy.toFixed(2)) };
          if (!altHeld) {
            if (pt.pointType === 'symmetric') {
              pt.inHandle = { dx: Number((-hdx).toFixed(2)), dy: Number((-hdy).toFixed(2)) };
            } else if (pt.pointType === 'smooth' && pt.inHandle) {
              const outLen = Math.hypot(hdx, hdy) || 1;
              const inLen = Math.hypot(pt.inHandle.dx, pt.inHandle.dy);
              if (inLen > 0.01) {
                pt.inHandle = {
                  dx: Number(((-hdx / outLen) * inLen).toFixed(2)),
                  dy: Number(((-hdy / outLen) * inLen).toFixed(2)),
                };
              }
            }
          }
        }
        obj.type = 'path';
        obj.pathData = pd;
      });
      return;
    }

    if (drag.kind === 'transform-tool') {
      const dx = world.x - drag.startWorld.x;
      const dy = world.y - drag.startWorld.y;
      const pivot = drag.center ?? {
        x: (drag.origObjects[drag.rootIds[0]]?.x ?? 0) + (drag.origObjects[drag.rootIds[0]]?.width ?? 0) / 2,
        y: (drag.origObjects[drag.rootIds[0]]?.y ?? 0) + (drag.origObjects[drag.rootIds[0]]?.height ?? 0) / 2,
      };
      const startDist = Math.hypot(drag.startWorld.x - pivot.x, drag.startWorld.y - pivot.y);
      const currDist = Math.hypot(world.x - pivot.x, world.y - pivot.y);
      const clampScale = (val: number) => Math.max(0.1, Math.min(8, val));
      const uniformFactor = clampScale(startDist > 16 / Math.max(0.1, view.zoom) ? currDist / startDist : 1 + (dx - dy) / 180);
      const sxAxis =
        !shiftHeld && Math.abs(drag.startWorld.x - pivot.x) > 18 / Math.max(0.1, view.zoom)
          ? clampScale(Math.abs(world.x - pivot.x) / Math.abs(drag.startWorld.x - pivot.x))
          : uniformFactor;
      const syAxis =
        !shiftHeld && Math.abs(drag.startWorld.y - pivot.y) > 18 / Math.max(0.1, view.zoom)
          ? clampScale(Math.abs(world.y - pivot.y) / Math.abs(drag.startWorld.y - pivot.y))
          : uniformFactor;
      const factorX = shiftHeld ? uniformFactor : sxAxis;
      const factorY = shiftHeld ? uniformFactor : syAxis;

      const scalePath = (pd: PathData, sx: number, sy: number): PathData => ({
        ...pd,
        points: pd.points.map((p) => ({
          ...p,
          x: p.x * sx,
          y: p.y * sy,
          inHandle: p.inHandle ? { dx: p.inHandle.dx * sx, dy: p.inHandle.dy * sy } : undefined,
          outHandle: p.outHandle ? { dx: p.outHandle.dx * sx, dy: p.outHandle.dy * sy } : undefined,
        })),
      });
      const scaleRecursive = (draft: VectorDocument, id: string, isRoot: boolean) => {
        const orig = drag.origObjects[id];
        const obj = draft.objects[id];
        if (!orig || !obj || obj.locked) return;
        const nextW = Math.max(8, Math.round(orig.width * factorX));
        const nextH = Math.max(8, Math.round(orig.height * factorY));
        if (isRoot) {
          const pOff = getParentWorldOffset(orig);
          const origCx = pOff.x + orig.x + orig.width / 2;
          const origCy = pOff.y + orig.y + orig.height / 2;
          const nextCx = pivot.x + (origCx - pivot.x) * factorX;
          const nextCy = pivot.y + (origCy - pivot.y) * factorY;
          obj.x = Math.round(nextCx - nextW / 2 - pOff.x);
          obj.y = Math.round(nextCy - nextH / 2 - pOff.y);
        } else {
          obj.x = Math.round(orig.x * factorX);
          obj.y = Math.round(orig.y * factorY);
        }
        obj.width = nextW;
        obj.height = nextH;
        const sx = nextW / Math.max(1, orig.width);
        const sy = nextH / Math.max(1, orig.height);
        if (obj.type === 'text' && orig.fontSize && orig.textBoxMode !== 'area') {
          obj.fontSize = Math.max(8, Math.round(orig.fontSize * ((sx + sy) / 2)));
        }
        if (orig.pathData) {
          obj.pathData = scalePath(orig.pathData, sx, sy);
        }
        if (orig.compoundPaths?.length) {
          obj.compoundPaths = orig.compoundPaths.map((cp) => scalePath(cp, sx, sy));
        }
        if (obj.type === 'group' && obj.childrenIds) {
          obj.childrenIds.forEach((cid) => scaleRecursive(draft, cid, false));
        }
      };

      if (drag.tool === 'rotate') {
        const rBox = drag.rotatingBox ?? {
          x: pivot.x - 40,
          y: pivot.y - 40,
          width: 80,
          height: 80,
        };
        const currAngle =
          Math.hypot(world.x - pivot.x, world.y - pivot.y) > 8 && drag.startAngle !== undefined
            ? (Math.atan2(world.y - pivot.y, world.x - pivot.x) * 180) / Math.PI
            : (drag.startAngle ?? 0) + dx * 0.5;
        const baseStartAngle = drag.startAngle ?? 0;
        const primaryOrig = drag.origObjects[drag.rootIds[0]];
        const primaryOrigRot = primaryOrig?.rotation || 0;
        const rawRot = primaryOrigRot + (currAngle - baseStartAngle);
        const snapResult = computeRotationSmartSnap({
          rawRotation: rawRot,
          origRotation: primaryOrigRot,
          pivot,
          cursorWorld: world,
          rotatingBox: rBox,
          doc,
          activeArtboard,
          excludeIds: drag.rootIds,
          units: doc.units,
          shiftHeld,
          enableSmartSnap: view.showSmartGuides,
          polarEnabled: view.polarEnabled ?? true,
          polarPreset: view.polarPreset,
          scopeParentId: isolatedGroupId,
        });
        setRotationTelemetry({
          center: pivot,
          startHandleAngleDeg: baseStartAngle,
          currHandleAngleDeg: baseStartAngle + snapResult.deltaRotation,
          cursorWorld: world,
          snapResult,
        });
        onMutateSilent((draft) => {
          for (const rootId of drag.rootIds) {
            const orig = drag.origObjects[rootId];
            const obj = draft.objects[rootId];
            if (!orig || !obj || obj.locked) continue;
            const nextRot = (orig.rotation || 0) + snapResult.deltaRotation;
            obj.rotation = Math.abs(nextRot - Math.round(nextRot)) < 0.05 ? Math.round(nextRot) : Number(nextRot.toFixed(1));
          }
        });
        return;
      }

      onMutateSilent((draft) => {
        for (const rootId of drag.rootIds) {
          const orig = drag.origObjects[rootId];
          const obj = draft.objects[rootId];
          if (!orig || !obj || obj.locked) continue;
          if (drag.tool === 'scale') {
            scaleRecursive(draft, rootId, true);
          } else if (drag.tool === 'shear') {
            let dSkewX = dx * 0.25;
            let dSkewY = dy * 0.25;
            if (shiftHeld) {
              dSkewX = Math.round(dSkewX / 5) * 5;
              dSkewY = Math.round(dSkewY / 5) * 5;
            }
            obj.skewX = Math.max(-60, Math.min(60, Math.round((orig.skewX || 0) + dSkewX)));
            obj.skewY = Math.max(-60, Math.min(60, Math.round((orig.skewY || 0) + dSkewY)));
          }
        }
      });
      return;
    }

    if (drag.kind === 'shape-builder') {
      const hitReg = findShapeBuilderRegionAtPoint(drag.regions, world);
      const nextSelected =
        hitReg && !drag.selectedRegionIds.includes(hitReg.id)
          ? [...drag.selectedRegionIds, hitReg.id]
          : drag.selectedRegionIds;
      const last = drag.trail[drag.trail.length - 1];
      const nextTrail = !last || Math.hypot(world.x - last.x, world.y - last.y) >= 3 ? [...drag.trail, world] : drag.trail;
      if (nextSelected !== drag.selectedRegionIds || nextTrail !== drag.trail) {
        setDrag({ ...drag, selectedRegionIds: nextSelected, trail: nextTrail });
      }
      return;
    }

    if (drag.kind === 'erase') {
      if (drag.wholeObjectMode) {
        const hit = hitTestWorld(world);
        if (hit && !drag.erasedIds.includes(hit.id)) {
          const treeIds = collectSubtreeIds(hit, doc.objects);
          const removeSet = new Set(treeIds);
          const nextErased = [...drag.erasedIds, ...treeIds];
          onMutateSilent((draft) => {
            for (const id of removeSet) delete draft.objects[id];
            for (const o of Object.values(draft.objects)) {
              if (o.childrenIds) o.childrenIds = o.childrenIds.filter((cid) => !removeSet.has(cid));
            }
            for (const l of draft.layers) {
              l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
            }
          });
          setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
          setDrag({ ...drag, erasedIds: nextErased });
        }
      } else {
        const last = drag.points[drag.points.length - 1];
        if (!last || Math.hypot(world.x - last.x, world.y - last.y) >= Math.max(2, 3 / view.zoom)) {
          setDrag({ ...drag, points: [...drag.points, world] });
        }
      }
      return;
    }

    if (drag.kind === 'corner-radius') {
      const dx = world.x - drag.anchorWorld.x;
      const dy = world.y - drag.anchorWorld.y;
      const proj = dx * drag.bisector.x + dy * drag.bisector.y;
      const clampedR = Math.max(0, Math.min(drag.maxRadius, Number(proj.toFixed(1))));
      const preview = applyCornerRadiusToPath(drag.basePath, drag.pointIndices, clampedR);
      setDrag({ ...drag, radius: clampedR, previewPath: preview });
      return;
    }

    if (drag.kind === 'anchor-smooth') {
      const dx = world.x - drag.anchorWorld.x;
      const dy = world.y - drag.anchorWorld.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 3 / view.zoom || drag.hasDragged) {
        const symmetric = !altHeld;
        const preview = applyCustomHandleToAnchor(drag.basePath, drag.pointIndex, dx, dy, symmetric);
        setDrag({
          ...drag,
          outDx: dx,
          outDy: dy,
          hasDragged: true,
          previewPath: preview,
        });
      }
      return;
    }

    if (drag.kind === 'measure') {
      const res = snapWorldPoint(world, drag.startWorld, shiftHeld);
      setActiveSnap(res.candidate);
      setActivePolarRay(res.polarRay);
      setSnapRefLines(res.referenceLines);
      setDrag({ ...drag, currWorld: res.point });
      return;
    }

    if (drag.kind === 'dimension') {
      const res = snapWorldPoint(world, drag.startWorld, shiftHeld);
      setActiveSnap(res.candidate);
      setActivePolarRay(res.polarRay);
      setSnapRefLines(res.referenceLines);
      setDrag({ ...drag, currWorld: res.point });
      return;
    }

    if (drag.kind === 'scrub-zoom') {
      const dx = e.clientX - drag.startClientX;
      if (Math.abs(dx) > 4 || drag.hasDragged) {
        const factor = Math.pow(1.008, dx);
        const nextZoom = Math.max(0.01, Math.min(64, Number((drag.origZoom * factor).toFixed(3))));
        setView((v) => ({ ...v, zoom: nextZoom }));
        if (!drag.hasDragged) setDrag({ ...drag, hasDragged: true });
      }
      return;
    }

    if (drag.kind === 'rotate-view') {
      const dx = e.clientX - drag.startClientX;
      const nextAngle = snapRotateViewAngle(drag.origAngle + dx * 0.45, shiftHeld);
      setView((v) => ({ ...v, viewRotation: nextAngle }));
      setDrag({ ...drag, currAngle: nextAngle });
      return;
    }

    if (drag.kind === 'print-tiling') {
      const nx = Math.round(drag.origOrigin.x + (world.x - drag.startWorld.x));
      const ny = Math.round(drag.origOrigin.y + (world.y - drag.startWorld.y));
      setView((v) => ({ ...v, showPrintTiling: true, printTileOrigin: { x: nx, y: ny } }));
      return;
    }

    if (drag.kind === 'slice-move') {
      const dx = Math.round(world.x - drag.startWorld.x);
      const dy = Math.round(world.y - drag.startWorld.y);
      onMutateSilent((draft) => {
        const target = (draft.slices ?? []).find((s) => s.id === drag.sliceId);
        if (target) {
          target.x = drag.origX + dx;
          target.y = drag.origY + dy;
        }
      });
      return;
    }

    if (drag.kind === 'path-eraser' || drag.kind === 'join-stroke') {
      const last = drag.points[drag.points.length - 1];
      if (!last || Math.hypot(world.x - last.x, world.y - last.y) > 4 / Math.max(0.1, view.zoom)) {
        setDrag({ ...drag, points: [...drag.points, world] });
      }
      return;
    }

    if (drag.kind === 'reshape') {
      const dx = world.x - drag.startWorld.x;
      const dy = world.y - drag.startWorld.y;
      if (Math.hypot(dx, dy) > 1) {
        onMutateSilent((draft) => {
          const obj = draft.objects[drag.objId];
          if (!obj || obj.locked) return;
          const reshaped = reshapePathWithDrag(drag.basePath, drag.anchorLocal, dx, dy, Math.max(48, toolOptions.liquifyRadius));
          obj.type = 'path';
          obj.pathData = reshaped;
        });
        if (!drag.hasDragged) setDrag({ ...drag, hasDragged: true });
      }
      return;
    }

    if (drag.kind === 'symbolism') {
      if (Math.hypot(world.x - drag.lastWorld.x, world.y - drag.lastWorld.y) >= 3 / Math.max(0.1, view.zoom)) {
        let count = 0;
        onMutateSilent((draft) => {
          count = applySymbolismBrushToDoc(
            draft,
            drag.tool,
            world,
            drag.lastWorld,
            Math.max(36, toolOptions.liquifyRadius),
            {
              altKey: altHeld,
              activeFill: toolOptions.defaultFill,
              activeStroke: toolOptions.defaultStroke,
              strokeWidth: toolOptions.strokeWidth,
            }
          );
        });
        setDrag({ ...drag, lastWorld: world, affectedCount: Math.max(drag.affectedCount, count) });
      }
      return;
    }

    if (drag.kind === 'liquify') {
      if (Math.hypot(world.x - drag.lastWorld.x, world.y - drag.lastWorld.y) >= 3 / Math.max(0.1, view.zoom)) {
        const mode = drag.mode ?? toolOptions.liquifyMode;
        const prevWorld = drag.lastWorld;
        onMutateSilent((draft) => {
          for (const tid of drag.targetIds) {
            const obj = draft.objects[tid];
            if (!obj || obj.locked) continue;
            const localCenter = worldToObjectLocal(obj, world);
            const localPrev = worldToObjectLocal(obj, prevWorld);
            const dragDelta = { x: localCenter.x - localPrev.x, y: localCenter.y - localPrev.y };
            const pd = obj.pathData ?? shapeToPathData(obj);
            const nextPd = applyLiquifyBrushToPath(
              pd,
              localCenter,
              toolOptions.liquifyRadius,
              mode,
              toolOptions.liquifyStrength,
              dragDelta
            );
            const norm = normalizePathToOrigin(nextPd);
            obj.type = 'path';
            obj.x += norm.offsetX;
            obj.y += norm.offsetY;
            obj.width = Math.max(2, norm.width);
            obj.height = Math.max(2, norm.height);
            obj.pathData = norm.normalized;
          }
        });
        setDrag({ ...drag, lastWorld: world, changed: true });
      }
      return;
    }

    if (drag.kind === 'free-distort') {
      const fdPt = snapWorldPoint(world, null, shiftHeld).point;
      const nextQuad: FreeDistortQuad = {
        ...drag.currQuad,
        [drag.corner]: { x: fdPt.x, y: fdPt.y },
      };
      onMutateSilent((draft) => {
        for (const tid of Object.keys(drag.origWorldPaths)) {
          const obj = draft.objects[tid];
          if (!obj || obj.locked) continue;
          applyNonDestructiveFreeDistort(obj, drag.origBounds, nextQuad);
        }
      });
      setDrag({ ...drag, currQuad: nextQuad, changed: true });
      return;
    }

    if (drag.kind === 'live-widget') {
      const target = doc.objects[drag.objId];
      if (!target) return;
      let nextVal = drag.currVal;
      if (drag.widget === 'corner' && drag.corner) {
        nextVal = computeLiveCornerRadiusFromDrag(target, drag.corner, world);
        const cornerKey = drag.corner;
        onMutateSilent((draft) => {
          const o = draft.objects[drag.objId];
          if (!o) return;
          if (altHeld) {
            o.cornerRadii = setSingleCornerRadius(o, cornerKey, nextVal);
          } else {
            o.rx = nextVal;
            o.ry = nextVal;
            delete o.cornerRadii;
          }
        });
      } else if (drag.widget === 'poly-sides') {
        nextVal = computePolygonSidesFromDrag(drag.startVal, world.x - drag.startWorld.x, view.zoom);
        onMutateSilent((draft) => {
          const o = draft.objects[drag.objId];
          if (o) o.sides = nextVal;
        });
      } else if (drag.widget === 'star-inner') {
        nextVal = computeStarInnerRatioFromDrag(target, world);
        onMutateSilent((draft) => {
          const o = draft.objects[drag.objId];
          if (o) o.innerRadiusRatio = nextVal;
        });
      } else if (drag.widget === 'star-spikes') {
        nextVal = computeStarSpikesFromDrag(drag.startVal, world.x - drag.startWorld.x, view.zoom);
        onMutateSilent((draft) => {
          const o = draft.objects[drag.objId];
          if (o) o.spikes = nextVal;
        });
      } else if (drag.widget === 'repeat-radius') {
        nextVal = computeRepeatRadiusFromDrag(target, world);
        onMutateSilent((draft) => {
          const o = draft.objects[drag.objId];
          if (o) o.repeatRadius = nextVal;
        });
      }
      setDrag({ ...drag, currVal: nextVal, hudPos: world, changed: nextVal !== drag.startVal || drag.changed });
      return;
    }

    if (drag.kind === 'perspective-handle') {
      const rx = (world.x - activeArtboard.x) / Math.max(1, activeArtboard.width);
      const ry = (world.y - activeArtboard.y) / Math.max(1, activeArtboard.height);
      setView((v) => {
        const prev = v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS;
        const next = { ...prev };
        if (drag.target === 'horizon') {
          next.horizonRatio = Number(Math.max(-0.5, Math.min(1.5, ry)).toFixed(3));
        } else if (drag.target === 'vp1') {
          next.vp1XRatio = Number(Math.max(-1.5, Math.min(2.5, rx)).toFixed(3));
          next.horizonRatio = Number(Math.max(-0.5, Math.min(1.5, ry)).toFixed(3));
        } else if (drag.target === 'vpLeft') {
          next.vpLeftXRatio = Number(Math.max(-2.5, Math.min(0.45, rx)).toFixed(3));
          next.horizonRatio = Number(Math.max(-0.5, Math.min(1.5, ry)).toFixed(3));
        } else if (drag.target === 'vpRight') {
          next.vpRightXRatio = Number(Math.max(0.55, Math.min(3.5, rx)).toFixed(3));
          next.horizonRatio = Number(Math.max(-0.5, Math.min(1.5, ry)).toFixed(3));
        } else if (drag.target === 'vpVertical') {
          next.vpVerticalXRatio = Number(Math.max(-1.5, Math.min(2.5, rx)).toFixed(3));
          next.vpVerticalYRatio = Number(Math.max(-2.5, Math.min(3.5, ry)).toFixed(3));
        }
        return { ...v, perspective: next };
      });
      return;
    }

    if (drag.kind === 'draw-shape' || drag.kind === 'knife') {
      const res = snapWorldPoint(world, drag.startWorld, shiftHeld);
      let nextCurr = res.point;
      if (
        drag.kind === 'draw-shape' &&
        view.showSmartGuides &&
        drag.tool !== 'line' &&
        drag.tool !== 'callout'
      ) {
        const boxX = Math.min(drag.startWorld.x, res.point.x);
        const boxY = Math.min(drag.startWorld.y, res.point.y);
        const boxW = Math.max(4, Math.abs(res.point.x - drag.startWorld.x));
        const boxH = Math.max(4, Math.abs(res.point.y - drag.startWorld.y));
        const draggingRight = res.point.x >= drag.startWorld.x;
        const draggingBottom = res.point.y >= drag.startWorld.y;
        const sgDraw = computeResizeSmartGuides(
          { x: boxX, y: boxY, width: boxW, height: boxH },
          {
            left: !draggingRight,
            right: draggingRight,
            top: !draggingBottom,
            bottom: draggingBottom,
          },
          doc,
          activeArtboard,
          [],
          (shiftHeld ? 2.5 : 7) / Math.max(0.1, view.zoom),
          isolatedGroup?.id ?? null,
          view.showGuides && (view.snapToGuides ?? true)
        );
        if (!shiftHeld && sgDraw.snapped) {
          nextCurr = {
            x: draggingRight ? sgDraw.snappedBox.x + sgDraw.snappedBox.width : sgDraw.snappedBox.x,
            y: draggingBottom ? sgDraw.snappedBox.y + sgDraw.snappedBox.height : sgDraw.snappedBox.y,
          };
        }
        setSmartGuides({
          lines: sgDraw.guides,
          spacing: sgDraw.spacing,
          matchedObjectIds: sgDraw.matchedObjectIds ?? [],
        });
      } else {
        setSmartGuides({ lines: [], spacing: [], matchedObjectIds: [] });
      }
      setActiveSnap(res.candidate);
      setActivePolarRay(res.polarRay);
      setSnapRefLines(res.referenceLines);
      setDrag({ ...drag, currWorld: nextCurr });
      return;
    }

    if (drag.kind === 'marquee' || drag.kind === 'anchor-marquee') {
      setDrag({ ...drag, currWorld: world });
      return;
    }

    if (drag.kind === 'lasso' || drag.kind === 'freehand') {
      if (drag.kind === 'freehand') {
        const freeOrigin = drag.points[0] ?? null;
        const freeSnap = snapWorldPoint(world, freeOrigin, shiftHeld);
        setActiveSnap(freeSnap.candidate);
        setActivePolarRay(freeSnap.polarRay);
        setSnapRefLines(freeSnap.referenceLines);
        const isHardPointSnap =
          freeSnap.snapped &&
          freeSnap.candidate &&
          (freeSnap.candidate.kind === 'endpoint' ||
            freeSnap.candidate.kind === 'vertex' ||
            freeSnap.candidate.kind === 'midpoint' ||
            freeSnap.candidate.kind === 'center' ||
            freeSnap.candidate.kind === 'intersection' ||
            freeSnap.candidate.kind === 'perpendicular' ||
            freeSnap.candidate.kind === 'guide' ||
            freeSnap.candidate.kind === 'nearest' ||
            (view.snapToGrid && freeSnap.candidate.kind === 'grid' && Math.hypot(freeSnap.point.x - world.x, freeSnap.point.y - world.y) <= 9 / Math.max(0.1, view.zoom)));
        const nextPt = shiftHeld || isHardPointSnap ? freeSnap.point : world;
        if (freeSnap.snapped) setCursorWorld(nextPt);
        const last = drag.points[drag.points.length - 1];
        if (!last || Math.hypot(nextPt.x - last.x, nextPt.y - last.y) > 4 / view.zoom) {
          if (e.pressure > 0) strokePressuresRef.current.push(e.pressure);
          setDrag({ ...drag, points: [...drag.points, nextPt] });
        }
        return;
      }
      const last = drag.points[drag.points.length - 1];
      if (!last || Math.hypot(world.x - last.x, world.y - last.y) > 4 / view.zoom) {
        setDrag({ ...drag, points: [...drag.points, world] });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId === activePenPointerIdRef.current) {
      activePenPointerIdRef.current = null;
    }
    const shiftHeld = e.shiftKey || virtualShift;
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    activeTouchesRef.current.delete(e.pointerId);
    if (activeTouchesRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    setSmartGuides({ lines: [], spacing: [], matchedObjectIds: [] });
    setRotationTelemetry(null);
    setActiveSnap(null);
    setActivePolarRay(null);
    setSnapRefLines([]);

    if (drag.kind === 'guide-drag') {
      const origin = drag.orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x;
      const formattedVal = `${pxToUnit(drag.position - origin, doc.units)} ${doc.units}`;
      if (!drag.overRuler) {
        if (drag.isNew) {
          onCommitDoc((draft) => {
            draft.guides.push({
              id: nextId('gd'),
              orientation: drag.orientation,
              position: drag.position,
            });
          }, `Create ${drag.orientation} guide`);
          onSetStatus(`Added ${drag.orientation} guide at ${formattedVal}`);
        } else if (drag.guideId) {
          onCommitDoc((draft) => {
            const g = draft.guides.find((item) => item.id === drag.guideId);
            if (g) g.position = drag.position;
          }, 'Reposition Guide');
          onSetStatus(`Moved guide to ${formattedVal}`);
        }
      } else if (!drag.isNew && drag.guideId) {
        onCommitDoc((draft) => {
          draft.guides = draft.guides.filter((item) => item.id !== drag.guideId);
        }, 'Remove Guide');
        onSetStatus('Guide removed');
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'corner-radius') {
      if (drag.radius > 0.4) {
        if (onRoundAnchorCorners) {
          onRoundAnchorCorners(drag.objId, drag.pointIndices, drag.radius);
        } else {
          onCommitDoc((draft) => {
            const obj = draft.objects[drag.objId];
            if (!obj) return;
            const norm = normalizePathToOrigin(drag.previewPath);
            obj.type = 'path';
            obj.x += norm.offsetX;
            obj.y += norm.offsetY;
            obj.width = norm.width;
            obj.height = norm.height;
            obj.pathData = norm.normalized;
          }, `Corner Radius (${Math.round(drag.radius)}px)`);
        }
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'symbol-spray') {
      onSetStatus(`Stamped ${drag.stampedCount} symbol(s)`);
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'reflect-axis') {
      const altHeld = e.altKey || virtualAlt;
      if (!drag.hasDragged) {
        onCommitDoc((draft) => {
          for (const tid of drag.rootIds) {
            const obj = draft.objects[tid];
            if (obj && !obj.locked) {
              if (altHeld) obj.scaleY = (obj.scaleY || 1) * -1;
              else obj.scaleX = (obj.scaleX || 1) * -1;
            }
          }
        }, altHeld ? 'Reflect Vertical' : 'Reflect Horizontal');
        onSetStatus(altHeld ? 'Reflected vertically' : 'Reflected horizontally');
      } else if (drag.duplicate) {
        onCommitDoc((draft) => {
          const newIds: string[] = [];
          for (const rootId of drag.rootIds) {
            const orig = drag.origObjects[rootId];
            const current = draft.objects[rootId];
            if (!orig || !current) continue;
            const copy = structuredClone(current);
            copy.id = nextId('obj');
            copy.name = `${orig.name} Mirror`;
            draft.objects[copy.id] = copy;
            const layer = draft.layers.find((l) => l.id === copy.layerId) ?? draft.layers[0];
            layer.objectIds.push(copy.id);
            if (copy.parentId && draft.objects[copy.parentId]?.childrenIds) {
              draft.objects[copy.parentId].childrenIds!.push(copy.id);
            }
            newIds.push(copy.id);
            // Restore original object back to pre-drag transform
            draft.objects[rootId] = structuredClone(orig);
          }
          setSelectedIds(newIds);
        }, 'Reflect & Duplicate');
        onSetStatus('Created mirrored duplicate');
      } else {
        onPushSnapshot('Reflect Across Axis');
        onSetStatus('Reflected selection across custom axis');
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'anchor-smooth') {
      if (drag.hasDragged) {
        onCommitDoc((draft) => {
          const obj = draft.objects[drag.objId];
          if (!obj) return;
          const norm = normalizePathToOrigin(drag.previewPath);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = norm.width;
          obj.height = norm.height;
          obj.pathData = norm.normalized;
        }, 'Smooth Anchor Handles');
        onSetStatus('Updated smooth Bezier handle');
      } else if (activeTool === 'convert-anchor') {
        onModifyAnchor('convert', drag.objId, drag.pointIndex);
        onSetStatus('Toggled anchor corner / smooth type');
      } else if (onSmoothAnchorPoint) {
        onSmoothAnchorPoint(drag.objId, [drag.pointIndex], toolOptions.smoothTension);
      } else {
        onCommitDoc((draft) => {
          const obj = draft.objects[drag.objId];
          if (!obj) return;
          const smoothed = applySmoothToAnchor(drag.basePath, drag.pointIndex, toolOptions.smoothTension);
          const norm = normalizePathToOrigin(smoothed);
          obj.type = 'path';
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = norm.width;
          obj.height = norm.height;
          obj.pathData = norm.normalized;
        }, 'Smooth Anchor Point');
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'measure') {
      const dist = Math.hypot(drag.currWorld.x - drag.startWorld.x, drag.currWorld.y - drag.startWorld.y);
      if (dist > 2) {
        setLastMeasure({ start: drag.startWorld, end: drag.currWorld });
        const dx = drag.currWorld.x - drag.startWorld.x;
        const dy = drag.currWorld.y - drag.startWorld.y;
        const ang = ((-Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
        onSetStatus(`Measure: ${Math.round(dist)} px (ΔX: ${Math.round(dx)}, ΔY: ${Math.round(dy)}, ${ang.toFixed(1)}°)`);
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'dimension') {
      const dist = Math.hypot(drag.currWorld.x - drag.startWorld.x, drag.currWorld.y - drag.startWorld.y);
      if (dist >= 4) {
        const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
        const dimObj = createLiveDimensionObject(
          layer.id,
          drag.startWorld.x,
          drag.startWorld.y,
          drag.currWorld.x,
          drag.currWorld.y,
          doc.units
        );
        onAddObjects([dimObj], true, `Add ${dimObj.name}`);
        onSetStatus(`Placed live ${dimObj.name}`);
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'scrub-zoom') {
      if (!drag.hasDragged) {
        const factor = drag.altHeld ? 0.72 : 1.38;
        setView((v) => ({
          ...v,
          zoom: Math.max(0.01, Math.min(64, Number((v.zoom * factor).toFixed(3)))),
        }));
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'rotate-view') {
      onSetStatus(`Canvas view rotated to ${drag.currAngle}° (Shift snaps 15°)`);
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'print-tiling') {
      onSetStatus('Updated printable page tiling origin');
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'slice-move') {
      onPushSnapshot('Move Slice');
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'path-eraser') {
      let erasedPaths = 0;
      onCommitDoc((draft) => {
        for (const tid of drag.targetIds) {
          const obj = draft.objects[tid];
          if (!obj || obj.locked) continue;
          const pd = obj.pathData ?? shapeToPathData(obj);
          const nextPd = applyPathEraserToPathData(pd, { x: obj.x, y: obj.y }, drag.points, drag.radius);
          if (nextPd && nextPd !== pd) {
            const norm = normalizePathToOrigin(nextPd);
            obj.type = 'path';
            obj.x += norm.offsetX;
            obj.y += norm.offsetY;
            obj.width = Math.max(2, norm.width);
            obj.height = Math.max(2, norm.height);
            obj.pathData = norm.normalized;
            erasedPaths++;
          }
        }
      }, 'Path Eraser');
      if (erasedPaths > 0) onSetStatus(`Erased path vertices across ${erasedPaths} path(s)`);
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'join-stroke') {
      const hitIds = new Set<string>();
      for (const pt of drag.points) {
        const hit = hitTestWorld(pt);
        if (hit && hit.type !== 'group' && hit.type !== 'image' && hit.type !== 'text' && !hit.locked) {
          hitIds.add(hit.id);
        }
      }
      const candidates = Array.from(hitIds).map((id) => doc.objects[id]).filter(Boolean);
      if (candidates.length >= 2) {
        const [a, b] = candidates;
        const joined = joinTwoOpenPaths(a, b);
        if (joined) {
          onCommitDoc((draft) => {
            const target = draft.objects[a.id];
            if (!target) return;
            target.type = 'path';
            target.x = joined.x;
            target.y = joined.y;
            target.width = joined.width;
            target.height = joined.height;
            target.pathData = joined.pathData;
            target.name = `Joined Path`;
            delete draft.objects[b.id];
            for (const l of draft.layers) {
              l.objectIds = l.objectIds.filter((id) => id !== b.id);
            }
          }, 'Join Paths');
          setSelectedIds([a.id]);
          onSetStatus('Joined 2 open paths at their closest endpoints');
        }
      } else {
        onSetStatus('Scrub across 2 open paths to join them together');
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'reshape') {
      if (drag.hasDragged) {
        onCommitDoc((draft) => {
          const obj = draft.objects[drag.objId];
          if (!obj || !obj.pathData) return;
          const norm = normalizePathToOrigin(obj.pathData);
          obj.x += norm.offsetX;
          obj.y += norm.offsetY;
          obj.width = Math.max(2, norm.width);
          obj.height = Math.max(2, norm.height);
          obj.pathData = norm.normalized;
        }, 'Reshape Path');
        onSetStatus('Reshaped vector path');
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'symbolism') {
      if (drag.affectedCount > 0) {
        const label = drag.tool.replace('symbol-', 'Symbol ');
        onPushSnapshot(label);
        onSetStatus(`Applied ${label} to ${drag.affectedCount} item(s)`);
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'liquify') {
      if (drag.changed) {
        const mode = drag.mode ?? toolOptions.liquifyMode;
        onPushSnapshot(`Liquify (${mode})`);
        onSetStatus(`Sculpted path with ${mode} brush`);
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'free-distort') {
      if (drag.changed) {
        onPushSnapshot('Free Distort');
        onSetStatus('Applied perspective Free Distort');
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'live-widget') {
      if (drag.changed) {
        const labels: Record<typeof drag.widget, string> = {
          corner: `Corner Radius (${drag.currVal}px)`,
          'poly-sides': `Polygon Sides (${drag.currVal})`,
          'star-inner': `Star Inner Ratio (${Math.round(drag.currVal * 100)}%)`,
          'star-spikes': `Star Points (${drag.currVal})`,
          'repeat-radius': `Repeat Radius (${drag.currVal}px)`,
        };
        onPushSnapshot(labels[drag.widget]);
        onSetStatus(`Updated ${labels[drag.widget]}`);
      }
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'perspective-handle') {
      onSetStatus('Updated perspective grid vanishing point');
      setDrag({ kind: 'none' });
      return;
    }

    if (drag.kind === 'move') {
      const movedIds = Object.keys(drag.origPositions);
      const actuallyMoved = movedIds.some((id) => {
        const orig = drag.origPositions[id];
        const curr = doc.objects[id];
        return curr && orig && (Math.abs(curr.x - orig.x) > 1 || Math.abs(curr.y - orig.y) > 1);
      });
      if ((altPressed || e.altKey) && actuallyMoved) {
        const newIds: string[] = [];
        onCommitDoc((draft) => {
          const cloneRecursive = (srcObj: VectorObject, parentId?: string | null): string => {
            const cid = nextId('obj');
            const copyObj: VectorObject = structuredClone(srcObj);
            copyObj.id = cid;
            copyObj.parentId = parentId;
            if (copyObj.type === 'group' && copyObj.childrenIds?.length) {
              const nextChildren: string[] = [];
              for (const oldChildId of copyObj.childrenIds) {
                const oldChild = draft.objects[oldChildId];
                if (oldChild) nextChildren.push(cloneRecursive(oldChild, cid));
              }
              copyObj.childrenIds = nextChildren;
            }
            draft.objects[cid] = copyObj;
            if (!parentId) {
              const layer = draft.layers.find((l) => l.id === copyObj.layerId) ?? draft.layers[0];
              layer.objectIds.push(cid);
            }
            return cid;
          };
          for (const id of movedIds) {
            const movedObj = draft.objects[id];
            const origPos = drag.origPositions[id];
            if (!movedObj || !origPos) continue;
            const cloneId = cloneRecursive(movedObj, movedObj.parentId);
            // Restore original object back to its starting coordinate
            movedObj.x = origPos.x;
            movedObj.y = origPos.y;
            newIds.push(cloneId);
          }
        }, 'Duplicate & Move (Alt+Drag)');
        if (newIds.length > 0) setSelectedIds(newIds);
        onSetStatus(`Duplicated ${newIds.length} object(s) (Alt+Drag)`);
      } else {
        onPushSnapshot('Move Objects');
      }
    } else if (drag.kind === 'resize') {
      onPushSnapshot('Resize Objects');
    } else if (drag.kind === 'shear') {
      onPushSnapshot('Shear Objects');
    } else if (drag.kind === 'rotate') {
      onPushSnapshot('Rotate Objects');
    } else if (drag.kind === 'transform-tool') {
      onPushSnapshot(`Transform (${drag.tool})`);
    } else if (drag.kind === 'gradient-draw') {
      onPushSnapshot('Apply / Edit Gradient');
      setDrag({ kind: 'none' });
      return;
    } else if (drag.kind === 'artboard-move') {
      onPushSnapshot('Move Artboard');
      setDrag({ kind: 'none' });
      return;
    } else if (drag.kind === 'artboard-resize') {
      onPushSnapshot('Resize Artboard');
      setDrag({ kind: 'none' });
      return;
    } else if (drag.kind === 'gradient-gizmo') {
      onPushSnapshot('Adjust Gradient Gizmo');
    } else if (drag.kind === 'mesh-node') {
      onPushSnapshot('Adjust Mesh Gradient');
    } else if (drag.kind === 'mesh-tangent') {
      onPushSnapshot('Curve Mesh Tangent');
    } else if (drag.kind === 'freeform-point') {
      onPushSnapshot('Move Freeform Gradient Point');
    } else if (drag.kind === 'puppet-pin') {
      onPushSnapshot('Puppet Warp Deform');
    } else if (drag.kind === 'touch-type-drag') {
      onPushSnapshot('Touch Type Letter');
    } else if (drag.kind === 'width-profile') {
      onPushSnapshot('Adjust Variable Stroke Width');
    } else if (drag.kind === 'live-rect-corner') {
      onPushSnapshot(`Round Corners (${drag.radius}px)`);
    } else if (drag.kind === 'text-path-offset') {
      onPushSnapshot(`Text Path Offset (${drag.offsetPct}%)`);
    } else if (drag.kind === 'pen-handle') {
      setDrag({ kind: 'none' });
      return;
    } else if (drag.kind === 'anchor-drag') {
      onCommitDoc((draft) => {
        for (const oid of Object.keys(drag.origObjects)) {
          const obj = draft.objects[oid];
          if (obj && obj.pathData) {
            const norm = normalizePathToOrigin(obj.pathData);
            obj.x += norm.offsetX;
            obj.y += norm.offsetY;
            obj.width = norm.width;
            obj.height = norm.height;
            obj.pathData = norm.normalized;
          }
        }
      }, 'Edit Anchor Point(s)');
    } else if (drag.kind === 'anchor-marquee') {
      const minX = Math.min(drag.startWorld.x, drag.currWorld.x);
      const minY = Math.min(drag.startWorld.y, drag.currWorld.y);
      const maxX = Math.max(drag.startWorld.x, drag.currWorld.x);
      const maxY = Math.max(drag.startWorld.y, drag.currWorld.y);
      if (maxX - minX > 4 || maxY - minY > 4) {
        const picked: Array<{ objId: string; pointIndex: number }> = [];
        for (const obj of selectedObjects) {
          const pd = obj.pathData ?? shapeToPathData(obj);
          pd.points.forEach((pt, idx) => {
            const wPt = objectLocalToWorld(obj, pt);
            if (wPt.x >= minX && wPt.x <= maxX && wPt.y >= minY && wPt.y <= maxY) {
              picked.push({ objId: obj.id, pointIndex: idx });
            }
          });
        }
        setSelectedAnchors(picked);
        setSelectedAnchor(picked[0] ?? null);
        onSetStatus(`Selected ${picked.length} anchor point(s)`);
      } else if (!shiftHeld) {
        setSelectedIds([]);
      }
    } else if (drag.kind === 'marquee') {
      const minX = Math.min(drag.startWorld.x, drag.currWorld.x);
      const minY = Math.min(drag.startWorld.y, drag.currWorld.y);
      const maxX = Math.max(drag.startWorld.x, drag.currWorld.x);
      const maxY = Math.max(drag.startWorld.y, drag.currWorld.y);
      if (maxX - minX > 4 || maxY - minY > 4) {
        const dragRightToLeft = drag.currWorld.x < drag.startWorld.x;
        const marqueeRect = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
        const hits = spatialIndex
          .queryRect(marqueeRect)
          .map((entry) => doc.objects[entry.id])
          .filter((o): o is VectorObject => {
            if (!o || !o.visible || o.locked) return false;
            const pOff = getParentWorldOffset(o);
            const objRect = { x: pOff.x + o.x, y: pOff.y + o.y, width: o.width, height: o.height };
            return doesObjectMatchMarquee(objRect, marqueeRect, 'smart-direction', dragRightToLeft);
          })
          .map((o) => o.id);
        if (e.shiftKey) {
          const merged = new Set([...selectedIds, ...hits]);
          setSelectedIds(Array.from(merged));
        } else {
          setSelectedIds(hits);
        }
      }
    } else if (drag.kind === 'lasso' && drag.points.length >= 3) {
      const hits = findObjectsInsideLasso(doc, drag.points, isolatedGroup);
      setSelectedIds(hits);
      onSetStatus(`Lasso selected ${hits.length} object(s)`);
    } else if (drag.kind === 'draw-shape') {
      let x = Math.min(drag.startWorld.x, drag.currWorld.x);
      let y = Math.min(drag.startWorld.y, drag.currWorld.y);
      let w = Math.abs(drag.currWorld.x - drag.startWorld.x);
      let h = Math.abs(drag.currWorld.y - drag.startWorld.y);

      if (drag.tool === 'qr-code' && w < 18 && h < 18) {
        onRequestOpenQrModal?.(Math.round(drag.startWorld.x), Math.round(drag.startWorld.y));
        setDrag({ kind: 'none' });
        return;
      }

      if ((altPressed || e.altKey) && drag.tool !== 'line' && drag.tool !== 'callout' && drag.tool !== 'arc') {
        const hw = Math.abs(drag.currWorld.x - drag.startWorld.x);
        const hh = Math.abs(drag.currWorld.y - drag.startWorld.y);
        w = hw * 2;
        h = hh * 2;
        x = drag.startWorld.x - hw;
        y = drag.startWorld.y - hh;
      }
      if (w < 6 && h < 6) {
        w = drag.tool === 'artboard' ? 1080 : drag.tool === 'area-type' ? 280 : drag.tool === 'vector-grid' ? 320 : 140;
        h = drag.tool === 'line' ? 2 : drag.tool === 'artboard' ? 1080 : drag.tool === 'area-type' ? 140 : drag.tool === 'vector-grid' ? 320 : 140;
      }
      if (shiftHeld && drag.tool !== 'line') {
        const side = Math.max(w, h);
        if (altPressed || e.altKey) {
          x = drag.startWorld.x - side / 2;
          y = drag.startWorld.y - side / 2;
        }
        w = side;
        h = side;
      }

      if (drag.tool === 'artboard') {
        const abId = nextId('ab');
        onCommitDoc((draft) => {
          draft.artboards.push({
            id: abId,
            name: `Artboard ${draft.artboards.length + 1}`,
            x: Math.round(x),
            y: Math.round(y),
            width: Math.max(100, Math.round(w)),
            height: Math.max(100, Math.round(h)),
            background: 'white',
          });
          draft.activeArtboardId = abId;
        }, 'Create Artboard');
        setDrag({ kind: 'none' });
        return;
      }

      if (drag.tool === 'area-type' || drag.tool === 'vertical-area-type' || drag.tool === 'text') {
        const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
        const draggedBox =
          Math.abs(drag.currWorld.x - drag.startWorld.x) >= 20 ||
          Math.abs(drag.currWorld.y - drag.startWorld.y) >= 16;
        const isVerticalArea = drag.tool === 'vertical-area-type';
        const isAreaBox = drag.tool === 'area-type' || isVerticalArea || draggedBox;
        const sticky = getStickyTypeStyle();
        const preferredTextColor =
          !toolOptions.defaultFillNone && toolOptions.defaultFill && toolOptions.defaultFill.toLowerCase() !== '#ffffff'
            ? toolOptions.defaultFill
            : sticky.color || '#0F172A';
        const textObj = createVectorObject('text', layer.id, {
          name: isVerticalArea ? 'Vertical Area Text' : isAreaBox ? 'Area Text Frame' : 'Text Layer',
          x: Math.round(isAreaBox ? x : drag.startWorld.x),
          y: Math.round(isAreaBox ? y : drag.startWorld.y),
          width: isAreaBox ? Math.max(120, Math.round(w)) : 220,
          height: isAreaBox ? Math.max(54, Math.round(h)) : 48,
          text: isAreaBox ? 'Type inside this box to wrap text automatically.' : 'Your text here',
          fontFamily: sticky.fontFamily,
          fontSize: isAreaBox ? Math.min(28, sticky.fontSize) : sticky.fontSize,
          fontWeight: isAreaBox ? Math.min(500, sticky.fontWeight) : sticky.fontWeight,
          fontStyle: sticky.fontStyle,
          textAlign: sticky.textAlign,
          lineHeight: sticky.lineHeight,
          letterSpacing: sticky.letterSpacing,
          verticalText: isVerticalArea,
          textBoxMode: isAreaBox ? 'area' : 'point',
          fill: createDefaultFill({ color: preferredTextColor }),
        });
        onAddObjects([textObj], true, isVerticalArea ? 'Create Vertical Area Text' : isAreaBox ? 'Create Area Text' : 'Create Text');
        openTextForEditing(textObj.id, true);
        setActiveTool('select');
        setDrag({ kind: 'none' });
        return;
      }

      if (drag.tool === 'slice') {
        const nextSlice = normalizeSliceRect(drag.startWorld, drag.currWorld, (doc.slices?.length ?? 0) + 1);
        onCommitDoc((draft) => {
          draft.slices = [...(draft.slices ?? []), nextSlice];
        }, 'Create Export Slice');
        setView((v) => ({ ...v, showSlices: true }));
        setSelectedSliceId(nextSlice.id);
        onSetStatus(`Created ${nextSlice.name} (${nextSlice.width}×${nextSlice.height}px)`);
        setDrag({ kind: 'none' });
        return;
      }

      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      const defaultOpacity = toolOptions.defaultOpacity ?? 1;
      const defaultDashArray = toolOptions.defaultDashArray ?? [];
      const defaultLineCap = toolOptions.defaultLineCap ?? 'round';

      if (drag.tool === 'qr-code') {
        try {
          const qrSide = Math.max(80, Math.round(Math.max(w, h)));
          const res = generateVectorQrObjects({
            text: toolOptions.qrText,
            errorCorrectionLevel: toolOptions.qrEcc,
            moduleStyle: toolOptions.qrStyle,
            marginModules: toolOptions.qrMargin,
            fgColor: toolOptions.qrFgColor,
            bgColor: toolOptions.qrBgColor,
            transparentBg: toolOptions.qrTransparentBg,
            x: Math.round(x),
            y: Math.round(y),
            size: qrSide,
            layerId: layer.id,
          });
          onAddObjects(res.objects, true, `Insert Vector QR (${res.moduleCount}×${res.moduleCount})`);
          onSetStatus(`Placed ${res.moduleCount}×${res.moduleCount} vector QR code (${qrSide}×${qrSide}px)`);
        } catch (err) {
          onSetStatus(err instanceof Error ? err.message : 'Unable to generate QR code');
        }
      } else if (drag.tool === 'vector-grid') {
        const gridRes = generateVectorGridObjects({
          x: Math.round(x),
          y: Math.round(y),
          width: Math.max(32, Math.round(w)),
          height: Math.max(32, Math.round(h)),
          pattern: toolOptions.vectorGridPattern,
          cols: toolOptions.vectorGridCols,
          rows: toolOptions.vectorGridRows,
          strokeColor: toolOptions.defaultStroke,
          strokeWidth: Math.max(1, toolOptions.strokeWidth || 1.5),
          dotRadius: toolOptions.vectorGridDotRadius,
          fillColor: toolOptions.defaultFillNone ? toolOptions.defaultStroke : toolOptions.defaultFill,
          includeBorder: toolOptions.vectorGridIncludeBorder,
          opacity: defaultOpacity,
          layerId: layer.id,
        });
        onAddObjects(gridRes.objects, true, `Create ${gridRes.rootGroup.name}`);
        onSetStatus(`Created ${gridRes.rootGroup.name} (${gridRes.elementCount} vector elements)`);
      } else if (isGraphTool(drag.tool)) {
        const resolvedChartType =
          drag.tool === 'graph'
            ? toolOptions.graphType
            : (TOOL_ID_TO_GRAPH_TYPE[drag.tool] ?? toolOptions.graphType);
        const parsed = parseDelimitedGraphData(toolOptions.graphValues || '42, 72, 56, 94');
        const chartObjects = createRichDataGraphObjects(
          {
            chartType: resolvedChartType,
            labels: parsed.labels,
            values: parsed.values,
            multiSeries: parsed.multiSeries,
            seriesNames: parsed.seriesNames,
          },
          layer.id,
          { x: Math.round(x), y: Math.round(y), width: Math.max(140, Math.round(w)), height: Math.max(110, Math.round(h)) },
          defaultOpacity
        );
        onAddObjects(chartObjects, true, `Insert ${resolvedChartType.toUpperCase()} Chart`);
        onSetStatus(`Inserted ${resolvedChartType} chart (${parsed.values.length} items)`);
      } else if (drag.tool === 'line' || drag.tool === 'callout') {
        const norm = normalizePathToOrigin({
          closed: false,
          points: [
            { id: nextId(), x: drag.startWorld.x, y: drag.startWorld.y, pointType: 'corner' },
            { id: nextId(), x: drag.currWorld.x, y: drag.currWorld.y, pointType: 'corner' },
          ],
        });
        const isCallout = drag.tool === 'callout';
        const lineObj = createVectorObject('path', layer.id, {
          name: isCallout ? 'Callout Arrow' : 'Line Segment',
          x: norm.offsetX,
          y: norm.offsetY,
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          opacity: defaultOpacity,
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({
            color: toolOptions.defaultStroke,
            width: Math.max(2, toolOptions.strokeWidth),
            dashArray: defaultDashArray,
            lineCap: defaultLineCap,
            endArrow: isCallout ? toolOptions.calloutArrowStyle : 'none',
          }),
        });
        onAddObjects([lineObj], true, isCallout ? 'Draw Callout Arrow' : 'Draw Line');
      } else if (drag.tool === 'preset-shape') {
        const preset =
          SHAPE_LIBRARY.find((s) => s.id === toolOptions.selectedShapePresetId) ?? SHAPE_LIBRARY[0];
        const parsed = svgDToPathData(preset.d);
        const sx = w / Math.max(1, preset.viewBoxW);
        const sy = h / Math.max(1, preset.viewBoxH);
        const scaled: PathData = {
          closed: parsed.closed,
          points: parsed.points.map((pt) => ({
            ...pt,
            x: Number((pt.x * sx).toFixed(2)),
            y: Number((pt.y * sy).toFixed(2)),
            inHandle: pt.inHandle
              ? { dx: Number((pt.inHandle.dx * sx).toFixed(2)), dy: Number((pt.inHandle.dy * sy).toFixed(2)) }
              : undefined,
            outHandle: pt.outHandle
              ? { dx: Number((pt.outHandle.dx * sx).toFixed(2)), dy: Number((pt.outHandle.dy * sy).toFixed(2)) }
              : undefined,
          })),
        };
        const norm = normalizePathToOrigin(scaled);
        const obj = createVectorObject('path', layer.id, {
          name: preset.name,
          x: Math.round(x + norm.offsetX),
          y: Math.round(y + norm.offsetY),
          width: Math.max(4, Math.round(norm.width)),
          height: Math.max(4, Math.round(norm.height)),
          pathData: norm.normalized,
          opacity: defaultOpacity,
          fill:
            preset.fill === 'none' || toolOptions.defaultFillNone
              ? createDefaultFill({ type: 'none', color: toolOptions.defaultFill })
              : createDefaultFill({ color: toolOptions.defaultFill }),
          stroke: toolOptions.defaultStrokeNone
            ? createDefaultStroke({ type: 'none', width: 0, color: toolOptions.defaultStroke })
            : createDefaultStroke({
                color: toolOptions.defaultStroke,
                width: Math.max(1, toolOptions.strokeWidth),
                dashArray: defaultDashArray,
                lineCap: defaultLineCap,
              }),
        });
        onAddObjects([obj], true, `Draw Preset: ${preset.name}`);
      } else if (drag.tool === 'arc' || drag.tool === 'spiral') {
        const pd = drag.tool === 'arc' ? createArcPathData(w, h) : createSpiralPathData(w, h, liveSpiralTurns);
        const obj = createVectorObject('path', layer.id, {
          name: drag.tool === 'arc' ? 'Arc Path' : `Spiral Path (${liveSpiralTurns} turns)`,
          x: Math.round(x),
          y: Math.round(y),
          width: Math.round(w),
          height: Math.round(h),
          pathData: pd,
          opacity: defaultOpacity,
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({
            color: toolOptions.defaultStroke,
            width: Math.max(2, toolOptions.strokeWidth),
            dashArray: defaultDashArray,
            lineCap: defaultLineCap,
          }),
        });
        onAddObjects([obj], true, `Draw ${drag.tool}`);
      } else if (drag.tool === 'rectangular-grid') {
        const gridObjs = createRectangularGridObjects(
          layer.id,
          Math.round(x),
          Math.round(y),
          Math.max(24, Math.round(w)),
          Math.max(24, Math.round(h)),
          liveGridRows,
          liveGridCols,
          toolOptions.defaultStroke,
          Math.max(1, toolOptions.strokeWidth || 1.5)
        );
        onAddObjects(gridObjs, true, `Draw Rectangular Grid (${liveGridRows}×${liveGridCols})`);
        onSetStatus(`Created Rectangular Grid (${liveGridRows} rows × ${liveGridCols} cols)`);
      } else if (drag.tool === 'polar-grid') {
        const gridObjs = createPolarGridObjects(
          layer.id,
          Math.round(x),
          Math.round(y),
          Math.max(24, Math.round(w)),
          Math.max(24, Math.round(h)),
          livePolarRings,
          livePolarDividers,
          toolOptions.defaultStroke,
          Math.max(1, toolOptions.strokeWidth || 1.5)
        );
        onAddObjects(gridObjs, true, `Draw Polar Grid (${livePolarRings} rings)`);
        onSetStatus(`Created Polar Grid (${livePolarRings} rings, ${livePolarDividers} spokes)`);
      } else if (drag.tool === 'flare') {
        const center = { x: Math.round(drag.startWorld.x), y: Math.round(drag.startWorld.y) };
        const radius = Math.max(36, Math.round(Math.hypot(w, h) * 0.65));
        const flareObjs = createFlareObjects(layer.id, center, radius);
        onAddObjects(flareObjs, true, 'Draw Lens Flare');
        onSetStatus(`Inserted Lens Flare (${radius}px radius)`);
      } else {
        // If Perspective Grid is active with plane locking, draw rect/rounded-rect projected onto the locked 3D plane
        const perspQuad =
          (drag.tool === 'rect' || drag.tool === 'rounded-rect') &&
          perspSettings.mode !== 'off' &&
          perspSettings.snapToPlane &&
          perspSettings.activePlane !== 'free'
            ? buildPerspectiveQuadFromDrag(drag.startWorld, drag.currWorld, activeArtboard, perspSettings)
            : null;

        if (perspQuad) {
          const norm = normalizePathToOrigin(perspQuad);
          const pObj = createVectorObject('path', layer.id, {
            name: `Perspective ${perspSettings.activePlane} Quad`,
            x: Math.round(norm.offsetX),
            y: Math.round(norm.offsetY),
            width: Math.max(4, Math.round(norm.width)),
            height: Math.max(4, Math.round(norm.height)),
            pathData: norm.normalized,
            opacity: defaultOpacity,
            fill: toolOptions.defaultFillNone
              ? createDefaultFill({ type: 'none', color: toolOptions.defaultFill })
              : createDefaultFill({ color: toolOptions.defaultFill }),
            stroke: toolOptions.defaultStrokeNone
              ? createDefaultStroke({ type: 'none', width: 0, color: toolOptions.defaultStroke })
              : createDefaultStroke({
                  color: toolOptions.defaultStroke,
                  width: toolOptions.strokeWidth,
                  dashArray: defaultDashArray,
                  lineCap: defaultLineCap,
                }),
          });
          onAddObjects([pObj], true, `Draw Perspective Quad (${perspSettings.activePlane})`);
        } else {
          const typeMap: Partial<Record<ToolId, VectorObject['type']>> = {
            rect: 'rect',
            'rounded-rect': 'rect',
            ellipse: 'ellipse',
            polygon: 'polygon',
            star: 'star',
          };
          const objType = typeMap[drag.tool] ?? 'rect';
          const shapeObj = createVectorObject(objType, layer.id, {
            x: Math.round(x),
            y: Math.round(y),
            width: Math.round(w),
            height: Math.round(h),
            rx: drag.tool === 'rounded-rect' ? toolOptions.cornerRadius : 0,
            ry: drag.tool === 'rounded-rect' ? toolOptions.cornerRadius : 0,
            sides: toolOptions.polygonSides,
            spikes: toolOptions.starSpikes,
            innerRadiusRatio: 0.45,
            opacity: defaultOpacity,
            fill: toolOptions.defaultFillNone
              ? createDefaultFill({ type: 'none', color: toolOptions.defaultFill })
              : createDefaultFill({ color: toolOptions.defaultFill }),
            stroke: toolOptions.defaultStrokeNone
              ? createDefaultStroke({ type: 'none', width: 0, color: toolOptions.defaultStroke })
              : createDefaultStroke({
                  color: toolOptions.defaultStroke,
                  width: toolOptions.strokeWidth,
                  dashArray: defaultDashArray,
                  lineCap: defaultLineCap,
                }),
          });
          onAddObjects([shapeObj], true, `Draw ${shapeObj.name}`);
        }
      }
    } else if (drag.kind === 'freehand' && drag.points.length >= 2) {
      const upWorld = clientToWorld(e.clientX, e.clientY);
      const endSnap = snapWorldPoint(upWorld, drag.points[0] ?? null, shiftHeld);
      const finalPoints =
        endSnap.snapped && endSnap.candidate && endSnap.candidate.kind !== 'grid'
          ? [...drag.points.slice(0, -1), endSnap.point]
          : drag.points;
      if (drag.tool === 'shaper') {
        const recognized = recognizeShaperGesture(finalPoints);
        const layerShaper = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
        if (recognized) {
          const fill = toolOptions.defaultFillNone
            ? createDefaultFill({ type: 'none', color: toolOptions.defaultFill })
            : createDefaultFill({ color: toolOptions.defaultFill });
          const stroke = toolOptions.defaultStrokeNone
            ? createDefaultStroke({ type: 'none', width: 0, color: toolOptions.defaultStroke })
            : createDefaultStroke({ color: toolOptions.defaultStroke, width: Math.max(1.5, toolOptions.strokeWidth || 2) });
          let obj: VectorObject;
          if (recognized.kind === 'line' && recognized.p1 && recognized.p2) {
            const norm = normalizePathToOrigin({
              closed: false,
              points: [
                { id: nextId(), x: recognized.p1.x, y: recognized.p1.y, pointType: 'corner' },
                { id: nextId(), x: recognized.p2.x, y: recognized.p2.y, pointType: 'corner' },
              ],
            });
            obj = createVectorObject('path', layerShaper.id, {
              name: 'Shaper Line',
              x: norm.offsetX,
              y: norm.offsetY,
              width: Math.max(2, norm.width),
              height: Math.max(2, norm.height),
              pathData: norm.normalized,
              fill: createDefaultFill({ type: 'none' }),
              stroke,
            });
          } else {
            obj = createVectorObject(recognized.kind, layerShaper.id, {
              name: `Shaper ${recognized.kind[0].toUpperCase()}${recognized.kind.slice(1)}`,
              x: Math.round(recognized.x),
              y: Math.round(recognized.y),
              width: Math.max(12, Math.round(recognized.width)),
              height: Math.max(12, Math.round(recognized.height)),
              sides: recognized.sides ?? 3,
              fill,
              stroke,
            });
          }
          onAddObjects([obj], true, `Shaper ${recognized.kind}`);
          onSetStatus(`Shaper converted gesture into crisp ${recognized.kind}`);
        }
        setDrag({ kind: 'none' });
        return;
      }
      const rawPts: AnchorPoint[] = finalPoints.map((p) => ({
        id: nextId(),
        x: p.x,
        y: p.y,
        pointType: 'smooth',
      }));
      const smoothed = smoothPathPoints(rawPts, 2);
      const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
      const baseW =
        drag.tool === 'paintbrush' || drag.tool === 'blob-brush'
          ? Math.max(2, toolOptions.brushSize || 10)
          : Math.max(1, toolOptions.strokeWidth || 2);
      const pressures = strokePressuresRef.current;
      const hasPressure = e.pointerType === 'pen' && pressures.length >= 3;
      const fallbackTaper =
        !hasPressure && drag.tool === 'paintbrush' && toolOptions.brushTaper === 'taper-both'
          ? [
              { t: 0, scale: 0.25 },
              { t: 0.25, scale: 0.9 },
              { t: 0.5, scale: 1.15 },
              { t: 0.75, scale: 0.9 },
              { t: 1, scale: 0.25 },
            ]
          : !hasPressure && drag.tool === 'paintbrush' && toolOptions.brushTaper === 'calligraphic'
            ? [
                { t: 0, scale: 0.45 },
                { t: 0.25, scale: 1.25 },
                { t: 0.5, scale: 0.65 },
                { t: 0.75, scale: 1.25 },
                { t: 1, scale: 0.45 },
              ]
            : undefined;
      const widthProfile =
        hasPressure
          ? [0, 0.25, 0.5, 0.75, 1].map((t) => {
              const idx = Math.min(pressures.length - 1, Math.round(t * (pressures.length - 1)));
              return { t, scale: Number((0.45 + pressures[idx] * 1.15).toFixed(2)) };
            })
          : fallbackTaper;

      if (drag.tool === 'blob-brush') {
        const blobFillColor = toolOptions.defaultFillNone ? toolOptions.defaultStroke : toolOptions.defaultFill;
        const expanded = buildVariableWidthOutlinePathData(
          { closed: false, points: smoothed },
          Math.max(4, baseW),
          widthProfile ?? [{ t: 0, scale: 1 }, { t: 1, scale: 1 }]
        );
        if (!expanded || expanded.points.length < 3) return;
        const expandedNorm = normalizePathToOrigin(expanded);
        const blobObj = createVectorObject('path', layer.id, {
          name: 'Blob Brush',
          x: expandedNorm.offsetX,
          y: expandedNorm.offsetY,
          width: expandedNorm.width,
          height: expandedNorm.height,
          pathData: expandedNorm.normalized,
          opacity: toolOptions.defaultOpacity ?? 1,
          fill: createDefaultFill({ color: blobFillColor }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
        });

        // Auto-unite with overlapping sibling paths sharing matching fill color
        const overlapping = Object.values(doc.objects).filter(
          (o) =>
            o.visible &&
            !o.locked &&
            !o.parentId &&
            (o.type === 'path' || o.type === 'rect' || o.type === 'ellipse' || o.type === 'polygon' || o.type === 'star') &&
            o.fill.type === 'solid' &&
            o.fill.color.toLowerCase() === blobFillColor.toLowerCase() &&
            o.x < blobObj.x + blobObj.width &&
            o.x + o.width > blobObj.x &&
            o.y < blobObj.y + blobObj.height &&
            o.y + o.height > blobObj.y
        );

        if (overlapping.length > 0) {
          const united = runPathfinderOperation([...overlapping, blobObj], 'unite');
          if (united.length > 0) {
            const merged = createVectorObject('path', layer.id, {
              name: 'Blob Brush',
              x: united[0].x,
              y: united[0].y,
              width: united[0].width,
              height: united[0].height,
              pathData: united[0].pathData,
              opacity: toolOptions.defaultOpacity ?? 1,
              fill: createDefaultFill({ color: blobFillColor }),
              stroke: createDefaultStroke({ type: 'none', width: 0 }),
            });
            const removeSet = new Set(overlapping.map((o) => o.id));
            onCommitDoc((draft) => {
              for (const rid of removeSet) delete draft.objects[rid];
              for (const l of draft.layers) {
                l.objectIds = l.objectIds.filter((oid) => !removeSet.has(oid));
              }
              draft.objects[merged.id] = merged;
              const targetLayer = draft.layers.find((l) => l.id === layer.id) ?? draft.layers[0];
              targetLayer.objectIds.push(merged.id);
            }, 'Blob Brush Unite');
            setSelectedIds([merged.id]);
            onSetStatus('Blob Brush auto-united matching fill paths');
            setDrag({ kind: 'none' });
            return;
          }
        }

        onAddObjects([blobObj], true, 'Draw Blob Brush');
      } else {
        const norm = normalizePathToOrigin({ closed: false, points: smoothed });
        const pathObj = createVectorObject('path', layer.id, {
          name: drag.tool === 'pencil' ? 'Pencil Sketch' : 'Brush Stroke',
          x: norm.offsetX,
          y: norm.offsetY,
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          opacity: toolOptions.defaultOpacity ?? 1,
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({
            color: toolOptions.defaultStroke,
            width: baseW,
            dashArray: toolOptions.defaultDashArray ?? [],
            lineCap: toolOptions.defaultLineCap ?? 'round',
            lineJoin: 'round',
            widthProfile,
          }),
        });
        onAddObjects([pathObj], true, `Draw ${pathObj.name}`);
      }
    } else if (drag.kind === 'shape-builder') {
      const overrideFill =
        toolOptions.shapeBuilderUseFill && !toolOptions.defaultFillNone ? toolOptions.defaultFill : undefined;
      const pieces = applyShapeBuilderAction(drag.regions, drag.selectedRegionIds, drag.mode, overrideFill);
      const label =
        drag.mode === 'subtract'
          ? 'Shape Builder Erase'
          : drag.mode === 'extract'
            ? 'Shape Builder Extract'
            : 'Shape Builder Merge';
      if (onApplyShapeBuilderPieces) {
        onApplyShapeBuilderPieces(drag.sourceIds, pieces, label);
      } else if (drag.mode === 'subtract' && onApplyPathfinderOp) {
        onApplyPathfinderOp('minus-front', drag.sourceIds);
      } else {
        onApplyPathfinderUnite(drag.sourceIds);
      }
    } else if (drag.kind === 'erase') {
      if (drag.wholeObjectMode) {
        if (drag.erasedIds.length > 0) {
          onPushSnapshot(`Erase ${drag.erasedIds.length} Object(s)`);
          onSetStatus(`Erased ${drag.erasedIds.length} object(s)`);
        }
      } else if (drag.points.length > 0) {
        let resultSummary: { changedCount: number; deletedIds: string[]; addedIds: string[] } = {
          changedCount: 0,
          deletedIds: [],
          addedIds: [],
        };
        onCommitDoc((draft) => {
          resultSummary = applyEraserStrokeToDoc(draft, drag.points, drag.radius, isolatedGroupId);
        }, 'Vector Brush Erase');
        if (resultSummary.changedCount > 0) {
          if (resultSummary.deletedIds.length > 0) {
            const delSet = new Set(resultSummary.deletedIds);
            setSelectedIds((prev) => prev.filter((id) => !delSet.has(id)));
          }
          onSetStatus(
            `Erased geometry across ${resultSummary.changedCount} object(s)${
              resultSummary.addedIds.length > 0 ? ` (split into +${resultSummary.addedIds.length} piece(s))` : ''
            }`
          );
        }
      }
    } else if (drag.kind === 'knife') {
      const mid: Point2D = {
        x: (drag.startWorld.x + drag.currWorld.x) / 2,
        y: (drag.startWorld.y + drag.currWorld.y) / 2,
      };
      const target = selectedObjects[0] ?? hitTestWorld(mid) ?? hitTestWorld(drag.startWorld) ?? hitTestWorld(drag.currWorld);
      if (target && target.type !== 'group' && target.type !== 'image' && target.type !== 'text') {
        const sliced = sliceObjectAlongWorldLine(target, drag.startWorld, drag.currWorld);
        if (sliced) {
          const [pieceA, pieceB] = sliced;
          onCommitDoc((draft) => {
            delete draft.objects[target.id];
            draft.objects[pieceA.id] = pieceA;
            draft.objects[pieceB.id] = pieceB;
            for (const l of draft.layers) {
              const idx = l.objectIds.indexOf(target.id);
              if (idx >= 0) l.objectIds.splice(idx, 1, pieceA.id, pieceB.id);
            }
            if (target.parentId && draft.objects[target.parentId]?.childrenIds) {
              const ch = draft.objects[target.parentId].childrenIds!;
              const cIdx = ch.indexOf(target.id);
              if (cIdx >= 0) ch.splice(cIdx, 1, pieceA.id, pieceB.id);
            }
          }, `Knife Slice "${target.name}"`);
          setSelectedIds([pieceA.id, pieceB.id]);
          onSetStatus(`Sliced "${target.name}" into 2 closed pieces`);
        } else {
          const pd = target.pathData ?? shapeToPathData(target);
          const local = worldToObjectLocal(target, mid);
          const match = findClosestSegmentOnPath(pd, local);
          onModifyAnchor('split', target.id, match.segmentIndex, match.t);
          onSetStatus(`Knife cut "${target.name}"`);
        }
      }
    }

    setDrag({ kind: 'none' });
  };

  // Keep latest pointer handlers reachable from window-level listeners while dragging outside canvas bounds
  const moveHandlerRef = useRef<(e: PointerEvent) => void>(() => {});
  const upHandlerRef = useRef<(e: PointerEvent) => void>(() => {});
  moveHandlerRef.current = (e: PointerEvent) => handlePointerMove(e as unknown as React.PointerEvent<HTMLDivElement>);
  upHandlerRef.current = (e: PointerEvent) => handlePointerUp(e as unknown as React.PointerEvent<HTMLDivElement>);

  useEffect(() => {
    if (drag.kind === 'none') return;
    const onWinMove = (e: PointerEvent) => moveHandlerRef.current(e);
    const onWinUp = (e: PointerEvent) => upHandlerRef.current(e);
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
    };
  }, [drag.kind]);

  // Compute SVG stage transform
  const rulerOffset = view.showRulers ? 24 : 0;

  return (
    <div
      ref={containerRef}
      data-vm-canvas-viewport="true"
      className="relative flex-1 h-full overflow-hidden bg-[var(--vm-bg-canvas-void)] select-none touch-none"
      onWheel={handleWheel}
      onDoubleClick={(e) => {
        if (activeTool === 'direct-select') {
          const wPt = clientToWorld(e.clientX, e.clientY);
          const hitObj = hitTestWorld(wPt);
          if (hitObj && hitObj.type !== 'group' && hitObj.type !== 'image' && hitObj.type !== 'text') {
            const pd = hitObj.pathData ?? shapeToPathData(hitObj);
            const local = worldToObjectLocal(hitObj, wPt);
            const match = findClosestSegmentOnPath(pd, local);
            if (match.distance <= 14 / Math.max(0.1, view.zoom)) {
              onModifyAnchor('add', hitObj.id, match.segmentIndex, match.t);
              const nextSel = { objId: hitObj.id, pointIndex: match.segmentIndex + 1 };
              setSelectedAnchor(nextSel);
              setSelectedAnchors([nextSel]);
              onSetStatus(`Inserted vertex #${match.segmentIndex + 2} on "${hitObj.name}"`);
              return;
            }
          }
        }
        if (activeTool === 'group-select' && selectedObjects.length === 1 && selectedObjects[0].parentId) {
          setSelectedIds([selectedObjects[0].parentId]);
          onSetStatus('Selected parent group');
          return;
        }
        if ((activeTool === 'pen' || activeTool === 'curvature') && penPoints.length >= 2) {
          let trimmed = penPoints;
          if (trimmed.length >= 3) {
            const last = trimmed[trimmed.length - 1];
            const prev = trimmed[trimmed.length - 2];
            if (Math.hypot(last.x - prev.x, last.y - prev.y) < 3 / view.zoom) {
              trimmed = trimmed.slice(0, -1);
            }
          }
          commitPenPath(false, trimmed);
          return;
        }
        // Double-click empty canvas exits Isolation Mode (Adobe Illustrator universal behavior)
        if (isolatedGroupId) {
          const wPt = clientToWorld(e.clientX, e.clientY);
          const hitObj = hitTestWorld(wPt);
          if (!hitObj) {
            onSetIsolatedGroupId?.(null);
            setSelectedIds([]);
            onSetStatus('Exited Isolation Mode');
          }
        }
      }}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={(e) => {
        if (drag.kind === 'none') handlePointerMove(e);
      }}
      onPointerUp={(e) => {
        if (drag.kind === 'none') handlePointerUp(e);
      }}
      onPointerLeave={() => {
        if (drag.kind === 'none') {
          setActiveSnap(null);
          setActivePolarRay(null);
          setSnapRefLines([]);
        }
      }}
      onPointerCancel={() => {
        activePenPointerIdRef.current = null;
        activeTouchesRef.current.clear();
        pinchStartRef.current = null;
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
        setDrag({ kind: 'none' });
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        setGuideEditor(null);
        setDrag({ kind: 'none' });
        const worldPt = clientToWorld(e.clientX, e.clientY);
        const hitObj = hitTestWorld(worldPt);
        if (hitObj && !selectedIds.includes(hitObj.id)) {
          setSelectedIds([hitObj.id]);
        }
        setContextMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      {/* Calibrated Top & Left Precision Rulers (px / mm / in) + Interactive Guides */}
      {view.showRulers && (
        <RulersOverlay
          containerWidth={viewportSize.width}
          containerHeight={viewportSize.height}
          activeArtboard={activeArtboard}
          units={doc.units}
          zoom={view.zoom}
          panX={view.panX}
          panY={view.panY}
          cursorWorld={cursorWorld}
          guides={view.showGuides ? doc.guides : []}
          lockGuides={Boolean(view.lockGuides)}
          onStartRulerGuideDrag={(orientation, clientX, clientY) => {
            const w = clientToWorld(clientX, clientY);
            const raw = orientation === 'horizontal' ? w.y : w.x;
            setDrag({
              kind: 'guide-drag',
              guideId: null,
              orientation,
              position: doc.units === 'px' ? Math.round(raw) : Number(raw.toFixed(2)),
              isNew: true,
              overRuler: true,
            });
          }}
          onStartMoveExistingGuide={(guide) => {
            setDrag({
              kind: 'guide-drag',
              guideId: guide.id,
              orientation: guide.orientation,
              position: guide.position,
              isNew: false,
              overRuler: false,
            });
          }}
          onDoubleClickRulerCreateGuide={(orientation, clientX, clientY) => {
            const w = clientToWorld(clientX, clientY);
            const pos =
              orientation === 'horizontal'
                ? doc.units === 'px'
                  ? Math.round(w.y)
                  : Number(w.y.toFixed(2))
                : doc.units === 'px'
                  ? Math.round(w.x)
                  : Number(w.x.toFixed(2));
            const origin = orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x;
            onCommitDoc((draft) => {
              draft.guides.push({ id: nextId('gd'), orientation, position: pos });
            }, `Create ${orientation} guide`);
            setView((v) => ({ ...v, showGuides: true }));
            onSetStatus(`Added ${orientation} guide at ${pxToUnit(pos - origin, doc.units)} ${doc.units}`);
          }}
          onEditGuide={(g, clientX, clientY) => {
            const origin = g.orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x;
            setGuideEditor({
              guideId: g.id,
              orientation: g.orientation,
              valueStr: String(pxToUnit(g.position - origin, doc.units)),
              x: clientX,
              y: clientY,
            });
          }}
          onCycleUnits={() => {
            const order: UnitType[] = ['px', 'pt', 'mm', 'in'];
            const idx = order.indexOf(doc.units);
            const next = order[(idx === -1 ? 0 : idx + 1) % order.length];
            onCommitDoc((d) => {
              d.units = next;
            }, `Switch Units (${next})`);
            onSetStatus(`Ruler units: ${next}`);
          }}
          onSelectUnits={(unit) => {
            onCommitDoc((d) => {
              d.units = unit;
            }, `Switch Units (${unit})`);
            onSetStatus(`Ruler units: ${unit}`);
          }}
          onToggleLockGuides={() => {
            const next = !view.lockGuides;
            setView((v) => ({ ...v, lockGuides: next }));
            onSetStatus(next ? 'Guides locked' : 'Guides unlocked');
          }}
          onClearAllGuides={() => {
            onCommitDoc((draft) => {
              draft.guides = [];
            }, 'Clear All Guides');
            onSetStatus('Cleared all guides');
          }}
        />
      )}

      {/* Infinite Workspace Viewport */}
      <div
        className="absolute inset-0 flex items-center justify-center pointer-events-none"
        style={{
          left: rulerOffset,
          top: rulerOffset,
        }}
      >
        <div
          className="relative shrink-0 pointer-events-none"
          style={{
            width: activeArtboard.width,
            height: activeArtboard.height,
            transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})${view.viewRotation ? ` rotate(${view.viewRotation}deg)` : ''}`,
            transformOrigin: 'center center',
          }}
        >
          {/* Overflowing SVG Canvas covering infinite artboard space */}
          <svg
            width={activeArtboard.width}
            height={activeArtboard.height}
            viewBox={`${activeArtboard.x} ${activeArtboard.y} ${activeArtboard.width} ${activeArtboard.height}`}
            shapeRendering={view.viewMode === 'pixel' ? 'crispEdges' : undefined}
            className="overflow-visible pointer-events-auto"
            style={{
              cursor: getToolCursor(activeTool, {
                spacePressed,
                isPanning: drag.kind === 'pan',
                altHeld: altPressed,
                isCloning: drag.kind === 'move' && altPressed,
              }),
            }}
          >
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

            {/* Artboards */}
            {doc.artboards.map((ab) => {
              const isActive = ab.id === activeArtboard.id;
              return (
                <g key={ab.id}>
                  <rect
                    x={ab.x}
                    y={ab.y}
                    width={ab.width}
                    height={ab.height}
                    fill={ab.background === 'transparent' ? 'url(#vm_checker)' : ab.background}
                    stroke={isActive ? '#38BDF8' : '#334155'}
                    strokeWidth={(isActive ? 2 : 1) / view.zoom}
                  />
                  {view.showGrid && (
                    <rect
                      x={ab.x}
                      y={ab.y}
                      width={ab.width}
                      height={ab.height}
                      fill="url(#vm_grid_pattern)"
                      pointerEvents="none"
                    />
                  )}
                  {doc.bleed > 0 && (
                    <rect
                      x={ab.x - doc.bleed}
                      y={ab.y - doc.bleed}
                      width={ab.width + doc.bleed * 2}
                      height={ab.height + doc.bleed * 2}
                      fill="none"
                      stroke="#F43F5E"
                      strokeWidth={1 / view.zoom}
                      strokeDasharray={`${4 / view.zoom} ${4 / view.zoom}`}
                      pointerEvents="none"
                    />
                  )}
                  {activeTool === 'artboard' && !view.presentationMode && (
                    <g>
                      <rect
                        x={ab.x}
                        y={ab.y}
                        width={ab.width}
                        height={ab.height}
                        fill="none"
                        stroke={isActive ? '#38BDF8' : '#94A3B8'}
                        strokeWidth={(isActive ? 2.2 : 1.3) / view.zoom}
                        strokeDasharray={`${6 / view.zoom} ${4 / view.zoom}`}
                        pointerEvents="none"
                      />
                      {isActive &&
                        [
                          { id: 'nw', x: ab.x, y: ab.y, cursor: 'nwse-resize' },
                          { id: 'n', x: ab.x + ab.width / 2, y: ab.y, cursor: 'ns-resize' },
                          { id: 'ne', x: ab.x + ab.width, y: ab.y, cursor: 'nesw-resize' },
                          { id: 'e', x: ab.x + ab.width, y: ab.y + ab.height / 2, cursor: 'ew-resize' },
                          { id: 'se', x: ab.x + ab.width, y: ab.y + ab.height, cursor: 'nwse-resize' },
                          { id: 's', x: ab.x + ab.width / 2, y: ab.y + ab.height, cursor: 'ns-resize' },
                          { id: 'sw', x: ab.x, y: ab.y + ab.height, cursor: 'nesw-resize' },
                          { id: 'w', x: ab.x, y: ab.y + ab.height / 2, cursor: 'ew-resize' },
                        ].map((h) => {
                          const hs = (isTouchLayout ? 14 : 9) / view.zoom;
                          return (
                            <rect
                              key={`ab_h_${ab.id}_${h.id}`}
                              x={h.x - hs / 2}
                              y={h.y - hs / 2}
                              width={hs}
                              height={hs}
                              rx={1.5 / view.zoom}
                              fill="#0F172A"
                              stroke="#38BDF8"
                              strokeWidth={1.6 / view.zoom}
                              style={{ cursor: h.cursor }}
                              onPointerDown={(e) => {
                                if (e.pointerType === 'mouse' && e.button !== 0) return;
                                e.stopPropagation();
                                setDrag({
                                  kind: 'artboard-resize',
                                  artboardId: ab.id,
                                  handle: h.id,
                                  startWorld: clientToWorld(e.clientX, e.clientY),
                                  origBox: { x: ab.x, y: ab.y, width: ab.width, height: ab.height },
                                });
                              }}
                            />
                          );
                        })}
                    </g>
                  )}
                </g>
              );
            })}

            {/* Render All Vector Layers & Objects (Memoized + Viewport-Culled) */}
            {doc.layers.map((layer) => {
              if (!layer.visible) return null;
              return (
                <g key={layer.id}>
                  {layer.objectIds.map((oid) => {
                    const obj = doc.objects[oid];
                    if (!obj || obj.parentId) return null;
                    return (
                      <MemoVectorObject
                        key={obj.id}
                        obj={obj}
                        objectsMap={doc.objects}
                        gradients={doc.gradients}
                        patterns={doc.patterns}
                        viewMode={view.viewMode ?? 'preview'}
                        threadedLinesMap={threadedLinesMap}
                        wrapObstructions={wrapObstructions}
                        isolatedGroupId={isolatedGroupId}
                        visibleCulledSet={visibleCulledSet}
                        editingTextId={editingTextId}
                        onEditText={(id) => openTextForEditing(id, false)}
                        onEnterIsolation={handleEnterIsolation}
                      />
                    );
                  })}
                </g>
              );
            })}

            {/* Pixel Preview Grid Overlay when zoomed >= 400% */}
            {view.viewMode === 'pixel' && view.zoom >= 4 && !view.presentationMode && (
              <rect
                x={activeArtboard.x}
                y={activeArtboard.y}
                width={activeArtboard.width}
                height={activeArtboard.height}
                fill="url(#vm_pixel_grid)"
                pointerEvents="none"
              />
            )}

            {/* Threaded Text Frame Flow Connectors */}
            {!view.presentationMode &&
              Object.values(doc.objects).map((obj) => {
                if (obj.type !== 'text' || !obj.threadedNextId) return null;
                const nextObj = doc.objects[obj.threadedNextId];
                if (!nextObj) return null;
                const sx = obj.x + obj.width;
                const sy = obj.y + Math.max(16, obj.height - 12);
                const ex = nextObj.x;
                const ey = nextObj.y + 12;
                return (
                  <g key={`th_link_${obj.id}`} pointerEvents="none">
                    <path
                      d={`M ${sx} ${sy} C ${sx + 40} ${sy}, ${ex - 40} ${ey}, ${ex} ${ey}`}
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth={1.6 / view.zoom}
                      strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                    />
                    <rect
                      x={sx - 5 / view.zoom}
                      y={sy - 5 / view.zoom}
                      width={10 / view.zoom}
                      height={10 / view.zoom}
                      fill="#0F172A"
                      stroke="#38BDF8"
                      strokeWidth={1.5 / view.zoom}
                    />
                    <polygon
                      points={`${ex - 6 / view.zoom},${ey - 4 / view.zoom} ${ex},${ey} ${ex - 6 / view.zoom},${ey + 4 / view.zoom}`}
                      fill="#38BDF8"
                    />
                  </g>
                );
              })}

            {/* 1-Point / 2-Point / 3-Point Perspective Grid Overlay & Vanishing Point Handles */}
            {perspectiveGeo && !view.presentationMode && (
              <PerspectiveOverlay
                artboard={activeArtboard}
                settings={perspSettings}
                geometry={perspectiveGeo}
                zoom={view.zoom}
                isGridToolActive={activeTool === 'perspective-grid'}
                onStartDragHandle={(target) => {
                  setDrag({ kind: 'perspective-handle', target });
                }}
              />
            )}

            {/* Interactive Draggable Guides */}
            {view.showGuides &&
              !view.presentationMode &&
              doc.guides.map((g) => {
                const isDraggingThis = drag.kind === 'guide-drag' && drag.guideId === g.id;
                const isEditingThis = guideEditor?.guideId === g.id;
                const pos = isDraggingThis ? drag.position : g.position;
                const isH = g.orientation === 'horizontal';
                const origin = isH ? activeArtboard.y : activeArtboard.x;
                const openEditor = (clientX: number, clientY: number) => {
                  setGuideEditor({
                    guideId: g.id,
                    orientation: g.orientation,
                    valueStr: String(pxToUnit(g.position - origin, doc.units)),
                    x: clientX,
                    y: clientY,
                  });
                };
                return (
                  <g key={g.id}>
                    <line
                      x1={isH ? activeArtboard.x - 4000 : pos}
                      y1={isH ? pos : activeArtboard.y - 4000}
                      x2={isH ? activeArtboard.x + activeArtboard.width + 4000 : pos}
                      y2={isH ? pos : activeArtboard.y + activeArtboard.height + 4000}
                      stroke={isDraggingThis || isEditingThis ? '#38BDF8' : '#22D3EE'}
                      strokeWidth={(isDraggingThis || isEditingThis ? 1.85 : 1.15) / view.zoom}
                      strokeDasharray={view.lockGuides ? undefined : `${6 / view.zoom} ${4 / view.zoom}`}
                      pointerEvents="none"
                    />
                    <line
                      x1={isH ? activeArtboard.x - 4000 : pos}
                      y1={isH ? pos : activeArtboard.y - 4000}
                      x2={isH ? activeArtboard.x + activeArtboard.width + 4000 : pos}
                      y2={isH ? pos : activeArtboard.y + activeArtboard.height + 4000}
                      stroke="transparent"
                      strokeWidth={11 / view.zoom}
                      style={{ cursor: view.lockGuides ? 'default' : isH ? 'ns-resize' : 'ew-resize' }}
                      onPointerDown={(e) => {
                        if (e.button !== 0 || view.lockGuides) return;
                        e.stopPropagation();
                        setGuideEditor(null);
                        setDrag({
                          kind: 'guide-drag',
                          guideId: g.id,
                          orientation: g.orientation,
                          position: g.position,
                          isNew: false,
                          overRuler: false,
                        });
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        openEditor(e.clientX, e.clientY);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        openEditor(e.clientX, e.clientY);
                      }}
                    />
                  </g>
                );
              })}

            {/* Live New Guide Drag Preview from Ruler */}
            {drag.kind === 'guide-drag' && drag.isNew && !drag.overRuler && (
              <line
                x1={drag.orientation === 'horizontal' ? activeArtboard.x - 4000 : drag.position}
                y1={drag.orientation === 'horizontal' ? drag.position : activeArtboard.y - 4000}
                x2={drag.orientation === 'horizontal' ? activeArtboard.x + activeArtboard.width + 4000 : drag.position}
                y2={drag.orientation === 'horizontal' ? drag.position : activeArtboard.y + activeArtboard.height + 4000}
                stroke="#38BDF8"
                strokeWidth={1.6 / view.zoom}
                strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                pointerEvents="none"
              />
            )}

            {/* Dynamic Smart Guides, Sibling Alignment Highlights & Equal Spacing Indicators */}
            {smartGuides.matchedObjectIds.map((mid) => {
              const mObj = doc.objects[mid];
              if (!mObj || !mObj.visible) return null;
              const pOff = getParentWorldOffset(mObj);
              return (
                <rect
                  key={`sg_match_${mid}`}
                  x={mObj.x + pOff.x}
                  y={mObj.y + pOff.y}
                  width={mObj.width}
                  height={mObj.height}
                  fill="none"
                  stroke="#EC4899"
                  strokeOpacity={0.48}
                  strokeWidth={1.15 / view.zoom}
                  strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                  pointerEvents="none"
                />
              );
            })}
            {smartGuides.lines.map((line, idx) => {
              const strokeCol = line.isGuide ? '#22D3EE' : '#EC4899';
              const tickR = 3.2 / view.zoom;
              const labelW = Math.max(28, (line.label?.length ?? 4) * 5.8 + 8) / view.zoom;
              const labelH = 14 / view.zoom;
              return line.axis === 'x' ? (
                <g key={`sgx_${idx}`} pointerEvents="none">
                  <line
                    x1={line.position}
                    y1={line.spanStart}
                    x2={line.position}
                    y2={line.spanEnd}
                    stroke="rgba(255,255,255,0.42)"
                    strokeWidth={2.5 / view.zoom}
                  />
                  <line
                    x1={line.position}
                    y1={line.spanStart}
                    x2={line.position}
                    y2={line.spanEnd}
                    stroke={strokeCol}
                    strokeWidth={1.35 / view.zoom}
                  />
                  {line.matchPoints?.map((pt, pIdx) => (
                    <g key={`sgx_pt_${idx}_${pIdx}`}>
                      <line
                        x1={pt.x - tickR}
                        y1={pt.y - tickR}
                        x2={pt.x + tickR}
                        y2={pt.y + tickR}
                        stroke={strokeCol}
                        strokeWidth={1.35 / view.zoom}
                      />
                      <line
                        x1={pt.x - tickR}
                        y1={pt.y + tickR}
                        x2={pt.x + tickR}
                        y2={pt.y - tickR}
                        stroke={strokeCol}
                        strokeWidth={1.35 / view.zoom}
                      />
                    </g>
                  ))}
                  {line.label && (
                    <g>
                      <rect
                        x={line.position + 5 / view.zoom}
                        y={line.spanStart + 2 / view.zoom}
                        width={labelW}
                        height={labelH}
                        rx={3 / view.zoom}
                        fill="rgba(15, 23, 42, 0.88)"
                        stroke={strokeCol}
                        strokeWidth={0.85 / view.zoom}
                      />
                      <text
                        x={line.position + 5 / view.zoom + labelW / 2}
                        y={line.spanStart + 12 / view.zoom}
                        textAnchor="middle"
                        fill={strokeCol}
                        fontSize={8.5 / view.zoom}
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight={600}
                      >
                        {line.label}
                      </text>
                    </g>
                  )}
                </g>
              ) : (
                <g key={`sgy_${idx}`} pointerEvents="none">
                  <line
                    x1={line.spanStart}
                    y1={line.position}
                    x2={line.spanEnd}
                    y2={line.position}
                    stroke="rgba(255,255,255,0.42)"
                    strokeWidth={2.5 / view.zoom}
                  />
                  <line
                    x1={line.spanStart}
                    y1={line.position}
                    x2={line.spanEnd}
                    y2={line.position}
                    stroke={strokeCol}
                    strokeWidth={1.35 / view.zoom}
                  />
                  {line.matchPoints?.map((pt, pIdx) => (
                    <g key={`sgy_pt_${idx}_${pIdx}`}>
                      <line
                        x1={pt.x - tickR}
                        y1={pt.y - tickR}
                        x2={pt.x + tickR}
                        y2={pt.y + tickR}
                        stroke={strokeCol}
                        strokeWidth={1.35 / view.zoom}
                      />
                      <line
                        x1={pt.x - tickR}
                        y1={pt.y + tickR}
                        x2={pt.x + tickR}
                        y2={pt.y - tickR}
                        stroke={strokeCol}
                        strokeWidth={1.35 / view.zoom}
                      />
                    </g>
                  ))}
                  {line.label && (
                    <g>
                      <rect
                        x={line.spanStart + 4 / view.zoom}
                        y={line.position - labelH - 4 / view.zoom}
                        width={labelW}
                        height={labelH}
                        rx={3 / view.zoom}
                        fill="rgba(15, 23, 42, 0.88)"
                        stroke={strokeCol}
                        strokeWidth={0.85 / view.zoom}
                      />
                      <text
                        x={line.spanStart + 4 / view.zoom + labelW / 2}
                        y={line.position - 8 / view.zoom}
                        textAnchor="middle"
                        fill={strokeCol}
                        fontSize={8.5 / view.zoom}
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight={600}
                      >
                        {line.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
            {smartGuides.spacing.map((sp, sIdx) =>
              sp.segments.map((seg, i) => {
                const mx = sp.axis === 'x' ? (seg.from + seg.to) / 2 : seg.crossPos;
                const my = sp.axis === 'x' ? seg.crossPos : (seg.from + seg.to) / 2;
                return (
                  <g key={`sgsp_${sIdx}_${i}`} pointerEvents="none">
                    <line
                      x1={sp.axis === 'x' ? seg.from : seg.crossPos}
                      y1={sp.axis === 'x' ? seg.crossPos : seg.from}
                      x2={sp.axis === 'x' ? seg.to : seg.crossPos}
                      y2={sp.axis === 'x' ? seg.crossPos : seg.to}
                      stroke="#EC4899"
                      strokeWidth={1.25 / view.zoom}
                    />
                    <rect
                      x={mx - 18 / view.zoom}
                      y={my - 8 / view.zoom}
                      width={36 / view.zoom}
                      height={15 / view.zoom}
                      rx={3 / view.zoom}
                      fill="#EC4899"
                    />
                    <text
                      x={mx}
                      y={my + 3 / view.zoom}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize={9 / view.zoom}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={600}
                    >
                      {sp.gap}
                    </text>
                  </g>
                );
              })
            )}

            {/* Shape Builder Live Interactive Regions & Hover Preview */}
            {activeTool === 'shape-builder' && (() => {
              const activeDrag = drag.kind === 'shape-builder' ? drag : null;
              if (activeDrag) {
                const col =
                  activeDrag.mode === 'subtract'
                    ? { fill: 'rgba(239, 68, 68, 0.34)', stroke: '#EF4444' }
                    : activeDrag.mode === 'extract'
                      ? { fill: 'rgba(16, 185, 129, 0.32)', stroke: '#10B981' }
                      : { fill: 'rgba(56, 189, 248, 0.34)', stroke: '#38BDF8' };
                const selSet = new Set(activeDrag.selectedRegionIds);
                return (
                  <g pointerEvents="none">
                    {activeDrag.regions.map((reg) => {
                      const isSel = selSet.has(reg.id);
                      return (
                        <path
                          key={reg.id}
                          d={reg.svgD}
                          fillRule="evenodd"
                          fill={isSel ? col.fill : 'rgba(148, 163, 184, 0.08)'}
                          stroke={isSel ? col.stroke : 'rgba(148, 163, 184, 0.45)'}
                          strokeWidth={(isSel ? 2.2 : 1) / view.zoom}
                          strokeDasharray={isSel ? undefined : `${3 / view.zoom} ${2 / view.zoom}`}
                        />
                      );
                    })}
                    {activeDrag.trail.length > 1 && (
                      <polyline
                        points={activeDrag.trail.map((p) => `${p.x},${p.y}`).join(' ')}
                        fill="none"
                        stroke={col.stroke}
                        strokeWidth={2 / view.zoom}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                      />
                    )}
                  </g>
                );
              }

              const eligibleSelected = selectedObjects.filter(
                (o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text' && o.type !== 'line'
              );
              const gridRegions = eligibleSelected.length >= 2 ? computeShapeBuilderRegions(eligibleSelected) : [];
              const previewCol =
                shapeBuilderPreview?.mode === 'subtract'
                  ? { fill: 'rgba(239, 68, 68, 0.30)', stroke: '#EF4444' }
                  : shapeBuilderPreview?.mode === 'extract'
                    ? { fill: 'rgba(16, 185, 129, 0.30)', stroke: '#10B981' }
                    : { fill: 'rgba(56, 189, 248, 0.28)', stroke: '#38BDF8' };

              return (
                <g pointerEvents="none">
                  {gridRegions.map((reg) => {
                    const isHovered = shapeBuilderPreview?.regionId === reg.id;
                    return (
                      <path
                        key={reg.id}
                        d={reg.svgD}
                        fillRule="evenodd"
                        fill={isHovered ? previewCol.fill : 'rgba(56, 189, 248, 0.05)'}
                        stroke={isHovered ? previewCol.stroke : 'rgba(56, 189, 248, 0.35)'}
                        strokeWidth={(isHovered ? 2.2 : 1) / view.zoom}
                        strokeDasharray={`${4 / view.zoom} ${2.5 / view.zoom}`}
                      />
                    );
                  })}
                  {gridRegions.length === 0 && shapeBuilderPreview && (
                    <path
                      d={shapeBuilderPreview.d}
                      fillRule="evenodd"
                      fill={previewCol.fill}
                      stroke={previewCol.stroke}
                      strokeWidth={2 / view.zoom}
                      strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                    />
                  )}
                </g>
              );
            })()}

            {/* Dynamic OSNAP Reference Lines (Alignment Projection, Perpendicular Normal & Intersection Highlights) */}
            {snapRefLines.length > 0 && (
              <g pointerEvents="none" data-snap-reference-lines="true">
                {snapRefLines.map((rl) => {
                  const strokeCol =
                    rl.kind === 'perpendicular'
                      ? '#06B6D4'
                      : rl.kind === 'intersection'
                        ? '#F43F5E'
                        : rl.kind === 'polar'
                          ? '#10B981'
                          : rl.kind === 'extension'
                            ? 'rgba(6, 182, 212, 0.65)'
                            : '#22D3EE';
                  const isSolidish = rl.kind === 'extension' || rl.kind === 'intersection';
                  return (
                    <g key={rl.id}>
                      <line
                        x1={rl.x1}
                        y1={rl.y1}
                        x2={rl.x2}
                        y2={rl.y2}
                        stroke={strokeCol}
                        strokeWidth={(isSolidish ? 1.5 : 1.25) / view.zoom}
                        strokeDasharray={isSolidish ? `${3 / view.zoom} ${2 / view.zoom}` : `${6 / view.zoom} ${3.5 / view.zoom}`}
                        strokeOpacity={0.9}
                      />
                      {rl.origin && (
                        <circle
                          cx={rl.origin.x}
                          cy={rl.origin.y}
                          r={3 / view.zoom}
                          fill={strokeCol}
                          stroke="#0F172A"
                          strokeWidth={0.9 / view.zoom}
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            )}

            {/* Polar Tracking Ray (30°, 45°, 60°, 75°, 90°, etc.) */}
            {activePolarRay && (() => {
              const rad = (-activePolarRay.angleDeg * Math.PI) / 180;
              const extLen = Math.max(activePolarRay.distance + 400, 1400 / view.zoom);
              const ex = activePolarRay.origin.x + Math.cos(rad) * extLen;
              const ey = activePolarRay.origin.y + Math.sin(rad) * extLen;
              return (
                <g pointerEvents="none">
                  <line
                    x1={activePolarRay.origin.x}
                    y1={activePolarRay.origin.y}
                    x2={ex}
                    y2={ey}
                    stroke="#10B981"
                    strokeWidth={1.25 / view.zoom}
                    strokeDasharray={`${6 / view.zoom} ${4 / view.zoom}`}
                  />
                  <circle
                    cx={activePolarRay.origin.x}
                    cy={activePolarRay.origin.y}
                    r={3.5 / view.zoom}
                    fill="#10B981"
                  />
                </g>
              );
            })()}

            {/* Real-Time Rotation Protractor, Angle Snap Guides & Distance Indicators */}
            {rotationTelemetry && (() => {
              const { center, startHandleAngleDeg, currHandleAngleDeg, cursorWorld: rotCursor, snapResult } = rotationTelemetry;
              const ringR = Math.max(42 / view.zoom, Math.min(260 / view.zoom, snapResult.radialDistancePx || 90 / view.zoom));
              const startRad = (startHandleAngleDeg * Math.PI) / 180;
              const currRad = (currHandleAngleDeg * Math.PI) / 180;
              const startPt = { x: center.x + Math.cos(startRad) * ringR, y: center.y + Math.sin(startRad) * ringR };
              const currPt = { x: center.x + Math.cos(currRad) * ringR, y: center.y + Math.sin(currRad) * ringR };
              const arcDiff = currHandleAngleDeg - startHandleAngleDeg;
              const normDiff = ((arcDiff % 360) + 540) % 360 - 180;
              const largeArc = Math.abs(normDiff) > 180 ? 1 : 0;
              const sweepFlag = normDiff >= 0 ? 1 : 0;
              const accentColor = snapResult.snapped
                ? snapResult.snapKind === 'sibling-angle'
                  ? '#10B981'
                  : '#EC4899'
                : '#38BDF8';
              const { rotatedBounds } = snapResult;
              return (
                <g pointerEvents="none" data-rotation-smart-guides="true">
                  {/* Live rotated AABB outline */}
                  <rect
                    x={rotatedBounds.left}
                    y={rotatedBounds.top}
                    width={Math.max(1, rotatedBounds.right - rotatedBounds.left)}
                    height={Math.max(1, rotatedBounds.bottom - rotatedBounds.top)}
                    fill="none"
                    stroke="rgba(236, 72, 153, 0.35)"
                    strokeWidth={1 / view.zoom}
                    strokeDasharray={`${3 / view.zoom} ${3 / view.zoom}`}
                  />
                  {/* Protractor Dial */}
                  <circle
                    cx={center.x}
                    cy={center.y}
                    r={ringR}
                    fill="none"
                    stroke={accentColor}
                    strokeOpacity={0.4}
                    strokeWidth={1.15 / view.zoom}
                    strokeDasharray={`${4 / view.zoom} ${4 / view.zoom}`}
                  />
                  {/* 30° Protractor Tick Marks */}
                  {Array.from({ length: 12 }, (_, idx) => {
                    const deg = idx * 30;
                    const rad = (deg * Math.PI) / 180;
                    const isCardinal = deg % 90 === 0;
                    const rIn = ringR - (isCardinal ? 8 : 4.5) / view.zoom;
                    const rOut = ringR + (isCardinal ? 5 : 2.5) / view.zoom;
                    return (
                      <line
                        key={deg}
                        x1={center.x + Math.cos(rad) * rIn}
                        y1={center.y + Math.sin(rad) * rIn}
                        x2={center.x + Math.cos(rad) * rOut}
                        y2={center.y + Math.sin(rad) * rOut}
                        stroke={isCardinal ? accentColor : 'rgba(148,163,184,0.55)'}
                        strokeWidth={(isCardinal ? 1.4 : 0.9) / view.zoom}
                      />
                    );
                  })}
                  {/* Swept Angle Sector Arc */}
                  {Math.abs(normDiff) >= 0.5 && (
                    <path
                      d={`M ${center.x} ${center.y} L ${startPt.x} ${startPt.y} A ${ringR} ${ringR} 0 ${largeArc} ${sweepFlag} ${currPt.x} ${currPt.y} Z`}
                      fill={accentColor}
                      fillOpacity={0.14}
                      stroke={accentColor}
                      strokeOpacity={0.75}
                      strokeWidth={1.25 / view.zoom}
                    />
                  )}
                  {/* Start & Live Angle Rays */}
                  <line
                    x1={center.x}
                    y1={center.y}
                    x2={startPt.x}
                    y2={startPt.y}
                    stroke="#94A3B8"
                    strokeWidth={1.1 / view.zoom}
                    strokeDasharray={`${3 / view.zoom} ${3 / view.zoom}`}
                  />
                  <line
                    x1={center.x}
                    y1={center.y}
                    x2={rotCursor.x}
                    y2={rotCursor.y}
                    stroke={accentColor}
                    strokeWidth={1.6 / view.zoom}
                  />
                  <circle cx={center.x} cy={center.y} r={3.8 / view.zoom} fill={accentColor} />

                  {/* Distance Indicators (Radial Radius + Live Clearance ΔX / ΔY) */}
                  {snapResult.distanceIndicators.map((ind) => {
                    const mx = (ind.x1 + ind.x2) / 2;
                    const my = (ind.y1 + ind.y2) / 2;
                    const isRadial = ind.kind === 'radial';
                    const col = isRadial ? '#38BDF8' : '#F59E0B';
                    const badgeText = `${ind.label}: ${ind.distanceLabel}`;
                    const bw = Math.max(46, badgeText.length * 6.2 + 12) / view.zoom;
                    const bh = 15 / view.zoom;
                    if (ind.distancePx < 8 / view.zoom) return null;
                    return (
                      <g key={ind.id}>
                        {!isRadial && (
                          <line
                            x1={ind.x1}
                            y1={ind.y1}
                            x2={ind.x2}
                            y2={ind.y2}
                            stroke={col}
                            strokeWidth={1.3 / view.zoom}
                            strokeDasharray={`${3 / view.zoom} ${2 / view.zoom}`}
                          />
                        )}
                        <circle cx={ind.x1} cy={ind.y1} r={2.3 / view.zoom} fill={col} />
                        <circle cx={ind.x2} cy={ind.y2} r={2.3 / view.zoom} fill={col} />
                        <rect
                          x={mx - bw / 2}
                          y={my - bh / 2 - (isRadial ? 10 / view.zoom : 0)}
                          width={bw}
                          height={bh}
                          rx={3 / view.zoom}
                          fill="#0F172A"
                          fillOpacity={0.92}
                          stroke={col}
                          strokeWidth={0.9 / view.zoom}
                        />
                        <text
                          x={mx}
                          y={my + 3 / view.zoom - (isRadial ? 10 / view.zoom : 0)}
                          textAnchor="middle"
                          fill={col}
                          fontSize={9 / view.zoom}
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight={600}
                        >
                          {badgeText}
                        </text>
                      </g>
                    );
                  })}

                  {/* Active Angle Snap Pill near Pivot */}
                  {snapResult.snapped && snapResult.snapLabel && (() => {
                    const text = `SNAP ${snapResult.snapLabel}`;
                    const bw = Math.max(64, text.length * 6.3 + 14) / view.zoom;
                    const bh = 16 / view.zoom;
                    return (
                      <g>
                        <rect
                          x={center.x - bw / 2}
                          y={center.y + 14 / view.zoom}
                          width={bw}
                          height={bh}
                          rx={4 / view.zoom}
                          fill={accentColor}
                        />
                        <text
                          x={center.x}
                          y={center.y + 25 / view.zoom}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize={9 / view.zoom}
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight={700}
                        >
                          {text}
                        </text>
                      </g>
                    );
                  })()}
                </g>
              );
            })()}

            {/* Active CAD Snap Marker (End Point / Mid Point / Center / Intersection / Perpendicular / Vertex / On Edge / Grid) */}
            {activeSnap && (() => {
              const sz = 5.5 / view.zoom;
              const sw = 1.8 / view.zoom;
              const { kind, x, y, label } = activeSnap;
              const tagColor =
                kind === 'endpoint'
                  ? '#10B981'
                  : kind === 'midpoint'
                    ? '#F59E0B'
                    : kind === 'center'
                      ? '#14B8A6'
                      : kind === 'intersection'
                        ? '#F43F5E'
                        : kind === 'perpendicular'
                          ? '#06B6D4'
                          : kind === 'vertex'
                            ? '#A855F7'
                            : kind === 'polar'
                              ? '#10B981'
                              : kind === 'perspective'
                                ? '#C084FC'
                                : '#38BDF8';
              const tagW = Math.max(42, label.length * 6.2 + 12) / view.zoom;
              const tagH = 15 / view.zoom;
              return (
                <g pointerEvents="none" data-osnap-marker={kind}>
                  {kind === 'endpoint' && (
                    <rect x={x - sz} y={y - sz} width={sz * 2} height={sz * 2} fill="rgba(16,185,129,0.18)" stroke="#10B981" strokeWidth={sw} />
                  )}
                  {kind === 'midpoint' && (
                    <polygon
                      points={`${x},${y - sz * 1.15} ${x - sz * 1.1},${y + sz} ${x + sz * 1.1},${y + sz}`}
                      fill="rgba(245,158,11,0.18)"
                      stroke="#F59E0B"
                      strokeWidth={sw}
                    />
                  )}
                  {kind === 'center' && (
                    <g stroke="#14B8A6" strokeWidth={sw} fill="none">
                      <circle cx={x} cy={y} r={sz * 1.05} fill="rgba(20,184,166,0.16)" />
                      <line x1={x - sz * 1.35} y1={y} x2={x + sz * 1.35} y2={y} />
                      <line x1={x} y1={y - sz * 1.35} x2={x} y2={y + sz * 1.35} />
                    </g>
                  )}
                  {kind === 'intersection' && (
                    <g stroke="#F43F5E" strokeWidth={sw}>
                      <line x1={x - sz} y1={y - sz} x2={x + sz} y2={y + sz} />
                      <line x1={x + sz} y1={y - sz} x2={x - sz} y2={y + sz} />
                    </g>
                  )}
                  {kind === 'perpendicular' && (
                    <g stroke="#06B6D4" strokeWidth={sw} fill="none">
                      <path d={`M ${x - sz} ${y + sz} L ${x - sz} ${y - sz * 0.4} L ${x + sz * 0.4} ${y - sz * 0.4}`} />
                      <rect x={x - sz} y={y - sz * 0.4} width={sz * 0.9} height={sz * 0.9} fill="rgba(6,182,212,0.18)" />
                    </g>
                  )}
                  {kind === 'vertex' && (
                    <polygon
                      points={`${x},${y - sz * 1.2} ${x + sz * 1.2},${y} ${x},${y + sz * 1.2} ${x - sz * 1.2},${y}`}
                      fill="rgba(168,85,247,0.18)"
                      stroke="#A855F7"
                      strokeWidth={sw}
                    />
                  )}
                  {kind === 'nearest' && (
                    <polygon
                      points={`${x - sz},${y - sz} ${x + sz},${y - sz} ${x - sz},${y + sz} ${x + sz},${y + sz}`}
                      fill="rgba(56,189,248,0.18)"
                      stroke="#38BDF8"
                      strokeWidth={sw}
                    />
                  )}
                  {(kind === 'grid' || kind === 'guide') && (
                    <g stroke={kind === 'grid' ? '#38BDF8' : '#22D3EE'} strokeWidth={sw}>
                      <line x1={x - sz} y1={y} x2={x + sz} y2={y} />
                      <line x1={x} y1={y - sz} x2={x} y2={y + sz} />
                    </g>
                  )}
                  {kind === 'polar' && (
                    <circle cx={x} cy={y} r={sz} fill="rgba(16,185,129,0.16)" stroke="#10B981" strokeWidth={sw} />
                  )}
                  {kind === 'perspective' && (
                    <polygon
                      points={`${x},${y - sz * 1.1} ${x + sz * 1.1},${y} ${x},${y + sz * 1.1} ${x - sz * 1.1},${y}`}
                      fill="rgba(168,85,247,0.25)"
                      stroke="#C084FC"
                      strokeWidth={sw}
                    />
                  )}
                  {/* Inline CAD OSNAP point label right beside marker */}
                  <g transform={`translate(${x + 10 / view.zoom}, ${y - 20 / view.zoom})`}>
                    <rect
                      x={0}
                      y={0}
                      width={tagW}
                      height={tagH}
                      rx={3 / view.zoom}
                      fill="#020617"
                      fillOpacity={0.92}
                      stroke={tagColor}
                      strokeWidth={0.9 / view.zoom}
                    />
                    <text
                      x={tagW / 2}
                      y={10.5 / view.zoom}
                      textAnchor="middle"
                      fill={tagColor}
                      fontSize={9 / view.zoom}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={700}
                    >
                      {label}
                    </text>
                  </g>
                </g>
              );
            })()}

            {/* Pen & Curvature Tool Live Preview (Catmull-Rom curve for Curvature, Bezier for Pen) */}
            {penPoints.length > 0 && (
              <g pointerEvents="none">
                <path
                  d={
                    activeTool === 'curvature'
                      ? pathDataToSvgD({
                          closed: false,
                          points: computeCatmullRomHandles(
                            [...penPoints, { id: 'hover', x: cursorWorld.x, y: cursorWorld.y, pointType: 'smooth' }],
                            false,
                            0.22
                          ),
                        })
                      : `${pathDataToSvgD({ closed: false, points: penPoints })} L ${cursorWorld.x} ${cursorWorld.y}`
                  }
                  fill="none"
                  stroke={activeTool === 'curvature' ? '#A855F7' : '#38BDF8'}
                  strokeWidth={2 / view.zoom}
                  strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                />
                {penPoints.map((pt, idx) => (
                  <g key={pt.id}>
                    {pt.inHandle && (
                      <>
                        <line
                          x1={pt.x}
                          y1={pt.y}
                          x2={pt.x + pt.inHandle.dx}
                          y2={pt.y + pt.inHandle.dy}
                          stroke="#38BDF8"
                          strokeWidth={1.1 / view.zoom}
                        />
                        <circle
                          cx={pt.x + pt.inHandle.dx}
                          cy={pt.y + pt.inHandle.dy}
                          r={3.5 / view.zoom}
                          fill="#38BDF8"
                        />
                      </>
                    )}
                    {pt.outHandle && (
                      <>
                        <line
                          x1={pt.x}
                          y1={pt.y}
                          x2={pt.x + pt.outHandle.dx}
                          y2={pt.y + pt.outHandle.dy}
                          stroke="#38BDF8"
                          strokeWidth={1.1 / view.zoom}
                        />
                        <circle
                          cx={pt.x + pt.outHandle.dx}
                          cy={pt.y + pt.outHandle.dy}
                          r={3.5 / view.zoom}
                          fill="#38BDF8"
                        />
                      </>
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={(idx === 0 ? 5.5 : 4) / view.zoom}
                      fill={idx === 0 ? '#38BDF8' : '#FFFFFF'}
                      stroke="#0F172A"
                      strokeWidth={1.5 / view.zoom}
                    />
                  </g>
                ))}
              </g>
            )}

            {/* Live Drawing Previews (including Perspective Quad, Preset Shape & Callout Arrow) */}
            {drag.kind === 'draw-shape' &&
              (() => {
                if (drag.tool === 'line' || drag.tool === 'callout') {
                  return (
                    <line
                      x1={drag.startWorld.x}
                      y1={drag.startWorld.y}
                      x2={drag.currWorld.x}
                      y2={drag.currWorld.y}
                      stroke="#38BDF8"
                      strokeWidth={Math.max(1.8, toolOptions.strokeWidth) / view.zoom}
                      markerEnd={drag.tool === 'callout' && toolOptions.calloutArrowStyle !== 'none' ? `url(#mk_${toolOptions.calloutArrowStyle})` : undefined}
                      pointerEvents="none"
                    />
                  );
                }

                const rx = Math.min(drag.startWorld.x, drag.currWorld.x);
                const ry = Math.min(drag.startWorld.y, drag.currWorld.y);
                const rw = Math.max(2, Math.abs(drag.currWorld.x - drag.startWorld.x));
                const rh = Math.max(2, Math.abs(drag.currWorld.y - drag.startWorld.y));

                if (drag.tool === 'qr-code') {
                  const qrSide = Math.max(rw, rh);
                  const finderSz = qrSide * 0.24;
                  return (
                    <g pointerEvents="none">
                      <rect
                        x={rx}
                        y={ry}
                        width={qrSide}
                        height={qrSide}
                        fill="rgba(56, 189, 248, 0.12)"
                        stroke="#38BDF8"
                        strokeWidth={1.6 / view.zoom}
                        strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                      />
                      <rect x={rx + qrSide * 0.08} y={ry + qrSide * 0.08} width={finderSz} height={finderSz} fill="none" stroke="#38BDF8" strokeWidth={1.4 / view.zoom} />
                      <rect x={rx + qrSide * 0.68} y={ry + qrSide * 0.08} width={finderSz} height={finderSz} fill="none" stroke="#38BDF8" strokeWidth={1.4 / view.zoom} />
                      <rect x={rx + qrSide * 0.08} y={ry + qrSide * 0.68} width={finderSz} height={finderSz} fill="none" stroke="#38BDF8" strokeWidth={1.4 / view.zoom} />
                    </g>
                  );
                }

                if (drag.tool === 'vector-grid') {
                  const preview = buildVectorGridPreviewPrimitives(rw, rh, {
                    pattern: toolOptions.vectorGridPattern,
                    cols: toolOptions.vectorGridCols,
                    rows: toolOptions.vectorGridRows,
                    dotRadius: toolOptions.vectorGridDotRadius,
                    includeBorder: toolOptions.vectorGridIncludeBorder,
                  });
                  return (
                    <g pointerEvents="none" transform={`translate(${rx}, ${ry})`}>
                      <rect
                        x={0}
                        y={0}
                        width={rw}
                        height={rh}
                        fill="rgba(56, 189, 248, 0.08)"
                        stroke="#38BDF8"
                        strokeWidth={(preview.border ? 1.6 : 1.1) / view.zoom}
                        strokeDasharray={preview.border ? undefined : `${4 / view.zoom} ${3 / view.zoom}`}
                      />
                      {preview.lines.map((ln, idx) => (
                        <line
                          key={`vg-l-${idx}`}
                          x1={ln.x1}
                          y1={ln.y1}
                          x2={ln.x2}
                          y2={ln.y2}
                          stroke="#38BDF8"
                          strokeWidth={1.1 / view.zoom}
                          strokeOpacity={0.8}
                        />
                      ))}
                      {preview.dots.map((dt, idx) => (
                        <circle
                          key={`vg-d-${idx}`}
                          cx={dt.cx}
                          cy={dt.cy}
                          r={dt.r}
                          fill="rgba(56, 189, 248, 0.65)"
                          stroke="#0EA5E9"
                          strokeWidth={0.8 / view.zoom}
                        />
                      ))}
                    </g>
                  );
                }

                if (drag.tool === 'preset-shape') {
                  const preset =
                    SHAPE_LIBRARY.find((s) => s.id === toolOptions.selectedShapePresetId) ?? SHAPE_LIBRARY[0];
                  const sx = rw / Math.max(1, preset.viewBoxW);
                  const sy = rh / Math.max(1, preset.viewBoxH);
                  return (
                    <g pointerEvents="none">
                      <rect
                        x={rx}
                        y={ry}
                        width={rw}
                        height={rh}
                        fill="none"
                        stroke="rgba(56,189,248,0.45)"
                        strokeWidth={1 / view.zoom}
                        strokeDasharray={`${4 / view.zoom} ${4 / view.zoom}`}
                      />
                      <path
                        d={preset.d}
                        transform={`translate(${rx}, ${ry}) scale(${sx}, ${sy})`}
                        fill="rgba(56, 189, 248, 0.2)"
                        stroke="#38BDF8"
                        strokeWidth={1.6 / (view.zoom * Math.max(0.25, (sx + sy) / 2))}
                      />
                    </g>
                  );
                }

                const quad =
                  (drag.tool === 'rect' || drag.tool === 'rounded-rect') &&
                  perspSettings.mode !== 'off' &&
                  perspSettings.snapToPlane &&
                  perspSettings.activePlane !== 'free'
                    ? buildPerspectiveQuadFromDrag(drag.startWorld, drag.currWorld, activeArtboard, perspSettings)
                    : null;

                if (quad) {
                  return (
                    <path
                      d={pathDataToSvgD(quad)}
                      fill="rgba(168, 85, 247, 0.16)"
                      stroke="#C084FC"
                      strokeWidth={1.6 / view.zoom}
                      pointerEvents="none"
                    />
                  );
                }

                if (
                  drag.tool === 'area-type' ||
                  drag.tool === 'vertical-area-type' ||
                  drag.tool === 'text' ||
                  drag.tool === 'artboard' ||
                  drag.tool === 'slice'
                ) {
                  const isAb = drag.tool === 'artboard';
                  const isSlice = drag.tool === 'slice';
                  if (drag.tool === 'text' && rw < 14 && rh < 12) return null;
                  return (
                    <g pointerEvents="none">
                      <rect
                        x={rx}
                        y={ry}
                        width={rw}
                        height={rh}
                        fill={
                          isSlice
                            ? 'rgba(16, 185, 129, 0.12)'
                            : isAb
                              ? 'rgba(245, 158, 11, 0.1)'
                              : 'rgba(56, 189, 248, 0.08)'
                        }
                        stroke={isSlice ? '#10B981' : isAb ? '#F59E0B' : '#38BDF8'}
                        strokeWidth={1.6 / view.zoom}
                        strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                      />
                      {!isAb && !isSlice && rw > 24 && rh > 28 && (
                        <>
                          <line x1={rx + 8 / view.zoom} y1={ry + 14 / view.zoom} x2={rx + Math.max(8, rw - 8 / view.zoom)} y2={ry + 14 / view.zoom} stroke="rgba(56,189,248,0.45)" strokeWidth={1 / view.zoom} />
                          <line x1={rx + 8 / view.zoom} y1={ry + 24 / view.zoom} x2={rx + Math.max(8, rw * 0.72)} y2={ry + 24 / view.zoom} stroke="rgba(56,189,248,0.35)" strokeWidth={1 / view.zoom} />
                          <text
                            x={rx + 6 / view.zoom}
                            y={ry - 5 / view.zoom}
                            fill="#38BDF8"
                            fontSize={10 / view.zoom}
                            fontFamily="Plus Jakarta Sans, sans-serif"
                            fontWeight={600}
                          >
                            {drag.tool === 'vertical-area-type' ? 'Vertical Area Type' : 'Area Type'}
                          </text>
                        </>
                      )}
                    </g>
                  );
                }

                if (drag.tool === 'rectangular-grid') {
                  return (
                    <g pointerEvents="none" stroke="#38BDF8" strokeWidth={1.3 / view.zoom}>
                      <rect x={rx} y={ry} width={rw} height={rh} fill="rgba(56,189,248,0.08)" />
                      {Array.from({ length: Math.max(0, liveGridRows - 1) }).map((_, i) => (
                        <line key={`rh_${i}`} x1={rx} y1={ry + (rh * (i + 1)) / liveGridRows} x2={rx + rw} y2={ry + (rh * (i + 1)) / liveGridRows} />
                      ))}
                      {Array.from({ length: Math.max(0, liveGridCols - 1) }).map((_, j) => (
                        <line key={`rc_${j}`} x1={rx + (rw * (j + 1)) / liveGridCols} y1={ry} x2={rx + (rw * (j + 1)) / liveGridCols} y2={ry + rh} />
                      ))}
                    </g>
                  );
                }

                if (drag.tool === 'polar-grid') {
                  const cx = rx + rw / 2;
                  const cy = ry + rh / 2;
                  return (
                    <g pointerEvents="none" stroke="#38BDF8" strokeWidth={1.3 / view.zoom} fill="none">
                      {Array.from({ length: livePolarRings }).map((_, r) => (
                        <ellipse
                          key={`pr_${r}`}
                          cx={cx}
                          cy={cy}
                          rx={(rw * (r + 1)) / (2 * livePolarRings)}
                          ry={(rh * (r + 1)) / (2 * livePolarRings)}
                        />
                      ))}
                      {Array.from({ length: livePolarDividers }).map((_, d) => {
                        const ang = (d / livePolarDividers) * Math.PI * 2;
                        return (
                          <line
                            key={`ps_${d}`}
                            x1={cx}
                            y1={cy}
                            x2={cx + Math.cos(ang) * (rw / 2)}
                            y2={cy + Math.sin(ang) * (rh / 2)}
                          />
                        );
                      })}
                    </g>
                  );
                }

                if (drag.tool === 'flare') {
                  const rad = Math.max(36, Math.hypot(rw, rh) * 0.65);
                  return (
                    <g pointerEvents="none" stroke="#FDE047" strokeWidth={1.3 / view.zoom}>
                      <circle cx={drag.startWorld.x} cy={drag.startWorld.y} r={rad} fill="rgba(253,224,71,0.12)" strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`} />
                      <circle cx={drag.startWorld.x} cy={drag.startWorld.y} r={rad * 0.28} fill="rgba(255,255,255,0.35)" />
                    </g>
                  );
                }

                return (
                  <rect
                    x={rx}
                    y={ry}
                    width={rw}
                    height={rh}
                    fill="rgba(56, 189, 248, 0.14)"
                    stroke="#38BDF8"
                    strokeWidth={1.5 / view.zoom}
                    strokeDasharray={`${4 / view.zoom} ${4 / view.zoom}`}
                    pointerEvents="none"
                  />
                );
              })()}

            {/* Interactive Corner Radius Live Preview */}
            {drag.kind === 'corner-radius' && (() => {
              const crObj = doc.objects[drag.objId];
              return (
                <g pointerEvents="none">
                  <path
                    d={pathDataToSvgD(drag.previewPath)}
                    transform={crObj ? getObjectOverlayTransform(crObj) : `translate(${drag.objX}, ${drag.objY})`}
                    fill="rgba(245, 158, 11, 0.16)"
                    stroke="#F59E0B"
                    strokeWidth={2.2 / view.zoom}
                  />
                  <line
                    x1={drag.anchorWorld.x}
                    y1={drag.anchorWorld.y}
                    x2={drag.anchorWorld.x + drag.bisector.x * drag.radius}
                    y2={drag.anchorWorld.y + drag.bisector.y * drag.radius}
                    stroke="#F59E0B"
                    strokeWidth={1.4 / view.zoom}
                    strokeDasharray={`${3 / view.zoom} ${2 / view.zoom}`}
                  />
                </g>
              );
            })()}

            {/* Interactive Anchor Smoothing Live Handle & Curve Preview */}
            {drag.kind === 'anchor-smooth' &&
              (() => {
                const pt = drag.previewPath.points[drag.pointIndex];
                if (!pt) return null;
                const smoothObj = doc.objects[drag.objId];
                const wPt = smoothObj ? objectLocalToWorld(smoothObj, pt) : { x: drag.objX + pt.x, y: drag.objY + pt.y };
                const inWorld = pt.inHandle
                  ? smoothObj
                    ? objectLocalToWorld(smoothObj, { x: pt.x + pt.inHandle.dx, y: pt.y + pt.inHandle.dy })
                    : { x: wPt.x + pt.inHandle.dx, y: wPt.y + pt.inHandle.dy }
                  : null;
                const outWorld = pt.outHandle
                  ? smoothObj
                    ? objectLocalToWorld(smoothObj, { x: pt.x + pt.outHandle.dx, y: pt.y + pt.outHandle.dy })
                    : { x: wPt.x + pt.outHandle.dx, y: wPt.y + pt.outHandle.dy }
                  : null;
                const hr = 4.5 / view.zoom;
                return (
                  <g pointerEvents="none">
                    <path
                      d={pathDataToSvgD(drag.previewPath)}
                      transform={smoothObj ? getObjectOverlayTransform(smoothObj) : `translate(${drag.objX}, ${drag.objY})`}
                      fill="none"
                      stroke="#10B981"
                      strokeWidth={2.4 / view.zoom}
                    />
                    {inWorld && (
                      <>
                        <line
                          x1={wPt.x}
                          y1={wPt.y}
                          x2={inWorld.x}
                          y2={inWorld.y}
                          stroke="#10B981"
                          strokeWidth={1.4 / view.zoom}
                        />
                        <circle
                          cx={inWorld.x}
                          cy={inWorld.y}
                          r={hr}
                          fill="#10B981"
                          stroke="#FFFFFF"
                          strokeWidth={1.2 / view.zoom}
                        />
                      </>
                    )}
                    {outWorld && (
                      <>
                        <line
                          x1={wPt.x}
                          y1={wPt.y}
                          x2={outWorld.x}
                          y2={outWorld.y}
                          stroke="#10B981"
                          strokeWidth={1.4 / view.zoom}
                        />
                        <circle
                          cx={outWorld.x}
                          cy={outWorld.y}
                          r={hr}
                          fill="#10B981"
                          stroke="#FFFFFF"
                          strokeWidth={1.2 / view.zoom}
                        />
                      </>
                    )}
                    <circle cx={wPt.x} cy={wPt.y} r={5 / view.zoom} fill="#FFFFFF" stroke="#10B981" strokeWidth={2 / view.zoom} />
                  </g>
                );
              })()}

            {/* Live Measure & Dimension Overlay */}
            {(() => {
              const m =
                drag.kind === 'measure' || drag.kind === 'dimension'
                  ? { start: drag.startWorld, end: drag.currWorld }
                  : activeTool === 'measure'
                    ? lastMeasure
                    : null;
              if (!m) return null;
              const dx = m.end.x - m.start.x;
              const dy = m.end.y - m.start.y;
              const dist = Math.hypot(dx, dy);
              if (dist < 1) return null;
              const midX = (m.start.x + m.end.x) / 2;
              const midY = (m.start.y + m.end.y) / 2;
              const sw = 1.6 / view.zoom;
              const isDim = drag.kind === 'dimension';
              const accent = isDim ? '#0EA5E9' : '#F59E0B';
              const measLabel = isDim ? formatDimensionMeasurement(m.start.x, m.start.y, m.end.x, m.end.y, doc.units).label : `${Math.round(dist)} px`;
              return (
                <g pointerEvents="none">
                  {/* Delta X / Delta Y right-triangle guides */}
                  <polyline
                    points={`${m.start.x},${m.start.y} ${m.end.x},${m.start.y} ${m.end.x},${m.end.y}`}
                    fill="none"
                    stroke="rgba(56,189,248,0.45)"
                    strokeWidth={1 / view.zoom}
                    strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                  />
                  <line
                    x1={m.start.x}
                    y1={m.start.y}
                    x2={m.end.x}
                    y2={m.end.y}
                    stroke={accent}
                    strokeWidth={sw}
                    markerStart="url(#mk_circle)"
                    markerEnd="url(#mk_circle)"
                  />
                  <rect
                    x={midX - 42 / view.zoom}
                    y={midY - 22 / view.zoom}
                    width={84 / view.zoom}
                    height={16 / view.zoom}
                    rx={3 / view.zoom}
                    fill="#0F172A"
                    stroke={accent}
                    strokeWidth={1 / view.zoom}
                  />
                  <text
                    x={midX}
                    y={midY - 11 / view.zoom}
                    textAnchor="middle"
                    fill={isDim ? '#E0F2FE' : '#FDE68A'}
                    fontSize={10 / view.zoom}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight={600}
                  >
                    {measLabel}
                  </text>
                </g>
              );
            })()}

            {/* Flattener Preview Live Highlight Overlay */}
            {view.flattenerPreview?.enabled && view.flattenerPreview.highlight !== 'none' && !view.presentationMode && (() => {
              const mode = view.flattenerPreview.highlight;
              return (
                <g pointerEvents="none">
                  {Object.values(doc.objects).map((o) => {
                    if (!o.visible) return null;
                    const isTrans = o.opacity < 0.999 || o.blendMode !== 'normal' || Boolean(o.opacityMask?.enabled);
                    const isRaster = Boolean(
                      o.effects?.dropShadow?.enabled ||
                        o.effects?.innerShadow?.enabled ||
                        o.effects?.glow?.enabled ||
                        o.effects?.blur?.enabled ||
                        o.liveEffects?.some((fx) => fx.enabled && fx.type.startsWith('3d-'))
                    );
                    const isOverprint = Boolean(o.overprintFill || o.overprintStroke);
                    const hit =
                      (mode === 'transparent' && isTrans) ||
                      (mode === 'raster-affected' && isRaster) ||
                      (mode === 'overprint' && isOverprint) ||
                      (mode === 'all-affected' && (isTrans || isRaster || isOverprint));
                    if (!hit) return null;
                    const color = isOverprint ? '#0EA5E9' : isRaster ? '#F59E0B' : '#EF4444';
                    return (
                      <rect
                        key={`fp_${o.id}`}
                        x={o.x}
                        y={o.y}
                        width={Math.max(4, o.width)}
                        height={Math.max(4, o.height)}
                        fill={color}
                        fillOpacity={0.28}
                        stroke={color}
                        strokeWidth={1.6 / view.zoom}
                      />
                    );
                  })}
                </g>
              );
            })()}

            {/* Print Tiling Printable Area Overlay */}
            {(view.showPrintTiling || activeTool === 'print-tiling') && !view.presentationMode && (() => {
              const pOrig = view.printTileOrigin ?? { x: activeArtboard.x, y: activeArtboard.y };
              const pad = 24;
              return (
                <g pointerEvents="none">
                  <rect
                    x={pOrig.x}
                    y={pOrig.y}
                    width={activeArtboard.width}
                    height={activeArtboard.height}
                    fill="none"
                    stroke="#6366F1"
                    strokeWidth={1.6 / view.zoom}
                    strokeDasharray={`${8 / view.zoom} ${4 / view.zoom}`}
                  />
                  <rect
                    x={pOrig.x + pad}
                    y={pOrig.y + pad}
                    width={Math.max(10, activeArtboard.width - pad * 2)}
                    height={Math.max(10, activeArtboard.height - pad * 2)}
                    fill="none"
                    stroke="#6366F1"
                    strokeOpacity={0.5}
                    strokeWidth={1.1 / view.zoom}
                    strokeDasharray={`${4 / view.zoom} ${4 / view.zoom}`}
                  />
                </g>
              );
            })()}

            {/* Export Slices Overlay */}
            {(view.showSlices || activeTool === 'slice' || activeTool === 'slice-select') &&
              !view.presentationMode &&
              (doc.slices ?? []).map((slice, idx) => {
                const isSel = selectedSliceId === slice.id;
                return (
                  <g key={slice.id} pointerEvents="none">
                    <rect
                      x={slice.x}
                      y={slice.y}
                      width={slice.width}
                      height={slice.height}
                      fill={isSel ? 'rgba(16, 185, 129, 0.14)' : 'rgba(16, 185, 129, 0.06)'}
                      stroke={isSel ? '#059669' : '#10B981'}
                      strokeWidth={(isSel ? 2.2 : 1.3) / view.zoom}
                      strokeDasharray={isSel ? undefined : `${5 / view.zoom} ${3 / view.zoom}`}
                    />
                    <rect
                      x={slice.x}
                      y={slice.y}
                      width={Math.max(22, 52 / view.zoom)}
                      height={16 / view.zoom}
                      fill={isSel ? '#059669' : '#10B981'}
                    />
                    <text
                      x={slice.x + 4 / view.zoom}
                      y={slice.y + 11.5 / view.zoom}
                      fill="#FFFFFF"
                      fontSize={9.5 / view.zoom}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={700}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </text>
                  </g>
                );
              })}

            {/* Live Path Eraser / Join Stroke Trail */}
            {(drag.kind === 'path-eraser' || drag.kind === 'join-stroke') && drag.points.length >= 2 && (
              <polyline
                points={drag.points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke={drag.kind === 'path-eraser' ? '#F43F5E' : '#38BDF8'}
                strokeWidth={(drag.kind === 'path-eraser' ? 2 : 2.2) / view.zoom}
                strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                strokeLinecap="round"
                pointerEvents="none"
              />
            )}

            {/* Liquify / Symbolism / Path Eraser Brush Cursor Ring */}
            {(activeTool === 'liquify' ||
              isLiquifyVariantTool(activeTool) ||
              isSymbolismTool(activeTool) ||
              activeTool === 'path-eraser') &&
              !view.presentationMode && (
                <circle
                  cx={
                    drag.kind === 'liquify' || drag.kind === 'symbolism'
                      ? drag.lastWorld.x
                      : cursorWorld.x
                  }
                  cy={
                    drag.kind === 'liquify' || drag.kind === 'symbolism'
                      ? drag.lastWorld.y
                      : cursorWorld.y
                  }
                  r={
                    activeTool === 'path-eraser'
                      ? Math.max(12, toolOptions.eraserSize || 20)
                      : isSymbolismTool(activeTool)
                        ? Math.max(36, toolOptions.liquifyRadius)
                        : Math.max(12, toolOptions.liquifyRadius)
                  }
                  fill={
                    activeTool === 'path-eraser'
                      ? 'rgba(244, 63, 94, 0.08)'
                      : isSymbolismTool(activeTool)
                        ? 'rgba(56, 189, 248, 0.08)'
                        : 'rgba(168, 85, 247, 0.1)'
                  }
                  stroke={
                    activeTool === 'path-eraser'
                      ? '#F43F5E'
                      : isSymbolismTool(activeTool)
                        ? '#38BDF8'
                        : '#A855F7'
                  }
                  strokeWidth={1.4 / view.zoom}
                  strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                  pointerEvents="none"
                />
              )}

            {/* Live Repeat Radial/Mirror Guides on Selected Repeat Groups */}
            {!view.presentationMode &&
              selectedObjects.map((so) => {
                if (so.type !== 'group' || !so.repeatMode || so.repeatMode === 'none') return null;
                if (so.repeatMode === 'radial') {
                  const r = so.repeatRadius ?? 120;
                  const rcx = so.x + so.width / 2;
                  const rcy = so.y + so.height / 2;
                  return (
                    <circle
                      key={`rep_g_${so.id}`}
                      cx={rcx}
                      cy={rcy}
                      r={r}
                      fill="none"
                      stroke="#38BDF8"
                      strokeOpacity={0.65}
                      strokeWidth={1.25 / view.zoom}
                      strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                      pointerEvents="none"
                    />
                  );
                }
                if (so.repeatMode === 'mirror') {
                  const axisX = so.x + so.width + (so.repeatMirrorGap ?? 24) / 2;
                  return (
                    <line
                      key={`rep_m_${so.id}`}
                      x1={axisX}
                      y1={so.y - 24}
                      x2={axisX}
                      y2={so.y + so.height + 24}
                      stroke="#EC4899"
                      strokeWidth={1.4 / view.zoom}
                      strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                      pointerEvents="none"
                    />
                  );
                }
                return null;
              })}

            {drag.kind === 'freehand' && drag.points.length > 1 && (
              <polyline
                points={drag.points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#38BDF8"
                strokeWidth={2 / view.zoom}
                pointerEvents="none"
              />
            )}

            {(drag.kind === 'marquee' || drag.kind === 'anchor-marquee') && (
              <rect
                x={Math.min(drag.startWorld.x, drag.currWorld.x)}
                y={Math.min(drag.startWorld.y, drag.currWorld.y)}
                width={Math.abs(drag.currWorld.x - drag.startWorld.x)}
                height={Math.abs(drag.currWorld.y - drag.startWorld.y)}
                fill={drag.kind === 'anchor-marquee' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(56, 189, 248, 0.12)'}
                stroke={drag.kind === 'anchor-marquee' ? '#10B981' : '#38BDF8'}
                strokeWidth={1.2 / view.zoom}
                pointerEvents="none"
              />
            )}

            {drag.kind === 'lasso' && drag.points.length > 1 && (
              <polyline
                points={drag.points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="rgba(56, 189, 248, 0.1)"
                stroke="#38BDF8"
                strokeWidth={1.5 / view.zoom}
                strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                pointerEvents="none"
              />
            )}

            {drag.kind === 'knife' && (
              <line
                x1={drag.startWorld.x}
                y1={drag.startWorld.y}
                x2={drag.currWorld.x}
                y2={drag.currWorld.y}
                stroke="#F43F5E"
                strokeWidth={2 / view.zoom}
                strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                pointerEvents="none"
              />
            )}

            {/* Live Vector Brush Eraser Trail & Radius Cursor Ring */}
            {drag.kind === 'erase' && !drag.wholeObjectMode && drag.points.length > 0 && (
              <g pointerEvents="none">
                {drag.points.length > 1 && (
                  <polyline
                    points={drag.points.map((p) => `${p.x},${p.y}`).join(' ')}
                    fill="none"
                    stroke="rgba(244, 63, 94, 0.28)"
                    strokeWidth={drag.radius * 2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                <circle
                  cx={drag.points[drag.points.length - 1].x}
                  cy={drag.points[drag.points.length - 1].y}
                  r={drag.radius}
                  fill="rgba(244, 63, 94, 0.14)"
                  stroke="#F43F5E"
                  strokeWidth={1.4 / view.zoom}
                  strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                />
              </g>
            )}
            {drag.kind === 'none' && activeTool === 'eraser' && !view.presentationMode && (
              <circle
                cx={cursorWorld.x}
                cy={cursorWorld.y}
                r={Math.max(4, toolOptions.eraserSize ?? 16)}
                fill="rgba(244, 63, 94, 0.08)"
                stroke="#F43F5E"
                strokeWidth={1.3 / view.zoom}
                strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                pointerEvents="none"
              />
            )}

            {/* Add-Anchor Segment Snap Hover Preview */}
            {drag.kind === 'none' && activeTool === 'add-anchor' && addAnchorHover && (
              <g pointerEvents="none">
                <circle
                  cx={addAnchorHover.wx}
                  cy={addAnchorHover.wy}
                  r={6.5 / view.zoom}
                  fill="rgba(56, 189, 248, 0.25)"
                  stroke="#38BDF8"
                  strokeWidth={1.6 / view.zoom}
                />
                <line
                  x1={addAnchorHover.wx - 3.5 / view.zoom}
                  y1={addAnchorHover.wy}
                  x2={addAnchorHover.wx + 3.5 / view.zoom}
                  y2={addAnchorHover.wy}
                  stroke="#FFFFFF"
                  strokeWidth={1.3 / view.zoom}
                />
                <line
                  x1={addAnchorHover.wx}
                  y1={addAnchorHover.wy - 3.5 / view.zoom}
                  x2={addAnchorHover.wx}
                  y2={addAnchorHover.wy + 3.5 / view.zoom}
                  stroke="#FFFFFF"
                  strokeWidth={1.3 / view.zoom}
                />
              </g>
            )}

            {/* Interactive Reflect Axis Preview */}
            {drag.kind === 'reflect-axis' && (() => {
              const ang = ((-Math.atan2(drag.axisEnd.y - drag.axisStart.y, drag.axisEnd.x - drag.axisStart.x) * 180) / Math.PI + 360) % 360;
              return (
                <g pointerEvents="none">
                  <line
                    x1={drag.axisStart.x}
                    y1={drag.axisStart.y}
                    x2={drag.axisEnd.x}
                    y2={drag.axisEnd.y}
                    stroke="#EC4899"
                    strokeWidth={2 / view.zoom}
                    strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                  />
                  <circle cx={drag.axisStart.x} cy={drag.axisStart.y} r={4.5 / view.zoom} fill="#EC4899" stroke="#FFFFFF" strokeWidth={1.4 / view.zoom} />
                  <circle cx={drag.axisEnd.x} cy={drag.axisEnd.y} r={4.5 / view.zoom} fill="#FFFFFF" stroke="#EC4899" strokeWidth={1.8 / view.zoom} />
                  <text
                    x={drag.axisEnd.x + 8 / view.zoom}
                    y={drag.axisEnd.y - 8 / view.zoom}
                    fill="#F472B6"
                    fontSize={10 / view.zoom}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight={600}
                  >
                    Mirror {ang.toFixed(0)}°
                  </text>
                </g>
              );
            })()}

            {/* Interactive Gradient Draw Vector Preview */}
            {drag.kind === 'gradient-draw' && drag.hasDragged && (
              <g pointerEvents="none">
                <line
                  x1={drag.startWorld.x}
                  y1={drag.startWorld.y}
                  x2={drag.currWorld.x}
                  y2={drag.currWorld.y}
                  stroke="#F59E0B"
                  strokeWidth={2.2 / view.zoom}
                  strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                />
                <circle cx={drag.startWorld.x} cy={drag.startWorld.y} r={5 / view.zoom} fill="#FFFFFF" stroke="#F59E0B" strokeWidth={1.8 / view.zoom} />
                <circle cx={drag.currWorld.x} cy={drag.currWorld.y} r={5 / view.zoom} fill="#F59E0B" stroke="#FFFFFF" strokeWidth={1.8 / view.zoom} />
              </g>
            )}

            {/* Variable Width Profile Node Indicators */}
            {activeTool === 'width' &&
              !view.presentationMode &&
              selectedObjects
                .filter((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text')
                .map((obj) => {
                  const pd = obj.pathData ?? shapeToPathData(obj);
                  const pts = pd.points;
                  if (pts.length < 2) return null;
                  const profile = obj.stroke.widthProfile?.length
                    ? obj.stroke.widthProfile
                    : [{ t: 0, scale: 1 }, { t: 0.5, scale: 1 }, { t: 1, scale: 1 }];
                  return (
                    <g key={`wp_${obj.id}`} pointerEvents="none">
                      <path
                        d={pathDataToSvgD(pd)}
                        transform={getObjectOverlayTransform(obj)}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth={1.4 / view.zoom}
                        strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                      />
                      {profile.map((wp, idx) => {
                        const segTotal = Math.max(1, pd.closed ? pts.length : pts.length - 1);
                        const scaled = Math.max(0, Math.min(0.9999, wp.t)) * segTotal;
                        const sIdx = Math.min(segTotal - 1, Math.floor(scaled));
                        const frac = scaled - sIdx;
                        const p0 = pts[sIdx];
                        const p1 = pts[(sIdx + 1) % pts.length] ?? p0;
                        const local = {
                          x: p0.x + (p1.x - p0.x) * frac,
                          y: p0.y + (p1.y - p0.y) * frac,
                        };
                        const wPt = objectLocalToWorld(obj, local);
                        return (
                          <circle
                            key={`wp_n_${idx}`}
                            cx={wPt.x}
                            cy={wPt.y}
                            r={Math.max(3.5, Math.min(7, 3.5 + wp.scale)) / view.zoom}
                            fill="#F59E0B"
                            stroke="#FFFFFF"
                            strokeWidth={1.5 / view.zoom}
                          />
                        );
                      })}
                    </g>
                  );
                })}

            {/* Selection Bounding Box & Transform Handles */}
            {view.showEdges && !view.presentationMode && selectionBounds && activeTool !== 'direct-select' && (
              <g>
                <rect
                  x={selectionBounds.x}
                  y={selectionBounds.y}
                  width={selectionBounds.width}
                  height={selectionBounds.height}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={1.5 / view.zoom}
                  pointerEvents="none"
                />
                {/* Rotation Handle */}
                <line
                  x1={selectionBounds.x + selectionBounds.width / 2}
                  y1={selectionBounds.y}
                  x2={selectionBounds.x + selectionBounds.width / 2}
                  y2={selectionBounds.y - 24 / view.zoom}
                  stroke="#38BDF8"
                  strokeWidth={1.2 / view.zoom}
                />
                <circle
                  cx={selectionBounds.x + selectionBounds.width / 2}
                  cy={selectionBounds.y - 24 / view.zoom}
                  r={(isTouchLayout ? 9 : 5.5) / view.zoom}
                  fill="#FFFFFF"
                  stroke="#0284C7"
                  strokeWidth={2 / view.zoom}
                  style={{ cursor: 'grab' }}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    e.stopPropagation();
                    const center = {
                      x: selectionBounds.x + selectionBounds.width / 2,
                      y: selectionBounds.y + selectionBounds.height / 2,
                    };
                    const w = clientToWorld(e.clientX, e.clientY);
                    const startAngle = (Math.atan2(w.y - center.y, w.x - center.x) * 180) / Math.PI;
                    const origRotations: Record<string, number> = {};
                    selectedObjects.forEach((o) => {
                      origRotations[o.id] = o.rotation || 0;
                    });
                    setDrag({
                      kind: 'rotate',
                      center,
                      startAngle,
                      origRotations,
                      rotatingBox: { ...selectionBounds },
                    });
                  }}
                />
                {/* 8 Resize Handles */}
                {[
                  { id: 'nw', x: selectionBounds.x, y: selectionBounds.y, cursor: 'nwse-resize' },
                  { id: 'n', x: selectionBounds.x + selectionBounds.width / 2, y: selectionBounds.y, cursor: 'ns-resize' },
                  { id: 'ne', x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y, cursor: 'nesw-resize' },
                  { id: 'e', x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y + selectionBounds.height / 2, cursor: 'ew-resize' },
                  { id: 'se', x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y + selectionBounds.height, cursor: 'nwse-resize' },
                  { id: 's', x: selectionBounds.x + selectionBounds.width / 2, y: selectionBounds.y + selectionBounds.height, cursor: 'ns-resize' },
                  { id: 'sw', x: selectionBounds.x, y: selectionBounds.y + selectionBounds.height, cursor: 'nesw-resize' },
                  { id: 'w', x: selectionBounds.x, y: selectionBounds.y + selectionBounds.height / 2, cursor: 'ew-resize' },
                ].map((h) => {
                  const sz = (isTouchLayout ? 14 : 8) / view.zoom;
                  return (
                    <rect
                      key={h.id}
                      x={h.x - sz / 2}
                      y={h.y - sz / 2}
                      width={sz}
                      height={sz}
                      rx={1.5 / view.zoom}
                      fill="#FFFFFF"
                      stroke="#0284C7"
                      strokeWidth={1.5 / view.zoom}
                      style={{ cursor: h.cursor }}
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' && e.button !== 0) return;
                        e.stopPropagation();
                        const w = clientToWorld(e.clientX, e.clientY);
                        const origObjects: Record<string, VectorObject> = {};
                        const captureRecursive = (item: VectorObject) => {
                          origObjects[item.id] = structuredClone(item);
                          if (item.type === 'group' && item.childrenIds) {
                            for (const cid of item.childrenIds) {
                              const child = doc.objects[cid];
                              if (child) captureRecursive(child);
                            }
                          }
                        };
                        selectedObjects.forEach((o) => captureRecursive(o));
                        setDrag({
                          kind: 'resize',
                          handle: h.id,
                          startWorld: w,
                          origBox: { ...selectionBounds },
                          rootIds: selectedObjects.map((o) => o.id),
                          origObjects,
                        });
                      }}
                    />
                  );
                })}
                {/* Adobe Illustrator Signature Point/Area Type Lollipop Handle & Red Overset [+] Indicator */}
                {selectedObjects.length === 1 &&
                  selectedObjects[0].type === 'text' &&
                  !selectedObjects[0].textOnPathData &&
                  editingTextId !== selectedObjects[0].id &&
                  (() => {
                    const txtObj = selectedObjects[0];
                    const isArea = txtObj.textBoxMode === 'area';
                    const midY = selectionBounds.y + selectionBounds.height / 2;
                    const stalkX1 = selectionBounds.x + selectionBounds.width;
                    const stalkX2 = stalkX1 + 18 / view.zoom;
                    const knobR = (isTouchLayout ? 7.5 : 5) / view.zoom;
                    const overflow = measureTextFrameOverflow(txtObj);
                    return (
                      <g>
                        <line
                          x1={stalkX1}
                          y1={midY}
                          x2={stalkX2}
                          y2={midY}
                          stroke="#0284C7"
                          strokeWidth={1.3 / view.zoom}
                          pointerEvents="none"
                        />
                        <circle
                          cx={stalkX2}
                          cy={midY}
                          r={knobR}
                          fill={isArea ? '#0284C7' : '#FFFFFF'}
                          stroke="#0284C7"
                          strokeWidth={1.6 / view.zoom}
                          style={{ cursor: 'pointer' }}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            const nextMode: 'point' | 'area' = isArea ? 'point' : 'area';
                            const patch = convertTextObjectMode(txtObj, nextMode);
                            onCommitDoc((draft) => {
                              const t = draft.objects[txtObj.id];
                              if (t) Object.assign(t, patch);
                            }, nextMode === 'area' ? 'Convert to Area Type' : 'Convert to Point Type');
                            onSetStatus(
                              nextMode === 'area'
                                ? 'Converted to Area Type (drag handles to reflow text)'
                                : 'Converted to Point Type (drag handles to scale font)'
                            );
                          }}
                        >
                          <title>
                            {isArea
                              ? 'Area Type (wraps text) — click to convert to Point Type'
                              : 'Point Type (scales font) — click to convert to Area Type'}
                          </title>
                        </circle>
                        {isArea && overflow.isOverset && (
                          <g
                            style={{ cursor: 'pointer' }}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              const nextH = computeAutoFitTextBoxHeight(txtObj);
                              onCommitDoc((draft) => {
                                const t = draft.objects[txtObj.id];
                                if (t) t.height = nextH;
                              }, 'Auto-Fit Text Frame');
                              onSetStatus('Auto-fitted text frame height to show all text');
                            }}
                          >
                            <title>Overset text — click to auto-fit frame height</title>
                            <rect
                              x={selectionBounds.x + selectionBounds.width - 7 / view.zoom}
                              y={selectionBounds.y + selectionBounds.height - 7 / view.zoom}
                              width={14 / view.zoom}
                              height={14 / view.zoom}
                              rx={2 / view.zoom}
                              fill="#E11D48"
                              stroke="#FFFFFF"
                              strokeWidth={1.2 / view.zoom}
                            />
                            <text
                              x={selectionBounds.x + selectionBounds.width}
                              y={selectionBounds.y + selectionBounds.height + 3.5 / view.zoom}
                              textAnchor="middle"
                              fill="#FFFFFF"
                              fontSize={11 / view.zoom}
                              fontWeight={700}
                              pointerEvents="none"
                            >
                              +
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })()}
                {/* Free-Transform Edge Shear Diamonds (N / E / S / W) */}
                {activeTool === 'free-transform' &&
                  (
                    [
                      {
                        edge: 'n' as const,
                        x: selectionBounds.x + selectionBounds.width / 2,
                        y: selectionBounds.y - 12 / view.zoom,
                        cursor: 'ew-resize',
                      },
                      {
                        edge: 's' as const,
                        x: selectionBounds.x + selectionBounds.width / 2,
                        y: selectionBounds.y + selectionBounds.height + 12 / view.zoom,
                        cursor: 'ew-resize',
                      },
                      {
                        edge: 'w' as const,
                        x: selectionBounds.x - 12 / view.zoom,
                        y: selectionBounds.y + selectionBounds.height / 2,
                        cursor: 'ns-resize',
                      },
                      {
                        edge: 'e' as const,
                        x: selectionBounds.x + selectionBounds.width + 12 / view.zoom,
                        y: selectionBounds.y + selectionBounds.height / 2,
                        cursor: 'ns-resize',
                      },
                    ]
                  ).map((sh) => {
                    const ds = (isTouchLayout ? 10 : 6) / view.zoom;
                    return (
                      <polygon
                        key={`shear_${sh.edge}`}
                        points={`${sh.x},${sh.y - ds} ${sh.x + ds},${sh.y} ${sh.x},${sh.y + ds} ${sh.x - ds},${sh.y}`}
                        fill="#0EA5E9"
                        stroke="#FFFFFF"
                        strokeWidth={1.3 / view.zoom}
                        style={{ cursor: sh.cursor }}
                        onPointerDown={(e) => {
                          if (e.pointerType === 'mouse' && e.button !== 0) return;
                          e.stopPropagation();
                          const w = clientToWorld(e.clientX, e.clientY);
                          const origObjects: Record<string, { skewX: number; skewY: number }> = {};
                          selectedObjects.forEach((o) => {
                            origObjects[o.id] = { skewX: o.skewX || 0, skewY: o.skewY || 0 };
                          });
                          setDrag({
                            kind: 'shear',
                            edge: sh.edge,
                            startWorld: w,
                            origBox: { ...selectionBounds },
                            rootIds: selectedObjects.map((o) => o.id),
                            origObjects,
                          });
                        }}
                      >
                        <title>Drag to Shear Skew (Hold Shift for 5° snap)</title>
                      </polygon>
                    );
                  })}
              </g>
            )}

            {/* Dynamic Live Shape Widgets (Corner Radius, Polygon Sides, Star Inner/Points, Radial Repeat Radius) */}
            {!view.presentationMode &&
              selectedObjects.length === 1 &&
              !selectedObjects[0].locked &&
              (activeTool === 'select' ||
                activeTool === 'direct-select' ||
                activeTool === 'rounded-rect' ||
                activeTool === 'corner-radius' ||
                activeTool === 'polygon' ||
                activeTool === 'star') && (() => {
                const obj = selectedObjects[0];
                const dotR = (isTouchLayout ? 7.5 : 4.6) / view.zoom;
                const dSize = (isTouchLayout ? 8.5 : 5.2) / view.zoom;
                const renderDiamond = (
                  key: string,
                  pt: Point2D,
                  color: string,
                  title: string,
                  onDown: (e: React.PointerEvent<SVGPolygonElement>) => void
                ) => (
                  <polygon
                    key={key}
                    points={`${pt.x},${pt.y - dSize} ${pt.x + dSize},${pt.y} ${pt.x},${pt.y + dSize} ${pt.x - dSize},${pt.y}`}
                    fill="#FFFFFF"
                    stroke={color}
                    strokeWidth={1.7 / view.zoom}
                    style={{ cursor: 'ew-resize' }}
                    onPointerDown={onDown}
                  >
                    <title>{title}</title>
                  </polygon>
                );

                return (
                  <g>
                    {obj.type === 'rect' &&
                      getLiveCornerWidgetPositions(obj, view.zoom).map((cw) => (
                        <circle
                          key={`lc_${cw.key}`}
                          cx={cw.pos.x}
                          cy={cw.pos.y}
                          r={dotR}
                          fill="#FFFFFF"
                          stroke="#0EA5E9"
                          strokeWidth={1.7 / view.zoom}
                          style={{ cursor: 'nwse-resize' }}
                          onPointerDown={(e) => {
                            if (e.pointerType === 'mouse' && e.button !== 0) return;
                            e.stopPropagation();
                            const w = clientToWorld(e.clientX, e.clientY);
                            const curr = Math.round(Math.max(obj.rx || 0, obj.ry || 0));
                            setDrag({
                              kind: 'live-widget',
                              widget: 'corner',
                              objId: obj.id,
                              corner: cw.key,
                              startWorld: w,
                              startVal: curr,
                              currVal: curr,
                              hudPos: cw.pos,
                              changed: false,
                            });
                          }}
                        >
                          <title>Drag to round all corners (Alt+drag for single corner)</title>
                        </circle>
                      ))}

                    {obj.type === 'polygon' && (() => {
                      const pt = getPolygonSidesWidgetPosition(obj, view.zoom);
                      const startVal = Math.max(3, obj.sides ?? 6);
                      return renderDiamond(
                        'poly_sides_w',
                        pt,
                        '#10B981',
                        `Drag left/right to adjust polygon sides (${startVal})`,
                        (e) => {
                          if (e.pointerType === 'mouse' && e.button !== 0) return;
                          e.stopPropagation();
                          const w = clientToWorld(e.clientX, e.clientY);
                          setDrag({
                            kind: 'live-widget',
                            widget: 'poly-sides',
                            objId: obj.id,
                            startWorld: w,
                            startVal,
                            currVal: startVal,
                            hudPos: pt,
                            changed: false,
                          });
                        }
                      );
                    })()}

                    {obj.type === 'star' && (() => {
                      const innerPt = getStarInnerRadiusWidgetPosition(obj);
                      const spikesPt = getStarSpikesWidgetPosition(obj, view.zoom);
                      const startInner = obj.innerRadiusRatio ?? 0.45;
                      const startSpikes = Math.max(3, obj.spikes ?? 5);
                      return (
                        <>
                          {renderDiamond(
                            'star_inner_w',
                            innerPt,
                            '#F59E0B',
                            `Drag radially to adjust star inner radius (${Math.round(startInner * 100)}%)`,
                            (e) => {
                              if (e.pointerType === 'mouse' && e.button !== 0) return;
                              e.stopPropagation();
                              const w = clientToWorld(e.clientX, e.clientY);
                              setDrag({
                                kind: 'live-widget',
                                widget: 'star-inner',
                                objId: obj.id,
                                startWorld: w,
                                startVal: startInner,
                                currVal: startInner,
                                hudPos: innerPt,
                                changed: false,
                              });
                            }
                          )}
                          {renderDiamond(
                            'star_spikes_w',
                            spikesPt,
                            '#10B981',
                            `Drag left/right to adjust star points (${startSpikes})`,
                            (e) => {
                              if (e.pointerType === 'mouse' && e.button !== 0) return;
                              e.stopPropagation();
                              const w = clientToWorld(e.clientX, e.clientY);
                              setDrag({
                                kind: 'live-widget',
                                widget: 'star-spikes',
                                objId: obj.id,
                                startWorld: w,
                                startVal: startSpikes,
                                currVal: startSpikes,
                                hudPos: spikesPt,
                                changed: false,
                              });
                            }
                          )}
                        </>
                      );
                    })()}

                    {obj.type === 'group' && obj.repeatMode === 'radial' && (() => {
                      const rPt = getRepeatRadiusWidgetPosition(obj);
                      const startR = Math.round(obj.repeatRadius ?? Math.max(obj.width, obj.height) * 0.6);
                      return renderDiamond(
                        'repeat_radius_w',
                        rPt,
                        '#A855F7',
                        `Drag radially to resize live repeat radius (${startR}px)`,
                        (e) => {
                          if (e.pointerType === 'mouse' && e.button !== 0) return;
                          e.stopPropagation();
                          const w = clientToWorld(e.clientX, e.clientY);
                          setDrag({
                            kind: 'live-widget',
                            widget: 'repeat-radius',
                            objId: obj.id,
                            startWorld: w,
                            startVal: startR,
                            currVal: startR,
                            hudPos: rPt,
                            changed: false,
                          });
                        }
                      );
                    })()}

                    {drag.kind === 'live-widget' && (() => {
                      const text =
                        drag.widget === 'corner'
                          ? `R: ${drag.currVal}px`
                          : drag.widget === 'poly-sides'
                            ? `Sides: ${drag.currVal}`
                            : drag.widget === 'star-inner'
                              ? `Inner: ${Math.round(drag.currVal * 100)}%`
                              : drag.widget === 'star-spikes'
                                ? `Points: ${drag.currVal}`
                                : `Radius: ${drag.currVal}px`;
                      const bx = drag.hudPos.x + 12 / view.zoom;
                      const by = drag.hudPos.y - 24 / view.zoom;
                      const bw = (text.length * 6.4 + 14) / view.zoom;
                      const bh = 18 / view.zoom;
                      return (
                        <g pointerEvents="none">
                          <rect
                            x={bx}
                            y={by}
                            width={bw}
                            height={bh}
                            rx={4 / view.zoom}
                            fill="#0F172A"
                            fillOpacity={0.92}
                            stroke="#38BDF8"
                            strokeWidth={1 / view.zoom}
                          />
                          <text
                            x={bx + 7 / view.zoom}
                            y={by + 12.5 / view.zoom}
                            fill="#F8FAFC"
                            fontSize={10 / view.zoom}
                            fontFamily="JetBrains Mono, monospace"
                            fontWeight={600}
                          >
                            {text}
                          </text>
                        </g>
                      );
                    })()}
                  </g>
                );
              })()}

            <CanvasStatusOverlays
              doc={doc}
              zoom={view.zoom}
              presentationMode={view.presentationMode}
              gamutWarningIds={gamutWarningIds}
              collabPeers={collabPeers}
            />

            {/* Free Distort 4-Corner Perspective Quad Overlay */}
            {activeTool === 'free-distort' && selectionBounds && !view.presentationMode && (() => {
              const singleDistorted = selectedObjects.length === 1 ? selectedObjects[0].freeDistort : undefined;
              const quad: FreeDistortQuad =
                drag.kind === 'free-distort'
                  ? drag.currQuad
                  : singleDistorted
                    ? singleDistorted.quad
                    : {
                        tl: { x: selectionBounds.x, y: selectionBounds.y },
                        tr: { x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y },
                        br: { x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y + selectionBounds.height },
                        bl: { x: selectionBounds.x, y: selectionBounds.y + selectionBounds.height },
                      };
              const hs = (isTouchLayout ? 10 : 6.5) / view.zoom;
              const startCornerDrag = (corner: 'tl' | 'tr' | 'br' | 'bl', e: React.PointerEvent<SVGRectElement>) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.stopPropagation();
                const origWorldPaths: Record<string, PathData> = {};
                const addObjPath = (o: VectorObject) => {
                  if (o.locked || o.type === 'group' || o.type === 'image' || o.type === 'text') return;
                  const pd = o.pathData ?? shapeToPathData(o);
                  const rad = ((o.rotation || 0) * Math.PI) / 180;
                  const cos = Math.cos(rad);
                  const sin = Math.sin(rad);
                  const cx = o.x + o.width / 2;
                  const cy = o.y + o.height / 2;
                  const toW = (lx: number, ly: number) => {
                    const rx = o.x + lx - cx;
                    const ry = o.y + ly - cy;
                    return { x: cx + rx * cos - ry * sin, y: cy + rx * sin + ry * cos };
                  };
                  origWorldPaths[o.id] = {
                    closed: pd.closed,
                    points: pd.points.map((p) => {
                      const wp = toW(p.x, p.y);
                      const inW = p.inHandle ? toW(p.x + p.inHandle.dx, p.y + p.inHandle.dy) : null;
                      const outW = p.outHandle ? toW(p.x + p.outHandle.dx, p.y + p.outHandle.dy) : null;
                      return {
                        ...p,
                        x: wp.x,
                        y: wp.y,
                        inHandle: inW ? { dx: inW.x - wp.x, dy: inW.y - wp.y } : undefined,
                        outHandle: outW ? { dx: outW.x - wp.x, dy: outW.y - wp.y } : undefined,
                      };
                    }),
                  };
                };
                selectedObjects.forEach((o) => {
                  if (o.type === 'group' && o.childrenIds) {
                    o.childrenIds.forEach((cid) => {
                      const c = doc.objects[cid];
                      if (c) addObjPath(c);
                    });
                  } else {
                    addObjPath(o);
                  }
                });
                if (Object.keys(origWorldPaths).length === 0) {
                  onSetStatus('Select a vector path or shape to apply Free Distort');
                  return;
                }
                setDrag({
                  kind: 'free-distort',
                  corner,
                  origBounds: { ...selectionBounds },
                  origQuad: { ...quad },
                  currQuad: { ...quad },
                  origWorldPaths,
                  changed: false,
                });
              };
              const corners: Array<{ key: 'tl' | 'tr' | 'br' | 'bl'; pt: Point2D }> = [
                { key: 'tl', pt: quad.tl },
                { key: 'tr', pt: quad.tr },
                { key: 'br', pt: quad.br },
                { key: 'bl', pt: quad.bl },
              ];
              return (
                <g>
                  <polygon
                    points={`${quad.tl.x},${quad.tl.y} ${quad.tr.x},${quad.tr.y} ${quad.br.x},${quad.br.y} ${quad.bl.x},${quad.bl.y}`}
                    fill="rgba(14, 165, 233, 0.05)"
                    stroke="#0EA5E9"
                    strokeWidth={1.5 / view.zoom}
                    strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                    pointerEvents="none"
                  />
                  {corners.map(({ key, pt }) => (
                    <rect
                      key={`fd_${key}`}
                      x={pt.x - hs}
                      y={pt.y - hs}
                      width={hs * 2}
                      height={hs * 2}
                      rx={1.5 / view.zoom}
                      fill="#FFFFFF"
                      stroke="#0EA5E9"
                      strokeWidth={1.6 / view.zoom}
                      style={{ cursor: 'crosshair' }}
                      onPointerDown={(e) => startCornerDrag(key, e)}
                    >
                      <title>Drag corner independently to Free Distort perspective</title>
                    </rect>
                  ))}
                </g>
              );
            })()}

            {/* Direct Selection, Corner Radius Widgets & Interactive Anchor Smooth Handles */}
            {(activeTool === 'direct-select' ||
              activeTool === 'delete-anchor' ||
              activeTool === 'convert-anchor' ||
              activeTool === 'add-anchor' ||
              activeTool === 'corner-radius' ||
              activeTool === 'smooth') &&
              selectedObjects
                .filter((obj) => obj.type !== 'group' && obj.type !== 'image' && obj.type !== 'text')
                .map((obj) => {
                const pd = obj.pathData ?? shapeToPathData(obj);
                const r = (isTouchLayout ? 8 : 4.5) / view.zoom;
                const pOff = getParentWorldOffset(obj);
                const ox = pOff.x + obj.x;
                const oy = pOff.y + obj.y;
                const cornerOffsetPx = Math.min(20 / view.zoom, Math.max(10 / view.zoom, Math.min(obj.width, obj.height) * 0.14));
                return (
                  <g key={`anchors_${obj.id}`}>
                    <path
                      d={pathDataToSvgD(pd)}
                      transform={getObjectOverlayTransform(obj)}
                      fill="none"
                      stroke={activeTool === 'smooth' ? '#10B981' : activeTool === 'corner-radius' ? '#F59E0B' : '#38BDF8'}
                      strokeWidth={1.5 / view.zoom}
                      pointerEvents="none"
                    />
                    {pd.points.map((pt, idx) => {
                      const wPt = objectLocalToWorld(obj, pt);
                      const wx = wPt.x;
                      const wy = wPt.y;
                      const inW = pt.inHandle
                        ? objectLocalToWorld(obj, { x: pt.x + pt.inHandle.dx, y: pt.y + pt.inHandle.dy })
                        : null;
                      const outW = pt.outHandle
                        ? objectLocalToWorld(obj, { x: pt.x + pt.outHandle.dx, y: pt.y + pt.outHandle.dy })
                        : null;
                      const isSel =
                        (selectedAnchor?.objId === obj.id && selectedAnchor?.pointIndex === idx) ||
                        selectedAnchors.some((a) => a.objId === obj.id && a.pointIndex === idx);
                      const cornerInfo =
                        (activeTool === 'corner-radius' || activeTool === 'direct-select') &&
                        obj.type !== 'ellipse'
                          ? computeAnchorCornerInfo(pd, idx)
                          : null;
                      const cornerDirWorld = cornerInfo
                        ? (() => {
                            const bEnd = objectLocalToWorld(obj, {
                              x: pt.x + cornerInfo.bisector.x,
                              y: pt.y + cornerInfo.bisector.y,
                            });
                            const len = Math.hypot(bEnd.x - wx, bEnd.y - wy) || 1;
                            return { x: (bEnd.x - wx) / len, y: (bEnd.y - wy) / len };
                          })()
                        : null;

                      const buildOrigMap = () => {
                        const origMap: Record<string, VectorObject> = {};
                        selectedObjects.forEach((so) => {
                          origMap[so.id] = structuredClone(so);
                        });
                        origMap[obj.id] = structuredClone(obj);
                        return origMap;
                      };
                      return (
                        <g key={pt.id}>
                          {inW && (
                            <>
                              <line
                                x1={wx}
                                y1={wy}
                                x2={inW.x}
                                y2={inW.y}
                                stroke="#38BDF8"
                                strokeWidth={1 / view.zoom}
                              />
                              <circle
                                cx={inW.x}
                                cy={inW.y}
                                r={r * 0.85}
                                fill="#38BDF8"
                                stroke="#FFFFFF"
                                strokeWidth={1 / view.zoom}
                                style={{ cursor: 'pointer' }}
                                onPointerDown={(e) => {
                                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                                  e.stopPropagation();
                                  setDrag({
                                    kind: 'anchor-drag',
                                    objId: obj.id,
                                    pointIndex: idx,
                                    part: 'in',
                                    startWorld: clientToWorld(e.clientX, e.clientY),
                                    origObjects: buildOrigMap(),
                                  });
                                }}
                              />
                            </>
                          )}
                          {outW && (
                            <>
                              <line
                                x1={wx}
                                y1={wy}
                                x2={outW.x}
                                y2={outW.y}
                                stroke="#38BDF8"
                                strokeWidth={1 / view.zoom}
                              />
                              <circle
                                cx={outW.x}
                                cy={outW.y}
                                r={r * 0.85}
                                fill="#38BDF8"
                                stroke="#FFFFFF"
                                strokeWidth={1 / view.zoom}
                                style={{ cursor: 'pointer' }}
                                onPointerDown={(e) => {
                                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                                  e.stopPropagation();
                                  setDrag({
                                    kind: 'anchor-drag',
                                    objId: obj.id,
                                    pointIndex: idx,
                                    part: 'out',
                                    startWorld: clientToWorld(e.clientX, e.clientY),
                                    origObjects: buildOrigMap(),
                                  });
                                }}
                              />
                            </>
                          )}

                          {/* Live Corner Radius Circular Widget */}
                          {cornerInfo && cornerDirWorld && cornerInfo.eligible && cornerInfo.maxRadius >= 2 && (
                            <g
                              style={{ cursor: 'pointer' }}
                              onPointerDown={(e) => {
                                if (e.pointerType === 'mouse' && e.button !== 0) return;
                                e.stopPropagation();
                                const targetIndices = e.shiftKey || virtualShift
                                  ? [idx]
                                  : activeTool === 'corner-radius' && !(e.altKey || virtualAlt)
                                    ? pd.points.map((_, pIdx) => pIdx)
                                    : [idx];
                                setDrag({
                                  kind: 'corner-radius',
                                  objId: obj.id,
                                  objX: ox,
                                  objY: oy,
                                  pointIndices: targetIndices,
                                  basePath: structuredClone(pd),
                                  bisector: cornerDirWorld,
                                  anchorWorld: { x: wx, y: wy },
                                  radius: 0,
                                  maxRadius: cornerInfo.maxRadius,
                                  previewPath: structuredClone(pd),
                                });
                              }}
                            >
                              <circle
                                cx={wx + cornerDirWorld.x * cornerOffsetPx}
                                cy={wy + cornerDirWorld.y * cornerOffsetPx}
                                r={(isTouchLayout ? 7.5 : 4.5) / view.zoom}
                                fill="#FFFFFF"
                                stroke="#F59E0B"
                                strokeWidth={1.6 / view.zoom}
                              />
                              <circle
                                cx={wx + cornerDirWorld.x * cornerOffsetPx}
                                cy={wy + cornerDirWorld.y * cornerOffsetPx}
                                r={1.6 / view.zoom}
                                fill="#F59E0B"
                                pointerEvents="none"
                              />
                            </g>
                          )}

                          {/* Start Vertex (#1) origin indicator ring */}
                          {idx === 0 && (
                            <circle
                              cx={wx}
                              cy={wy}
                              r={r * 1.65}
                              fill="none"
                              stroke="#10B981"
                              strokeWidth={1.25 / view.zoom}
                              pointerEvents="none"
                            />
                          )}

                          {/* Selected Vertex outer focus halo */}
                          {isSel && (
                            <circle
                              cx={wx}
                              cy={wy}
                              r={r * 2.05}
                              fill="none"
                              stroke="#38BDF8"
                              strokeWidth={1.25 / view.zoom}
                              strokeDasharray={`${2.5 / view.zoom} ${2 / view.zoom}`}
                              pointerEvents="none"
                            />
                          )}

                          <rect
                            x={wx - r}
                            y={wy - r}
                            width={r * 2}
                            height={r * 2}
                            rx={activeTool === 'smooth' || pt.pointType === 'smooth' ? r : 0}
                            transform={pt.pointType === 'symmetric' && activeTool !== 'smooth' ? `rotate(45 ${wx} ${wy})` : undefined}
                            fill={
                              activeTool === 'smooth'
                                ? '#10B981'
                                : isSel
                                  ? '#0EA5E9'
                                  : '#FFFFFF'
                            }
                            stroke={
                              activeTool === 'smooth'
                                ? '#FFFFFF'
                                : isSel
                                  ? '#FFFFFF'
                                  : pt.pointType === 'symmetric'
                                    ? '#A855F7'
                                    : '#0284C7'
                            }
                            strokeWidth={1.5 / view.zoom}
                            style={{ cursor: activeTool === 'smooth' || activeTool === 'corner-radius' ? 'grab' : 'pointer' }}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              if (activeTool === 'direct-select' || activeTool === 'convert-anchor') {
                                const order: Array<AnchorPoint['pointType']> = ['corner', 'smooth', 'symmetric'];
                                const nextType = order[(order.indexOf(pt.pointType) + 1) % order.length];
                                setSelectedAnchor({ objId: obj.id, pointIndex: idx });
                                setSelectedAnchors([{ objId: obj.id, pointIndex: idx }]);
                                onUpdateSelectedVertex?.(obj.id, idx, { pointType: nextType });
                                onSetStatus(`Vertex #${idx + 1} converted to ${nextType}`);
                              }
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const clicked = { objId: obj.id, pointIndex: idx };
                              if (!selectedAnchors.some((a) => a.objId === obj.id && a.pointIndex === idx)) {
                                setSelectedAnchors([clicked]);
                              }
                              setSelectedAnchor(clicked);
                              setContextMenu({ x: e.clientX, y: e.clientY });
                            }}
                            onPointerDown={(e) => {
                              if (e.pointerType === 'mouse' && e.button !== 0) return;
                              e.stopPropagation();
                              const clicked = { objId: obj.id, pointIndex: idx };
                              if (e.shiftKey || virtualShift) {
                                const exists = selectedAnchors.some((a) => a.objId === obj.id && a.pointIndex === idx);
                                const next = exists
                                  ? selectedAnchors.filter((a) => !(a.objId === obj.id && a.pointIndex === idx))
                                  : [...selectedAnchors, clicked];
                                setSelectedAnchors(next);
                                setSelectedAnchor(next[0] ?? null);
                              } else {
                                if (!selectedAnchors.some((a) => a.objId === obj.id && a.pointIndex === idx)) {
                                  setSelectedAnchors([clicked]);
                                }
                                setSelectedAnchor(clicked);
                              }

                              if (activeTool === 'delete-anchor') {
                                onModifyAnchor('delete', obj.id, idx);
                                return;
                              }
                              if (activeTool === 'smooth' || activeTool === 'corner-radius' || activeTool === 'convert-anchor') {
                                const previewInit =
                                  activeTool === 'convert-anchor'
                                    ? structuredClone(pd)
                                    : applySmoothToAnchor(pd, idx, toolOptions.smoothTension);
                                setDrag({
                                  kind: 'anchor-smooth',
                                  objId: obj.id,
                                  objX: ox,
                                  objY: oy,
                                  pointIndex: idx,
                                  basePath: structuredClone(pd),
                                  anchorWorld: { x: wx, y: wy },
                                  previewPath: previewInit,
                                  outDx: previewInit.points[idx]?.outHandle?.dx ?? 0,
                                  outDy: previewInit.points[idx]?.outHandle?.dy ?? 0,
                                  hasDragged: false,
                                });
                                return;
                              }
                              setDrag({
                                kind: 'anchor-drag',
                                objId: obj.id,
                                pointIndex: idx,
                                part: 'point',
                                startWorld: clientToWorld(e.clientX, e.clientY),
                                origObjects: buildOrigMap(),
                              });
                            }}
                          />
                        </g>
                      );
                    })}
                  </g>
                );
              })}

            {/* Live Corner Widgets for selected Rectangle in Select mode */}
            {activeTool === 'select' &&
              !view.presentationMode &&
              selectedObjects.length === 1 &&
              selectedObjects[0].type === 'rect' &&
              (() => {
                const obj = selectedObjects[0];
                const maxR = Math.floor(Math.min(obj.width, obj.height) / 2);
                if (maxR < 4) return null;
                const curR = Math.max(0, Math.min(maxR, obj.rx ?? 0));
                const inset = Math.min(maxR, Math.max(curR, 14 / view.zoom));
                const cornerDefs = [
                  { id: 'tl', lx: 0, ly: 0, dx: 1, dy: 1 },
                  { id: 'tr', lx: obj.width, ly: 0, dx: -1, dy: 1 },
                  { id: 'br', lx: obj.width, ly: obj.height, dx: -1, dy: -1 },
                  { id: 'bl', lx: 0, ly: obj.height, dx: 1, dy: -1 },
                ];
                const widgetR = (isTouchLayout ? 6.5 : 4.2) / view.zoom;
                return (
                  <g>
                    {cornerDefs.map((c) => {
                      const cornerW = objectLocalToWorld(obj, { x: c.lx, y: c.ly });
                      const widgetW = objectLocalToWorld(obj, { x: c.lx + c.dx * inset, y: c.ly + c.dy * inset });
                      const dirLen = Math.hypot(widgetW.x - cornerW.x, widgetW.y - cornerW.y) || 1;
                      const dirW = {
                        x: ((widgetW.x - cornerW.x) / dirLen) * Math.SQRT2,
                        y: ((widgetW.y - cornerW.y) / dirLen) * Math.SQRT2,
                      };
                      return (
                        <g
                          key={`rect_cr_${c.id}`}
                          style={{ cursor: 'pointer' }}
                          onPointerDown={(e) => {
                            if (e.pointerType === 'mouse' && e.button !== 0) return;
                            e.stopPropagation();
                            setDrag({
                              kind: 'live-rect-corner',
                              objId: obj.id,
                              cornerX: cornerW.x,
                              cornerY: cornerW.y,
                              dirX: dirW.x,
                              dirY: dirW.y,
                              maxRadius: maxR,
                              radius: curR,
                            });
                          }}
                        >
                          <circle
                            cx={widgetW.x}
                            cy={widgetW.y}
                            r={widgetR}
                            fill="#FFFFFF"
                            stroke="#0284C7"
                            strokeWidth={1.5 / view.zoom}
                          />
                          <circle cx={widgetW.x} cy={widgetW.y} r={widgetR * 0.38} fill="#0284C7" pointerEvents="none" />
                        </g>
                      );
                    })}
                  </g>
                );
              })()}

            {/* Draggable Text-on-Path Start Offset Handle */}
            {!view.presentationMode &&
              selectedObjects.length === 1 &&
              selectedObjects[0].type === 'text' &&
              selectedObjects[0].textOnPathData &&
              selectedObjects[0].textOnPathData.points.length >= 2 &&
              (() => {
                const obj = selectedObjects[0];
                const pts = obj.textOnPathData!.points;
                const startPt = objectLocalToWorld(obj, pts[0]);
                const endPt = objectLocalToWorld(obj, pts[pts.length - 1]);
                const pct = Math.max(0, Math.min(85, obj.textPathStartOffset ?? 5));
                const t = pct / 100;
                const hx = startPt.x + (endPt.x - startPt.x) * t;
                const hy = startPt.y + (endPt.y - startPt.y) * t;
                const hr = (isTouchLayout ? 7.5 : 5) / view.zoom;
                return (
                  <g>
                    <line
                      x1={startPt.x}
                      y1={startPt.y}
                      x2={endPt.x}
                      y2={endPt.y}
                      stroke="rgba(245,158,11,0.45)"
                      strokeWidth={1 / view.zoom}
                      strokeDasharray={`${3 / view.zoom} ${3 / view.zoom}`}
                      pointerEvents="none"
                    />
                    <rect
                      x={hx - hr}
                      y={hy - hr}
                      width={hr * 2}
                      height={hr * 2}
                      transform={`rotate(45 ${hx} ${hy})`}
                      fill="#F59E0B"
                      stroke="#FFFFFF"
                      strokeWidth={1.6 / view.zoom}
                      style={{ cursor: 'ew-resize' }}
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' && e.button !== 0) return;
                        e.stopPropagation();
                        setDrag({
                          kind: 'text-path-offset',
                          objId: obj.id,
                          startPt,
                          endPt,
                          offsetPct: pct,
                        });
                      }}
                    />
                  </g>
                );
              })()}

            {/* Interactive On-Canvas Gradient & 2x2 Mesh Node Gizmos (surfaced in Select, Gradient, and Mesh tools) */}
            {(activeTool === 'gradient' || activeTool === 'mesh' || (activeTool === 'select' && selectedObjects.length === 1)) &&
              !view.presentationMode &&
              selectedObjects[0] &&
              (() => {
                const obj = selectedObjects[0];
                const handleR = (isTouchLayout ? 9 : 6) / view.zoom;

                if (obj.fill.type === 'mesh' && obj.fill.mesh?.nodes.length) {
                  const nodes = obj.fill.mesh.nodes;
                  const rows = Math.max(2, obj.fill.mesh.rows || Math.round(Math.sqrt(nodes.length)));
                  const cols = Math.max(2, obj.fill.mesh.cols || Math.ceil(nodes.length / rows));
                  const pts = nodes.map((n) => {
                    const wPt = objectLocalToWorld(obj, { x: n.xRatio * obj.width, y: n.yRatio * obj.height });
                    return {
                      ...n,
                      wx: wPt.x,
                      wy: wPt.y,
                    };
                  });
                  const wireSegments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
                  for (let r = 0; r < rows; r++) {
                    for (let c = 0; c < cols; c++) {
                      const idx = r * cols + c;
                      const p = pts[idx];
                      if (!p) continue;
                      if (c + 1 < cols && pts[idx + 1]) {
                        wireSegments.push({ x1: p.wx, y1: p.wy, x2: pts[idx + 1].wx, y2: pts[idx + 1].wy });
                      }
                      if (r + 1 < rows && pts[(r + 1) * cols + c]) {
                        const pDown = pts[(r + 1) * cols + c];
                        wireSegments.push({ x1: p.wx, y1: p.wy, x2: pDown.wx, y2: pDown.wy });
                      }
                    }
                  }
                  return (
                    <g>
                      {wireSegments.map((seg, sIdx) => (
                        <line
                          key={`mw_${sIdx}`}
                          x1={seg.x1}
                          y1={seg.y1}
                          x2={seg.x2}
                          y2={seg.y2}
                          stroke="#38BDF8"
                          strokeWidth={1.3 / view.zoom}
                          strokeDasharray={`${4 / view.zoom} ${3 / view.zoom}`}
                          pointerEvents="none"
                        />
                      ))}
                      {pts.map((n) => {
                        const isMeshActive = activeMeshNodeId === n.id;
                        const tOutPt = isMeshActive
                          ? objectLocalToWorld(obj, {
                              x: (n.xRatio + (n.txOut ?? 0.14)) * obj.width,
                              y: (n.yRatio + (n.tyOut ?? 0)) * obj.height,
                            })
                          : null;
                        const tInPt = isMeshActive
                          ? objectLocalToWorld(obj, {
                              x: (n.xRatio + (n.txIn ?? -0.14)) * obj.width,
                              y: (n.yRatio + (n.tyIn ?? 0)) * obj.height,
                            })
                          : null;
                        return (
                          <g key={n.id}>
                            {isMeshActive && tOutPt && tInPt && (
                              <>
                                <line x1={n.wx} y1={n.wy} x2={tOutPt.x} y2={tOutPt.y} stroke="#38BDF8" strokeWidth={1.2 / view.zoom} pointerEvents="none" />
                                <line x1={n.wx} y1={n.wy} x2={tInPt.x} y2={tInPt.y} stroke="#38BDF8" strokeWidth={1.2 / view.zoom} pointerEvents="none" />
                                <circle
                                  cx={tOutPt.x}
                                  cy={tOutPt.y}
                                  r={handleR * 0.7}
                                  fill="#38BDF8"
                                  stroke="#FFFFFF"
                                  strokeWidth={1.4 / view.zoom}
                                  style={{ cursor: 'crosshair' }}
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    setDrag({ kind: 'mesh-tangent', objId: obj.id, nodeId: n.id, tangent: 'out' });
                                  }}
                                />
                                <circle
                                  cx={tInPt.x}
                                  cy={tInPt.y}
                                  r={handleR * 0.7}
                                  fill="#38BDF8"
                                  stroke="#FFFFFF"
                                  strokeWidth={1.4 / view.zoom}
                                  style={{ cursor: 'crosshair' }}
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    setDrag({ kind: 'mesh-tangent', objId: obj.id, nodeId: n.id, tangent: 'in' });
                                  }}
                                />
                              </>
                            )}
                            {isMeshActive && (
                              <circle
                                cx={n.wx}
                                cy={n.wy}
                                r={handleR * 1.65}
                                fill="none"
                                stroke="#38BDF8"
                                strokeWidth={1.8 / view.zoom}
                                pointerEvents="none"
                              />
                            )}
                            <circle
                              cx={n.wx}
                              cy={n.wy}
                              r={handleR * 1.1}
                              fill={n.color}
                              fillOpacity={n.opacity ?? 0.9}
                              stroke={isMeshActive ? '#38BDF8' : '#FFFFFF'}
                              strokeWidth={2 / view.zoom}
                              style={{ cursor: 'move' }}
                              onPointerDown={(e) => {
                                if (e.pointerType === 'mouse' && e.button !== 0) return;
                                e.stopPropagation();
                                setActiveMeshNodeId(n.id);
                                setDrag({ kind: 'mesh-node', objId: obj.id, nodeId: n.id });
                              }}
                            />
                          </g>
                        );
                      })}
                    </g>
                  );
                }

                if (obj.fill.type !== 'gradient' || !obj.fill.gradientId || !doc.gradients[obj.fill.gradientId]) {
                  return null;
                }
                const grad = doc.gradients[obj.fill.gradientId];
                if (grad.type === 'freeform' && grad.freeformPoints?.length) {
                  return (
                    <g>
                      {grad.freeformPoints.map((fp) => {
                        const wPt = objectLocalToWorld(obj, { x: fp.xRatio * obj.width, y: fp.yRatio * obj.height });
                        return (
                          <g key={`ff_h_${fp.id}`}>
                            <circle
                              cx={wPt.x}
                              cy={wPt.y}
                              r={handleR * 1.5}
                              fill="none"
                              stroke="rgba(255,255,255,0.6)"
                              strokeWidth={1.2 / view.zoom}
                              strokeDasharray={`${3 / view.zoom} ${2 / view.zoom}`}
                              pointerEvents="none"
                            />
                            <circle
                              cx={wPt.x}
                              cy={wPt.y}
                              r={handleR * 1.05}
                              fill={fp.color}
                              stroke="#FFFFFF"
                              strokeWidth={2 / view.zoom}
                              style={{ cursor: 'move' }}
                              onPointerDown={(e) => {
                                if (e.pointerType === 'mouse' && e.button !== 0) return;
                                e.stopPropagation();
                                setDrag({ kind: 'freeform-point', gradientId: grad.id, pointId: fp.id, objId: obj.id });
                              }}
                            />
                          </g>
                        );
                      })}
                    </g>
                  );
                }
                if (grad.type === 'radial') {
                  const gCenterLocal = { x: (grad.cx ?? 0.5) * obj.width, y: (grad.cy ?? 0.5) * obj.height };
                  const gCenterW = objectLocalToWorld(obj, gCenterLocal);
                  const radPx = (grad.r ?? 0.65) * Math.max(obj.width, obj.height);
                  const radEdgeW = objectLocalToWorld(obj, { x: gCenterLocal.x + radPx, y: gCenterLocal.y });
                  const radWorld = Math.hypot(radEdgeW.x - gCenterW.x, radEdgeW.y - gCenterW.y);
                  return (
                    <g>
                      <circle
                        cx={gCenterW.x}
                        cy={gCenterW.y}
                        r={radWorld}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth={1.2 / view.zoom}
                        strokeDasharray={`${5 / view.zoom} ${3 / view.zoom}`}
                        pointerEvents="none"
                      />
                      <line x1={gCenterW.x} y1={gCenterW.y} x2={radEdgeW.x} y2={radEdgeW.y} stroke="#F59E0B" strokeWidth={1.5 / view.zoom} pointerEvents="none" />
                      <circle
                        cx={gCenterW.x}
                        cy={gCenterW.y}
                        r={handleR}
                        fill="#FFFFFF"
                        stroke="#F59E0B"
                        strokeWidth={2 / view.zoom}
                        style={{ cursor: 'move' }}
                        onPointerDown={(e) => {
                          if (e.pointerType === 'mouse' && e.button !== 0) return;
                          e.stopPropagation();
                          setDrag({
                            kind: 'gradient-gizmo',
                            gradientId: grad.id,
                            objId: obj.id,
                            handle: 'center',
                            origGradient: structuredClone(grad),
                          });
                        }}
                      />
                      <circle
                        cx={radEdgeW.x}
                        cy={radEdgeW.y}
                        r={handleR}
                        fill="#F59E0B"
                        stroke="#FFFFFF"
                        strokeWidth={2 / view.zoom}
                        style={{ cursor: 'ew-resize' }}
                        onPointerDown={(e) => {
                          if (e.pointerType === 'mouse' && e.button !== 0) return;
                          e.stopPropagation();
                          setDrag({
                            kind: 'gradient-gizmo',
                            gradientId: grad.id,
                            objId: obj.id,
                            handle: 'radius',
                            origGradient: structuredClone(grad),
                          });
                        }}
                      />
                    </g>
                  );
                }

                const rad = ((grad.angle ?? 0) * Math.PI) / 180;
                const centerW = objectLocalToWorld(obj, { x: obj.width / 2, y: obj.height / 2 });
                const halfSpan = Math.max(obj.width * Math.abs(obj.scaleX || 1), obj.height * Math.abs(obj.scaleY || 1)) * 0.45;
                const x1 = centerW.x - Math.cos(rad) * halfSpan;
                const y1 = centerW.y - Math.sin(rad) * halfSpan;
                const x2 = centerW.x + Math.cos(rad) * halfSpan;
                const y2 = centerW.y + Math.sin(rad) * halfSpan;
                return (
                  <g>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#F59E0B" strokeWidth={2 / view.zoom} pointerEvents="none" />
                    {grad.stops.map((s) => (
                      <circle
                        key={s.id}
                        cx={x1 + (x2 - x1) * s.offset}
                        cy={y1 + (y2 - y1) * s.offset}
                        r={handleR * 0.65}
                        fill={s.color}
                        stroke="#FFFFFF"
                        strokeWidth={1.3 / view.zoom}
                        pointerEvents="none"
                      />
                    ))}
                    <circle
                      cx={x1}
                      cy={y1}
                      r={handleR}
                      fill="#FFFFFF"
                      stroke="#F59E0B"
                      strokeWidth={2 / view.zoom}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' && e.button !== 0) return;
                        e.stopPropagation();
                        setDrag({
                          kind: 'gradient-gizmo',
                          gradientId: grad.id,
                          objId: obj.id,
                          handle: 'start',
                          origGradient: structuredClone(grad),
                        });
                      }}
                    />
                    <circle
                      cx={x2}
                      cy={y2}
                      r={handleR}
                      fill="#F59E0B"
                      stroke="#FFFFFF"
                      strokeWidth={2 / view.zoom}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' && e.button !== 0) return;
                        e.stopPropagation();
                        setDrag({
                          kind: 'gradient-gizmo',
                          gradientId: grad.id,
                          objId: obj.id,
                          handle: 'end',
                          origGradient: structuredClone(grad),
                        });
                      }}
                    />
                  </g>
                );
              })()}

            {/* Puppet Warp Pin Gizmos */}
            {!view.presentationMode &&
              selectedObjects.map((obj) => {
                if (!obj.puppetPins?.length) return null;
                const handleR = (isTouchLayout ? 9 : 6) / view.zoom;
                return (
                  <g key={`pw_pins_${obj.id}`}>
                    {obj.puppetPins.map((pin) => {
                      const wp = objectLocalToWorld(obj, { x: pin.x, y: pin.y });
                      const origWp = objectLocalToWorld(obj, { x: pin.origX, y: pin.origY });
                      return (
                        <g key={pin.id}>
                          <line
                            x1={origWp.x}
                            y1={origWp.y}
                            x2={wp.x}
                            y2={wp.y}
                            stroke="#F59E0B"
                            strokeWidth={1.2 / view.zoom}
                            strokeDasharray={`${3 / view.zoom} ${2 / view.zoom}`}
                            pointerEvents="none"
                          />
                          <circle
                            cx={wp.x}
                            cy={wp.y}
                            r={handleR * 1.15}
                            fill="#F59E0B"
                            stroke="#0F172A"
                            strokeWidth={2 / view.zoom}
                            style={{ cursor: 'move' }}
                            onPointerDown={(e) => {
                              if (e.pointerType === 'mouse' && e.button !== 0) return;
                              e.stopPropagation();
                              setDrag({ kind: 'puppet-pin', objId: obj.id, pinId: pin.id });
                            }}
                          />
                        </g>
                      );
                    })}
                  </g>
                );
              })}

            {/* Touch Type Active Letter Box */}
            {activeTool === 'touch-type' &&
              touchTypeTarget &&
              doc.objects[touchTypeTarget.objId] &&
              (() => {
                const tObj = doc.objects[touchTypeTarget.objId];
                const fs = tObj.fontSize ?? 24;
                const avgW = Math.max(8, fs * 0.56 + (tObj.letterSpacing ?? 0));
                const lt = tObj.letterTransforms?.find((l) => l.index === touchTypeTarget.charIndex);
                const lx = touchTypeTarget.charIndex * avgW + (lt?.dx ?? 0);
                const ly = lt?.dy ?? 0;
                const boxPt = objectLocalToWorld(tObj, { x: lx, y: ly });
                return (
                  <rect
                    x={boxPt.x}
                    y={boxPt.y}
                    width={avgW * (lt?.scale ?? 1)}
                    height={fs * 1.2 * (lt?.scale ?? 1)}
                    fill="rgba(56,189,248,0.12)"
                    stroke="#38BDF8"
                    strokeWidth={1.5 / view.zoom}
                    pointerEvents="none"
                  />
                );
              })()}
          </svg>

          {/* Interactive Artboard Header Bars with Single-Click PNG & SVG Quick Export */}
          {!view.presentationMode &&
            doc.artboards.map((ab) => {
              const isActive = ab.id === activeArtboard.id;
              const quickExportArtboard = async (fmt: 'png' | 'svg') => {
                const baseSlug =
                  ab.name
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, '') || 'artboard';
                const scopedDoc: VectorDocument = { ...doc, activeArtboardId: ab.id };
                try {
                  onSetStatus(`Exporting ${ab.name} as ${fmt.toUpperCase()}...`);
                  await exportDocument(scopedDoc, [], {
                    format: fmt,
                    scope: 'artboard',
                    scale: fmt === 'png' ? 2 : 1,
                    transparentBg: ab.background === 'transparent',
                    backgroundColor: ab.background === 'transparent' ? '#FFFFFF' : ab.background,
                    quality: 0.95,
                    filename: baseSlug,
                  });
                  onSetStatus(`Quick-exported ${baseSlug}.${fmt}`);
                } catch (err) {
                  onSetStatus(err instanceof Error ? err.message : `Failed to export ${fmt.toUpperCase()}`);
                }
              };

              return (
                <div
                  key={`ab_hdr_${ab.id}`}
                  data-testid={`artboard-header-${ab.id}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  style={{
                    left: ab.x - activeArtboard.x,
                    top: ab.y - activeArtboard.y - 6 / view.zoom,
                    transform: `translateY(-100%) scale(${1 / view.zoom})`,
                    transformOrigin: 'bottom left',
                  }}
                  className={`absolute pointer-events-auto flex items-center gap-1.5 px-1.5 py-0.5 rounded-xs border shadow-sm whitespace-nowrap select-none ${
                    isActive
                      ? 'bg-[var(--vm-bg-panel)]/95 border-sky-500/60 text-sky-300'
                      : 'bg-[var(--vm-bg-panel)]/90 border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!isActive) {
                        onMutateSilent((draft) => {
                          draft.activeArtboardId = ab.id;
                        });
                        onSetStatus(`Active artboard: ${ab.name}`);
                      }
                    }}
                    className="text-[11px] font-semibold hover:text-white transition-colors"
                    title="Select artboard"
                  >
                    {ab.name}
                  </button>
                  <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
                    {ab.width}×{ab.height}
                  </span>
                  <div className="h-3 w-px bg-[var(--vm-border)] mx-0.5" />
                  <button
                    type="button"
                    data-quick-export="png"
                    onClick={() => void quickExportArtboard('png')}
                    title="Quick Export PNG (2x)"
                    className="px-1.5 py-0.5 rounded-xs text-[10px] font-mono-tabular font-semibold bg-sky-500/15 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 transition-colors"
                  >
                    PNG
                  </button>
                  <button
                    type="button"
                    data-quick-export="svg"
                    onClick={() => void quickExportArtboard('svg')}
                    title="Quick Export SVG"
                    className="px-1.5 py-0.5 rounded-xs text-[10px] font-mono-tabular font-semibold bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 transition-colors"
                  >
                    SVG
                  </button>
                </div>
              );
            })}
        </div>
      </div>

      {/* Multi-level Group / Clipping Mask Isolation Mode Breadcrumb Bar */}
      {isolatedGroup && !view.presentationMode && (() => {
        const chain: VectorObject[] = [];
        let cur: VectorObject | undefined = isolatedGroup;
        const seen = new Set<string>();
        while (cur && !seen.has(cur.id)) {
          seen.add(cur.id);
          chain.unshift(cur);
          cur = cur.parentId ? doc.objects[cur.parentId] : undefined;
        }
        return (
          <div
            className="absolute z-30 flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950/92 border border-sky-500/40 text-xs text-slate-100 shadow-lg"
            style={{ left: rulerOffset + 12, top: rulerOffset + 10 }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                onSetIsolatedGroupId?.(null);
                setSelectedIds([]);
              }}
              className="text-sky-400 hover:underline font-medium"
            >
              Canvas
            </button>
            {chain.map((grp, idx) => (
              <React.Fragment key={grp.id}>
                <span className="text-slate-500">›</span>
                {idx < chain.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSetIsolatedGroupId?.(grp.id);
                      setSelectedIds([]);
                    }}
                    className="text-sky-300 hover:underline"
                  >
                    {grp.name}
                  </button>
                ) : (
                  <span className="font-semibold text-white">
                    {grp.isClippingMask ? `Clipping Group (${grp.name})` : grp.name}
                  </span>
                )}
              </React.Fragment>
            ))}
            <button
              type="button"
              onClick={() => {
                onSetIsolatedGroupId?.(null);
                setSelectedIds([]);
              }}
              className="ml-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300"
            >
              Exit (Esc)
            </button>
          </div>
        );
      })()}

      {/* Touch Type Quick Character Transform Mini-HUD */}
      {activeTool === 'touch-type' && touchTypeTarget && doc.objects[touchTypeTarget.objId] && !view.presentationMode && (() => {
        const tObj = doc.objects[touchTypeTarget.objId];
        const lt = tObj.letterTransforms?.find((l) => l.index === touchTypeTarget.charIndex);
        const charLabel = Array.from(tObj.text ?? '')[touchTypeTarget.charIndex] ?? '?';
        const patchChar = (delta: { scale?: number; rotate?: number; dy?: number }) => {
          onCommitDoc((draft) => {
            const target = draft.objects[tObj.id];
            if (!target) return;
            const list = [...(target.letterTransforms ?? [])];
            const idx = list.findIndex((item) => item.index === touchTypeTarget.charIndex);
            const base = idx >= 0 ? list[idx] : { index: touchTypeTarget.charIndex };
            const updated = { ...base, ...delta };
            if (idx >= 0) list[idx] = updated;
            else list.push(updated);
            target.letterTransforms = list;
          }, 'Touch Type Glyph Transform');
        };
        return (
          <div
            className="absolute z-30 bottom-4 left-1/2 -translate-x-1/2 bg-slate-950/92 border border-sky-500/40 rounded-md shadow-xl px-3 py-1.5 flex items-center gap-3 text-xs text-slate-200"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span className="font-semibold text-sky-300">Char #{touchTypeTarget.charIndex + 1} "{charLabel}"</span>
            <label className="flex items-center gap-1">
              <span className="text-[10px] text-slate-400">Scale</span>
              <input
                type="number"
                step={0.1}
                min={0.4}
                max={3}
                value={lt?.scale ?? 1}
                onChange={(e) => patchChar({ scale: Number(e.target.value) || 1 })}
                className="w-12 px-1 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono-tabular text-[11px]"
              />
            </label>
            <label className="flex items-center gap-1">
              <span className="text-[10px] text-slate-400">Rot°</span>
              <input
                type="number"
                step={5}
                min={-180}
                max={180}
                value={lt?.rotate ?? 0}
                onChange={(e) => patchChar({ rotate: Number(e.target.value) || 0 })}
                className="w-12 px-1 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono-tabular text-[11px]"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                onCommitDoc((draft) => {
                  const target = draft.objects[tObj.id];
                  if (target) {
                    target.letterTransforms = (target.letterTransforms ?? []).filter(
                      (item) => item.index !== touchTypeTarget.charIndex
                    );
                  }
                }, 'Reset Touch Type Glyph');
              }}
              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px]"
            >
              Reset
            </button>
          </div>
        );
      })()}

      {/* Floating Perspective Cube Plane Switcher HUD */}
      {perspSettings.mode !== 'off' && !view.presentationMode && (
        <PerspectivePlaneHud
          settings={perspSettings}
          rulerOffset={rulerOffset}
          onChange={(next) => setView((v) => ({ ...v, perspective: next }))}
        />
      )}

      {/* Floating Measure Action Card after measuring */}
      {activeTool === 'measure' && lastMeasure && drag.kind === 'none' && (
        <div
          className="absolute z-30 bottom-4 left-1/2 -translate-x-1/2 bg-slate-950/92 border border-amber-500/40 rounded-md shadow-xl px-3 py-1.5 flex items-center gap-3 text-xs text-slate-200"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {(() => {
            const dx = lastMeasure.end.x - lastMeasure.start.x;
            const dy = lastMeasure.end.y - lastMeasure.start.y;
            const dist = Math.hypot(dx, dy);
            const ang = ((-Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
            return (
              <>
                <span className="font-mono-tabular text-amber-300">
                  D: {pxToUnit(dist, doc.units)} {doc.units} ({Math.round(dist)} px) · ΔX {Math.round(dx)} · ΔY {Math.round(dy)} · {ang.toFixed(1)}°
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
                    const norm = normalizePathToOrigin({
                      closed: false,
                      points: [
                        { id: nextId(), x: lastMeasure.start.x, y: lastMeasure.start.y, pointType: 'corner' },
                        { id: nextId(), x: lastMeasure.end.x, y: lastMeasure.end.y, pointType: 'corner' },
                      ],
                    });
                    const dimLine = createVectorObject('path', layer.id, {
                      name: `Dimension (${Math.round(dist)}px)`,
                      x: norm.offsetX,
                      y: norm.offsetY,
                      width: norm.width,
                      height: norm.height,
                      pathData: norm.normalized,
                      fill: createDefaultFill({ type: 'none' }),
                      stroke: createDefaultStroke({
                        color: toolOptions.defaultStroke,
                        width: 1.5,
                        startArrow: 'arrow',
                        endArrow: 'arrow',
                      }),
                    });
                    const labelObj = createVectorObject('text', layer.id, {
                      name: 'Dimension Label',
                      x: Math.round((lastMeasure.start.x + lastMeasure.end.x) / 2 - 28),
                      y: Math.round((lastMeasure.start.y + lastMeasure.end.y) / 2 - 24),
                      width: 96,
                      height: 24,
                      text: `${pxToUnit(dist, doc.units)} ${doc.units}`,
                      fontFamily: 'JetBrains Mono',
                      fontSize: 13,
                      fontWeight: 600,
                      fill: createDefaultFill({ color: toolOptions.defaultStroke }),
                    });
                    onAddObjects([dimLine, labelObj], true, 'Stamp Dimension');
                    setLastMeasure(null);
                  }}
                  className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 hover:bg-amber-500/30 whitespace-nowrap"
                >
                  Stamp Dimension
                </button>
                <button
                  type="button"
                  onClick={() => setLastMeasure(null)}
                  className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 hover:text-white whitespace-nowrap"
                >
                  Clear
                </button>
              </>
            );
          })()}
        </div>
      )}

      {/* Live Transform, Corner Radius, Anchor Smooth, Reflect, CAD OSNAP & Polar Telemetry HUD near Cursor */}
      {(drag.kind === 'resize' ||
        drag.kind === 'shear' ||
        drag.kind === 'rotate' ||
        drag.kind === 'transform-tool' ||
        drag.kind === 'draw-shape' ||
        drag.kind === 'guide-drag' ||
        drag.kind === 'corner-radius' ||
        drag.kind === 'live-rect-corner' ||
        drag.kind === 'text-path-offset' ||
        drag.kind === 'anchor-smooth' ||
        drag.kind === 'anchor-drag' ||
        drag.kind === 'reflect-axis' ||
        drag.kind === 'measure' ||
        drag.kind === 'gradient-draw' ||
        drag.kind === 'artboard-move' ||
        drag.kind === 'artboard-resize' ||
        activeSnap ||
        activePolarRay) && (
        <div
          className="absolute z-40 pointer-events-none px-2 py-1 rounded bg-slate-950/90 border border-sky-500/40 text-[11px] font-mono-tabular text-sky-300 shadow-lg whitespace-nowrap flex items-center gap-2"
          style={{
            left: Math.max(28, cursorScreen.x + 16),
            top: Math.max(28, cursorScreen.y + 18),
          }}
        >
          {drag.kind === 'anchor-drag' && (() => {
            const obj = doc.objects[drag.objId];
            const pd = obj ? (obj.pathData ?? shapeToPathData(obj)) : null;
            const pt = pd?.points[drag.pointIndex];
            if (!obj || !pt) return null;
            if (drag.part === 'point') {
              const wPt = objectLocalToWorld(obj, pt);
              return (
                <span className="text-sky-300">
                  Vertex #{drag.pointIndex + 1}: {pxToUnit(wPt.x - activeArtboard.x, doc.units)}, {pxToUnit(wPt.y - activeArtboard.y, doc.units)} {doc.units}
                </span>
              );
            }
            const h = drag.part === 'in' ? pt.inHandle : pt.outHandle;
            const hLen = h ? Math.hypot(h.dx, h.dy) : 0;
            const hAng = h ? ((-Math.atan2(h.dy, h.dx) * 180) / Math.PI + 360) % 360 : 0;
            return (
              <span className="text-sky-300">
                {drag.part === 'in' ? 'In' : 'Out'} Handle: {Math.round(hLen)} px · {hAng.toFixed(0)}° · {pt.pointType} (Alt: Break)
              </span>
            );
          })()}
          {drag.kind === 'gradient-draw' && (() => {
            const g = doc.gradients[drag.gradientId];
            return (
              <span className="text-amber-300">
                {g?.type === 'radial'
                  ? `Radial R: ${Math.round((g.r ?? 0.5) * 100)}%`
                  : `Gradient Angle: ${g?.angle ?? 0}°`}
              </span>
            );
          })()}
          {(drag.kind === 'artboard-move' || drag.kind === 'artboard-resize') && (() => {
            const ab = doc.artboards.find((a) => a.id === drag.artboardId);
            return ab ? (
              <span className="text-amber-300">
                {ab.name}: {ab.width}×{ab.height} ({ab.x}, {ab.y})
              </span>
            ) : null;
          })()}
          {drag.kind === 'reflect-axis' && (() => {
            const ang = ((-Math.atan2(drag.axisEnd.y - drag.axisStart.y, drag.axisEnd.x - drag.axisStart.x) * 180) / Math.PI + 360) % 360;
            return (
              <span className="text-pink-300">
                Axis {ang.toFixed(0)}° · Hold Alt for mirror copy
              </span>
            );
          })()}
          {drag.kind === 'live-rect-corner' && (
            <span className="text-sky-300">
              Corner Radius: {drag.radius} px (max {drag.maxRadius} px)
            </span>
          )}
          {drag.kind === 'text-path-offset' && (
            <span className="text-amber-300">
              Path Start Offset: {drag.offsetPct}%
            </span>
          )}
          {drag.kind === 'corner-radius' && (
            <span className="text-amber-300">
              Corner R: {drag.radius} px (max {Math.round(drag.maxRadius)} px)
            </span>
          )}
          {drag.kind === 'anchor-smooth' && (
            <span className="text-emerald-300">
              {drag.hasDragged
                ? `Handle: ${Math.round(Math.hypot(drag.outDx, drag.outDy))} px · ${(
                    ((-Math.atan2(drag.outDy, drag.outDx) * 180) / Math.PI + 360) %
                    360
                  ).toFixed(0)}°`
                : 'Click to auto-smooth · Drag to sculpt Bezier handle'}
            </span>
          )}
          {drag.kind === 'measure' && (() => {
            const dx = drag.currWorld.x - drag.startWorld.x;
            const dy = drag.currWorld.y - drag.startWorld.y;
            const dist = Math.hypot(dx, dy);
            const ang = ((-Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
            return (
              <span className="text-amber-300">
                D: {Math.round(dist)} px · ΔX {Math.round(dx)} · ΔY {Math.round(dy)} · {ang.toFixed(1)}°
              </span>
            );
          })()}
          {drag.kind === 'guide-drag' && (
            <span className={drag.overRuler ? 'text-rose-400' : 'text-cyan-300'}>
              {drag.overRuler
                ? 'Release on ruler to remove guide'
                : `${drag.orientation === 'horizontal' ? 'Guide Y' : 'Guide X'}: ${pxToUnit(
                    drag.position - (drag.orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x),
                    doc.units
                  )} ${doc.units}`}
            </span>
          )}
          {drag.kind === 'resize' &&
            selectionBounds &&
            `W: ${pxToUnit(selectionBounds.width, doc.units)}  H: ${pxToUnit(selectionBounds.height, doc.units)} ${doc.units}`}
          {drag.kind === 'shear' && selectedObjects[0] && (
            <span className="text-sky-300">
              Shear X: {selectedObjects[0].skewX || 0}° · Y: {selectedObjects[0].skewY || 0}°
            </span>
          )}
          {drag.kind === 'rotate' && selectedObjects[0] && (
            <span className="flex items-center gap-2">
              <span>
                Angle: {selectedObjects[0].rotation || 0}°
                {rotationTelemetry ? ` (Δ ${rotationTelemetry.snapResult.deltaRotation >= 0 ? '+' : ''}${rotationTelemetry.snapResult.deltaRotation}°)` : ''}
              </span>
              {rotationTelemetry?.snapResult.snapped && rotationTelemetry.snapResult.snapLabel && (
                <span className="px-1 py-0.5 rounded bg-pink-500/20 text-pink-300 border border-pink-500/40">
                  {rotationTelemetry.snapResult.snapLabel}
                </span>
              )}
              {rotationTelemetry && (
                <span className="text-amber-300">
                  R: {pxToUnit(rotationTelemetry.snapResult.radialDistancePx, doc.units)} {doc.units}
                </span>
              )}
            </span>
          )}
          {drag.kind === 'transform-tool' &&
            selectedObjects[0] &&
            (drag.tool === 'rotate'
              ? (
                <span className="flex items-center gap-2">
                  <span>
                    Angle: {selectedObjects[0].rotation || 0}°
                    {rotationTelemetry ? ` (Δ ${rotationTelemetry.snapResult.deltaRotation >= 0 ? '+' : ''}${rotationTelemetry.snapResult.deltaRotation}°)` : ''}
                  </span>
                  {rotationTelemetry?.snapResult.snapped && rotationTelemetry.snapResult.snapLabel && (
                    <span className="px-1 py-0.5 rounded bg-pink-500/20 text-pink-300 border border-pink-500/40">
                      {rotationTelemetry.snapResult.snapLabel}
                    </span>
                  )}
                </span>
              )
              : drag.tool === 'scale'
                ? `W: ${pxToUnit(selectedObjects[0].width, doc.units)}  H: ${pxToUnit(selectedObjects[0].height, doc.units)} ${doc.units}`
                : `Skew: ${selectedObjects[0].skewX || 0}° / ${selectedObjects[0].skewY || 0}°`)}
          {drag.kind === 'draw-shape' &&
            (drag.tool === 'line' || drag.tool === 'callout'
              ? `L: ${pxToUnit(Math.hypot(drag.currWorld.x - drag.startWorld.x, drag.currWorld.y - drag.startWorld.y), doc.units)} ${doc.units}`
              : `W: ${pxToUnit(Math.abs(drag.currWorld.x - drag.startWorld.x), doc.units)}  H: ${pxToUnit(Math.abs(drag.currWorld.y - drag.startWorld.y), doc.units)} ${doc.units}`)}
          {activePolarRay && (
            <span className="text-emerald-400">
              ∠ {activePolarRay.angleDeg}° · {pxToUnit(activePolarRay.distance, doc.units)} {doc.units}
            </span>
          )}
          {activeSnap && activeSnap.kind !== 'polar' && (
            <span className="text-amber-300">
              [{activeSnap.label}] {pxToUnit(activeSnap.x - activeArtboard.x, doc.units)}, {pxToUnit(activeSnap.y - activeArtboard.y, doc.units)} {doc.units}
            </span>
          )}
        </div>
      )}

      {/* Pen Tool Floating Finish HUD when drawing */}
      {penPoints.length > 0 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[96%] overflow-x-auto flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-lg text-xs"
        >
          <span className="text-[var(--vm-text-secondary)] font-mono-tabular whitespace-nowrap">
            {activeTool === 'curvature' ? 'Curve' : 'Pen'}: {penPoints.length} pt{penPoints.length > 1 ? 's' : ''}
          </span>
          <button
            type="button"
            onClick={() => setPenPoints((pts) => pts.slice(0, -1))}
            className="px-2.5 py-1 min-h-[32px] rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] whitespace-nowrap"
          >
            Undo Pt
          </button>
          <button
            type="button"
            onClick={() => commitPenPath(false)}
            disabled={penPoints.length < 2}
            className="px-2.5 py-1 min-h-[32px] rounded bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-40 whitespace-nowrap"
          >
            Finish Open
          </button>
          <button
            type="button"
            onClick={() => commitPenPath(true)}
            disabled={penPoints.length < 3}
            className="px-2.5 py-1 min-h-[32px] rounded bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40 whitespace-nowrap"
          >
            Close Shape
          </button>
          <button
            type="button"
            onClick={() => setPenPoints([])}
            className="px-2 py-1 min-h-[32px] rounded bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] whitespace-nowrap"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Floating Vertex Editing Control HUD (Direct Selection / Selected Vertex) */}
      {!view.presentationMode &&
        penPoints.length === 0 &&
        drag.kind === 'none' &&
        (activeTool === 'direct-select' || selectedAnchor !== null || selectedAnchors.length > 0) &&
        (() => {
          const activeTarget = selectedAnchor ?? selectedAnchors[0] ?? null;
          const vObj = activeTarget
            ? doc.objects[activeTarget.objId]
            : selectedObjects.find((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text');
          if (!vObj || vObj.type === 'group' || vObj.type === 'image' || vObj.type === 'text') return null;
          const pd = vObj.pathData ?? shapeToPathData(vObj);
          const vIdx = activeTarget && activeTarget.objId === vObj.id ? activeTarget.pointIndex : 0;
          const pt = pd.points[vIdx];
          if (!pt) return null;
          const hasExplicitVertex = Boolean(activeTarget && activeTarget.objId === vObj.id);
          const selCount = selectedAnchors.length > 0 ? selectedAnchors.length : hasExplicitVertex ? 1 : 0;
          const wPt = objectLocalToWorld(vObj, pt);
          const cornerInfo = vObj.type !== 'ellipse' ? computeAnchorCornerInfo(pd, vIdx) : null;

          return (
            <div
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[96%] overflow-x-auto bg-[var(--vm-bg-panel)]/95 backdrop-blur-sm border border-[var(--vm-border)] rounded-lg shadow-xl px-2.5 py-1.5 flex items-center gap-2 text-xs text-[var(--vm-text-primary)]"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectAdjacentVertex?.(-1)}
                  title="Previous Vertex"
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border)] text-[var(--vm-text-secondary)]"
                >
                  ‹
                </button>
                <span className="font-mono-tabular text-[11px] whitespace-nowrap px-1">
                  {selCount > 1 ? `${selCount} Vertices` : `Vertex ${vIdx + 1}/${pd.points.length}`}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectAdjacentVertex?.(1)}
                  title="Next Vertex"
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border)] text-[var(--vm-text-secondary)]"
                >
                  ›
                </button>
              </div>

              {hasExplicitVertex && selCount <= 1 && (
                <div className="flex items-center gap-1.5 border-l border-[var(--vm-border-subtle)] pl-2 shrink-0">
                  <label className="flex items-center gap-1 text-[11px] text-[var(--vm-text-muted)]">
                    <span>X</span>
                    <input
                      type="number"
                      step={0.5}
                      value={Math.round((wPt.x - activeArtboard.x) * 10) / 10}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isFinite(val)) return;
                        onUpdateSelectedVertex?.(vObj.id, vIdx, { worldX: activeArtboard.x + val });
                      }}
                      className="w-14 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-right"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-[11px] text-[var(--vm-text-muted)]">
                    <span>Y</span>
                    <input
                      type="number"
                      step={0.5}
                      value={Math.round((wPt.y - activeArtboard.y) * 10) / 10}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isFinite(val)) return;
                        onUpdateSelectedVertex?.(vObj.id, vIdx, { worldY: activeArtboard.y + val });
                      }}
                      className="w-14 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-right"
                    />
                  </label>
                </div>
              )}

              <div className="flex items-center gap-0.5 p-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] shrink-0">
                {(['corner', 'smooth', 'symmetric'] as const).map((ptType) => {
                  const isActive = hasExplicitVertex && pt.pointType === ptType;
                  return (
                    <button
                      key={ptType}
                      type="button"
                      onClick={() => {
                        if (!hasExplicitVertex) {
                          setSelectedAnchor({ objId: vObj.id, pointIndex: vIdx });
                          setSelectedAnchors([{ objId: vObj.id, pointIndex: vIdx }]);
                        }
                        onSetAnchorsPointType?.(ptType);
                      }}
                      className={`px-2 py-0.5 rounded text-[11px] capitalize whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-sky-600 text-white font-medium'
                          : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                      }`}
                    >
                      {ptType}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1 border-l border-[var(--vm-border-subtle)] pl-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSetAnchorsPointType?.('corner', true)}
                  title="Retract Bezier Handles to Sharp Corner"
                  className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
                >
                  Retract
                </button>
                {cornerInfo?.eligible && cornerInfo.maxRadius >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetIndices =
                        selectedAnchors.length > 0
                          ? selectedAnchors.filter((a) => a.objId === vObj.id).map((a) => a.pointIndex)
                          : [vIdx];
                      onRoundAnchorCorners?.(vObj.id, targetIndices.length > 0 ? targetIndices : [vIdx], Math.min(12, Math.round(cornerInfo.maxRadius)));
                    }}
                    title="Round Selected Corner Vertex"
                    className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-amber-400 text-[11px] whitespace-nowrap"
                  >
                    Round Corner
                  </button>
                )}
                {selCount >= 2 && (
                  <>
                    <button
                      type="button"
                      onClick={() => onAlignSelectedAnchors?.('average-h')}
                      title="Align Selected Vertices Vertically (Same X)"
                      className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
                    >
                      Align X
                    </button>
                    <button
                      type="button"
                      onClick={() => onAlignSelectedAnchors?.('average-v')}
                      title="Align Selected Vertices Horizontally (Same Y)"
                      className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
                    >
                      Align Y
                    </button>
                    <button
                      type="button"
                      onClick={() => onAlignSelectedAnchors?.('average-both')}
                      title="Average Selected Vertices (Ctrl+Alt+J)"
                      className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
                    >
                      Average
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onTransformPathTopology?.('toggle-closed')}
                  title="Toggle Open / Closed Path"
                  className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
                >
                  {pd.closed ? 'Open Path' : 'Close Path'}
                </button>
                <button
                  type="button"
                  onClick={() => onTransformPathTopology?.('reverse')}
                  title="Reverse Path Vertex Order"
                  className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
                >
                  Reverse
                </button>
                {hasExplicitVertex && (
                  <>
                    <button
                      type="button"
                      onClick={() => onTransformPathTopology?.('split-at-vertex')}
                      title="Split Path at Selected Vertex"
                      className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
                    >
                      Split
                    </button>
                    <button
                      type="button"
                      disabled={pd.points.length <= 2}
                      onClick={() => onDeleteSelectedAnchors?.()}
                      title="Delete Selected Vertex (Del)"
                      className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-rose-300 hover:bg-rose-500/25 disabled:opacity-35 text-[11px] whitespace-nowrap"
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })()}

      {/* True In-Place Text Editor with Floating Contextual Controls */}
      {editingTextId && doc.objects[editingTextId] && (() => {
        const editingObj = doc.objects[editingTextId];
        const tl = worldToLocal(editingObj.x, editingObj.y);
        return (
          <InlineTextEditor
            obj={editingObj}
            screenRect={{
              x: tl.x,
              y: tl.y,
              width: Math.max(40, editingObj.width * view.zoom),
              height: Math.max(24, editingObj.height * view.zoom),
            }}
            viewportSize={viewportSize}
            zoom={view.zoom}
            selectAllOnMount={selectAllEditingText}
            onUpdate={(mutator, label) => {
              onCommitDoc((draft) => {
                const target = draft.objects[editingTextId];
                if (target) mutator(target);
              }, label ?? 'Edit Text');
            }}
            onDone={() => finishTextEditing(editingTextId)}
            onDuplicate={() => {
              setSelectedIds([editingTextId]);
              finishTextEditing(editingTextId);
              onDuplicate();
            }}
            onDelete={() => {
              setSelectedIds([editingTextId]);
              setEditingTextId(null);
              setSelectAllEditingText(false);
              onDeleteSelected();
            }}
            onConvertToOutlines={
              onExpandToPaths
                ? () => {
                    setSelectedIds([editingTextId]);
                    onExpandToPaths();
                  }
                : undefined
            }
          />
        );
      })()}

      {/* Presentation Mode Exit Floating Button */}
      {view.presentationMode && (
        <button
          onClick={() => setView((v) => ({ ...v, presentationMode: false }))}
          className="absolute top-4 right-4 z-50 px-3 py-1.5 rounded-lg bg-[var(--vm-bg-panel)]/90 border border-[var(--vm-border)] text-xs font-medium text-[var(--vm-text-primary)] shadow-lg hover:bg-[var(--vm-bg-elevated)]"
        >
          Exit Presentation Mode
        </button>
      )}

      {/* Right-Click / Long-Press Context Menu */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          className="fixed z-50 w-52 py-1.5 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl text-xs text-[var(--vm-text-primary)]"
          style={{
            left: Math.max(8, Math.min(contextMenu.x, window.innerWidth - 216)),
            top: Math.max(8, Math.min(contextMenu.y, window.innerHeight - 360)),
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          {(selectedAnchor || selectedAnchors.length > 0) &&
            (activeTool === 'direct-select' ||
              activeTool === 'convert-anchor' ||
              activeTool === 'add-anchor' ||
              activeTool === 'delete-anchor' ||
              activeTool === 'smooth') && (
              <div className="pb-1 mb-1 border-b border-[var(--vm-border-subtle)]">
                {[
                  { label: 'Convert to Corner', action: () => onSetAnchorsPointType?.('corner') },
                  { label: 'Convert to Smooth', action: () => onSetAnchorsPointType?.('smooth') },
                  { label: 'Convert to Symmetric', action: () => onSetAnchorsPointType?.('symmetric') },
                  { label: 'Retract Bezier Handles', action: () => onSetAnchorsPointType?.('corner', true) },
                  { label: 'Set as Start Vertex', action: () => onTransformPathTopology?.('set-start') },
                  { label: 'Split Path at Vertex', action: () => onTransformPathTopology?.('split-at-vertex') },
                  { label: 'Delete Vertex', shortcut: 'Del', action: () => onDeleteSelectedAnchors?.(), danger: true },
                ].map((vItem) => (
                  <button
                    key={vItem.label}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      vItem.action();
                      setContextMenu(null);
                    }}
                    className={`w-full text-left px-3 py-1.5 flex items-center justify-between hover:bg-[var(--vm-bg-elevated)] ${
                      vItem.danger ? 'text-rose-400' : 'text-sky-300'
                    }`}
                  >
                    <span>{vItem.label}</span>
                    {vItem.shortcut && (
                      <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">{vItem.shortcut}</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          {selectedObjects.length === 1 && selectedObjects[0].type === 'text' && (() => {
            const tObj = selectedObjects[0];
            const isArea = tObj.textBoxMode === 'area';
            const isPath = Boolean(tObj.textOnPathData);
            return (
              <div className="pb-1 mb-1 border-b border-[var(--vm-border-subtle)]">
                {[
                  {
                    label: 'Edit Text',
                    shortcut: 'Dbl-Click',
                    action: () => openTextForEditing(tObj.id, false),
                  },
                  ...(!isPath
                    ? [
                        {
                          label: isArea ? 'Convert to Point Type' : 'Convert to Area Type',
                          action: () => {
                            const nextMode: 'point' | 'area' = isArea ? 'point' : 'area';
                            const patch = convertTextObjectMode(tObj, nextMode);
                            onCommitDoc((draft) => {
                              const target = draft.objects[tObj.id];
                              if (target) Object.assign(target, patch);
                            }, nextMode === 'area' ? 'Convert to Area Type' : 'Convert to Point Type');
                          },
                        },
                      ]
                    : []),
                  ...(isArea && !isPath
                    ? [
                        {
                          label: 'Auto-Fit Text Frame',
                          action: () => {
                            const nextH = computeAutoFitTextBoxHeight(tObj);
                            onCommitDoc((draft) => {
                              const target = draft.objects[tObj.id];
                              if (target) target.height = nextH;
                            }, 'Auto-Fit Text Frame');
                          },
                        },
                      ]
                    : []),
                  {
                    label: 'Change Case',
                    action: () => {
                      onCommitDoc((draft) => {
                        const target = draft.objects[tObj.id];
                        if (target) target.text = cycleTextCase(target.text ?? '');
                      }, 'Change Text Case');
                    },
                  },
                  {
                    label: 'Fill Lorem Ipsum',
                    action: () => {
                      onCommitDoc((draft) => {
                        const target = draft.objects[tObj.id];
                        if (target) target.text = getSampleText('lorem');
                      }, 'Fill Lorem Ipsum');
                    },
                  },
                  {
                    label: 'Create Outlines',
                    shortcut: 'Ctrl+Shift+O',
                    action: onExpandToPaths,
                  },
                ].map((tItem) => (
                  <button
                    key={tItem.label}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      tItem.action();
                      setContextMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center justify-between hover:bg-[var(--vm-bg-elevated)] text-sky-300"
                  >
                    <span>{tItem.label}</span>
                    {tItem.shortcut && (
                      <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">{tItem.shortcut}</span>
                    )}
                  </button>
                ))}
              </div>
            );
          })()}
          {[
            { label: 'Cut', shortcut: 'Ctrl+X', action: onCut, disabled: selectedIds.length === 0 },
            { label: 'Copy', shortcut: 'Ctrl+C', action: onCopy, disabled: selectedIds.length === 0 },
            { label: 'Paste', shortcut: 'Ctrl+V', action: onPaste, disabled: false },
            { label: 'Duplicate', shortcut: 'Ctrl+D', action: onDuplicate, disabled: selectedIds.length === 0 },
            {
              label: 'Select All',
              shortcut: 'Ctrl+A',
              action: () => {
                const allTopIds: string[] = [];
                for (const l of doc.layers) {
                  if (!l.visible || l.locked) continue;
                  for (const oid of l.objectIds) {
                    const o = doc.objects[oid];
                    if (o && o.visible && !o.locked && !o.parentId) allTopIds.push(oid);
                  }
                }
                setSelectedIds(allTopIds);
              },
              disabled: Object.keys(doc.objects).length === 0,
            },
            { label: 'Group', shortcut: 'Ctrl+G', action: onGroup, disabled: selectedIds.length < 2 },
            {
              label: 'Ungroup',
              shortcut: 'Ctrl+Shift+G',
              action: onUngroup,
              disabled: !selectedObjects.some((o) => o.type === 'group' && Boolean(o.childrenIds?.length)),
            },
            { label: 'Bring to Front', action: () => onArrange('front'), disabled: selectedIds.length === 0 },
            { label: 'Send to Back', action: () => onArrange('back'), disabled: selectedIds.length === 0 },
            { label: 'Expand to Paths', action: onExpandToPaths, disabled: selectedIds.length === 0 },
            { label: 'Delete', shortcut: 'Del', action: onDeleteSelected, disabled: selectedIds.length === 0, danger: true },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={item.disabled}
              onClick={(e) => {
                e.stopPropagation();
                if (item.disabled) return;
                item.action();
                setContextMenu(null);
              }}
              className={`w-full text-left px-3 py-1.5 flex items-center justify-between hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35 disabled:pointer-events-none ${
                item.danger ? 'text-rose-400' : ''
              }`}
            >
              <span>{item.label}</span>
              {item.shortcut && (
                <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">{item.shortcut}</span>
              )}
            </button>
          ))}
        </div>
      )}
      {/* Interactive Guide Line Numeric Position & Actions Popover */}
      {guideEditor && (
        <div
          className="fixed z-50 w-64 p-3 rounded-lg bg-[var(--vm-bg-panel)] border border-cyan-500/40 shadow-2xl text-xs text-[var(--vm-text-primary)] space-y-2.5"
          style={{
            left: Math.min(guideEditor.x + 8, window.innerWidth - 270),
            top: Math.min(guideEditor.y + 8, window.innerHeight - 210),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-cyan-300">
              {guideEditor.orientation === 'horizontal' ? 'Horizontal Guide' : 'Vertical Guide'}
            </span>
            <button
              type="button"
              onClick={() => setGuideEditor(null)}
              className="text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] px-1"
            >
              ✕
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = Number(guideEditor.valueStr);
              if (!Number.isFinite(val)) return;
              const origin = guideEditor.orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x;
              const pxOffset =
                doc.units === 'px'
                  ? val
                  : doc.units === 'pt'
                    ? val / 0.75
                    : doc.units === 'in'
                      ? val * 96
                      : (val / 25.4) * 96;
              const nextPos = Number((origin + pxOffset).toFixed(2));
              onCommitDoc((draft) => {
                const target = draft.guides.find((item) => item.id === guideEditor.guideId);
                if (target) target.position = nextPos;
              }, 'Edit Guide Position');
              onSetStatus(`Guide set to ${val} ${doc.units}`);
              setGuideEditor(null);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="number"
              step="any"
              autoFocus
              value={guideEditor.valueStr}
              onChange={(e) => setGuideEditor({ ...guideEditor, valueStr: e.target.value })}
              className="flex-1 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular text-xs focus:outline-none focus:border-cyan-400"
            />
            <span className="text-[11px] font-mono-tabular text-[var(--vm-text-muted)] uppercase">
              {doc.units}
            </span>
            <button
              type="submit"
              className="px-2.5 py-1 rounded bg-cyan-600 text-white hover:bg-cyan-500 font-medium"
            >
              Set
            </button>
          </form>
          <div className="grid grid-cols-3 gap-1 pt-1 border-t border-[var(--vm-border)]">
            <button
              type="button"
              onClick={() => {
                const centerPos =
                  guideEditor.orientation === 'horizontal'
                    ? activeArtboard.y + activeArtboard.height / 2
                    : activeArtboard.x + activeArtboard.width / 2;
                onCommitDoc((draft) => {
                  const target = draft.guides.find((item) => item.id === guideEditor.guideId);
                  if (target) target.position = centerPos;
                }, 'Center Guide');
                setGuideEditor(null);
              }}
              className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 text-[11px]"
            >
              Center
            </button>
            <button
              type="button"
              onClick={() => {
                onCommitDoc((draft) => {
                  const target = draft.guides.find((item) => item.id === guideEditor.guideId);
                  if (target) {
                    draft.guides.push({
                      id: nextId('gd'),
                      orientation: target.orientation,
                      position: target.position + unitToPx(doc.units === 'in' ? 0.5 : doc.units === 'mm' ? 10 : 20, doc.units),
                    });
                  }
                }, 'Duplicate Guide');
                setGuideEditor(null);
              }}
              className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 text-[11px]"
            >
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => {
                onCommitDoc((draft) => {
                  draft.guides = draft.guides.filter((item) => item.id !== guideEditor.guideId);
                }, 'Delete Guide');
                onSetStatus('Guide deleted');
                setGuideEditor(null);
              }}
              className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[11px]"
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {/* View Rotation Reset Pill */}
      {(view.viewRotation ?? 0) !== 0 && !view.presentationMode && (
        <button
          type="button"
          onClick={() => {
            setView((v) => ({ ...v, viewRotation: 0 }));
            onSetStatus('Canvas view rotation reset to 0°');
          }}
          className="absolute bottom-3 right-3 z-30 px-2.5 py-1 rounded bg-slate-900/90 hover:bg-sky-600 text-[11px] font-medium text-sky-200 border border-sky-400/40 shadow-lg transition-colors"
          title="Reset Canvas View Rotation (0°)"
        >
          View {view.viewRotation}° ↺
        </button>
      )}
    </div>
  );
};
