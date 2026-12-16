import React from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Brush,
  Circle,
  Compass,
  Copy,
  CornerUpRight,
  Crop,
  Eraser,
  FlipHorizontal,
  Grid3x3,
  Hand,
  Hexagon,
  Highlighter,
  Lasso,
  Maximize2,
  Minus,
  MinusCircle,
  MoveDiagonal,
  PaintBucket,
  Pencil,
  PenTool,
  Pin,
  Pipette,
  PlusCircle,
  QrCode,
  RotateCw,
  Ruler,
  Scissors,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Type,
  Wand2,
  Waves,
  ZoomIn,
} from 'lucide-react';
import { DrawMode } from '../app/useVectorEditor';
import { ToolId } from '../engine/types';

export const TOOL_ICONS: Record<ToolId, React.ReactNode> = {
  // Row 1: Selection (Solid) | Direct Selection (Outline)
  select: (
    <svg viewBox="0 0 18 18" className="w-4 h-4">
      <path d="M4 2.2L14.2 10.6L9.4 11.4L11.6 15.6L9.8 16.5L7.6 12.2L4 14.8Z" fill="currentColor" />
    </svg>
  ),
  'direct-select': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path
        d="M4 2.2L14.2 10.6L9.4 11.4L11.6 15.6L9.8 16.5L7.6 12.2L4 14.8Z"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
    </svg>
  ),
  'group-select': <Copy className="w-4 h-4" />,

  // Row 2: Magic Wand | Lasso
  'magic-wand': <Wand2 className="w-4 h-4" />,
  lasso: <Lasso className="w-4 h-4" />,

  // Row 3: Pen | Curvature
  pen: <PenTool className="w-4 h-4" />,
  'add-anchor': <PlusCircle className="w-4 h-4" />,
  'delete-anchor': <MinusCircle className="w-4 h-4" />,
  'convert-anchor': <Compass className="w-4 h-4" />,
  curvature: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M4.2 14.2C4.2 8.2 7.5 4.2 13.8 4.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M12.2 2.8L15.4 6L12.6 8.8L9.4 5.6Z" fill="currentColor" opacity="0.85" />
    </svg>
  ),
  'corner-radius': <CornerUpRight className="w-4 h-4" />,

  // Row 4: Type | Line Segment
  text: <Type className="w-4 h-4" />,
  'vertical-text': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M3.5 4.2H10.5M7 4.2V13.8" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
      <path d="M13.5 4.2V13.5M13.5 13.5L11.5 11.4M13.5 13.5L15.5 11.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  'area-type': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <rect x="2.6" y="2.8" width="12.8" height="12.4" rx="1" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 1.4" />
      <path d="M6 6.2H12M9 6.2V12.4" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
    </svg>
  ),
  'type-on-path': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M2.6 13.8C5.2 9.4 12.8 9.4 15.4 13.8" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
      <path d="M6.2 4.2H11.8M9 4.2V9.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  ),
  'touch-type': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M3.2 12.5L5.2 5.2L7.8 12.5M4 10.2H7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10.2 5.2H14.8M12.5 5.2V12.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" transform="rotate(-14 12.5 9)" />
      <circle cx="14.5" cy="14" r="1.3" fill="currentColor" />
    </svg>
  ),
  line: <Minus className="w-4 h-4 -rotate-45" />,
  arc: <Waves className="w-4 h-4" />,
  spiral: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path
        d="M9.2 9.2C9.2 8.1 10.4 7.6 11.2 8.2C12.4 9.1 12.1 11.1 10.7 11.9C8.7 13 6.2 11.8 5.6 9.5C4.8 6.5 7.1 3.7 10.2 3.5C13.7 3.3 16 6.3 15.6 9.8"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  ),
  callout: <ArrowUpRight className="w-4 h-4" />,

  // Row 5: Rectangle | Paintbrush
  rect: <Square className="w-4 h-4" />,
  'rounded-rect': <Square className="w-4 h-4 rounded" />,
  ellipse: <Circle className="w-4 h-4" />,
  polygon: <Hexagon className="w-4 h-4" />,
  star: <Star className="w-4 h-4" />,
  'preset-shape': <Shapes className="w-4 h-4" />,
  paintbrush: <Brush className="w-4 h-4" />,
  'blob-brush': <Highlighter className="w-4 h-4" />,

  // Row 6: Pencil | Eraser
  pencil: <Pencil className="w-4 h-4" />,
  smooth: <SlidersHorizontal className="w-4 h-4" />,
  eraser: <Eraser className="w-4 h-4" />,
  scissors: <Scissors className="w-4 h-4" />,

  // Row 7: Rotate | Scale
  rotate: <RotateCw className="w-4 h-4" />,
  reflect: <FlipHorizontal className="w-4 h-4" />,
  scale: <Maximize2 className="w-4 h-4" />,
  shear: <MoveDiagonal className="w-4 h-4" />,

  // Row 8: Width | Free Transform
  width: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M3 12C6 6 12 12 15 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M7.5 5.5L10.5 12.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="9" cy="9" r="1.6" fill="currentColor" />
    </svg>
  ),
  'free-transform': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <rect x="4" y="4" width="10" height="10" stroke="currentColor" strokeWidth="1.3" strokeDasharray="2 1.5" />
      <rect x="2.8" y="2.8" width="2.4" height="2.4" fill="currentColor" />
      <rect x="12.8" y="2.8" width="2.4" height="2.4" fill="currentColor" />
      <rect x="2.8" y="12.8" width="2.4" height="2.4" fill="currentColor" />
      <rect x="12.8" y="12.8" width="2.4" height="2.4" fill="currentColor" />
    </svg>
  ),
  'repeat-grid': <Grid3x3 className="w-4 h-4" />,
  'puppet-warp': <Pin className="w-4 h-4" />,
  liquify: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.25" strokeDasharray="2 1.4" />
      <path d="M9 5.2C11.4 5.2 12.6 7.4 11.4 9.2C10.2 11 7.6 10.6 7.2 8.8C6.9 7.5 8 6.6 9.1 7.1" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    </svg>
  ),

  // Row 9: Shape Builder & Live Paint | Perspective Grid
  'shape-builder': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <circle cx="6.8" cy="7.5" r="4.2" stroke="currentColor" strokeWidth="1.3" strokeDasharray="2 1.2" />
      <circle cx="11.2" cy="10.2" r="4.2" stroke="currentColor" strokeWidth="1.3" />
      <path d="M10.5 9.8L15.4 13.8L13 14.3L11.5 16Z" fill="currentColor" />
    </svg>
  ),
  'live-paint': <PaintBucket className="w-4 h-4" />,
  'perspective-grid': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M2.5 5.2L9 3.2L15.5 5.2V13.8L9 15.6L2.5 13.8Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M9 3.2V15.6M2.5 9.5L9 8.2L15.5 9.5" stroke="currentColor" strokeWidth="1.1" />
    </svg>
  ),
  'vector-grid': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M3 5.5H15M3 9H15M3 12.5H15M5.5 3V15M9 3V15M12.5 3V15" stroke="currentColor" strokeWidth="1" opacity="0.65" />
      <circle cx="5.5" cy="5.5" r="1.25" fill="currentColor" />
      <circle cx="12.5" cy="5.5" r="1.25" fill="currentColor" />
      <circle cx="9" cy="9" r="1.35" fill="currentColor" />
      <circle cx="5.5" cy="12.5" r="1.25" fill="currentColor" />
      <circle cx="12.5" cy="12.5" r="1.25" fill="currentColor" />
    </svg>
  ),

  // Row 10: Mesh | Gradient
  mesh: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <rect x="2.8" y="3.2" width="12.4" height="11.6" rx="1" stroke="currentColor" strokeWidth="1.35" />
      <path d="M2.8 9C6.5 7 11.5 11 15.2 9M9 3.2C7.4 7 10.6 11 9 14.8" stroke="currentColor" strokeWidth="1.15" />
    </svg>
  ),
  gradient: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <defs>
        <linearGradient id="vm_grad_icon" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.95" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <rect x="2.8" y="3.4" width="12.4" height="11.2" rx="1" fill="url(#vm_grad_icon)" stroke="currentColor" strokeWidth="1.35" />
    </svg>
  ),

  // Row 11: Eyedropper | Blend
  eyedropper: <Pipette className="w-4 h-4" />,
  measure: <Ruler className="w-4 h-4" />,
  dimension: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M3 4V14M15 4V14M3 9H15M5.5 6.8L3 9L5.5 11.2M12.5 6.8L15 9L12.5 11.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  blend: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <rect x="2.6" y="3" width="6.2" height="6.2" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="11.6" cy="11.8" r="3.6" stroke="currentColor" strokeWidth="1.25" />
      <path d="M5.7 6.1L11.6 11.8" stroke="currentColor" strokeWidth="1" strokeDasharray="1.5 1.5" />
    </svg>
  ),

  // Row 12: Symbol Sprayer | Column Graph | Vector QR Code
  symbol: <Sparkles className="w-4 h-4" />,
  graph: <BarChart3 className="w-4 h-4" />,
  'qr-code': <QrCode className="w-4 h-4" />,

  // Row 13: Artboard | Slice / Knife
  artboard: <Crop className="w-4 h-4" />,
  knife: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M14.5 3.5L6.5 11.5L4.5 14.5L7.8 12.8L15.2 5.4Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
      <path d="M3 15.2H15" stroke="currentColor" strokeWidth="1.1" strokeDasharray="2 1.5" />
    </svg>
  ),

  // Row 14: Hand | Zoom
  hand: <Hand className="w-4 h-4" />,
  zoom: <ZoomIn className="w-4 h-4" />,
};

export const DrawModeIcon: React.FC<{ mode: DrawMode }> = ({ mode }) => {
  if (mode === 'behind') {
    return (
      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none">
        <rect x="2.5" y="2.5" width="7" height="7" stroke="currentColor" strokeWidth="1.2" strokeDasharray="1.5 1" />
        <rect x="6.5" y="6.5" width="7" height="7" fill="currentColor" opacity="0.85" />
      </svg>
    );
  }
  if (mode === 'inside') {
    return (
      <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none">
        <rect x="2" y="2" width="12" height="12" rx="1" stroke="currentColor" strokeWidth="1.3" strokeDasharray="2 1.2" />
        <circle cx="8" cy="8" r="3" fill="currentColor" opacity="0.85" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none">
      <rect x="2.5" y="2.5" width="7" height="7" fill="currentColor" opacity="0.85" />
      <rect x="6.5" y="6.5" width="7" height="7" fill="var(--vm-bg-panel)" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
};
