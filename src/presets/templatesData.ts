import { createDefaultFill, createDefaultStroke, createNewDocument, createVectorObject } from '../engine/documentFactory';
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
    | 'Stationery';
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
];
