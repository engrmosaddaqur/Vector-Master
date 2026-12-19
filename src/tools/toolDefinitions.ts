import { ToolId } from '../engine/types';

export interface ToolDef {
  id: ToolId;
  name: string;
  shortcut?: string;
  description: string;
  beginnerTip: string;
  beginnerVisible?: boolean;
  standardVisible?: boolean;
}

export interface ToolGroup {
  id: string;
  label: string;
  tools: ToolDef[];
}

/**
 * 28 tool groups arranged in Adobe Illustrator's classic 14-row x 2-column order:
 * Row 1:  Selection (V)        | Direct Selection (A)
 * Row 2:  Magic Wand (Y)       | Lasso (Q)
 * Row 3:  Pen (P)              | Curvature (Shift+~)
 * Row 4:  Type (T)             | Line Segment (\)
 * Row 5:  Rectangle (M)        | Paintbrush (B)
 * Row 6:  Pencil (N)           | Eraser (Shift+E)
 * Row 7:  Rotate (R)           | Scale (S)
 * Row 8:  Width (Shift+W)      | Free Transform (E)
 * Row 9:  Shape Builder (Sh+M) | Perspective Grid (Sh+P)
 * Row 10: Mesh (U)             | Gradient (G)
 * Row 11: Eyedropper (I)       | Blend (W)
 * Row 12: Symbol Sprayer (S+S) | Column Graph (J)
 * Row 13: Artboard (Shift+O)   | Slice / Knife (Shift+K)
 * Row 14: Hand (H)             | Zoom (Z)
 */
export const TOOL_GROUPS: ToolGroup[] = [
  {
    id: 'selection',
    label: 'Selection',
    tools: [
      {
        id: 'select',
        name: 'Selection Tool',
        shortcut: 'V',
        description: 'Select, move, resize, and rotate objects or groups.',
        beginnerTip: 'Click any object to select and drag it, or drag corners to resize.',
        beginnerVisible: true,
        standardVisible: true,
      },
    ],
  },
  {
    id: 'direct-selection',
    label: 'Direct Selection',
    tools: [
      {
        id: 'direct-select',
        name: 'Direct Selection Tool',
        shortcut: 'A',
        description: 'Select and edit individual anchor points and Bezier handles.',
        beginnerTip: 'Click a shape or path to drag its corner points and curves.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'group-select',
        name: 'Group Selection Tool',
        shortcut: 'Shift+A',
        description: 'Select individual objects inside nested groups.',
        beginnerTip: 'Click an item inside a group without ungrouping it.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'magic-wand',
    label: 'Magic Wand',
    tools: [
      {
        id: 'magic-wand',
        name: 'Magic Wand Tool',
        shortcut: 'Y',
        description: 'Select all objects sharing a similar fill color.',
        beginnerTip: 'Click one object to select every object with the same color.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'lasso',
    label: 'Lasso',
    tools: [
      {
        id: 'lasso',
        name: 'Lasso Tool',
        shortcut: 'Q',
        description: 'Freehand marquee selection around objects.',
        beginnerTip: 'Draw a loop around multiple objects to select them together.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'pen',
    label: 'Pen & Anchor Tools',
    tools: [
      {
        id: 'pen',
        name: 'Pen Tool',
        shortcut: 'P',
        description: 'Draw precision straight segments and cubic Bezier curves.',
        beginnerTip: 'Click to place points; double-click or press Enter to finish your path.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'add-anchor',
        name: 'Add Anchor Point Tool',
        shortcut: '+',
        description: 'Insert a new anchor point onto an existing path segment.',
        beginnerTip: 'Click any path edge to insert a new bendable point.',
        standardVisible: true,
      },
      {
        id: 'delete-anchor',
        name: 'Delete Anchor Point Tool',
        shortcut: '-',
        description: 'Remove an anchor point from a path.',
        beginnerTip: 'Click an anchor point on a selected path to remove it.',
        standardVisible: true,
      },
      {
        id: 'convert-anchor',
        name: 'Anchor Point Tool',
        shortcut: 'Shift+C',
        description: 'Convert anchor points between sharp corners and smooth Bezier curves.',
        beginnerTip: 'Click any anchor point to toggle between sharp and smooth.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'curvature',
    label: 'Curvature & Corner Tools',
    tools: [
      {
        id: 'curvature',
        name: 'Curvature Tool',
        shortcut: 'Shift+~',
        description: 'Intuitively draw smooth curved paths by clicking points.',
        beginnerTip: 'Click points and the curve bends smoothly automatically.',
        standardVisible: true,
      },
      {
        id: 'corner-radius',
        name: 'Corner Radius & Fillet Tool',
        shortcut: 'K',
        description: 'Drag corner widgets to round anchor corners with live radius preview.',
        beginnerTip: 'Drag corner dots inward to round sharp corners smoothly.',
        beginnerVisible: true,
        standardVisible: true,
      },
    ],
  },
  {
    id: 'type',
    label: 'Type Tools',
    tools: [
      {
        id: 'text',
        name: 'Type Tool',
        shortcut: 'T',
        description: 'Click or drag to create horizontal English & Bangla Unicode text.',
        beginnerTip: 'Click anywhere on the artboard to type custom text.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'area-type',
        name: 'Area Type Tool',
        description: 'Drag to create a bounded multi-line text box.',
        beginnerTip: 'Drag a rectangular frame for paragraph text.',
        standardVisible: true,
      },
      {
        id: 'type-on-path',
        name: 'Type on a Path Tool',
        description: 'Attach curved text along a selected path or circle.',
        beginnerTip: 'Click a selected path or circle to flow text along its curve.',
        standardVisible: true,
      },
      {
        id: 'vertical-text',
        name: 'Vertical Type Tool',
        description: 'Insert vertically oriented typography.',
        beginnerTip: 'Click to insert vertical display lettering.',
        standardVisible: true,
      },
      {
        id: 'touch-type',
        name: 'Touch Type Tool',
        shortcut: 'Shift+T',
        description: 'Select and independently move, scale, or rotate individual letters in live text.',
        beginnerTip: 'Click any letter inside text to reposition, resize, or rotate just that character.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'line',
    label: 'Line & Arc Tools',
    tools: [
      {
        id: 'line',
        name: 'Line Segment Tool',
        shortcut: '\\',
        description: 'Draw straight vector line segments.',
        beginnerTip: 'Drag from start point to end point to draw a straight line.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'arc',
        name: 'Arc Tool',
        description: 'Draw curved quarter-arc vector paths.',
        beginnerTip: 'Drag to create a smooth curved arc segment.',
        standardVisible: true,
      },
      {
        id: 'spiral',
        name: 'Spiral Tool',
        description: 'Draw smooth logarithmic vector spirals.',
        beginnerTip: 'Drag outward to create a decorative spiral path.',
        standardVisible: true,
      },
      {
        id: 'callout',
        name: 'Arrow & Callout Line Tool',
        description: 'Drag to draw clean directional arrows and dimension callout lines.',
        beginnerTip: 'Drag from start to end to create an arrowed leader line.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'shapes',
    label: 'Shapes',
    tools: [
      {
        id: 'rect',
        name: 'Rectangle Tool',
        shortcut: 'M',
        description: 'Draw rectangles and squares (hold Shift for squares).',
        beginnerTip: 'Drag on the artboard to draw a rectangle.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'rounded-rect',
        name: 'Rounded Rectangle Tool',
        description: 'Draw rectangles with adjustable smooth corner radii.',
        beginnerTip: 'Drag to draw a card or button shape with rounded corners.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'ellipse',
        name: 'Ellipse Tool',
        shortcut: 'L',
        description: 'Draw ellipses and circles (hold Shift for circles).',
        beginnerTip: 'Drag on the artboard to create circles and ovals.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'polygon',
        name: 'Polygon Tool',
        description: 'Draw regular polygons with configurable sides.',
        beginnerTip: 'Drag to create hexagons, triangles, or octagons.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'star',
        name: 'Star Tool',
        description: 'Draw customizable multi-point stars and badges.',
        beginnerTip: 'Drag to draw stars, badges, and seal shapes.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'preset-shape',
        name: 'Preset Shape Tool',
        shortcut: 'Shift+U',
        description: 'Pick from 45+ ready vector preset shapes (arrows, shields, stars, badges) and drag to draw.',
        beginnerTip: 'Choose a preset shape in the top bar and drag on canvas to draw it instantly.',
        beginnerVisible: true,
        standardVisible: true,
      },
    ],
  },
  {
    id: 'paintbrush',
    label: 'Brushes',
    tools: [
      {
        id: 'paintbrush',
        name: 'Paintbrush Tool',
        shortcut: 'B',
        description: 'Paint expressive stroked vector brush paths.',
        beginnerTip: 'Paint smooth strokes with customizable thickness and color.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'blob-brush',
        name: 'Blob Brush Tool',
        shortcut: 'Shift+B',
        description: 'Paint filled organic vector strokes.',
        beginnerTip: 'Draw thick filled brush shapes for illustrations.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'pencil',
    label: 'Pencil & Smooth',
    tools: [
      {
        id: 'pencil',
        name: 'Pencil Tool',
        shortcut: 'N',
        description: 'Sketch freehand vector paths with automatic smoothing.',
        beginnerTip: 'Draw freely like a pencil; your stroke becomes an editable vector path.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'smooth',
        name: 'Smooth Tool',
        description: 'Click or drag an anchor to smooth Bezier curves with live handle previews.',
        beginnerTip: 'Drag across an anchor point to see live smooth handles and curves.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'eraser',
    label: 'Eraser & Scissors',
    tools: [
      {
        id: 'eraser',
        name: 'Eraser Tool',
        shortcut: 'Shift+E',
        description: 'Click or drag over objects to erase them from the artboard.',
        beginnerTip: 'Click any object to quickly remove it from your design.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'scissors',
        name: 'Scissors Tool',
        shortcut: 'C',
        description: 'Split a path at an anchor or segment midpoint.',
        beginnerTip: 'Click on a path segment to split it open.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'rotate',
    label: 'Rotate & Reflect',
    tools: [
      {
        id: 'rotate',
        name: 'Rotate Tool',
        shortcut: 'R',
        description: 'Rotate selected objects around their center.',
        beginnerTip: 'Drag horizontally or vertically to spin the selected object.',
        standardVisible: true,
      },
      {
        id: 'reflect',
        name: 'Reflect Tool',
        shortcut: 'O',
        description: 'Flip selected objects horizontally or vertically.',
        beginnerTip: 'Click a selected object to mirror it horizontally.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'scale',
    label: 'Scale & Shear',
    tools: [
      {
        id: 'scale',
        name: 'Scale Tool',
        shortcut: 'S',
        description: 'Scale selected objects proportionally from center.',
        beginnerTip: 'Drag outward or inward to resize from center.',
        standardVisible: true,
      },
      {
        id: 'shear',
        name: 'Shear Tool',
        description: 'Slant or skew selected objects along X/Y axes.',
        beginnerTip: 'Drag to create italic or perspective slant effects.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'width',
    label: 'Width',
    tools: [
      {
        id: 'width',
        name: 'Width Tool',
        shortcut: 'Shift+W',
        description: 'Drag along a path stroke to vary calligraphic stroke width interactively.',
        beginnerTip: 'Drag outward or inward along a stroke to taper or flare its width.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'free-transform',
    label: 'Free Transform & Repeat',
    tools: [
      {
        id: 'free-transform',
        name: 'Free Transform Tool',
        shortcut: 'E',
        description: 'Combined move, scale, and rotate transformation handles.',
        beginnerTip: 'Use bounding handles to move, scale, or rotate freely.',
        standardVisible: true,
      },
      {
        id: 'repeat-grid',
        name: 'Repeat Grid & Array Tool',
        description: 'Duplicate selected objects into a clean tiled grid or radial pattern.',
        beginnerTip: 'Select any shape and click to stamp a clean tiled row/column grid.',
        standardVisible: true,
      },
      {
        id: 'puppet-warp',
        name: 'Puppet Warp Tool',
        shortcut: 'Shift+R',
        description: 'Place and drag deformation pins on any vector shape or path.',
        beginnerTip: 'Click to drop anchor pins on a shape, then drag pins to bend and pose artwork naturally.',
        standardVisible: true,
      },
      {
        id: 'liquify',
        name: 'Liquify Brush Tool',
        shortcut: 'Shift+F',
        description: 'Sculpt vector paths fluidly with Twirl, Pucker, Bloat, Scallop, Crystallize, and Wrinkle brushes.',
        beginnerTip: 'Drag across any vector shape to twirl, bloat, pucker, or crystallize its outline.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'shape-builder',
    label: 'Shape Builder & Live Paint',
    tools: [
      {
        id: 'shape-builder',
        name: 'Shape Builder Tool',
        shortcut: 'Shift+M',
        description: 'Hover overlapping regions to merge (Click) or subtract (Alt+Click).',
        beginnerTip: 'Select two overlapping shapes and click to merge or Alt+Click to cut.',
        standardVisible: true,
      },
      {
        id: 'live-paint',
        name: 'Live Paint Bucket',
        shortcut: 'Shift+L',
        description: 'Flood-fill enclosed overlapping path regions even with small gaps.',
        beginnerTip: 'Select overlapping paths and click any enclosed face to fill it with color.',
        beginnerVisible: true,
        standardVisible: true,
      },
    ],
  },
  {
    id: 'perspective-grid',
    label: 'Perspective Grid',
    tools: [
      {
        id: 'perspective-grid',
        name: 'Perspective Grid Tool',
        shortcut: 'Shift+P',
        description: 'Toggle 1-point, 2-point, and 3-point perspective planes, drag vanishing points, and lock drawing to planes.',
        beginnerTip: 'Pick 1pt/2pt/3pt perspective and click Left, Right, or Floor plane to draw in 3D perspective.',
        beginnerVisible: true,
        standardVisible: true,
      },
    ],
  },
  {
    id: 'vector-grid',
    label: 'Vector Grid Generator',
    tools: [
      {
        id: 'vector-grid',
        name: 'Vector Grid Generator',
        shortcut: 'Shift+G',
        description: 'Generate editable geometric dot, line, crosshair, and isometric vector grids on the artboard.',
        beginnerTip: 'Drag on the canvas (or click) to create a customizable dot or line vector grid.',
        beginnerVisible: true,
        standardVisible: true,
      },
    ],
  },
  {
    id: 'mesh',
    label: 'Mesh',
    tools: [
      {
        id: 'mesh',
        name: 'Mesh Tool',
        shortcut: 'U',
        description: 'Create and drag 2×2 multi-color gradient mesh nodes directly on shapes.',
        beginnerTip: 'Click an object to convert its fill into an interactive 2×2 color mesh.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'gradient',
    label: 'Gradient',
    tools: [
      {
        id: 'gradient',
        name: 'Gradient Tool',
        shortcut: 'G',
        description: 'Apply and drag linear or radial gradient start/end handles on canvas.',
        beginnerTip: 'Drag across a selected shape to adjust gradient angle and length.',
        beginnerVisible: true,
        standardVisible: true,
      },
    ],
  },
  {
    id: 'eyedropper',
    label: 'Eyedropper & Measure',
    tools: [
      {
        id: 'eyedropper',
        name: 'Eyedropper Tool',
        shortcut: 'I',
        description: 'Sample fill and stroke appearance from any object on the canvas.',
        beginnerTip: 'Click any colored shape to copy its style onto your selected object.',
        beginnerVisible: true,
        standardVisible: true,
      },
      {
        id: 'measure',
        name: 'Measure Tool',
        description: 'Measure exact distance, ΔX, ΔY, and angle with OSNAP precision.',
        beginnerTip: 'Drag between any two points to inspect exact dimensions and angles.',
        standardVisible: true,
      },
      {
        id: 'dimension',
        name: 'Dimension Annotation Tool',
        shortcut: 'Alt+M',
        description: 'Drag between any two points with OSNAP to create persistent live technical dimension callouts.',
        beginnerTip: 'Drag from corner to corner to stamp an editable distance annotation on your artboard.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'blend',
    label: 'Blend',
    tools: [
      {
        id: 'blend',
        name: 'Blend Tool',
        shortcut: 'W',
        description: 'Generate intermediate blended steps between two selected objects.',
        beginnerTip: 'Select two shapes and click to generate smooth transition steps.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'symbol',
    label: 'Symbol Sprayer',
    tools: [
      {
        id: 'symbol',
        name: 'Symbol Sprayer Tool',
        shortcut: 'Shift+S',
        description: 'Stamp reusable decorative star/badge symbols on click.',
        beginnerTip: 'Click anywhere on the canvas to stamp quick graphic symbols.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'graph',
    label: 'Column Graph',
    tools: [
      {
        id: 'graph',
        name: 'Data Graph Tool',
        shortcut: 'J',
        description: 'Drag to create editable Bar, Stacked, Line, Area, Donut, Pie, or Scatter data visualizations from CSV/TSV.',
        beginnerTip: 'Drag on the canvas to insert a data-driven chart editable anytime in Appearance.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'qr-code',
    label: 'Vector QR Code',
    tools: [
      {
        id: 'qr-code',
        name: 'Vector QR Code Tool',
        shortcut: 'Shift+Q',
        description: 'Generate crisp, scalable SVG vector QR codes directly onto your artboard.',
        beginnerTip: 'Click the artboard to configure a QR code or drag to place immediately.',
        beginnerVisible: true,
        standardVisible: true,
      },
    ],
  },
  {
    id: 'artboard',
    label: 'Artboard',
    tools: [
      {
        id: 'artboard',
        name: 'Artboard Tool',
        shortcut: 'Shift+O',
        description: 'Create, move, or resize artboards directly on the canvas.',
        beginnerTip: 'Drag on empty workspace to add a new artboard page.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'slice-knife',
    label: 'Slice & Knife',
    tools: [
      {
        id: 'knife',
        name: 'Slice / Knife Tool',
        shortcut: 'Shift+K',
        description: 'Slice across a selected path along a straight cut line.',
        beginnerTip: 'Drag across an object to cut along the slice line.',
        standardVisible: true,
      },
    ],
  },
  {
    id: 'hand',
    label: 'Hand',
    tools: [
      {
        id: 'hand',
        name: 'Hand Tool',
        shortcut: 'H',
        description: 'Pan smoothly across the infinite workspace.',
        beginnerTip: 'Drag anywhere to move around your workspace without moving objects.',
        beginnerVisible: true,
        standardVisible: true,
      },
    ],
  },
  {
    id: 'zoom',
    label: 'Zoom',
    tools: [
      {
        id: 'zoom',
        name: 'Zoom Tool',
        shortcut: 'Z',
        description: 'Click to zoom in, Alt+Click to zoom out (1%–6400%).',
        beginnerTip: 'Click to zoom closer; hold Alt and click to zoom out.',
        beginnerVisible: true,
        standardVisible: true,
      },
    ],
  },
];

export interface ToolCategorySection {
  id: string;
  label: string;
  row: 1 | 2;
  groupIds: string[];
}

/**
 * Balanced Adobe Illustrator category sections covering all 30 tool groups.
 * Used for divider grouping in the vertical dock and balanced two-row category bar.
 */
export const TOOL_CATEGORY_SECTIONS: ToolCategorySection[] = [
  {
    id: 'select',
    label: 'Select',
    row: 1,
    groupIds: ['selection', 'direct-selection', 'magic-wand', 'lasso'],
  },
  {
    id: 'draw',
    label: 'Draw & Type',
    row: 1,
    groupIds: ['pen', 'curvature', 'type', 'line', 'shapes', 'paintbrush', 'pencil', 'eraser'],
  },
  {
    id: 'modify',
    label: 'Transform',
    row: 1,
    groupIds: ['rotate', 'scale', 'width', 'free-transform'],
  },
  {
    id: 'build',
    label: 'Build & Cut',
    row: 2,
    groupIds: ['shape-builder', 'slice-knife'],
  },
  {
    id: 'color',
    label: 'Color & Data',
    row: 2,
    groupIds: ['mesh', 'gradient', 'eyedropper', 'blend', 'symbol', 'graph', 'qr-code'],
  },
  {
    id: 'view',
    label: 'Layout & View',
    row: 2,
    groupIds: ['perspective-grid', 'vector-grid', 'artboard', 'hand', 'zoom'],
  },
];

export const ALL_TOOLS: ToolDef[] = TOOL_GROUPS.flatMap((g) => g.tools);

export function getToolById(id: ToolId): ToolDef {
  return ALL_TOOLS.find((t) => t.id === id) ?? ALL_TOOLS[0];
}
