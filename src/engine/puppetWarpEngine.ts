import { PathData, Point2D, PuppetPin } from './types';

function displacePointByPins(pt: Point2D, pins: PuppetPin[]): Point2D {
  if (pins.length === 0) return pt;
  if (pins.length === 1) {
    const dx = pins[0].x - pins[0].origX;
    const dy = pins[0].y - pins[0].origY;
    return { x: pt.x + dx, y: pt.y + dy };
  }

  let weightSum = 0;
  let dispX = 0;
  let dispY = 0;
  const eps = 16;

  for (const pin of pins) {
    const d2 = (pt.x - pin.origX) ** 2 + (pt.y - pin.origY) ** 2;
    const w = 1 / (d2 + eps);
    weightSum += w;
    dispX += w * (pin.x - pin.origX);
    dispY += w * (pin.y - pin.origY);
  }

  if (weightSum <= 1e-8) return pt;
  return {
    x: pt.x + dispX / weightSum,
    y: pt.y + dispY / weightSum,
  };
}

/**
 * Smoothly warps a vector PathData (anchors + Bezier control handles) using Inverse-Distance Weighting from Puppet Pins.
 */
export function deformPathWithPuppetPins(basePath: PathData, pins: PuppetPin[]): PathData {
  if (!pins || pins.length === 0) return structuredClone(basePath);
  return {
    closed: basePath.closed,
    points: basePath.points.map((pt) => {
      const movedAnchor = displacePointByPins({ x: pt.x, y: pt.y }, pins);
      let nextIn = pt.inHandle;
      let nextOut = pt.outHandle;
      if (pt.inHandle) {
        const absIn = displacePointByPins({ x: pt.x + pt.inHandle.dx, y: pt.y + pt.inHandle.dy }, pins);
        nextIn = {
          dx: Math.round((absIn.x - movedAnchor.x) * 100) / 100,
          dy: Math.round((absIn.y - movedAnchor.y) * 100) / 100,
        };
      }
      if (pt.outHandle) {
        const absOut = displacePointByPins({ x: pt.x + pt.outHandle.dx, y: pt.y + pt.outHandle.dy }, pins);
        nextOut = {
          dx: Math.round((absOut.x - movedAnchor.x) * 100) / 100,
          dy: Math.round((absOut.y - movedAnchor.y) * 100) / 100,
        };
      }
      return {
        ...pt,
        x: Math.round(movedAnchor.x * 100) / 100,
        y: Math.round(movedAnchor.y * 100) / 100,
        inHandle: nextIn,
        outHandle: nextOut,
      };
    }),
  };
}
