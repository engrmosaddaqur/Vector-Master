import { GradientDef, UnitType } from '../engine/types';

export interface DocumentPreset {
  id: string;
  name: string;
  category: 'Mobile' | 'Web' | 'Print' | 'Film & Video' | 'Art & Illustration';
  width: number;
  height: number;
  units: UnitType;
  orientation: 'portrait' | 'landscape';
  resolution: number;
  colorMode: 'RGB' | 'CMYK';
  bleed: number;
}

export const DOCUMENT_PRESETS: DocumentPreset[] = [
  // Print
  { id: 'a4-portrait', name: 'A4 Portrait', category: 'Print', width: 794, height: 1123, units: 'mm', orientation: 'portrait', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'a4-landscape', name: 'A4 Landscape', category: 'Print', width: 1123, height: 794, units: 'mm', orientation: 'landscape', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'a3-portrait', name: 'A3 Portrait', category: 'Print', width: 1123, height: 1587, units: 'pt', orientation: 'portrait', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'a3-landscape', name: 'A3 Landscape', category: 'Print', width: 1587, height: 1123, units: 'pt', orientation: 'landscape', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'letter', name: 'Letter', category: 'Print', width: 816, height: 1056, units: 'in', orientation: 'portrait', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'legal', name: 'Legal', category: 'Print', width: 816, height: 1344, units: 'in', orientation: 'portrait', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'business-card', name: 'Business Card (3.5×2 in)', category: 'Print', width: 1050, height: 600, units: 'in', orientation: 'landscape', resolution: 300, colorMode: 'CMYK', bleed: 18 },
  { id: 'euro-visiting-card', name: 'Euro Visiting Card (85×55 mm)', category: 'Print', width: 964, height: 624, units: 'mm', orientation: 'landscape', resolution: 300, colorMode: 'CMYK', bleed: 12 },
  { id: 'bd-visiting', name: 'Visiting Card (3.5×2 in Compact)', category: 'Print', width: 1008, height: 576, units: 'in', orientation: 'landscape', resolution: 300, colorMode: 'CMYK', bleed: 12 },
  { id: 'id-card', name: 'ID Card Portrait (CR80)', category: 'Print', width: 638, height: 1013, units: 'mm', orientation: 'portrait', resolution: 300, colorMode: 'RGB', bleed: 6 },
  { id: 'id-card-land', name: 'ID Card Horizontal (CR80)', category: 'Print', width: 1013, height: 638, units: 'mm', orientation: 'landscape', resolution: 300, colorMode: 'RGB', bleed: 6 },
  { id: 'a5-flyer', name: 'A5 Leaflet / Flyer (148×210 mm)', category: 'Print', width: 559, height: 794, units: 'mm', orientation: 'portrait', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'dl-leaflet', name: 'DL Leaflet / Envelope (99×210 mm)', category: 'Print', width: 374, height: 794, units: 'mm', orientation: 'portrait', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'trifold-brochure', name: 'Tri-Fold Brochure (A4 Spread)', category: 'Print', width: 1123, height: 794, units: 'mm', orientation: 'landscape', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'bifold-brochure', name: 'Bi-Fold Brochure (Letter Spread)', category: 'Print', width: 1056, height: 816, units: 'in', orientation: 'landscape', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'booklet-a4', name: 'Booklet / Catalog Page (A4)', category: 'Print', width: 794, height: 1123, units: 'mm', orientation: 'portrait', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'certificate-a4', name: 'Certificate (A4 Landscape)', category: 'Print', width: 1123, height: 794, units: 'mm', orientation: 'landscape', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'rollup-banner', name: 'Roll-Up Standee Banner (80×200 cm)', category: 'Print', width: 800, height: 2000, units: 'mm', orientation: 'portrait', resolution: 150, colorMode: 'CMYK', bleed: 12 },
  // Mobile
  { id: 'mobile-phone', name: 'Phone Screen (1080×1920)', category: 'Mobile', width: 1080, height: 1920, units: 'px', orientation: 'portrait', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'mobile-android', name: 'Android Material (412×915)', category: 'Mobile', width: 412, height: 915, units: 'px', orientation: 'portrait', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'mobile-tablet', name: 'Tablet Canvas (1024×1366)', category: 'Mobile', width: 1024, height: 1366, units: 'px', orientation: 'portrait', resolution: 72, colorMode: 'RGB', bleed: 0 },
  // Web
  { id: 'web-common', name: 'Web Common (1366×768)', category: 'Web', width: 1366, height: 768, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'web-large', name: 'Web Large (1920×1080)', category: 'Web', width: 1920, height: 1080, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'web-banner', name: 'Website Hero Banner (1440×480)', category: 'Web', width: 1440, height: 480, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'leaderboard-728', name: 'Web Leaderboard Ad (728×90)', category: 'Web', width: 728, height: 90, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'linkedin-cover', name: 'LinkedIn Cover Banner (1584×396)', category: 'Web', width: 1584, height: 396, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'ig-square', name: 'Social Square (1080×1080)', category: 'Web', width: 1080, height: 1080, units: 'px', orientation: 'portrait', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'ig-carousel', name: 'Social Portrait / Carousel (1080×1350)', category: 'Web', width: 1080, height: 1350, units: 'px', orientation: 'portrait', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'fb-cover', name: 'Facebook Cover (820×312)', category: 'Web', width: 820, height: 312, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  // Film & Video
  { id: 'hdv-1080', name: 'HDTV 1080p', category: 'Film & Video', width: 1920, height: 1080, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'uhd-4k', name: '4K UHD', category: 'Film & Video', width: 3840, height: 2160, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'yt-thumb', name: 'YouTube Thumbnail (1280×720)', category: 'Film & Video', width: 1280, height: 720, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'yt-banner', name: 'YouTube Channel Art (2560×1440)', category: 'Film & Video', width: 2560, height: 1440, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  // Art & Illustration
  { id: 'art-postcard', name: 'Postcard (6×4 in)', category: 'Art & Illustration', width: 576, height: 384, units: 'in', orientation: 'landscape', resolution: 300, colorMode: 'RGB', bleed: 9 },
  { id: 'art-invitation', name: 'Invitation Card (5×7 in)', category: 'Art & Illustration', width: 600, height: 840, units: 'in', orientation: 'portrait', resolution: 300, colorMode: 'CMYK', bleed: 9 },
  { id: 'art-poster', name: 'Illustration Poster', category: 'Art & Illustration', width: 1200, height: 1600, units: 'px', orientation: 'portrait', resolution: 300, colorMode: 'RGB', bleed: 0 },
  { id: 'art-square', name: 'Square Illustration', category: 'Art & Illustration', width: 1200, height: 1200, units: 'px', orientation: 'portrait', resolution: 300, colorMode: 'RGB', bleed: 0 },
];

export interface ColorPalettePreset {
  id: string;
  name: string;
  colors: string[];
}

export const COLOR_PALETTE_PRESETS: ColorPalettePreset[] = [
  { id: 'modern', name: 'Modern', colors: ['#0F172A', '#38BDF8', '#6366F1', '#F8FAFC', '#94A3B8'] },
  { id: 'corporate', name: 'Corporate', colors: ['#1E3A8A', '#2563EB', '#0EA5E9', '#E2E8F0', '#0F172A'] },
  { id: 'minimal', name: 'Minimal', colors: ['#18181B', '#3F3F46', '#A1A1AA', '#E4E4E7', '#FAFAFA'] },
  { id: 'luxury', name: 'Luxury', colors: ['#111827', '#B45309', '#D97706', '#FDE68A', '#F9FAFB'] },
  { id: 'pastel', name: 'Pastel', colors: ['#FCA5A5', '#FDE68A', '#A7F3D0', '#BFDBFE', '#DDD6FE'] },
  { id: 'vibrant', name: 'Vibrant', colors: ['#E11D48', '#F97316', '#FACC15', '#10B981', '#3B82F6'] },
  { id: 'vintage', name: 'Vintage', colors: ['#78350F', '#B45309', '#D97706', '#FEF3C7', '#451A03'] },
  { id: 'monochrome', name: 'Monochrome', colors: ['#000000', '#333333', '#666666', '#B3B3B3', '#FFFFFF'] },
  { id: 'nature', name: 'Nature', colors: ['#064E3B', '#059669', '#34D399', '#A7F3D0', '#ECFDF5'] },
  { id: 'technology', name: 'Technology', colors: ['#090D16', '#0284C7', '#22D3EE', '#818CF8', '#E0F2FE'] },
  { id: 'warm', name: 'Warm', colors: ['#7F1D1D', '#DC2626', '#F97316', '#FBBF24', '#FEF2F2'] },
  { id: 'cool', name: 'Cool', colors: ['#0F172A', '#1D4ED8', '#0891B2', '#2DD4BF', '#F0F9FF'] },
  { id: 'bangla-heritage', name: 'Bangla Heritage', colors: ['#006A4E', '#F42A41', '#F59E0B', '#FEF3C7', '#0F172A'] },
  { id: 'blueprint-cad', name: 'Blueprint CAD', colors: ['#0B192C', '#1E3E62', '#38BDF8', '#E0F2FE', '#FFFFFF'] },
  { id: 'editorial-ink', name: 'Editorial Ink', colors: ['#1C1917', '#44403C', '#D6D3D1', '#F5F5F4', '#B91C1C'] },
  { id: 'sunset-clay', name: 'Sunset Clay', colors: ['#431407', '#C2410C', '#FB923C', '#FED7AA', '#FFF7ED'] },
];

export const GRADIENT_PRESETS: Array<GradientDef & { category: string }> = [
  {
    id: 'gp_linear_ocean',
    name: 'Ocean Linear',
    category: 'Linear',
    type: 'linear',
    angle: 135,
    stops: [
      { id: 's1', offset: 0, color: '#0EA5E9', opacity: 1 },
      { id: 's2', offset: 1, color: '#1E3A8A', opacity: 1 },
    ],
  },
  {
    id: 'gp_radial_amber',
    name: 'Solar Radial',
    category: 'Radial',
    type: 'radial',
    angle: 0,
    cx: 0.5,
    cy: 0.5,
    r: 0.65,
    stops: [
      { id: 's3', offset: 0, color: '#FDE047', opacity: 1 },
      { id: 's4', offset: 1, color: '#EA580C', opacity: 1 },
    ],
  },
  {
    id: 'gp_multi_prism',
    name: 'Prism Multi-Stop',
    category: 'Multi-color',
    type: 'linear',
    angle: 90,
    stops: [
      { id: 's5', offset: 0, color: '#F43F5E', opacity: 1 },
      { id: 's6', offset: 0.5, color: '#F59E0B', opacity: 1 },
      { id: 's7', offset: 1, color: '#10B981', opacity: 1 },
    ],
  },
  {
    id: 'gp_metallic_gold',
    name: 'Metallic Gold',
    category: 'Metallic',
    type: 'linear',
    angle: 145,
    stops: [
      { id: 's8', offset: 0, color: '#FEF08A', opacity: 1 },
      { id: 's9', offset: 0.45, color: '#CA8A04', opacity: 1 },
      { id: 's10', offset: 1, color: '#713F12', opacity: 1 },
    ],
  },
  {
    id: 'gp_soft_mist',
    name: 'Soft Mist',
    category: 'Soft',
    type: 'linear',
    angle: 180,
    stops: [
      { id: 's11', offset: 0, color: '#E0F2FE', opacity: 1 },
      { id: 's12', offset: 1, color: '#DDD6FE', opacity: 1 },
    ],
  },
  {
    id: 'gp_modern_slate',
    name: 'Modern Charcoal',
    category: 'Modern',
    type: 'linear',
    angle: 120,
    stops: [
      { id: 's13', offset: 0, color: '#334155', opacity: 1 },
      { id: 's14', offset: 1, color: '#0F172A', opacity: 1 },
    ],
  },
  {
    id: 'gp_emerald_mint',
    name: 'Emerald Mint',
    category: 'Nature',
    type: 'linear',
    angle: 135,
    stops: [
      { id: 's15', offset: 0, color: '#34D399', opacity: 1 },
      { id: 's16', offset: 1, color: '#065F46', opacity: 1 },
    ],
  },
  {
    id: 'gp_royal_indigo',
    name: 'Royal Indigo',
    category: 'Modern',
    type: 'linear',
    angle: 135,
    stops: [
      { id: 's17', offset: 0, color: '#6366F1', opacity: 1 },
      { id: 's18', offset: 1, color: '#1E1B4B', opacity: 1 },
    ],
  },
  {
    id: 'gp_sunset_coral',
    name: 'Sunset Coral',
    category: 'Warm',
    type: 'linear',
    angle: 120,
    stops: [
      { id: 's19', offset: 0, color: '#FB7185', opacity: 1 },
      { id: 's20', offset: 1, color: '#EA580C', opacity: 1 },
    ],
  },
  {
    id: 'gp_rose_gold',
    name: 'Rose Bronze',
    category: 'Metallic',
    type: 'linear',
    angle: 140,
    stops: [
      { id: 's21', offset: 0, color: '#FDE68A', opacity: 1 },
      { id: 's22', offset: 0.5, color: '#FB7185', opacity: 1 },
      { id: 's23', offset: 1, color: '#881337', opacity: 1 },
    ],
  },
  {
    id: 'gp_arctic_radial',
    name: 'Arctic Spotlight',
    category: 'Radial',
    type: 'radial',
    angle: 0,
    cx: 0.5,
    cy: 0.5,
    r: 0.7,
    stops: [
      { id: 's24', offset: 0, color: '#E0F2FE', opacity: 1 },
      { id: 's25', offset: 1, color: '#0284C7', opacity: 1 },
    ],
  },
  {
    id: 'gp_obsidian_steel',
    name: 'Obsidian Steel',
    category: 'Metallic',
    type: 'linear',
    angle: 160,
    stops: [
      { id: 's26', offset: 0, color: '#94A3B8', opacity: 1 },
      { id: 's27', offset: 0.5, color: '#475569', opacity: 1 },
      { id: 's28', offset: 1, color: '#0F172A', opacity: 1 },
    ],
  },
];

export interface ShapeLibraryItem {
  id: string;
  name: string;
  category:
    | 'Basic Shapes'
    | 'Geometric Shapes'
    | 'Arrows'
    | 'Lines'
    | 'Banners'
    | 'Badges'
    | 'Stars'
    | 'Decorative Elements'
    | 'Business Icons'
    | 'Social Media Icons'
    | 'Nature Elements'
    | 'Abstract Shapes'
    | 'Flowchart Elements'
    | 'UI Elements';
  d: string;
  viewBoxW: number;
  viewBoxH: number;
  fill?: string;
  stroke?: string;
}

export const SHAPE_LIBRARY: ShapeLibraryItem[] = [
  // Basic & Geometric
  { id: 'sh_square', name: 'Square', category: 'Basic Shapes', d: 'M 10 10 H 90 V 90 H 10 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_triangle', name: 'Triangle', category: 'Basic Shapes', d: 'M 50 10 L 90 90 H 10 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_right_tri', name: 'Right Triangle', category: 'Basic Shapes', d: 'M 12 12 V 88 H 88 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_cross', name: 'Cross / Plus', category: 'Basic Shapes', d: 'M 36 10 H 64 V 36 H 90 V 64 H 64 V 90 H 36 V 64 H 10 V 36 H 36 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_diamond', name: 'Diamond', category: 'Geometric Shapes', d: 'M 50 5 L 95 50 L 50 95 L 5 50 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_pentagon', name: 'Pentagon', category: 'Geometric Shapes', d: 'M 50 6 L 94 38 L 77 92 H 23 L 6 38 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_hexagon', name: 'Hexagon', category: 'Geometric Shapes', d: 'M 50 5 L 90 28 V 72 L 50 95 L 10 72 V 28 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_octagon', name: 'Octagon', category: 'Geometric Shapes', d: 'M 30 5 H 70 L 95 30 V 70 L 70 95 H 30 L 5 70 V 30 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_trapezoid', name: 'Trapezoid', category: 'Geometric Shapes', d: 'M 24 20 H 76 L 94 80 H 6 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_iso_cube', name: 'Isometric Cube', category: 'Geometric Shapes', d: 'M 50 6 L 90 28 V 72 L 50 94 L 10 72 V 28 Z M 50 6 V 50 M 10 28 L 50 50 L 90 28 M 50 50 V 94', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_semicircle', name: 'Semi-Circle', category: 'Geometric Shapes', d: 'M 10 72 C 10 34 30 16 50 16 C 70 16 90 34 90 72 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_crescent', name: 'Crescent Moon', category: 'Geometric Shapes', d: 'M 64 12 C 38 14 18 32 18 52 C 18 74 38 90 66 88 C 46 82 38 66 38 50 C 38 34 48 20 64 12 Z', viewBoxW: 100, viewBoxH: 100 },
  // Arrows
  { id: 'sh_arrow_right', name: 'Right Arrow', category: 'Arrows', d: 'M 10 35 H 58 V 15 L 92 50 L 58 85 V 65 H 10 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_arrow_left', name: 'Left Arrow', category: 'Arrows', d: 'M 90 35 H 42 V 15 L 8 50 L 42 85 V 65 H 90 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_arrow_up', name: 'Up Arrow', category: 'Arrows', d: 'M 35 90 V 42 H 15 L 50 8 L 85 42 H 65 V 90 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_arrow_double', name: 'Double Arrow', category: 'Arrows', d: 'M 8 50 L 32 20 V 36 H 68 V 20 L 92 50 L 68 80 V 64 H 32 V 80 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_chevron', name: 'Chevron Arrow', category: 'Arrows', d: 'M 14 18 H 48 L 84 50 L 48 82 H 14 L 50 50 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_curved_arrow', name: 'Turn Arrow', category: 'Arrows', d: 'M 16 82 C 16 42 36 28 62 28 V 12 L 90 38 L 62 64 V 48 C 44 48 34 58 34 82 Z', viewBoxW: 100, viewBoxH: 100 },
  // Lines
  { id: 'sh_zigzag', name: 'Zigzag Line', category: 'Lines', d: 'M 5 50 L 25 20 L 45 80 L 65 20 L 85 80 L 95 50', viewBoxW: 100, viewBoxH: 100, fill: 'none', stroke: '#0F172A' },
  { id: 'sh_wave_line', name: 'Smooth Wave', category: 'Lines', d: 'M 6 50 C 22 18 38 18 50 50 C 62 82 78 82 94 50', viewBoxW: 100, viewBoxH: 100, fill: 'none', stroke: '#0F172A' },
  // Banners
  { id: 'sh_ribbon', name: 'Ribbon Banner', category: 'Banners', d: 'M 5 25 H 95 L 82 50 L 95 75 H 5 L 18 50 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_tag', name: 'Price Tag', category: 'Banners', d: 'M 15 20 H 72 L 95 50 L 72 80 H 15 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_bookmark', name: 'Bookmark Flag', category: 'Banners', d: 'M 24 8 H 76 V 92 L 50 72 L 24 92 Z', viewBoxW: 100, viewBoxH: 100 },
  // Badges
  { id: 'sh_shield', name: 'Shield Badge', category: 'Badges', d: 'M 50 8 L 88 22 V 52 C 88 74 68 88 50 95 C 32 88 12 74 12 52 V 22 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_burst', name: 'Seal Burst', category: 'Badges', d: 'M 50 4 L 61 18 L 78 12 L 80 30 L 96 36 L 88 52 L 96 68 L 80 74 L 78 92 L 61 86 L 50 98 L 39 86 L 22 92 L 20 74 L 4 68 L 12 52 L 4 36 L 20 30 L 22 12 L 39 18 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_crest', name: 'Hex Crest', category: 'Badges', d: 'M 50 6 L 88 22 V 62 L 50 94 L 12 62 V 22 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_gear', name: 'Gear Cogwheel', category: 'Badges', d: 'M 42 8 H 58 L 61 20 L 71 24 L 82 18 L 92 28 L 86 39 L 90 49 L 96 52 V 68 L 84 71 L 80 81 L 86 92 L 76 96 L 65 90 L 55 94 L 52 98 H 36 L 33 86 L 23 82 L 12 88 L 4 78 L 10 67 L 6 57 L 2 54 V 38 L 14 35 L 18 25 L 12 14 L 22 6 L 33 12 Z', viewBoxW: 100, viewBoxH: 100 },
  // Stars
  { id: 'sh_spark_4', name: '4-Point Spark', category: 'Stars', d: 'M 50 5 L 62 38 L 95 50 L 62 62 L 50 95 L 38 62 L 5 50 L 38 38 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_star_5', name: '5-Point Star', category: 'Stars', d: 'M 50 6 L 62 36 L 94 38 L 69 58 L 77 90 L 50 72 L 23 90 L 31 58 L 6 38 L 38 36 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_star_6', name: '6-Point Star', category: 'Stars', d: 'M 50 4 L 62 28 L 88 28 L 75 50 L 88 72 L 62 72 L 50 96 L 38 72 L 12 72 L 25 50 L 12 28 L 38 28 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_star_8', name: '8-Point Burst', category: 'Stars', d: 'M 50 4 L 58 28 L 82 18 L 72 42 L 96 50 L 72 58 L 82 82 L 58 72 L 50 96 L 42 72 L 18 82 L 28 58 L 4 50 L 28 42 L 18 18 L 42 28 Z', viewBoxW: 100, viewBoxH: 100 },
  // Decorative
  { id: 'sh_heart', name: 'Heart', category: 'Decorative Elements', d: 'M 50 88 C 20 68 8 48 8 31 C 8 17 19 8 32 8 C 41 8 47 13 50 20 C 53 13 59 8 68 8 C 81 8 92 17 92 31 C 92 48 80 68 50 88 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_crown', name: 'Royal Crown', category: 'Decorative Elements', d: 'M 10 78 L 16 30 L 36 50 L 50 20 L 64 50 L 84 30 L 90 78 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_bolt', name: 'Lightning Bolt', category: 'Decorative Elements', d: 'M 56 6 L 18 54 H 48 L 40 94 L 82 44 H 52 Z', viewBoxW: 100, viewBoxH: 100 },
  // Business Icons
  { id: 'sh_briefcase', name: 'Briefcase', category: 'Business Icons', d: 'M 35 20 V 12 H 65 V 20 H 90 V 85 H 10 V 20 Z M 42 20 H 58 V 18 H 42 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_chart_bar', name: 'Chart Icon', category: 'Business Icons', d: 'M 10 85 H 90 V 92 H 10 Z M 18 52 H 34 V 82 H 18 Z M 42 30 H 58 V 82 H 42 Z M 66 12 H 82 V 82 H 66 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_pin', name: 'Location Pin', category: 'Business Icons', d: 'M 50 8 C 30 8 18 22 18 40 C 18 64 50 94 50 94 C 50 94 82 64 82 40 C 82 22 70 8 50 8 Z', viewBoxW: 100, viewBoxH: 100 },
  // Social Media
  { id: 'sh_chat_bubble', name: 'Speech Bubble', category: 'Social Media Icons', d: 'M 12 16 H 88 V 70 H 42 L 22 88 V 70 H 12 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_rounded_callout', name: 'Rounded Callout', category: 'Social Media Icons', d: 'M 22 16 H 78 C 86 16 92 22 92 30 V 60 C 92 68 86 74 78 74 H 44 L 24 90 V 74 H 22 C 14 74 8 68 8 60 V 30 C 8 22 14 16 22 16 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_play', name: 'Play Badge', category: 'Social Media Icons', d: 'M 10 22 H 90 V 78 H 10 Z M 40 35 V 65 L 68 50 Z', viewBoxW: 100, viewBoxH: 100 },
  // Nature
  { id: 'sh_leaf', name: 'Botanical Leaf', category: 'Nature Elements', d: 'M 15 85 C 15 45 45 15 88 12 C 85 55 55 85 15 85 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_drop', name: 'Water Drop', category: 'Nature Elements', d: 'M 50 8 C 68 35 84 52 84 66 C 84 82 69 94 50 94 C 31 94 16 82 16 66 C 16 52 32 35 50 8 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_cloud', name: 'Soft Cloud', category: 'Nature Elements', d: 'M 24 76 H 78 C 88 76 94 68 94 59 C 94 50 87 43 78 42 C 74 26 60 18 46 20 C 32 22 22 32 20 44 C 12 46 6 53 6 61 C 6 70 14 76 24 76 Z', viewBoxW: 100, viewBoxH: 100 },
  // Abstract
  { id: 'sh_blob', name: 'Organic Blob', category: 'Abstract Shapes', d: 'M 48 10 C 72 8 92 26 90 50 C 88 74 68 92 44 90 C 20 88 8 68 12 44 C 16 20 28 12 48 10 Z', viewBoxW: 100, viewBoxH: 100 },
  // Flowchart
  { id: 'sh_parallelogram', name: 'Data I/O', category: 'Flowchart Elements', d: 'M 25 20 H 92 L 75 80 H 8 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_decision', name: 'Decision Node', category: 'Flowchart Elements', d: 'M 50 8 L 94 50 L 50 92 L 6 50 Z', viewBoxW: 100, viewBoxH: 100 },
  // UI Elements
  { id: 'sh_pill_btn', name: 'Button Frame', category: 'UI Elements', d: 'M 25 25 H 75 C 88 25 95 36 95 50 C 95 64 88 75 75 75 H 25 C 12 75 5 64 5 50 C 5 36 12 25 25 25 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_phone_frame', name: 'Phone Frame', category: 'UI Elements', d: 'M 28 6 H 72 C 78 6 82 10 82 16 V 84 C 82 90 78 94 72 94 H 28 C 22 94 18 90 18 84 V 16 C 18 10 22 6 28 6 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_card_frame', name: 'UI Card', category: 'UI Elements', d: 'M 14 16 H 86 C 91 16 94 19 94 24 V 76 C 94 81 91 84 86 84 H 14 C 9 84 6 81 6 76 V 24 C 6 19 9 16 14 16 Z', viewBoxW: 100, viewBoxH: 100 },
];

export interface TypographyPreset {
  id: string;
  name: string;
  category: 'Heading' | 'Subheading' | 'Body' | 'Decorative' | 'Business' | 'Modern' | 'Bangla';
  sampleText: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  letterSpacing: number;
  lineHeight: number;
}

export const TYPOGRAPHY_PRESETS: TypographyPreset[] = [
  { id: 'tp_hero', name: 'Display Heading', category: 'Heading', sampleText: 'BOLD STATEMENT', fontFamily: 'Plus Jakarta Sans', fontSize: 52, fontWeight: 700, letterSpacing: -1, lineHeight: 1.1 },
  { id: 'tp_sub', name: 'Clean Subheading', category: 'Subheading', sampleText: 'Creative Studio Edition', fontFamily: 'DM Sans', fontSize: 24, fontWeight: 500, letterSpacing: 1, lineHeight: 1.3 },
  { id: 'tp_body', name: 'Editorial Body', category: 'Body', sampleText: 'Crafted with precision vector geometry and balanced visual hierarchy.', fontFamily: 'Lora', fontSize: 16, fontWeight: 400, letterSpacing: 0, lineHeight: 1.6 },
  { id: 'tp_deco', name: 'Editorial Serif', category: 'Decorative', sampleText: 'Atelier Moderne', fontFamily: 'Playfair Display', fontSize: 44, fontWeight: 700, letterSpacing: 0, lineHeight: 1.15 },
  { id: 'tp_biz', name: 'Corporate Condensed', category: 'Business', sampleText: 'ANNUAL REPORT 2026', fontFamily: 'Oswald', fontSize: 38, fontWeight: 600, letterSpacing: 2, lineHeight: 1.2 },
  { id: 'tp_mod', name: 'Geometric Modern', category: 'Modern', sampleText: 'Next-Gen Design', fontFamily: 'Outfit', fontSize: 36, fontWeight: 600, letterSpacing: 0, lineHeight: 1.2 },
  { id: 'tp_bangla', name: 'Bangla Headline (বাংলা)', category: 'Bangla', sampleText: 'ভেক্টর মাস্টার ডিজাইন', fontFamily: 'Noto Sans Bengali', fontSize: 36, fontWeight: 700, letterSpacing: 0, lineHeight: 1.35 },
];

export const AVAILABLE_FONTS: string[] = [
  'Plus Jakarta Sans',
  'DM Sans',
  'Outfit',
  'Playfair Display',
  'Oswald',
  'Lora',
  'Noto Sans Bengali',
  'Hind Siliguri',
  'JetBrains Mono',
  'Georgia',
  'Arial',
];

export interface StrokePresetItem {
  id: string;
  name: string;
  width: number;
  dashArray: number[];
  lineCap: 'butt' | 'round' | 'square';
  startArrow: 'none' | 'arrow' | 'circle' | 'diamond';
  endArrow: 'none' | 'arrow' | 'circle' | 'diamond';
}

export const STROKE_PRESETS: StrokePresetItem[] = [
  { id: 'sp_hairline', name: 'Hairline', width: 0.5, dashArray: [], lineCap: 'round', startArrow: 'none', endArrow: 'none' },
  { id: 'sp_tech', name: 'Technical', width: 1.5, dashArray: [], lineCap: 'round', startArrow: 'none', endArrow: 'none' },
  { id: 'sp_bold', name: 'Bold Line', width: 5, dashArray: [], lineCap: 'round', startArrow: 'none', endArrow: 'none' },
  { id: 'sp_dashed', name: 'Dashed', width: 2, dashArray: [10, 6], lineCap: 'butt', startArrow: 'none', endArrow: 'none' },
  { id: 'sp_dotted', name: 'Dotted', width: 2.5, dashArray: [2, 6], lineCap: 'round', startArrow: 'none', endArrow: 'none' },
  { id: 'sp_dashdot', name: 'Centerline', width: 1.5, dashArray: [12, 4, 2, 4], lineCap: 'butt', startArrow: 'none', endArrow: 'none' },
  { id: 'sp_arrow', name: 'Leader Arrow', width: 2.5, dashArray: [], lineCap: 'round', startArrow: 'none', endArrow: 'arrow' },
  { id: 'sp_dim_arrow', name: 'Dimension', width: 2, dashArray: [], lineCap: 'round', startArrow: 'arrow', endArrow: 'arrow' },
];

export interface ObjectStylePreset {
  id: string;
  name: string;
  fillType: 'none' | 'solid';
  fillColor: string;
  strokeType: 'none' | 'solid';
  strokeColor: string;
  strokeWidth: number;
  cornerRadius?: number;
  shadow?: { dx: number; dy: number; blur: number; color: string; opacity: number };
}

export const OBJECT_STYLE_PRESETS: ObjectStylePreset[] = [
  { id: 'st_sky_card', name: 'Sky Glass', fillType: 'solid', fillColor: '#E0F2FE', strokeType: 'solid', strokeColor: '#0284C7', strokeWidth: 2, cornerRadius: 12, shadow: { dx: 0, dy: 6, blur: 14, color: '#0284C7', opacity: 0.2 } },
  { id: 'st_obsidian', name: 'Dark Slate', fillType: 'solid', fillColor: '#0F172A', strokeType: 'solid', strokeColor: '#38BDF8', strokeWidth: 1.5, cornerRadius: 10, shadow: { dx: 0, dy: 8, blur: 18, color: '#000000', opacity: 0.35 } },
  { id: 'st_emerald', name: 'Emerald Seal', fillType: 'solid', fillColor: '#10B981', strokeType: 'solid', strokeColor: '#064E3B', strokeWidth: 2, cornerRadius: 8 },
  { id: 'st_amber', name: 'Amber Accent', fillType: 'solid', fillColor: '#F59E0B', strokeType: 'solid', strokeColor: '#78350F', strokeWidth: 2, cornerRadius: 8 },
  { id: 'st_blueprint', name: 'Blueprint', fillType: 'none', fillColor: '#38BDF8', strokeType: 'solid', strokeColor: '#38BDF8', strokeWidth: 2, cornerRadius: 0 },
  { id: 'st_clean_white', name: 'Clean Card', fillType: 'solid', fillColor: '#FFFFFF', strokeType: 'solid', strokeColor: '#CBD5E1', strokeWidth: 1, cornerRadius: 14, shadow: { dx: 0, dy: 4, blur: 12, color: '#0F172A', opacity: 0.14 } },
];

export const CORNER_RADIUS_PRESETS = [
  { label: 'Sharp 0', value: 0 },
  { label: '4 px', value: 4 },
  { label: '8 px', value: 8 },
  { label: '16 px', value: 16 },
  { label: '24 px', value: 24 },
  { label: '36 px', value: 36 },
];

export const SMOOTH_TENSION_PRESETS = [
  { label: 'Subtle 20%', tension: 0.2 },
  { label: 'Balanced 35%', tension: 0.35 },
  { label: 'Flowing 50%', tension: 0.5 },
  { label: 'Expressive 65%', tension: 0.65 },
];

export const SHADOW_EFFECT_PRESETS = [
  { id: 'sh_none', name: 'None', enabled: false, dx: 0, dy: 0, blur: 0, opacity: 0 },
  { id: 'sh_soft', name: 'Soft UI', enabled: true, dx: 0, dy: 4, blur: 10, opacity: 0.18 },
  { id: 'sh_elev', name: 'Elevated', enabled: true, dx: 0, dy: 10, blur: 20, opacity: 0.3 },
  { id: 'sh_crisp', name: 'Crisp Pop', enabled: true, dx: 5, dy: 5, blur: 0, opacity: 0.35 },
];

export const GLOW_EFFECT_PRESETS = [
  { id: 'gl_none', name: 'None', enabled: false, dx: 0, dy: 0, radius: 0, color: '#38BDF8', opacity: 0 },
  { id: 'gl_aura', name: 'Soft Aura', enabled: true, dx: 0, dy: 0, radius: 10, color: '#38BDF8', opacity: 0.65 },
  { id: 'gl_neon', name: 'Neon Rim', enabled: true, dx: 0, dy: 0, radius: 16, color: '#A855F7', opacity: 0.9 },
  { id: 'gl_sun', name: 'Warm Cast', enabled: true, dx: 4, dy: 4, radius: 14, color: '#F59E0B', opacity: 0.75 },
];

export const GRID_SPACING_PRESETS = [10, 20, 25, 40, 50];

export const EXPORT_PRESETS = [
  { id: 'exp_svg', name: 'Web SVG', format: 'svg' as const, scope: 'artboard' as const, scale: 1, transparentBg: true },
  { id: 'exp_pdf', name: 'Print PDF', format: 'pdf' as const, scope: 'artboard' as const, scale: 1, transparentBg: false },
  { id: 'exp_png2x', name: 'PNG 2x Clear', format: 'png' as const, scope: 'artboard' as const, scale: 2, transparentBg: true },
  { id: 'exp_jpg', name: 'Social JPG', format: 'jpg' as const, scope: 'artboard' as const, scale: 1, transparentBg: false },
  { id: 'exp_dxf', name: 'CAD DXF', format: 'dxf' as const, scope: 'artboard' as const, scale: 1, transparentBg: false },
];
