import React from 'react';
import { VectorDocument } from '../engine/types';
import { CollabPeer } from '../engine/collabClient';

interface CanvasStatusOverlaysProps {
  doc: VectorDocument;
  zoom: number;
  presentationMode: boolean;
  gamutWarningIds: string[];
  collabPeers: CollabPeer[];
}

export const CanvasStatusOverlays: React.FC<CanvasStatusOverlaysProps> = ({
  doc,
  zoom,
  presentationMode,
  gamutWarningIds,
  collabPeers,
}) => {
  if (presentationMode) return null;
  if (gamutWarningIds.length === 0 && collabPeers.length === 0) return null;

  const safeZoom = Math.max(0.15, zoom);

  return (
    <>
      {gamutWarningIds.length > 0 && (
        <g pointerEvents="none" data-overlay="gamut-warnings">
          {gamutWarningIds.map((id) => {
            const obj = doc.objects[id];
            if (!obj || !obj.visible) return null;
            const sw = Math.max(1.5, 2.2 / safeZoom);
            return (
              <g
                key={`gamut_${id}`}
                transform={
                  obj.rotation
                    ? `rotate(${obj.rotation} ${obj.x + obj.width / 2} ${obj.y + obj.height / 2})`
                    : undefined
                }
              >
                <rect
                  x={obj.x - 1}
                  y={obj.y - 1}
                  width={Math.max(4, obj.width + 2)}
                  height={Math.max(4, obj.height + 2)}
                  fill="rgba(217, 70, 239, 0.14)"
                  stroke="#e879f9"
                  strokeWidth={sw}
                  strokeDasharray={`${sw * 3} ${sw * 2}`}
                />
              </g>
            );
          })}
        </g>
      )}

      {collabPeers.length > 0 && (
        <g pointerEvents="none" data-overlay="collab-cursors">
          {collabPeers.map((peer) => {
            if (!peer.cursor) return null;
            const s = 1 / safeZoom;
            return (
              <g
                key={`peer_${peer.id}`}
                transform={`translate(${peer.cursor.x}, ${peer.cursor.y}) scale(${s})`}
              >
                <path
                  d="M 0 0 L 4 14 L 7.5 8.5 L 13 6 Z"
                  fill={peer.color}
                  stroke="#0F172A"
                  strokeWidth={1.2}
                />
                <rect
                  x={10}
                  y={12}
                  width={peer.name.length * 6.5 + 10}
                  height={17}
                  rx={4}
                  fill={peer.color}
                />
                <text
                  x={15}
                  y={24}
                  fill="#0F172A"
                  fontSize={10}
                  fontWeight={700}
                  fontFamily="sans-serif"
                >
                  {peer.name}
                </text>
              </g>
            );
          })}
        </g>
      )}
    </>
  );
};
