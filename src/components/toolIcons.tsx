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
  Droplet,
  Eraser,
  Expand,
  FlipHorizontal,
  Flower2,
  Grid3x3,
  Hand,
  Hexagon,
  Highlighter,
  Lasso,
  Link2,
  Maximize2,
  Minus,
  MinusCircle,
  Move,
  MoveDiagonal,
  MousePointerClick,
  PaintBucket,
  Palette,
  Pencil,
  PenTool,
  Pin,
  Pipette,
  PlusCircle,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Ruler,
  Scissors,
  Shapes,
  Shrink,
  SlidersHorizontal,
  Sparkle,
  Sparkles,
  Spline,
  Square,
  Star,
  Sun,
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

  'vertical-area-type': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <rect x="2.6" y="2.8" width="12.8" height="12.4" rx="1" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 1.4" />
      <path d="M5.5 6H9.8M7.6 6V12.2M12.2 6V12.2M12.2 12.2L10.8 10.6M12.2 12.2L13.6 10.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  'vertical-type-on-path': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M3 13.8C6 9.5 12 9.5 15 13.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M6.5 4.2H10.5M8.5 4.2V8.8M13 4.2V8.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  ),
  'rectangular-grid': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <rect x="2.5" y="3" width="13" height="12" stroke="currentColor" strokeWidth="1.3" />
      <path d="M2.5 7H15.5M2.5 11H15.5M6.8 3V15M11.2 3V15" stroke="currentColor" strokeWidth="1" />
    </svg>
  ),
  'polar-grid': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <circle cx="9" cy="9" r="6.2" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="9" cy="9" r="3.4" stroke="currentColor" strokeWidth="1" />
      <path d="M9 2.8V15.2M2.8 9H15.2" stroke="currentColor" strokeWidth="1" />
    </svg>
  ),
  flare: <Sun className="w-4 h-4" />,
  shaper: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <circle cx="7" cy="7.5" r="3.8" stroke="currentColor" strokeWidth="1.3" />
      <rect x="8.5" y="8.5" width="6.5" height="6.5" rx="0.8" stroke="currentColor" strokeWidth="1.25" strokeDasharray="1.8 1.2" />
    </svg>
  ),
  'path-eraser': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M3 14.5C5 10 8.5 12 11 8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="2 1.4" />
      <path d="M10.5 3.2L14.8 7.5L12.2 10.1L7.9 5.8Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  ),
  join: <Link2 className="w-4 h-4" />,
  reshape: <Spline className="w-4 h-4" />,
  twirl: <RefreshCw className="w-4 h-4" />,
  pucker: <Shrink className="w-4 h-4" />,
  bloat: <Expand className="w-4 h-4" />,
  scallop: <Flower2 className="w-4 h-4" />,
  crystallize: <Sparkle className="w-4 h-4" />,
  wrinkle: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M2.5 9.5L4.5 6.5L6.5 11.5L8.5 5.5L10.5 12.2L12.5 6.8L14.5 11L15.8 8.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  'live-paint-select': <MousePointerClick className="w-4 h-4" />,
  'perspective-select': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M2.5 5L9 3L15.5 5V13.5L9 15.5L2.5 13.5Z" stroke="currentColor" strokeWidth="1" opacity="0.55" />
      <path d="M6.5 5.5L14 11L10.5 11.6L12 14.8L10.6 15.4L9 12.1L6.5 14Z" fill="currentColor" />
    </svg>
  ),
  'symbol-shifter': <Move className="w-4 h-4" />,
  'symbol-scruncher': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <circle cx="9" cy="9" r="1.8" fill="currentColor" />
      <path d="M3 3L6.8 6.8M15 3L11.2 6.8M3 15L6.8 11.2M15 15L11.2 11.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  ),
  'symbol-sizer': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <rect x="3" y="9" width="5" height="5" stroke="currentColor" strokeWidth="1.2" />
      <rect x="8.5" y="3.5" width="6.5" height="6.5" stroke="currentColor" strokeWidth="1.35" />
    </svg>
  ),
  'symbol-spinner': <RotateCcw className="w-4 h-4" />,
  'symbol-stainer': <Droplet className="w-4 h-4" />,
  'symbol-screener': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <rect x="3" y="3" width="12" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M3 9H15M9 3V15" stroke="currentColor" strokeWidth="1" opacity="0.5" />
      <rect x="3" y="3" width="6" height="6" fill="currentColor" opacity="0.4" />
      <rect x="9" y="9" width="6" height="6" fill="currentColor" opacity="0.4" />
    </svg>
  ),
  'symbol-styler': <Palette className="w-4 h-4" />,
  slice: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <rect x="3" y="3" width="12" height="12" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2.2 1.5" />
      <path d="M3 8.5L15 8.5M8.5 3V15" stroke="currentColor" strokeWidth="1.15" />
    </svg>
  ),
  'slice-select': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <rect x="2.5" y="2.5" width="10.5" height="10.5" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 1.4" />
      <path d="M8.5 8.5L15.5 13L12.3 13.5L13.5 16L12.2 16.5L10.9 14L8.5 15.6Z" fill="currentColor" />
    </svg>
  ),
  'rotate-view': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <rect x="5" y="5" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1.2" transform="rotate(-15 9 9)" />
      <path d="M13.5 3.5A7 7 0 0 1 15.2 10.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  ),
  'print-tiling': <Printer className="w-4 h-4" />,

  // Additional Adobe Illustrator Universal Tools (Warp, Free Distort, Objects on Path, 8 Graph variants)
  warp: (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M2.5 5.5C6.5 2.5 11.5 8.5 15.5 5.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      <path d="M2.5 9.5C6.5 6.5 11.5 12.5 15.5 9.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      <path d="M2.5 13.5C6.5 10.5 11.5 16.5 15.5 13.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" opacity="0.7" />
    </svg>
  ),
  'free-distort': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M4.5 3.5L13.5 5.2L15.2 14.5L2.8 12.8Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <rect x="3.3" y="2.3" width="2.4" height="2.4" fill="currentColor" />
      <rect x="12.3" y="4" width="2.4" height="2.4" fill="currentColor" />
      <rect x="14" y="13.3" width="2.4" height="2.4" fill="currentColor" />
      <rect x="1.6" y="11.6" width="2.4" height="2.4" fill="currentColor" />
    </svg>
  ),
  'objects-on-path': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M2.5 13.5C5.5 6.5 12.5 6.5 15.5 13.5" stroke="currentColor" strokeWidth="1.25" strokeDasharray="2 1.4" strokeLinecap="round" />
      <circle cx="4.5" cy="10.2" r="1.6" fill="currentColor" />
      <rect x="7.6" y="5.7" width="2.8" height="2.8" rx="0.5" fill="currentColor" />
      <path d="M13.5 8.6L15 11.2H12Z" fill="currentColor" />
    </svg>
  ),
  'stacked-column-graph': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M2.5 15H15.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <rect x="3.8" y="9" width="2.8" height="6" fill="currentColor" opacity="0.45" />
      <rect x="3.8" y="5.5" width="2.8" height="3.2" fill="currentColor" />
      <rect x="7.8" y="10.5" width="2.8" height="4.5" fill="currentColor" opacity="0.45" />
      <rect x="7.8" y="7" width="2.8" height="3.2" fill="currentColor" />
      <rect x="11.8" y="7.5" width="2.8" height="7.5" fill="currentColor" opacity="0.45" />
      <rect x="11.8" y="3.5" width="2.8" height="3.7" fill="currentColor" />
    </svg>
  ),
  'bar-graph': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M3 2.5V15.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <rect x="3" y="3.8" width="9" height="2.6" rx="0.5" fill="currentColor" />
      <rect x="3" y="7.7" width="12.2" height="2.6" rx="0.5" fill="currentColor" opacity="0.8" />
      <rect x="3" y="11.6" width="6.2" height="2.6" rx="0.5" fill="currentColor" opacity="0.6" />
    </svg>
  ),
  'stacked-bar-graph': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M3 2.5V15.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <rect x="3" y="3.8" width="5.5" height="2.6" fill="currentColor" opacity="0.45" />
      <rect x="8.8" y="3.8" width="4.2" height="2.6" fill="currentColor" />
      <rect x="3" y="7.7" width="7.2" height="2.6" fill="currentColor" opacity="0.45" />
      <rect x="10.5" y="7.7" width="4.5" height="2.6" fill="currentColor" />
      <rect x="3" y="11.6" width="4.5" height="2.6" fill="currentColor" opacity="0.45" />
      <rect x="7.8" y="11.6" width="3.2" height="2.6" fill="currentColor" />
    </svg>
  ),
  'line-graph': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M2.5 3V15H15.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M3.5 12L7 8.5L10.5 10.5L14.5 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="7" cy="8.5" r="1.2" fill="currentColor" />
      <circle cx="10.5" cy="10.5" r="1.2" fill="currentColor" />
      <circle cx="14.5" cy="5" r="1.2" fill="currentColor" />
    </svg>
  ),
  'area-graph': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M3 14.5V11L7 7.5L10.5 10L15 5V14.5Z" fill="currentColor" opacity="0.32" />
      <path d="M3 11L7 7.5L10.5 10L15 5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.5 3V15H15.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  ),
  'scatter-graph': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <path d="M2.5 3V15H15.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="5.8" cy="11.2" r="1.4" fill="currentColor" />
      <circle cx="8.2" cy="7.4" r="1.8" fill="currentColor" opacity="0.7" />
      <circle cx="11.5" cy="9.6" r="1.3" fill="currentColor" />
      <circle cx="13.5" cy="5.5" r="1.6" fill="currentColor" opacity="0.85" />
    </svg>
  ),
  'pie-graph': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.25" />
      <path d="M9 3V9L14.2 12" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9 3A6 6 0 0 1 14.2 12L9 9Z" fill="currentColor" opacity="0.38" />
    </svg>
  ),
  'radar-graph': (
    <svg viewBox="0 0 18 18" className="w-4 h-4" fill="none">
      <polygon points="9,2.8 14.6,7 12.5,14 5.5,14 3.4,7" stroke="currentColor" strokeWidth="1.15" opacity="0.65" />
      <polygon points="9,5 12.5,8.2 11.2,12.8 6.8,12 5.4,8" fill="currentColor" opacity="0.35" stroke="currentColor" strokeWidth="1.2" />
      <path d="M9 2.8V9M14.6 7L9 9M12.5 14L9 9M5.5 14L9 9M3.4 7L9 9" stroke="currentColor" strokeWidth="0.8" opacity="0.45" />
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
