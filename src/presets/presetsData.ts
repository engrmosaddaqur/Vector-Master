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
  { id: 'business-card', name: 'Business Card', category: 'Print', width: 1050, height: 600, units: 'in', orientation: 'landscape', resolution: 300, colorMode: 'CMYK', bleed: 18 },
  { id: 'id-card', name: 'ID Card', category: 'Print', width: 638, height: 1013, units: 'mm', orientation: 'portrait', resolution: 300, colorMode: 'RGB', bleed: 6 },
  // Mobile
  { id: 'mobile-phone', name: 'Phone Screen (1080×1920)', category: 'Mobile', width: 1080, height: 1920, units: 'px', orientation: 'portrait', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'mobile-android', name: 'Android Material (412×915)', category: 'Mobile', width: 412, height: 915, units: 'px', orientation: 'portrait', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'mobile-tablet', name: 'Tablet Canvas (1024×1366)', category: 'Mobile', width: 1024, height: 1366, units: 'px', orientation: 'portrait', resolution: 72, colorMode: 'RGB', bleed: 0 },
  // Web
  { id: 'web-common', name: 'Web Common (1366×768)', category: 'Web', width: 1366, height: 768, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'web-large', name: 'Web Large (1920×1080)', category: 'Web', width: 1920, height: 1080, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'web-banner', name: 'Website Banner', category: 'Web', width: 1440, height: 480, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'ig-square', name: 'Social Square (1080×1080)', category: 'Web', width: 1080, height: 1080, units: 'px', orientation: 'portrait', resolution: 72, colorMode: 'RGB', bleed: 0 },
  // Film & Video
  { id: 'hdv-1080', name: 'HDTV 1080p', category: 'Film & Video', width: 1920, height: 1080, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'uhd-4k', name: '4K UHD', category: 'Film & Video', width: 3840, height: 2160, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  { id: 'yt-thumb', name: 'YouTube Thumbnail', category: 'Film & Video', width: 1280, height: 720, units: 'px', orientation: 'landscape', resolution: 72, colorMode: 'RGB', bleed: 0 },
  // Art & Illustration
  { id: 'art-postcard', name: 'Postcard (6×4 in)', category: 'Art & Illustration', width: 576, height: 384, units: 'in', orientation: 'landscape', resolution: 300, colorMode: 'RGB', bleed: 9 },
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
  // Basic
  { id: 'sh_square', name: 'Square', category: 'Basic Shapes', d: 'M 10 10 H 90 V 90 H 10 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_triangle', name: 'Triangle', category: 'Basic Shapes', d: 'M 50 10 L 90 90 H 10 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_diamond', name: 'Diamond', category: 'Geometric Shapes', d: 'M 50 5 L 95 50 L 50 95 L 5 50 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_hexagon', name: 'Hexagon', category: 'Geometric Shapes', d: 'M 50 5 L 90 28 V 72 L 50 95 L 10 72 V 28 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_octagon', name: 'Octagon', category: 'Geometric Shapes', d: 'M 30 5 H 70 L 95 30 V 70 L 70 95 H 30 L 5 70 V 30 Z', viewBoxW: 100, viewBoxH: 100 },
  // Arrows
  { id: 'sh_arrow_right', name: 'Right Arrow', category: 'Arrows', d: 'M 10 35 H 58 V 15 L 92 50 L 58 85 V 65 H 10 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_arrow_double', name: 'Double Arrow', category: 'Arrows', d: 'M 8 50 L 32 20 V 36 H 68 V 20 L 92 50 L 68 80 V 64 H 32 V 80 Z', viewBoxW: 100, viewBoxH: 100 },
  // Lines
  { id: 'sh_zigzag', name: 'Zigzag Line', category: 'Lines', d: 'M 5 50 L 25 20 L 45 80 L 65 20 L 85 80 L 95 50', viewBoxW: 100, viewBoxH: 100, fill: 'none', stroke: '#0F172A' },
  // Banners
  { id: 'sh_ribbon', name: 'Ribbon Banner', category: 'Banners', d: 'M 5 25 H 95 L 82 50 L 95 75 H 5 L 18 50 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_tag', name: 'Price Tag', category: 'Banners', d: 'M 15 20 H 72 L 95 50 L 72 80 H 15 Z', viewBoxW: 100, viewBoxH: 100 },
  // Badges
  { id: 'sh_shield', name: 'Shield Badge', category: 'Badges', d: 'M 50 8 L 88 22 V 52 C 88 74 68 88 50 95 C 32 88 12 74 12 52 V 22 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_burst', name: 'Seal Burst', category: 'Badges', d: 'M 50 4 L 61 18 L 78 12 L 80 30 L 96 36 L 88 52 L 96 68 L 80 74 L 78 92 L 61 86 L 50 98 L 39 86 L 22 92 L 20 74 L 4 68 L 12 52 L 4 36 L 20 30 L 22 12 L 39 18 Z', viewBoxW: 100, viewBoxH: 100 },
  // Stars
  { id: 'sh_spark_4', name: '4-Point Spark', category: 'Stars', d: 'M 50 5 L 62 38 L 95 50 L 62 62 L 50 95 L 38 62 L 5 50 L 38 38 Z', viewBoxW: 100, viewBoxH: 100 },
  // Decorative
  { id: 'sh_heart', name: 'Heart', category: 'Decorative Elements', d: 'M 50 88 C 20 68 8 48 8 31 C 8 17 19 8 32 8 C 41 8 47 13 50 20 C 53 13 59 8 68 8 C 81 8 92 17 92 31 C 92 48 80 68 50 88 Z', viewBoxW: 100, viewBoxH: 100 },
  // Business Icons
  { id: 'sh_briefcase', name: 'Briefcase', category: 'Business Icons', d: 'M 35 20 V 12 H 65 V 20 H 90 V 85 H 10 V 20 Z M 42 20 H 58 V 18 H 42 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_chart_bar', name: 'Chart Icon', category: 'Business Icons', d: 'M 10 85 H 90 V 92 H 10 Z M 18 52 H 34 V 82 H 18 Z M 42 30 H 58 V 82 H 42 Z M 66 12 H 82 V 82 H 66 Z', viewBoxW: 100, viewBoxH: 100 },
  // Social Media
  { id: 'sh_chat_bubble', name: 'Speech Bubble', category: 'Social Media Icons', d: 'M 12 16 H 88 V 70 H 42 L 22 88 V 70 H 12 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_play', name: 'Play Badge', category: 'Social Media Icons', d: 'M 10 22 H 90 V 78 H 10 Z M 40 35 V 65 L 68 50 Z', viewBoxW: 100, viewBoxH: 100 },
  // Nature
  { id: 'sh_leaf', name: 'Botanical Leaf', category: 'Nature Elements', d: 'M 15 85 C 15 45 45 15 88 12 C 85 55 55 85 15 85 Z', viewBoxW: 100, viewBoxH: 100 },
  { id: 'sh_drop', name: 'Water Drop', category: 'Nature Elements', d: 'M 50 8 C 68 35 84 52 84 66 C 84 82 69 94 50 94 C 31 94 16 82 16 66 C 16 52 32 35 50 8 Z', viewBoxW: 100, viewBoxH: 100 },
  // Abstract
  { id: 'sh_blob', name: 'Organic Blob', category: 'Abstract Shapes', d: 'M 48 10 C 72 8 92 26 90 50 C 88 74 68 92 44 90 C 20 88 8 68 12 44 C 16 20 28 12 48 10 Z', viewBoxW: 100, viewBoxH: 100 },
  // Flowchart
  { id: 'sh_parallelogram', name: 'Data I/O', category: 'Flowchart Elements', d: 'M 25 20 H 92 L 75 80 H 8 Z', viewBoxW: 100, viewBoxH: 100 },
  // UI Elements
  { id: 'sh_pill_btn', name: 'Button Frame', category: 'UI Elements', d: 'M 25 25 H 75 C 88 25 95 36 95 50 C 95 64 88 75 75 75 H 25 C 12 75 5 64 5 50 C 5 36 12 25 25 25 Z', viewBoxW: 100, viewBoxH: 100 },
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
