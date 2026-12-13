import { createDefaultFill, createDefaultStroke, createNewDocument, createVectorObject } from '../engine/documentFactory';
import { normalizePathToOrigin, svgDToPathData } from '../engine/pathEngine';
import { VectorDocument, VectorObject } from '../engine/types';

export interface DesignTemplate {
  id: string;
  name: string;
  category:
    | 'Logo Design'
    | 'Business Card'
    | 'ID Card'
    | 'Certificate'
    | 'Invitation'
    | 'Poster & Flyer'
    | 'Social Media'
    | 'YouTube'
    | 'Packaging & Label'
    | 'Infographic & Chart'
    | 'Apparel & Sticker'
    | 'Stationery'
    | 'UI/UX Wireframe'
    | 'Isometric Branding';
  width: number;
  height: number;
  accentColor: string;
  description: string;
  build: () => VectorDocument;
}

function buildDocFromObjects(
  name: string,
  width: number,
  height: number,
  background: string,
  objsBuilder: (layerId: string) => VectorObject[],
  colorMode: 'RGB' | 'CMYK' = 'RGB'
): VectorDocument {
  const doc = createNewDocument({ name, width, height, background, colorMode, starterContent: false });
  const layer = doc.layers[0];
  const items = objsBuilder(layer.id);
  for (const obj of items) {
    doc.objects[obj.id] = obj;
    layer.objectIds.push(obj.id);
  }
  return doc;
}

function createPathObjFromD(
  layerId: string,
  name: string,
  d: string,
  overrides: Partial<VectorObject> = {}
): VectorObject {
  const raw = svgDToPathData(d);
  const norm = normalizePathToOrigin(raw);
  return createVectorObject('path', layerId, {
    name,
    x: norm.offsetX,
    y: norm.offsetY,
    width: norm.width,
    height: norm.height,
    pathData: norm.normalized,
    ...overrides,
  });
}

const ISO_COS30 = 0.8660254;
const ISO_SIN30 = 0.5;

function isoPt(ox: number, oy: number, u: number, v: number, w = 0): [number, number] {
  return [
    Math.round((ox + (u - v) * ISO_COS30) * 100) / 100,
    Math.round((oy + (u + v) * ISO_SIN30 - w) * 100) / 100,
  ];
}

function polyD(pts: Array<[number, number]>, closed = true): string {
  if (pts.length === 0) return '';
  const segs = pts.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x} ${y}`);
  if (closed) segs.push('Z');
  return segs.join(' ');
}

function createIsoBoxFaces(
  layerId: string,
  prefix: string,
  ox: number,
  oy: number,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  w0: number,
  w1: number,
  colors: {
    top: Partial<VectorObject>;
    left: Partial<VectorObject>;
    right: Partial<VectorObject>;
  }
): VectorObject[] {
  const topPts = [isoPt(ox, oy, u0, v0, w1), isoPt(ox, oy, u1, v0, w1), isoPt(ox, oy, u1, v1, w1), isoPt(ox, oy, u0, v1, w1)];
  const leftPts = [isoPt(ox, oy, u0, v1, w1), isoPt(ox, oy, u1, v1, w1), isoPt(ox, oy, u1, v1, w0), isoPt(ox, oy, u0, v1, w0)];
  const rightPts = [isoPt(ox, oy, u1, v1, w1), isoPt(ox, oy, u1, v0, w1), isoPt(ox, oy, u1, v0, w0), isoPt(ox, oy, u1, v1, w0)];

  return [
    createPathObjFromD(layerId, `${prefix} Top`, polyD(topPts), colors.top),
    createPathObjFromD(layerId, `${prefix} Left`, polyD(leftPts), colors.left),
    createPathObjFromD(layerId, `${prefix} Right`, polyD(rightPts), colors.right),
  ];
}

export const DESIGN_TEMPLATES: DesignTemplate[] = [
  {
    id: 'tpl_logo_apex',
    name: 'Geometric Brand Logo',
    category: 'Logo Design',
    width: 800,
    height: 800,
    accentColor: '#0EA5E9',
    description: 'Minimalist geometric emblem and wordmark ready for custom colors.',
    build: () =>
      buildDocFromObjects('Brand Logo', 800, 800, '#FFFFFF', (lid) => [
        createVectorObject('rect', lid, { name: 'Logo Tile', x: 250, y: 180, width: 300, height: 300, rx: 64, ry: 64, fill: createDefaultFill({ color: '#0F172A' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('polygon', lid, { name: 'Hex Crest', x: 310, y: 240, width: 180, height: 180, sides: 6, fill: { type: 'gradient', color: '#38BDF8', gradientId: 'grad_sky_ocean' }, stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('star', lid, { name: 'Center Star', x: 355, y: 285, width: 90, height: 90, spikes: 4, innerRadiusRatio: 0.35, fill: createDefaultFill({ color: '#FFFFFF' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('text', lid, { name: 'Brand Name', x: 160, y: 520, width: 480, height: 64, text: 'NORTHSTAR LABS', fontFamily: 'Plus Jakarta Sans', fontSize: 42, fontWeight: 700, letterSpacing: 4, textAlign: 'center', fill: createDefaultFill({ color: '#0F172A' }) }),
        createVectorObject('text', lid, { name: 'Tagline', x: 220, y: 585, width: 360, height: 36, text: 'PRECISION ENGINEERING', fontFamily: 'DM Sans', fontSize: 16, fontWeight: 500, letterSpacing: 5, textAlign: 'center', fill: createDefaultFill({ color: '#64748B' }) }),
      ]),
  },
  {
    id: 'tpl_biz_card',
    name: 'Executive Business Card',
    category: 'Business Card',
    width: 1050,
    height: 600,
    accentColor: '#1E3A8A',
    description: 'Clean visiting & business card layout with bold sidebar stripe.',
    build: () =>
      buildDocFromObjects('Business Card', 1050, 600, '#FFFFFF', (lid) => [
        createVectorObject('rect', lid, { name: 'Dark Accent Panel', x: 0, y: 0, width: 320, height: 600, fill: createDefaultFill({ color: '#0F172A' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('ellipse', lid, { name: 'Monogram Circle', x: 95, y: 180, width: 130, height: 130, fill: { type: 'gradient', color: '#38BDF8', gradientId: 'grad_sky_ocean' }, stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('text', lid, { name: 'Initials', x: 95, y: 222, width: 130, height: 50, text: 'VM', fontFamily: 'Plus Jakarta Sans', fontSize: 40, fontWeight: 700, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),
        createVectorObject('text', lid, { name: 'Person Name', x: 390, y: 150, width: 580, height: 56, text: 'Mosaddaq Rahman', fontFamily: 'Plus Jakarta Sans', fontSize: 44, fontWeight: 700, textAlign: 'left', fill: createDefaultFill({ color: '#0F172A' }) }),
        createVectorObject('text', lid, { name: 'Job Title', x: 390, y: 215, width: 580, height: 36, text: 'Creative Director & Vector Architect', fontFamily: 'DM Sans', fontSize: 20, fontWeight: 500, textAlign: 'left', fill: createDefaultFill({ color: '#0284C7' }) }),
        createVectorObject('rect', lid, { name: 'Divider Rule', x: 390, y: 278, width: 160, height: 4, fill: createDefaultFill({ color: '#0F172A' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('text', lid, { name: 'Contact Info', x: 390, y: 325, width: 560, height: 150, text: 'hello@vectormaster.studio\n+880 1700-000000\nDhaka · Creative District', fontFamily: 'DM Sans', fontSize: 20, fontWeight: 400, lineHeight: 1.7, textAlign: 'left', fill: createDefaultFill({ color: '#475569' }) }),
      ], 'CMYK'),
  },
  {
    id: 'tpl_id_card',
    name: 'Corporate ID Badge',
    category: 'ID Card',
    width: 638,
    height: 1013,
    accentColor: '#0284C7',
    description: 'Vertical employee or event identification card.',
    build: () =>
      buildDocFromObjects('ID Card', 638, 1013, '#F8FAFC', (lid) => [
        createVectorObject('rect', lid, { name: 'Top Banner', x: 0, y: 0, width: 638, height: 280, fill: { type: 'gradient', color: '#0EA5E9', gradientId: 'grad_sky_ocean' }, stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('ellipse', lid, { name: 'Avatar Frame', x: 199, y: 170, width: 240, height: 240, fill: createDefaultFill({ color: '#E2E8F0' }), stroke: createDefaultStroke({ color: '#FFFFFF', width: 8 }) }),
        createVectorObject('text', lid, { name: 'Org Name', x: 40, y: 65, width: 558, height: 48, text: 'VECTOR MASTER STUDIO', fontFamily: 'Plus Jakarta Sans', fontSize: 24, fontWeight: 700, letterSpacing: 2, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),
        createVectorObject('text', lid, { name: 'Staff Name', x: 40, y: 465, width: 558, height: 56, text: 'Ariana Sultana', fontFamily: 'Plus Jakarta Sans', fontSize: 38, fontWeight: 700, textAlign: 'center', fill: createDefaultFill({ color: '#0F172A' }) }),
        createVectorObject('text', lid, { name: 'Role', x: 40, y: 530, width: 558, height: 36, text: 'SENIOR ILLUSTRATOR', fontFamily: 'DM Sans', fontSize: 18, fontWeight: 600, letterSpacing: 3, textAlign: 'center', fill: createDefaultFill({ color: '#0284C7' }) }),
        createVectorObject('rect', lid, { name: 'ID Strip', x: 119, y: 650, width: 400, height: 90, rx: 12, ry: 12, fill: createDefaultFill({ color: '#0F172A' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('text', lid, { name: 'ID Number', x: 119, y: 678, width: 400, height: 36, text: 'ID: VM-2026-0418', fontFamily: 'JetBrains Mono', fontSize: 22, fontWeight: 600, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),
      ]),
  },
  {
    id: 'tpl_certificate',
    name: 'Award Certificate',
    category: 'Certificate',
    width: 1123,
    height: 794,
    accentColor: '#B45309',
    description: 'Formal landscape achievement certificate with double border and seal.',
    build: () =>
      buildDocFromObjects('Award Certificate', 1123, 794, '#FFFBEB', (lid) => [
        createVectorObject('rect', lid, { name: 'Outer Border', x: 36, y: 36, width: 1051, height: 722, fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#78350F', width: 6 }) }),
        createVectorObject('rect', lid, { name: 'Inner Border', x: 52, y: 52, width: 1019, height: 690, fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#D97706', width: 2 }) }),
        createVectorObject('text', lid, { name: 'Header', x: 120, y: 120, width: 883, height: 64, text: 'CERTIFICATE OF EXCELLENCE', fontFamily: 'Playfair Display', fontSize: 44, fontWeight: 700, letterSpacing: 3, textAlign: 'center', fill: createDefaultFill({ color: '#78350F' }) }),
        createVectorObject('text', lid, { name: 'Presented To', x: 120, y: 225, width: 883, height: 34, text: 'PROUDLY PRESENTED TO', fontFamily: 'DM Sans', fontSize: 16, fontWeight: 600, letterSpacing: 4, textAlign: 'center', fill: createDefaultFill({ color: '#92400E' }) }),
        createVectorObject('text', lid, { name: 'Recipient', x: 120, y: 290, width: 883, height: 84, text: 'Tanvir Ahmed', fontFamily: 'Playfair Display', fontSize: 64, fontWeight: 700, textAlign: 'center', fill: createDefaultFill({ color: '#111827' }) }),
        createVectorObject('text', lid, { name: 'Citation', x: 180, y: 410, width: 763, height: 80, text: 'In recognition of outstanding mastery in vector illustration and creative craftsmanship.', fontFamily: 'Lora', fontSize: 22, fontWeight: 400, lineHeight: 1.5, textAlign: 'center', fill: createDefaultFill({ color: '#4B5563' }) }),
        createVectorObject('star', lid, { name: 'Gold Seal', x: 501, y: 535, width: 120, height: 120, spikes: 12, innerRadiusRatio: 0.78, fill: createDefaultFill({ color: '#D97706' }), stroke: createDefaultStroke({ color: '#78350F', width: 3 }) }),
      ]),
  },
  {
    id: 'tpl_yt_thumb',
    name: 'YouTube Bold Thumbnail',
    category: 'YouTube',
    width: 1280,
    height: 720,
    accentColor: '#E11D48',
    description: 'High-contrast 16:9 thumbnail composition for creators.',
    build: () =>
      buildDocFromObjects('YouTube Thumbnail', 1280, 720, '#090D16', (lid) => [
        createVectorObject('rect', lid, { name: 'Gradient Backdrop', x: 0, y: 0, width: 1280, height: 720, fill: createDefaultFill({ color: '#0F172A' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('ellipse', lid, { name: 'Accent Glow', x: 760, y: 90, width: 520, height: 520, fill: { type: 'gradient', color: '#F59E0B', gradientId: 'grad_sunset_warm' }, stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('rect', lid, { name: 'Badge Tag', x: 80, y: 110, width: 280, height: 54, rx: 10, ry: 10, fill: createDefaultFill({ color: '#E11D48' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('text', lid, { name: 'Tag Label', x: 80, y: 122, width: 280, height: 34, text: 'PRO TUTORIAL', fontFamily: 'Oswald', fontSize: 26, fontWeight: 700, letterSpacing: 2, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),
        createVectorObject('text', lid, { name: 'Main Title', x: 80, y: 210, width: 640, height: 220, text: 'MASTER VECTOR\nDESIGN FAST', fontFamily: 'Oswald', fontSize: 88, fontWeight: 700, lineHeight: 1.05, textAlign: 'left', fill: createDefaultFill({ color: '#FFFFFF' }) }),
        createVectorObject('text', lid, { name: 'Subtitle', x: 80, y: 470, width: 600, height: 48, text: 'Step-by-step workflow in VECTOR MASTER 1.0', fontFamily: 'DM Sans', fontSize: 26, fontWeight: 500, textAlign: 'left', fill: createDefaultFill({ color: '#94A3B8' }) }),
      ]),
  },
  {
    id: 'tpl_ig_post',
    name: 'Social Promo Square',
    category: 'Social Media',
    width: 1080,
    height: 1080,
    accentColor: '#10B981',
    description: '1080x1080 Instagram post template with clean geometric framing.',
    build: () =>
      buildDocFromObjects('Social Promo', 1080, 1080, '#ECFDF5', (lid) => [
        createVectorObject('rect', lid, { name: 'Card Frame', x: 70, y: 70, width: 940, height: 940, rx: 36, ry: 36, fill: createDefaultFill({ color: '#FFFFFF' }), stroke: createDefaultStroke({ color: '#A7F3D0', width: 3 }) }),
        createVectorObject('rect', lid, { name: 'Hero Block', x: 120, y: 120, width: 840, height: 420, rx: 24, ry: 24, fill: { type: 'gradient', color: '#10B981', gradientId: 'grad_emerald_mint' }, stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('text', lid, { name: 'Headline', x: 120, y: 600, width: 840, height: 90, text: 'DESIGN WITHOUT LIMITS', fontFamily: 'Outfit', fontSize: 58, fontWeight: 700, textAlign: 'left', fill: createDefaultFill({ color: '#064E3B' }) }),
        createVectorObject('text', lid, { name: 'Body', x: 120, y: 710, width: 840, height: 110, text: 'Customize typography, swap palettes in one click, and export crisp SVG or print-ready PDF.', fontFamily: 'DM Sans', fontSize: 28, fontWeight: 400, lineHeight: 1.5, textAlign: 'left', fill: createDefaultFill({ color: '#374151' }) }),
        createVectorObject('rect', lid, { name: 'CTA Pill', x: 120, y: 860, width: 290, height: 74, rx: 37, ry: 37, fill: createDefaultFill({ color: '#064E3B' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('text', lid, { name: 'CTA Text', x: 120, y: 882, width: 290, height: 34, text: 'EXPLORE NOW', fontFamily: 'Plus Jakarta Sans', fontSize: 22, fontWeight: 700, letterSpacing: 2, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),
      ]),
  },
  {
    id: 'tpl_poster_bangla',
    name: 'Bangla Event Poster (পোস্টার)',
    category: 'Poster & Flyer',
    width: 794,
    height: 1123,
    accentColor: '#DC2626',
    description: 'Bilingual Bangla & English A4 cultural event poster template.',
    build: () =>
      buildDocFromObjects('Bangla Cultural Poster', 794, 1123, '#FFFBEB', (lid) => [
        createVectorObject('rect', lid, { name: 'Top Header Band', x: 0, y: 0, width: 794, height: 340, fill: createDefaultFill({ color: '#064E3B' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('ellipse', lid, { name: 'Crimson Sun', x: 257, y: 190, width: 280, height: 280, fill: createDefaultFill({ color: '#DC2626' }), stroke: createDefaultStroke({ color: '#FFFBEB', width: 10 }) }),
        createVectorObject('text', lid, { name: 'Bangla Headline', x: 60, y: 520, width: 674, height: 96, text: 'শিল্প ও নকশা প্রদর্শনী ২০২৬', fontFamily: 'Noto Sans Bengali', fontSize: 48, fontWeight: 700, textAlign: 'center', fill: createDefaultFill({ color: '#0F172A' }) }),
        createVectorObject('text', lid, { name: 'English Subtitle', x: 60, y: 630, width: 674, height: 48, text: 'ANNUAL VECTOR & TYPOGRAPHY EXHIBITION', fontFamily: 'Plus Jakarta Sans', fontSize: 20, fontWeight: 600, letterSpacing: 3, textAlign: 'center', fill: createDefaultFill({ color: '#064E3B' }) }),
        createVectorObject('text', lid, { name: 'Details', x: 100, y: 740, width: 594, height: 140, text: 'তারিখ: ১৫ ডিসেম্বর ২০২৬ · সকাল ১০টা\nস্থান: কেন্দ্রীয় শিল্পকলা গ্যালারি, ঢাকা', fontFamily: 'Hind Siliguri', fontSize: 24, fontWeight: 500, lineHeight: 1.7, textAlign: 'center', fill: createDefaultFill({ color: '#374151' }) }),
      ]),
  },
  {
    id: 'tpl_infographic',
    name: 'Analytics Infographic',
    category: 'Infographic & Chart',
    width: 1080,
    height: 1350,
    accentColor: '#4F46E5',
    description: 'Editable vector bar chart and KPI comparison infographic.',
    build: () =>
      buildDocFromObjects('Infographic Chart', 1080, 1350, '#FFFFFF', (lid) => [
        createVectorObject('text', lid, { name: 'Title', x: 80, y: 80, width: 920, height: 70, text: '2026 DESIGN GROWTH REPORT', fontFamily: 'Plus Jakarta Sans', fontSize: 46, fontWeight: 700, textAlign: 'left', fill: createDefaultFill({ color: '#0F172A' }) }),
        createVectorObject('rect', lid, { name: 'Bar Q1', x: 140, y: 660, width: 140, height: 320, rx: 12, ry: 12, fill: createDefaultFill({ color: '#CBD5E1' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('rect', lid, { name: 'Bar Q2', x: 340, y: 540, width: 140, height: 440, rx: 12, ry: 12, fill: createDefaultFill({ color: '#38BDF8' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('rect', lid, { name: 'Bar Q3', x: 540, y: 400, width: 140, height: 580, rx: 12, ry: 12, fill: createDefaultFill({ color: '#2563EB' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('rect', lid, { name: 'Bar Q4', x: 740, y: 240, width: 140, height: 740, rx: 12, ry: 12, fill: createDefaultFill({ color: '#4F46E5' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('rect', lid, { name: 'Baseline', x: 100, y: 984, width: 880, height: 6, fill: createDefaultFill({ color: '#0F172A' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('text', lid, { name: 'Axis Labels', x: 140, y: 1010, width: 740, height: 40, text: 'Q1             Q2             Q3             Q4', fontFamily: 'JetBrains Mono', fontSize: 24, fontWeight: 600, textAlign: 'center', fill: createDefaultFill({ color: '#334155' }) }),
      ]),
  },
  {
    id: 'tpl_tshirt_sticker',
    name: 'T-Shirt & Die-Cut Sticker',
    category: 'Apparel & Sticker',
    width: 1000,
    height: 1000,
    accentColor: '#F59E0B',
    description: 'Bold crest illustration sized for apparel print and vinyl stickers.',
    build: () =>
      buildDocFromObjects('Apparel Emblem', 1000, 1000, 'transparent', (lid) => [
        createVectorObject('ellipse', lid, { name: 'Sticker Outline', x: 120, y: 120, width: 760, height: 760, fill: createDefaultFill({ color: '#FFFFFF' }), stroke: createDefaultStroke({ color: '#0F172A', width: 18 }) }),
        createVectorObject('ellipse', lid, { name: 'Inner Ring', x: 170, y: 170, width: 660, height: 660, fill: createDefaultFill({ color: '#0F172A' }), stroke: createDefaultStroke({ color: '#F59E0B', width: 8 }) }),
        createVectorObject('star', lid, { name: 'Hero Star', x: 340, y: 260, width: 320, height: 320, spikes: 5, innerRadiusRatio: 0.45, fill: createDefaultFill({ color: '#F59E0B' }), stroke: createDefaultStroke({ type: 'none', width: 0 }) }),
        createVectorObject('text', lid, { name: 'Crest Motto', x: 220, y: 615, width: 560, height: 70, text: 'CREATE · ILLUSTRATE', fontFamily: 'Oswald', fontSize: 48, fontWeight: 700, letterSpacing: 4, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),
      ]),
  },
  {
    id: 'tpl_product_label',
    name: 'Artisan Product Label',
    category: 'Packaging & Label',
    width: 1000,
    height: 640,
    accentColor: '#059669',
    description: 'Bottle & box packaging label with typographic hierarchy.',
    build: () =>
      buildDocFromObjects('Product Label', 1000, 640, '#F8FAFC', (lid) => [
        createVectorObject('rect', lid, { name: 'Label Border', x: 32, y: 32, width: 936, height: 576, rx: 16, ry: 16, fill: createDefaultFill({ color: '#FFFFFF' }), stroke: createDefaultStroke({ color: '#064E3B', width: 6 }) }),
        createVectorObject('text', lid, { name: 'Origin Badge', x: 80, y: 80, width: 840, height: 36, text: 'SMALL BATCH BOTANICALS · EST. 2026', fontFamily: 'DM Sans', fontSize: 18, fontWeight: 600, letterSpacing: 4, textAlign: 'center', fill: createDefaultFill({ color: '#059669' }) }),
        createVectorObject('text', lid, { name: 'Product Name', x: 80, y: 170, width: 840, height: 110, text: 'Sylhet Green Tea', fontFamily: 'Playfair Display', fontSize: 78, fontWeight: 700, textAlign: 'center', fill: createDefaultFill({ color: '#0F172A' }) }),
        createVectorObject('text', lid, { name: 'Net Weight', x: 80, y: 480, width: 840, height: 42, text: 'NET WT. 250G · 100% ORGANIC LEAF', fontFamily: 'JetBrains Mono', fontSize: 20, fontWeight: 600, textAlign: 'center', fill: createDefaultFill({ color: '#475569' }) }),
      ]),
  },
  // UI/UX Wireframe Templates
  {
    id: 'tpl_ux_saas_dashboard',
    name: 'SaaS Dashboard Wireframe',
    category: 'UI/UX Wireframe',
    width: 1440,
    height: 900,
    accentColor: '#0284C7',
    description: 'Desktop analytics console wireframe with sidebar rail, KPI strip, trend chart, and table.',
    build: () =>
      buildDocFromObjects('SaaS Dashboard Wireframe', 1440, 900, '#F1F5F9', (lid) => {
        const noneStroke = createDefaultStroke({ type: 'none', width: 0 });
        const wireStroke = createDefaultStroke({ color: '#CBD5E1', width: 2 });
        const cardFill = createDefaultFill({ color: '#FFFFFF' });
        const skelFill = createDefaultFill({ color: '#E2E8F0' });
        const mutedSkelFill = createDefaultFill({ color: '#CBD5E1' });
        const accentFill = createDefaultFill({ color: '#0284C7' });

        const objs: VectorObject[] = [
          // App Shell
          createVectorObject('rect', lid, { name: 'Viewport Frame', x: 36, y: 36, width: 1368, height: 828, rx: 16, ry: 16, fill: createDefaultFill({ color: '#F8FAFC' }), stroke: wireStroke }),
          // Left Sidebar Rail
          createVectorObject('rect', lid, { name: 'Sidebar Rail', x: 36, y: 36, width: 248, height: 828, rx: 16, ry: 16, fill: createDefaultFill({ color: '#0F172A' }), stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Brand Mark', x: 64, y: 68, width: 32, height: 32, rx: 8, ry: 8, fill: accentFill, stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'Workspace Title', x: 108, y: 72, width: 150, height: 28, text: 'ACME METRICS', fontFamily: 'Plus Jakarta Sans', fontSize: 16, fontWeight: 700, textAlign: 'left', fill: createDefaultFill({ color: '#F8FAFC' }) }),
          // Nav Items
          createVectorObject('rect', lid, { name: 'Nav Active Pill', x: 56, y: 132, width: 208, height: 40, rx: 8, ry: 8, fill: createDefaultFill({ color: '#1E293B' }), stroke: createDefaultStroke({ color: '#38BDF8', width: 1.5 }) }),
          createVectorObject('rect', lid, { name: 'Nav Label 1', x: 74, y: 146, width: 120, height: 12, rx: 4, ry: 4, fill: createDefaultFill({ color: '#38BDF8' }), stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Nav Label 2', x: 74, y: 196, width: 142, height: 12, rx: 4, ry: 4, fill: createDefaultFill({ color: '#475569' }), stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Nav Label 3', x: 74, y: 240, width: 112, height: 12, rx: 4, ry: 4, fill: createDefaultFill({ color: '#475569' }), stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Nav Label 4', x: 74, y: 284, width: 134, height: 12, rx: 4, ry: 4, fill: createDefaultFill({ color: '#475569' }), stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Nav Label 5', x: 74, y: 328, width: 96, height: 12, rx: 4, ry: 4, fill: createDefaultFill({ color: '#475569' }), stroke: noneStroke }),

          // Top Header Bar
          createVectorObject('rect', lid, { name: 'Top Header', x: 284, y: 36, width: 1120, height: 76, fill: cardFill, stroke: wireStroke }),
          createVectorObject('text', lid, { name: 'Breadcrumb', x: 316, y: 62, width: 320, height: 26, text: 'Workspace / Analytics Overview', fontFamily: 'DM Sans', fontSize: 16, fontWeight: 600, textAlign: 'left', fill: createDefaultFill({ color: '#334155' }) }),
          createVectorObject('rect', lid, { name: 'Search Input', x: 930, y: 54, width: 250, height: 40, rx: 8, ry: 8, fill: createDefaultFill({ color: '#F8FAFC' }), stroke: wireStroke }),
          createVectorObject('rect', lid, { name: 'Primary CTA', x: 1196, y: 54, width: 132, height: 40, rx: 8, ry: 8, fill: accentFill, stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'CTA Label', x: 1196, y: 64, width: 132, height: 22, text: 'Export CSV', fontFamily: 'Plus Jakarta Sans', fontSize: 13, fontWeight: 600, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),
          createVectorObject('ellipse', lid, { name: 'User Avatar', x: 1344, y: 56, width: 36, height: 36, fill: mutedSkelFill, stroke: noneStroke }),
        ];

        // 4 KPI Cards
        const kpiLabels = ['ACTIVE USERS', 'MRR REVENUE', 'CONVERSION', 'RETENTION'];
        const kpiValues = ['24,810', '$142,900', '4.82%', '94.6%'];
        kpiLabels.forEach((lbl, idx) => {
          const kx = 316 + idx * 270;
          objs.push(
            createVectorObject('rect', lid, { name: `KPI Card ${idx + 1}`, x: kx, y: 140, width: 248, height: 126, rx: 12, ry: 12, fill: cardFill, stroke: wireStroke }),
            createVectorObject('text', lid, { name: `KPI Title ${idx + 1}`, x: kx + 20, y: 160, width: 180, height: 20, text: lbl, fontFamily: 'DM Sans', fontSize: 12, fontWeight: 600, letterSpacing: 1, textAlign: 'left', fill: createDefaultFill({ color: '#64748B' }) }),
            createVectorObject('text', lid, { name: `KPI Value ${idx + 1}`, x: kx + 20, y: 192, width: 180, height: 38, text: kpiValues[idx], fontFamily: 'JetBrains Mono', fontSize: 28, fontWeight: 700, textAlign: 'left', fill: createDefaultFill({ color: '#0F172A' }) }),
            createVectorObject('rect', lid, { name: `KPI Trend Track ${idx + 1}`, x: kx + 20, y: 240, width: 208, height: 8, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
            createVectorObject('rect', lid, { name: `KPI Trend Fill ${idx + 1}`, x: kx + 20, y: 240, width: 110 + idx * 24, height: 8, rx: 4, ry: 4, fill: idx === 2 ? createDefaultFill({ color: '#10B981' }) : accentFill, stroke: noneStroke })
          );
        });

        // Main Chart & Activity Panel
        objs.push(
          createVectorObject('rect', lid, { name: 'Main Chart Card', x: 316, y: 292, width: 700, height: 316, rx: 12, ry: 12, fill: cardFill, stroke: wireStroke }),
          createVectorObject('text', lid, { name: 'Chart Heading', x: 342, y: 316, width: 320, height: 24, text: 'Weekly Throughput Trend', fontFamily: 'Plus Jakarta Sans', fontSize: 16, fontWeight: 700, textAlign: 'left', fill: createDefaultFill({ color: '#0F172A' }) }),
          ...[380, 440, 500, 560].map((gy, gi) =>
            createPathObjFromD(lid, `Chart Gridline ${gi + 1}`, `M 348 ${gy} H 980`, {
              fill: createDefaultFill({ type: 'none' }),
              stroke: createDefaultStroke({ color: '#E2E8F0', width: 1.5, dashArray: [6, 6] }),
            })
          ),
          createPathObjFromD(lid, 'Chart Line', 'M 354 530 C 420 510, 450 430, 510 445 C 570 460, 620 390, 680 410 C 740 430, 810 355, 875 372 C 920 384, 950 350, 976 346', { fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#0284C7', width: 4 }) }),

          createVectorObject('rect', lid, { name: 'Side Breakdown Card', x: 1038, y: 292, width: 336, height: 316, rx: 12, ry: 12, fill: cardFill, stroke: wireStroke }),
          createVectorObject('text', lid, { name: 'Breakdown Heading', x: 1062, y: 316, width: 260, height: 24, text: 'Channel Split', fontFamily: 'Plus Jakarta Sans', fontSize: 16, fontWeight: 700, textAlign: 'left', fill: createDefaultFill({ color: '#0F172A' }) }),
          createVectorObject('ellipse', lid, { name: 'Donut Outer', x: 1126, y: 374, width: 160, height: 160, fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#0284C7', width: 24 }) }),
          createVectorObject('ellipse', lid, { name: 'Donut Accent', x: 1126, y: 374, width: 160, height: 160, fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#38BDF8', width: 24, dashArray: [160, 400] }) }),
          createVectorObject('rect', lid, { name: 'Legend Bar 1', x: 1084, y: 562, width: 92, height: 12, rx: 4, ry: 4, fill: accentFill, stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Legend Bar 2', x: 1200, y: 562, width: 92, height: 12, rx: 4, ry: 4, fill: mutedSkelFill, stroke: noneStroke }),

          // Bottom Table Wireframe
          createVectorObject('rect', lid, { name: 'Data Table Card', x: 316, y: 632, width: 1058, height: 200, rx: 12, ry: 12, fill: cardFill, stroke: wireStroke }),
          createVectorObject('rect', lid, { name: 'Table Header Strip', x: 318, y: 634, width: 1054, height: 42, rx: 8, ry: 8, fill: createDefaultFill({ color: '#F8FAFC' }), stroke: noneStroke })
        );

        [0, 1, 2].forEach((row) => {
          const ry = 696 + row * 44;
          objs.push(
            createVectorObject('rect', lid, { name: `Row ${row + 1} Col A`, x: 344, y: ry, width: 180, height: 14, rx: 4, ry: 4, fill: mutedSkelFill, stroke: noneStroke }),
            createVectorObject('rect', lid, { name: `Row ${row + 1} Col B`, x: 584, y: ry, width: 260, height: 14, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
            createVectorObject('rect', lid, { name: `Row ${row + 1} Col C`, x: 920, y: ry, width: 140, height: 14, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
            createVectorObject('rect', lid, { name: `Row ${row + 1} Metric`, x: 1180, y: ry, width: 156, height: 14, rx: 4, ry: 4, fill: row === 0 ? accentFill : mutedSkelFill, stroke: noneStroke })
          );
        });

        return objs;
      }),
  },
  {
    id: 'tpl_ux_mobile_flow',
    name: 'Mobile App 3-Screen UX Flow',
    category: 'UI/UX Wireframe',
    width: 1280,
    height: 860,
    accentColor: '#4F46E5',
    description: 'Three linked mobile app wireframes (Welcome, Explore Grid, Checkout) with flow arrows.',
    build: () =>
      buildDocFromObjects('Mobile UX Flow', 1280, 860, '#F8FAFC', (lid) => {
        const noneStroke = createDefaultStroke({ type: 'none', width: 0 });
        const frameStroke = createDefaultStroke({ color: '#1E293B', width: 6 });
        const wireStroke = createDefaultStroke({ color: '#CBD5E1', width: 2 });
        const accentFill = createDefaultFill({ color: '#4F46E5' });
        const skelFill = createDefaultFill({ color: '#E2E8F0' });
        const screenXs = [90, 490, 890];
        const titles = ['01. WELCOME', '02. FEATURES', '03. CHECKOUT'];
        const objs: VectorObject[] = [];

        screenXs.forEach((sx, idx) => {
          const sy = 104;
          const sw = 300;
          const sh = 652;
          objs.push(
            createVectorObject('text', lid, { name: `Screen Caption ${idx + 1}`, x: sx, y: 56, width: sw, height: 32, text: titles[idx], fontFamily: 'JetBrains Mono', fontSize: 15, fontWeight: 700, letterSpacing: 1.5, textAlign: 'center', fill: createDefaultFill({ color: '#334155' }) }),
            createVectorObject('rect', lid, { name: `Phone Chassis ${idx + 1}`, x: sx, y: sy, width: sw, height: sh, rx: 36, ry: 36, fill: createDefaultFill({ color: '#FFFFFF' }), stroke: frameStroke }),
            createVectorObject('rect', lid, { name: `Dynamic Notch ${idx + 1}`, x: sx + 104, y: sy + 16, width: 92, height: 18, rx: 9, ry: 9, fill: createDefaultFill({ color: '#0F172A' }), stroke: noneStroke })
          );
        });

        // Screen 1: Splash & Onboarding
        objs.push(
          createVectorObject('rect', lid, { name: 'Hero Placeholder', x: 118, y: 170, width: 244, height: 240, rx: 20, ry: 20, fill: createDefaultFill({ color: '#EEF2FF' }), stroke: createDefaultStroke({ color: '#818CF8', width: 2 }) }),
          createPathObjFromD(lid, 'Hero Cross Diagonal A', 'M 124 176 L 356 404', { fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#A5B4FC', width: 2 }) }),
          createPathObjFromD(lid, 'Hero Cross Diagonal B', 'M 356 176 L 124 404', { fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#A5B4FC', width: 2 }) }),
          createVectorObject('rect', lid, { name: 'S1 Title Line', x: 136, y: 446, width: 208, height: 20, rx: 6, ry: 6, fill: createDefaultFill({ color: '#0F172A' }), stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'S1 Copy Line 1', x: 124, y: 486, width: 232, height: 12, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'S1 Copy Line 2', x: 146, y: 508, width: 188, height: 12, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
          createVectorObject('ellipse', lid, { name: 'Pager Dot 1', x: 214, y: 562, width: 10, height: 10, fill: accentFill, stroke: noneStroke }),
          createVectorObject('ellipse', lid, { name: 'Pager Dot 2', x: 234, y: 562, width: 10, height: 10, fill: skelFill, stroke: noneStroke }),
          createVectorObject('ellipse', lid, { name: 'Pager Dot 3', x: 254, y: 562, width: 10, height: 10, fill: skelFill, stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'S1 Primary CTA', x: 122, y: 660, width: 236, height: 50, rx: 14, ry: 14, fill: accentFill, stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'S1 CTA Label', x: 122, y: 673, width: 236, height: 24, text: 'Get Started', fontFamily: 'Plus Jakarta Sans', fontSize: 16, fontWeight: 700, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) })
        );

        // Screen 2: Feature Bento Grid
        objs.push(
          createVectorObject('rect', lid, { name: 'S2 Top Title', x: 516, y: 164, width: 168, height: 18, rx: 5, ry: 5, fill: createDefaultFill({ color: '#0F172A' }), stroke: noneStroke }),
          createVectorObject('ellipse', lid, { name: 'S2 Profile Icon', x: 728, y: 158, width: 34, height: 34, fill: skelFill, stroke: noneStroke })
        );
        [0, 1, 2, 3].forEach((c) => {
          const cx = 516 + (c % 2) * 128;
          const cy = 218 + Math.floor(c / 2) * 172;
          objs.push(
            createVectorObject('rect', lid, { name: `S2 Card ${c + 1}`, x: cx, y: cy, width: 118, height: 156, rx: 16, ry: 16, fill: createDefaultFill({ color: c === 0 ? '#EEF2FF' : '#F8FAFC' }), stroke: c === 0 ? createDefaultStroke({ color: '#4F46E5', width: 2 }) : wireStroke }),
            createVectorObject('ellipse', lid, { name: `S2 Card Icon ${c + 1}`, x: cx + 16, y: cy + 20, width: 38, height: 38, fill: c === 0 ? accentFill : skelFill, stroke: noneStroke }),
            createVectorObject('rect', lid, { name: `S2 Card Label ${c + 1}`, x: cx + 16, y: cy + 84, width: 82, height: 12, rx: 4, ry: 4, fill: createDefaultFill({ color: '#334155' }), stroke: noneStroke }),
            createVectorObject('rect', lid, { name: `S2 Card Sub ${c + 1}`, x: cx + 16, y: cy + 106, width: 64, height: 10, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke })
          );
        });
        objs.push(
          createVectorObject('rect', lid, { name: 'S2 Bottom Tab Bar', x: 506, y: 682, width: 268, height: 54, rx: 16, ry: 16, fill: createDefaultFill({ color: '#0F172A' }), stroke: noneStroke })
        );

        // Screen 3: Checkout Summary
        objs.push(
          createVectorObject('rect', lid, { name: 'S3 Header Bar', x: 916, y: 164, width: 180, height: 18, rx: 5, ry: 5, fill: createDefaultFill({ color: '#0F172A' }), stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'S3 Summary Card', x: 916, y: 214, width: 248, height: 228, rx: 16, ry: 16, fill: createDefaultFill({ color: '#F8FAFC' }), stroke: wireStroke }),
          createVectorObject('rect', lid, { name: 'S3 Item 1', x: 936, y: 242, width: 140, height: 14, rx: 4, ry: 4, fill: createDefaultFill({ color: '#334155' }), stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'S3 Price 1', x: 1094, y: 238, width: 52, height: 20, text: '$48.00', fontFamily: 'JetBrains Mono', fontSize: 13, fontWeight: 600, textAlign: 'right', fill: createDefaultFill({ color: '#0F172A' }) }),
          createVectorObject('rect', lid, { name: 'S3 Item 2', x: 936, y: 292, width: 120, height: 14, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'S3 Price 2', x: 1094, y: 288, width: 52, height: 20, text: '$12.00', fontFamily: 'JetBrains Mono', fontSize: 13, fontWeight: 600, textAlign: 'right', fill: createDefaultFill({ color: '#64748B' }) }),
          createVectorObject('rect', lid, { name: 'S3 Divider', x: 936, y: 344, width: 208, height: 2, fill: skelFill, stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'S3 Total Label', x: 936, y: 376, width: 100, height: 24, text: 'Total', fontFamily: 'Plus Jakarta Sans', fontSize: 16, fontWeight: 700, textAlign: 'left', fill: createDefaultFill({ color: '#0F172A' }) }),
          createVectorObject('text', lid, { name: 'S3 Total Value', x: 1054, y: 374, width: 92, height: 24, text: '$60.00', fontFamily: 'JetBrains Mono', fontSize: 18, fontWeight: 700, textAlign: 'right', fill: accentFill }),
          createVectorObject('rect', lid, { name: 'S3 Promo Input', x: 916, y: 472, width: 248, height: 48, rx: 12, ry: 12, fill: createDefaultFill({ color: '#FFFFFF' }), stroke: wireStroke }),
          createVectorObject('rect', lid, { name: 'S3 Pay CTA', x: 922, y: 660, width: 236, height: 50, rx: 14, ry: 14, fill: accentFill, stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'S3 CTA Label', x: 922, y: 673, width: 236, height: 24, text: 'Confirm Order', fontFamily: 'Plus Jakarta Sans', fontSize: 16, fontWeight: 700, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),

          // Flow Arrows between screens
          createPathObjFromD(lid, 'Flow Arrow 1-2', 'M 406 430 L 474 430', { fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#4F46E5', width: 3, endArrow: 'arrow' }) }),
          createPathObjFromD(lid, 'Flow Arrow 2-3', 'M 806 430 L 874 430', { fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#4F46E5', width: 3, endArrow: 'arrow' }) })
        );

        return objs;
      }),
  },
  {
    id: 'tpl_ux_landing_hero',
    name: 'Web Landing Page Wireframe Kit',
    category: 'UI/UX Wireframe',
    width: 1440,
    height: 1024,
    accentColor: '#0EA5E9',
    description: 'Desktop SaaS landing page wireframe with 3-zone navbar, split hero, and 3-column bento.',
    build: () =>
      buildDocFromObjects('Web Landing Wireframe', 1440, 1024, '#FFFFFF', (lid) => {
        const noneStroke = createDefaultStroke({ type: 'none', width: 0 });
        const wireStroke = createDefaultStroke({ color: '#CBD5E1', width: 2 });
        const skelFill = createDefaultFill({ color: '#E2E8F0' });
        const darkFill = createDefaultFill({ color: '#0F172A' });
        const accentFill = createDefaultFill({ color: '#0EA5E9' });

        return [
          // Top Nav Bar (3-zone layout)
          createVectorObject('rect', lid, { name: 'Navbar Surface', x: 0, y: 0, width: 1440, height: 84, fill: createDefaultFill({ color: '#FFFFFF' }), stroke: wireStroke }),
          createVectorObject('text', lid, { name: 'Brand Wordmark', x: 84, y: 28, width: 180, height: 32, text: 'ORBITAL', fontFamily: 'Plus Jakarta Sans', fontSize: 22, fontWeight: 700, textAlign: 'left', fill: darkFill }),
          createVectorObject('rect', lid, { name: 'Nav Link 1', x: 520, y: 36, width: 72, height: 12, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Nav Link 2', x: 628, y: 36, width: 72, height: 12, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Nav Link 3', x: 736, y: 36, width: 72, height: 12, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Nav Link 4', x: 844, y: 36, width: 72, height: 12, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Nav CTA', x: 1212, y: 22, width: 144, height: 40, rx: 8, ry: 8, fill: darkFill, stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'Nav CTA Text', x: 1212, y: 32, width: 144, height: 20, text: 'Start Trial', fontFamily: 'Plus Jakarta Sans', fontSize: 14, fontWeight: 600, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),

          // Split Hero Section
          createVectorObject('text', lid, { name: 'Hero Kicker', x: 84, y: 160, width: 420, height: 24, text: 'DESIGN SYSTEM WIREFRAME · 1440PX', fontFamily: 'JetBrains Mono', fontSize: 13, fontWeight: 600, letterSpacing: 2, textAlign: 'left', fill: accentFill }),
          createVectorObject('text', lid, { name: 'Hero Headline', x: 84, y: 204, width: 560, height: 140, text: 'Ship Vector Interfaces\nTwice as Fast', fontFamily: 'Plus Jakarta Sans', fontSize: 52, fontWeight: 700, lineHeight: 1.15, textAlign: 'left', fill: darkFill }),
          createVectorObject('rect', lid, { name: 'Hero Copy 1', x: 84, y: 370, width: 510, height: 14, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Hero Copy 2', x: 84, y: 398, width: 460, height: 14, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Hero Copy 3', x: 84, y: 426, width: 320, height: 14, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Hero Primary CTA', x: 84, y: 484, width: 186, height: 50, rx: 10, ry: 10, fill: accentFill, stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'Hero Primary Label', x: 84, y: 498, width: 186, height: 22, text: 'Build Prototype', fontFamily: 'Plus Jakarta Sans', fontSize: 15, fontWeight: 700, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),
          createVectorObject('rect', lid, { name: 'Hero Secondary CTA', x: 288, y: 484, width: 164, height: 50, rx: 10, ry: 10, fill: createDefaultFill({ color: '#FFFFFF' }), stroke: wireStroke }),
          createVectorObject('text', lid, { name: 'Hero Secondary Label', x: 288, y: 498, width: 164, height: 22, text: 'View Specs', fontFamily: 'Plus Jakarta Sans', fontSize: 15, fontWeight: 600, textAlign: 'center', fill: darkFill }),

          // Hero Right Media Browser Placeholder
          createVectorObject('rect', lid, { name: 'Hero Media Frame', x: 704, y: 148, width: 652, height: 420, rx: 16, ry: 16, fill: createDefaultFill({ color: '#F8FAFC' }), stroke: wireStroke }),
          createVectorObject('rect', lid, { name: 'Media Chrome Bar', x: 704, y: 148, width: 652, height: 44, rx: 16, ry: 16, fill: createDefaultFill({ color: '#F1F5F9' }), stroke: wireStroke }),
          createPathObjFromD(lid, 'Hero Media Cross A', 'M 736 220 L 1324 536', { fill: createDefaultFill({ type: 'none' }), stroke: wireStroke }),
          createPathObjFromD(lid, 'Hero Media Cross B', 'M 1324 220 L 736 536', { fill: createDefaultFill({ type: 'none' }), stroke: wireStroke }),

          // 3-Column Bento Feature Strip
          createVectorObject('rect', lid, { name: 'Section Rule', x: 84, y: 632, width: 1272, height: 2, fill: skelFill, stroke: noneStroke }),
          ...[0, 1, 2].flatMap((col) => {
            const cx = 84 + col * 438;
            return [
              createVectorObject('rect', lid, { name: `Feature Card ${col + 1}`, x: cx, y: 676, width: 396, height: 268, rx: 14, ry: 14, fill: createDefaultFill({ color: '#F8FAFC' }), stroke: wireStroke }),
              createVectorObject('rect', lid, { name: `Feature Icon ${col + 1}`, x: cx + 28, y: 706, width: 48, height: 48, rx: 12, ry: 12, fill: col === 0 ? accentFill : darkFill, stroke: noneStroke }),
              createVectorObject('text', lid, { name: `Feature Title ${col + 1}`, x: cx + 28, y: 778, width: 320, height: 28, text: ['01. Precision Grid', '02. Token Library', '03. Live Export'][col], fontFamily: 'Plus Jakarta Sans', fontSize: 20, fontWeight: 700, textAlign: 'left', fill: darkFill }),
              createVectorObject('rect', lid, { name: `Feature Line A ${col + 1}`, x: cx + 28, y: 826, width: 332, height: 12, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
              createVectorObject('rect', lid, { name: `Feature Line B ${col + 1}`, x: cx + 28, y: 852, width: 278, height: 12, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
              createVectorObject('rect', lid, { name: `Feature Line C ${col + 1}`, x: cx + 28, y: 878, width: 210, height: 12, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
            ];
          }),
        ];
      }),
  },
  // Isometric Branding Templates
  {
    id: 'tpl_iso_cube_monogram',
    name: 'Isometric Modular Brand Identity',
    category: 'Isometric Branding',
    width: 1000,
    height: 1000,
    accentColor: '#0284C7',
    description: 'Precision 30-degree isometric modular cube identity on architectural dark slate.',
    build: () =>
      buildDocFromObjects('Isometric Brand Cube', 1000, 1000, '#0F172A', (lid) => {
        const ox = 500;
        const oy = 310;
        const crispEdge = createDefaultStroke({ color: '#0F172A', width: 3 });
        const guideStroke = createDefaultStroke({ color: '#1E293B', width: 2 });

        // Shadow ground plane
        const shadowPts = [isoPt(ox, oy, -40, -40, -180), isoPt(ox, oy, 220, -40, -180), isoPt(ox, oy, 220, 220, -180), isoPt(ox, oy, -40, 220, -180)];
        // Base plinth + stepped architectural blocks + floating accent cap
        const baseCube = createIsoBoxFaces(lid, 'Base Block', ox, oy, 0, 180, 0, 180, -135, -15, {
          top: { fill: createDefaultFill({ color: '#38BDF8' }), stroke: crispEdge },
          left: { fill: createDefaultFill({ color: '#0284C7' }), stroke: crispEdge },
          right: { fill: createDefaultFill({ color: '#1E3A8A' }), stroke: crispEdge },
        });
        const cornerStep = createIsoBoxFaces(lid, 'Step Block', ox, oy, 0, 96, 84, 180, -15, 76, {
          top: { fill: { type: 'gradient', color: '#38BDF8', gradientId: 'grad_sky_ocean' }, stroke: crispEdge },
          left: { fill: createDefaultFill({ color: '#0EA5E9' }), stroke: crispEdge },
          right: { fill: createDefaultFill({ color: '#1D4ED8' }), stroke: crispEdge },
        });
        const floatingCap = createIsoBoxFaces(lid, 'Accent Cap', ox, oy, 96, 180, 0, 84, 28, 108, {
          top: { fill: createDefaultFill({ color: '#F8FAFC' }), stroke: crispEdge },
          left: { fill: createDefaultFill({ color: '#BAE6FD' }), stroke: crispEdge },
          right: { fill: createDefaultFill({ color: '#38BDF8' }), stroke: crispEdge },
        });

        // Isometric grid backdrop lines
        const gridLines = [
          polyD([isoPt(ox, oy, -120, -120, -180), isoPt(ox, oy, 300, -120, -180)], false),
          polyD([isoPt(ox, oy, -120, 280, -180), isoPt(ox, oy, 300, 280, -180)], false),
          polyD([isoPt(ox, oy, -120, -120, -180), isoPt(ox, oy, -120, 300, -180)], false),
          polyD([isoPt(ox, oy, 280, -120, -180), isoPt(ox, oy, 280, 300, -180)], false),
        ];

        return [
          ...gridLines.map((gd, gi) =>
            createPathObjFromD(lid, `Isometric Grid Line ${gi + 1}`, gd, {
              fill: createDefaultFill({ type: 'none' }),
              stroke: guideStroke,
            })
          ),
          createPathObjFromD(lid, 'Cast Ground Plane', polyD(shadowPts), { fill: createDefaultFill({ color: '#020617' }), opacity: 0.75, stroke: createDefaultStroke({ color: '#1E293B', width: 2 }) }),
          ...baseCube,
          ...cornerStep,
          ...floatingCap,
          createVectorObject('text', lid, { name: 'Brand Wordmark', x: 140, y: 726, width: 720, height: 66, text: 'AXONOMETRIC LABS', fontFamily: 'Plus Jakarta Sans', fontSize: 46, fontWeight: 700, letterSpacing: 6, textAlign: 'center', fill: createDefaultFill({ color: '#F8FAFC' }) }),
          createVectorObject('text', lid, { name: 'Brand Subline', x: 180, y: 798, width: 640, height: 36, text: 'SPATIAL BRAND ARCHITECTURE', fontFamily: 'JetBrains Mono', fontSize: 16, fontWeight: 500, letterSpacing: 5, textAlign: 'center', fill: createDefaultFill({ color: '#38BDF8' }) }),
        ];
      }),
  },
  {
    id: 'tpl_iso_packaging_box',
    name: 'Isometric Product Packaging Box',
    category: 'Isometric Branding',
    width: 1080,
    height: 1080,
    accentColor: '#F59E0B',
    description: '3D isometric software & hardware product box mockup with editable planes and stripe.',
    build: () =>
      buildDocFromObjects('Isometric Product Box', 1080, 1080, '#F8FAFC', (lid) => {
        const ox = 540;
        const oy = 320;
        const edge = createDefaultStroke({ color: '#0F172A', width: 4 });
        const noneStroke = createDefaultStroke({ type: 'none', width: 0 });

        const shadowPts = [isoPt(ox, oy, -20, -20, -185), isoPt(ox, oy, 215, -20, -185), isoPt(ox, oy, 215, 255, -185), isoPt(ox, oy, -20, 255, -185)];
        const boxBody = createIsoBoxFaces(lid, 'Package Body', ox, oy, 0, 175, 0, 220, -160, 20, {
          top: { fill: createDefaultFill({ color: '#FFFFFF' }), stroke: edge },
          left: { fill: createDefaultFill({ color: '#0F172A' }), stroke: edge },
          right: { fill: createDefaultFill({ color: '#E2E8F0' }), stroke: edge },
        });
        const lidRim = createIsoBoxFaces(lid, 'Lid Collar', ox, oy, -4, 179, -4, 224, 20, 62, {
          top: { fill: { type: 'gradient', color: '#F59E0B', gradientId: 'grad_sunset_warm' }, stroke: edge },
          left: { fill: createDefaultFill({ color: '#F59E0B' }), stroke: edge },
          right: { fill: createDefaultFill({ color: '#D97706' }), stroke: edge },
        });

        // Accent diagonal stripe across front-left dark face + geometric diamond crest on top lid
        const frontStripe = [isoPt(ox, oy, 28, 220, -105), isoPt(ox, oy, 148, 220, -105), isoPt(ox, oy, 148, 220, -72), isoPt(ox, oy, 28, 220, -72)];
        const crestPts = [isoPt(ox, oy, 88, 70, 63), isoPt(ox, oy, 128, 110, 63), isoPt(ox, oy, 88, 150, 63), isoPt(ox, oy, 48, 110, 63)];

        return [
          createPathObjFromD(lid, 'Box Ground Shadow', polyD(shadowPts), { fill: createDefaultFill({ color: '#CBD5E1' }), opacity: 0.55, stroke: noneStroke }),
          ...boxBody,
          ...lidRim,
          createPathObjFromD(lid, 'Front Gold Band', polyD(frontStripe), { fill: createDefaultFill({ color: '#F59E0B' }), stroke: noneStroke }),
          createPathObjFromD(lid, 'Top Lid Crest', polyD(crestPts), { fill: createDefaultFill({ color: '#FFFFFF' }), stroke: edge }),
          createVectorObject('text', lid, { name: 'Edition Kicker', x: 140, y: 780, width: 800, height: 32, text: 'EDITION 01 · PACKAGING SYSTEM', fontFamily: 'JetBrains Mono', fontSize: 16, fontWeight: 600, letterSpacing: 4, textAlign: 'center', fill: createDefaultFill({ color: '#B45309' }) }),
          createVectorObject('text', lid, { name: 'Product Brand Title', x: 120, y: 825, width: 840, height: 70, text: 'KINETIC STUDIO SUITE', fontFamily: 'Plus Jakarta Sans', fontSize: 50, fontWeight: 700, letterSpacing: 3, textAlign: 'center', fill: createDefaultFill({ color: '#0F172A' }) }),
        ];
      }),
  },
  {
    id: 'tpl_iso_cloud_stack',
    name: 'Isometric Cloud Stack Poster',
    category: 'Isometric Branding',
    width: 1080,
    height: 1080,
    accentColor: '#10B981',
    description: 'Layered 3-tier isometric platform architecture poster with gradient cap and connector pins.',
    build: () =>
      buildDocFromObjects('Isometric Cloud Stack', 1080, 1080, '#ECFDF5', (lid) => {
        const ox = 540;
        const oy = 390;
        const edge = createDefaultStroke({ color: '#064E3B', width: 3 });

        const tier1 = createIsoBoxFaces(lid, 'Layer Base', ox, oy, 0, 210, 0, 210, -180, -142, {
          top: { fill: createDefaultFill({ color: '#1E293B' }), stroke: edge },
          left: { fill: createDefaultFill({ color: '#0F172A' }), stroke: edge },
          right: { fill: createDefaultFill({ color: '#020617' }), stroke: edge },
        });
        const tier2 = createIsoBoxFaces(lid, 'Layer Mid', ox, oy, 0, 210, 0, 210, -82, -44, {
          top: { fill: createDefaultFill({ color: '#34D399' }), stroke: edge },
          left: { fill: createDefaultFill({ color: '#10B981' }), stroke: edge },
          right: { fill: createDefaultFill({ color: '#059669' }), stroke: edge },
        });
        const tier3 = createIsoBoxFaces(lid, 'Layer Core', ox, oy, 0, 210, 0, 210, 16, 54, {
          top: { fill: { type: 'gradient', color: '#10B981', gradientId: 'grad_emerald_mint' }, stroke: edge },
          left: { fill: createDefaultFill({ color: '#A7F3D0' }), stroke: edge },
          right: { fill: createDefaultFill({ color: '#10B981' }), stroke: edge },
        });

        // Vertical axis connector pins
        const pinLeft = polyD([isoPt(ox, oy, 18, 192, -142), isoPt(ox, oy, 18, 192, 16)], false);
        const pinRight = polyD([isoPt(ox, oy, 192, 18, -142), isoPt(ox, oy, 192, 18, 16)], false);
        const coreBadge = [isoPt(ox, oy, 105, 65, 55), isoPt(ox, oy, 145, 105, 55), isoPt(ox, oy, 105, 145, 55), isoPt(ox, oy, 65, 105, 55)];

        return [
          ...tier1,
          createPathObjFromD(lid, 'Connector Pin Left', pinLeft, { fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#059669', width: 3, dashArray: [6, 6] }) }),
          createPathObjFromD(lid, 'Connector Pin Right', pinRight, { fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#059669', width: 3, dashArray: [6, 6] }) }),
          ...tier2,
          ...tier3,
          createPathObjFromD(lid, 'Top Core Diamond', polyD(coreBadge), { fill: createDefaultFill({ color: '#FFFFFF' }), stroke: edge }),
          createVectorObject('text', lid, { name: 'Stack Title', x: 140, y: 786, width: 800, height: 66, text: 'STRATA CLOUD', fontFamily: 'Outfit', fontSize: 54, fontWeight: 700, letterSpacing: 5, textAlign: 'center', fill: createDefaultFill({ color: '#064E3B' }) }),
          createVectorObject('text', lid, { name: 'Stack Tagline', x: 180, y: 858, width: 720, height: 36, text: 'MODULAR INFRASTRUCTURE · 3-TIER VECTOR KIT', fontFamily: 'JetBrains Mono', fontSize: 16, fontWeight: 600, letterSpacing: 3, textAlign: 'center', fill: createDefaultFill({ color: '#059669' }) }),
        ];
      }),
  },
];
