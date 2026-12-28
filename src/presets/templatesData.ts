import { createDefaultFill, createDefaultStroke, createVectorObject } from '../engine/documentFactory';
import { VectorObject } from '../engine/types';
import { renderDocumentThumbnailSvg } from '../export/svgThumbnails';
import { BANNERS_PACK } from './packs/bannersPack';
import { BILINGUAL_PACK } from './packs/bilingualPack';
import { BOOKLETS_PACK } from './packs/bookletsPack';
import { BROCHURES_PACK } from './packs/brochuresPack';
import { CERTIFICATES_PACK, STATIONERY_PACK } from './packs/certificatesStationeryPack';
import { ID_CARDS_PACK } from './packs/idCardsPack';
import { LEAFLETS_PACK } from './packs/leafletsPack';
import {
  LOGO_PACKAGING_MISC_PACK,
  POSTER_INVITATION_PACK,
  SOCIAL_YOUTUBE_PACK,
  UI_ISO_EXTRA_PACK,
} from './packs/socialPosterLogoPack';
import { VISITING_CARDS_PACK } from './packs/visitingCardsPack';
import {
  buildDocFromObjects,
  createIsoBoxFaces,
  createPathObjFromD,
  DesignTemplate,
  DesignTemplateCategory,
  isoPt,
  NO_STROKE,
  polyD,
} from './templateHelpers';

export type { DesignTemplate, DesignTemplateCategory };

const CORE_UI_ISO_TEMPLATES: DesignTemplate[] = [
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
        const noneStroke = NO_STROKE;
        const wireStroke = createDefaultStroke({ color: '#CBD5E1', width: 2 });
        const cardFill = createDefaultFill({ color: '#FFFFFF' });
        const skelFill = createDefaultFill({ color: '#E2E8F0' });
        const mutedSkelFill = createDefaultFill({ color: '#CBD5E1' });
        const accentFill = createDefaultFill({ color: '#0284C7' });

        const objs: VectorObject[] = [
          createVectorObject('rect', lid, { name: 'Viewport Frame', x: 36, y: 36, width: 1368, height: 828, rx: 16, ry: 16, fill: createDefaultFill({ color: '#F8FAFC' }), stroke: wireStroke }),
          createVectorObject('rect', lid, { name: 'Sidebar Rail', x: 36, y: 36, width: 248, height: 828, rx: 16, ry: 16, fill: createDefaultFill({ color: '#0F172A' }), stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Brand Mark', x: 64, y: 68, width: 32, height: 32, rx: 8, ry: 8, fill: accentFill, stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'Edit Workspace Title', x: 108, y: 72, width: 150, height: 28, text: 'ACME METRICS', fontFamily: 'Plus Jakarta Sans', fontSize: 16, fontWeight: 700, textAlign: 'left', fill: createDefaultFill({ color: '#F8FAFC' }) }),
          createVectorObject('rect', lid, { name: 'Nav Active Pill', x: 56, y: 132, width: 208, height: 40, rx: 8, ry: 8, fill: createDefaultFill({ color: '#1E293B' }), stroke: createDefaultStroke({ color: '#38BDF8', width: 1.5 }) }),
          createVectorObject('rect', lid, { name: 'Nav Label 1', x: 74, y: 146, width: 120, height: 12, rx: 4, ry: 4, fill: createDefaultFill({ color: '#38BDF8' }), stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Nav Label 2', x: 74, y: 196, width: 142, height: 12, rx: 4, ry: 4, fill: createDefaultFill({ color: '#475569' }), stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Nav Label 3', x: 74, y: 240, width: 112, height: 12, rx: 4, ry: 4, fill: createDefaultFill({ color: '#475569' }), stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'Top Header', x: 284, y: 36, width: 1120, height: 76, fill: cardFill, stroke: wireStroke }),
          createVectorObject('text', lid, { name: 'Edit Breadcrumb', x: 316, y: 62, width: 320, height: 26, text: 'Workspace / Analytics Overview', fontFamily: 'DM Sans', fontSize: 16, fontWeight: 600, textAlign: 'left', fill: createDefaultFill({ color: '#334155' }) }),
          createVectorObject('rect', lid, { name: 'Search Input', x: 930, y: 54, width: 250, height: 40, rx: 8, ry: 8, fill: createDefaultFill({ color: '#F8FAFC' }), stroke: wireStroke }),
          createVectorObject('rect', lid, { name: 'Primary CTA', x: 1196, y: 54, width: 132, height: 40, rx: 8, ry: 8, fill: accentFill, stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'Edit CTA Label', x: 1196, y: 64, width: 132, height: 22, text: 'Export CSV', fontFamily: 'Plus Jakarta Sans', fontSize: 13, fontWeight: 600, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),
          createVectorObject('ellipse', lid, { name: 'User Avatar', x: 1344, y: 56, width: 36, height: 36, fill: mutedSkelFill, stroke: noneStroke }),
        ];
        const kpiLabels = ['ACTIVE USERS', 'MRR REVENUE', 'CONVERSION', 'RETENTION'];
        const kpiValues = ['24,810', '$142,900', '4.82%', '94.6%'];
        kpiLabels.forEach((lbl, idx) => {
          const kx = 316 + idx * 270;
          objs.push(
            createVectorObject('rect', lid, { name: `KPI Card ${idx + 1}`, x: kx, y: 140, width: 248, height: 126, rx: 12, ry: 12, fill: cardFill, stroke: wireStroke }),
            createVectorObject('text', lid, { name: `Edit KPI Title ${idx + 1}`, x: kx + 20, y: 160, width: 180, height: 20, text: lbl, fontFamily: 'DM Sans', fontSize: 12, fontWeight: 600, letterSpacing: 1, textAlign: 'left', fill: createDefaultFill({ color: '#64748B' }) }),
            createVectorObject('text', lid, { name: `Edit KPI Value ${idx + 1}`, x: kx + 20, y: 192, width: 180, height: 38, text: kpiValues[idx], fontFamily: 'JetBrains Mono', fontSize: 28, fontWeight: 700, textAlign: 'left', fill: createDefaultFill({ color: '#0F172A' }) }),
            createVectorObject('rect', lid, { name: `KPI Trend Track ${idx + 1}`, x: kx + 20, y: 240, width: 208, height: 8, rx: 4, ry: 4, fill: skelFill, stroke: noneStroke }),
            createVectorObject('rect', lid, { name: `KPI Trend Fill ${idx + 1}`, x: kx + 20, y: 240, width: 110 + idx * 24, height: 8, rx: 4, ry: 4, fill: idx === 2 ? createDefaultFill({ color: '#10B981' }) : accentFill, stroke: noneStroke })
          );
        });
        objs.push(
          createVectorObject('rect', lid, { name: 'Main Chart Card', x: 316, y: 292, width: 700, height: 316, rx: 12, ry: 12, fill: cardFill, stroke: wireStroke }),
          createVectorObject('text', lid, { name: 'Edit Chart Heading', x: 342, y: 316, width: 320, height: 24, text: 'Weekly Throughput Trend', fontFamily: 'Plus Jakarta Sans', fontSize: 16, fontWeight: 700, textAlign: 'left', fill: createDefaultFill({ color: '#0F172A' }) }),
          createPathObjFromD(lid, 'Chart Line', 'M 354 530 C 420 510, 450 430, 510 445 C 570 460, 620 390, 680 410 C 740 430, 810 355, 875 372 C 920 384, 950 350, 976 346', { fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#0284C7', width: 4 }) }),
          createVectorObject('rect', lid, { name: 'Side Breakdown Card', x: 1038, y: 292, width: 336, height: 316, rx: 12, ry: 12, fill: cardFill, stroke: wireStroke }),
          createVectorObject('ellipse', lid, { name: 'Donut Outer', x: 1126, y: 374, width: 160, height: 160, fill: createDefaultFill({ type: 'none' }), stroke: createDefaultStroke({ color: '#0284C7', width: 24 }) }),
          createVectorObject('rect', lid, { name: 'Data Table Card', x: 316, y: 632, width: 1058, height: 200, rx: 12, ry: 12, fill: cardFill, stroke: wireStroke })
        );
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
        const noneStroke = NO_STROKE;
        const frameStroke = createDefaultStroke({ color: '#1E293B', width: 6 });
        const accentFill = createDefaultFill({ color: '#4F46E5' });
        const skelFill = createDefaultFill({ color: '#E2E8F0' });
        const screenXs = [90, 490, 890];
        const titles = ['01. WELCOME', '02. FEATURES', '03. CHECKOUT'];
        const objs: VectorObject[] = [];
        screenXs.forEach((sx, idx) => {
          objs.push(
            createVectorObject('text', lid, { name: `Edit Screen ${idx + 1}`, x: sx, y: 56, width: 300, height: 32, text: titles[idx], fontFamily: 'JetBrains Mono', fontSize: 15, fontWeight: 700, letterSpacing: 1.5, textAlign: 'center', fill: createDefaultFill({ color: '#334155' }) }),
            createVectorObject('rect', lid, { name: `Phone Chassis ${idx + 1}`, x: sx, y: 104, width: 300, height: 652, rx: 36, ry: 36, fill: createDefaultFill({ color: '#FFFFFF' }), stroke: frameStroke }),
            createVectorObject('rect', lid, { name: `Dynamic Notch ${idx + 1}`, x: sx + 104, y: 120, width: 92, height: 18, rx: 9, ry: 9, fill: createDefaultFill({ color: '#0F172A' }), stroke: noneStroke })
          );
        });
        objs.push(
          createVectorObject('rect', lid, { name: 'Hero Placeholder', x: 118, y: 170, width: 244, height: 240, rx: 20, ry: 20, fill: createDefaultFill({ color: '#EEF2FF' }), stroke: createDefaultStroke({ color: '#818CF8', width: 2 }) }),
          createVectorObject('rect', lid, { name: 'S1 Primary CTA', x: 122, y: 660, width: 236, height: 50, rx: 14, ry: 14, fill: accentFill, stroke: noneStroke }),
          createVectorObject('text', lid, { name: 'Edit S1 CTA', x: 122, y: 673, width: 236, height: 24, text: 'Get Started', fontFamily: 'Plus Jakarta Sans', fontSize: 16, fontWeight: 700, textAlign: 'center', fill: createDefaultFill({ color: '#FFFFFF' }) }),
          createVectorObject('rect', lid, { name: 'S2 Grid Card', x: 516, y: 218, width: 248, height: 180, rx: 16, ry: 16, fill: skelFill, stroke: noneStroke }),
          createVectorObject('rect', lid, { name: 'S3 Pay CTA', x: 922, y: 660, width: 236, height: 50, rx: 14, ry: 14, fill: accentFill, stroke: noneStroke }),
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
        const wireStroke = createDefaultStroke({ color: '#CBD5E1', width: 2 });
        const skelFill = createDefaultFill({ color: '#E2E8F0' });
        const darkFill = createDefaultFill({ color: '#0F172A' });
        const accentFill = createDefaultFill({ color: '#0EA5E9' });
        return [
          createVectorObject('rect', lid, { name: 'Navbar Surface', x: 0, y: 0, width: 1440, height: 84, fill: createDefaultFill({ color: '#FFFFFF' }), stroke: wireStroke }),
          createVectorObject('text', lid, { name: 'Edit Brand', x: 84, y: 28, width: 180, height: 32, text: 'ORBITAL', fontFamily: 'Plus Jakarta Sans', fontSize: 22, fontWeight: 700, textAlign: 'left', fill: darkFill }),
          createVectorObject('text', lid, { name: 'Edit Hero Headline', x: 84, y: 204, width: 560, height: 140, text: 'Ship Vector Interfaces\nTwice as Fast', fontFamily: 'Plus Jakarta Sans', fontSize: 52, fontWeight: 700, lineHeight: 1.15, textAlign: 'left', fill: darkFill }),
          createVectorObject('rect', lid, { name: 'Hero Primary CTA', x: 84, y: 484, width: 186, height: 50, rx: 10, ry: 10, fill: accentFill, stroke: NO_STROKE }),
          createVectorObject('rect', lid, { name: 'Hero Media Frame', x: 704, y: 148, width: 652, height: 420, rx: 16, ry: 16, fill: createDefaultFill({ color: '#F8FAFC' }), stroke: wireStroke }),
          ...[0, 1, 2].flatMap((col) => {
            const cx = 84 + col * 438;
            return [
              createVectorObject('rect', lid, { name: `Feature Card ${col + 1}`, x: cx, y: 676, width: 396, height: 268, rx: 14, ry: 14, fill: createDefaultFill({ color: '#F8FAFC' }), stroke: wireStroke }),
              createVectorObject('text', lid, { name: `Edit Feature ${col + 1}`, x: cx + 28, y: 740, width: 320, height: 28, text: ['01. Precision Grid', '02. Token Library', '03. Live Export'][col], fontFamily: 'Plus Jakarta Sans', fontSize: 20, fontWeight: 700, fill: darkFill }),
              createVectorObject('rect', lid, { name: `Feature Line ${col + 1}`, x: cx + 28, y: 800, width: 300, height: 12, rx: 4, ry: 4, fill: skelFill, stroke: NO_STROKE }),
            ];
          }),
        ];
      }),
  },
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
        return [
          ...baseCube,
          ...cornerStep,
          ...floatingCap,
          createVectorObject('text', lid, { name: 'Edit Brand Wordmark', x: 140, y: 726, width: 720, height: 66, text: 'AXONOMETRIC LABS', fontFamily: 'Plus Jakarta Sans', fontSize: 46, fontWeight: 700, letterSpacing: 6, textAlign: 'center', fill: createDefaultFill({ color: '#F8FAFC' }) }),
          createVectorObject('text', lid, { name: 'Edit Brand Subline', x: 180, y: 798, width: 640, height: 36, text: 'SPATIAL BRAND ARCHITECTURE', fontFamily: 'JetBrains Mono', fontSize: 16, fontWeight: 500, letterSpacing: 5, textAlign: 'center', fill: createDefaultFill({ color: '#38BDF8' }) }),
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
        const shadowPts = [isoPt(ox, oy, -20, -20, -185), isoPt(ox, oy, 215, -20, -185), isoPt(ox, oy, 215, 255, -185), isoPt(ox, oy, -20, 255, -185)];
        const frontStripe = [isoPt(ox, oy, 28, 220, -105), isoPt(ox, oy, 148, 220, -105), isoPt(ox, oy, 148, 220, -72), isoPt(ox, oy, 28, 220, -72)];
        const crestPts = [isoPt(ox, oy, 88, 70, 63), isoPt(ox, oy, 128, 110, 63), isoPt(ox, oy, 88, 150, 63), isoPt(ox, oy, 48, 110, 63)];
        return [
          createPathObjFromD(lid, 'Box Ground Shadow', polyD(shadowPts), { fill: createDefaultFill({ color: '#CBD5E1' }), opacity: 0.55, stroke: NO_STROKE }),
          ...boxBody,
          ...lidRim,
          createPathObjFromD(lid, 'Front Gold Band', polyD(frontStripe), { fill: createDefaultFill({ color: '#F59E0B' }), stroke: NO_STROKE }),
          createPathObjFromD(lid, 'Top Lid Crest', polyD(crestPts), { fill: createDefaultFill({ color: '#FFFFFF' }), stroke: edge }),
          createVectorObject('text', lid, { name: 'Edit Edition Kicker', x: 140, y: 780, width: 800, height: 32, text: 'EDITION 01 · PACKAGING SYSTEM', fontFamily: 'JetBrains Mono', fontSize: 16, fontWeight: 600, letterSpacing: 4, textAlign: 'center', fill: createDefaultFill({ color: '#B45309' }) }),
          createVectorObject('text', lid, { name: 'Edit Product Brand Title', x: 120, y: 825, width: 840, height: 70, text: 'KINETIC STUDIO SUITE', fontFamily: 'Plus Jakarta Sans', fontSize: 50, fontWeight: 700, letterSpacing: 3, textAlign: 'center', fill: createDefaultFill({ color: '#0F172A' }) }),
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
        return [
          ...tier1,
          ...tier2,
          ...tier3,
          createVectorObject('text', lid, { name: 'Edit Stack Title', x: 140, y: 786, width: 800, height: 66, text: 'STRATA CLOUD', fontFamily: 'Outfit', fontSize: 54, fontWeight: 700, letterSpacing: 5, textAlign: 'center', fill: createDefaultFill({ color: '#064E3B' }) }),
          createVectorObject('text', lid, { name: 'Edit Stack Tagline', x: 180, y: 858, width: 720, height: 36, text: 'MODULAR INFRASTRUCTURE · 3-TIER VECTOR KIT', fontFamily: 'JetBrains Mono', fontSize: 16, fontWeight: 600, letterSpacing: 3, textAlign: 'center', fill: createDefaultFill({ color: '#059669' }) }),
        ];
      }),
  },
];

export const DESIGN_TEMPLATES: DesignTemplate[] = [
  ...VISITING_CARDS_PACK,
  ...ID_CARDS_PACK,
  ...LEAFLETS_PACK,
  ...BROCHURES_PACK,
  ...BOOKLETS_PACK,
  ...BANNERS_PACK,
  ...CERTIFICATES_PACK,
  ...STATIONERY_PACK,
  ...SOCIAL_YOUTUBE_PACK,
  ...POSTER_INVITATION_PACK,
  ...LOGO_PACKAGING_MISC_PACK,
  ...CORE_UI_ISO_TEMPLATES,
  ...UI_ISO_EXTRA_PACK,
  ...BILINGUAL_PACK,
];

const thumbnailCache = new Map<string, string>();

export function getTemplateThumbnailUrl(tpl: DesignTemplate): string {
  const cached = thumbnailCache.get(tpl.id);
  if (cached) return cached;
  const svg = renderDocumentThumbnailSvg(tpl.build());
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  thumbnailCache.set(tpl.id, url);
  return url;
}
