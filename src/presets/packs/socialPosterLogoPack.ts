import { createDefaultFill, createDefaultStroke, createVectorObject } from '../../engine/documentFactory';
import { VectorObject } from '../../engine/types';
import {
  buildDocFromObjects,
  createIsoBoxFaces,
  createPathObjFromD,
  DesignTemplate,
  isoPt,
  NO_STROKE,
  polyD,
  vBadge,
  vCircle,
  vQrMotif,
  vRect,
  vRule,
  vText,
} from '../templateHelpers';

export const SOCIAL_YOUTUBE_PACK: DesignTemplate[] = [
  // Preserve legacy IDs
  {
    id: 'tpl_ig_post',
    name: 'Social Promo Square',
    category: 'Social Media & YouTube',
    width: 1080,
    height: 1080,
    accentColor: '#10B981',
    description: '1080x1080 Instagram post template with clean geometric framing.',
    build: () =>
      buildDocFromObjects('Social Promo', 1080, 1080, '#ECFDF5', (lid) => [
        vRect(lid, 'Card Frame', 70, 70, 940, 940, '#FFFFFF', { rx: 36, ry: 36, stroke: createDefaultStroke({ color: '#A7F3D0', width: 3 }) }),
        vRect(lid, 'Hero Block', 120, 120, 840, 420, '#10B981', { rx: 24, ry: 24, fill: { type: 'gradient', color: '#10B981', gradientId: 'grad_emerald_mint' } }),
        vText(lid, 'Edit Headline', 120, 600, 840, 90, 'DESIGN WITHOUT LIMITS', '#064E3B', { fontFamily: 'Outfit', fontSize: 58, fontWeight: 700 }),
        vText(lid, 'Edit Body', 120, 710, 840, 110, 'Customize typography, swap palettes in one click, and export crisp SVG or print-ready PDF.', '#374151', { fontFamily: 'DM Sans', fontSize: 28, fontWeight: 400, lineHeight: 1.5 }),
        vRect(lid, 'CTA Box', 120, 860, 290, 74, '#064E3B', { rx: 37, ry: 37 }),
        vText(lid, 'Edit CTA Text', 120, 882, 290, 34, 'EXPLORE NOW', '#FFFFFF', { fontSize: 22, fontWeight: 700, letterSpacing: 2, textAlign: 'center' }),
      ]),
  },
  {
    id: 'tpl_yt_thumb',
    name: 'YouTube Bold Thumbnail',
    category: 'Social Media & YouTube',
    width: 1280,
    height: 720,
    accentColor: '#E11D48',
    description: 'High-contrast 16:9 thumbnail composition for creators.',
    build: () =>
      buildDocFromObjects('YouTube Thumbnail', 1280, 720, '#090D16', (lid) => [
        vRect(lid, 'Gradient Backdrop', 0, 0, 1280, 720, '#0F172A'),
        vCircle(lid, 'Accent Glow', 760, 90, 520, '#F59E0B', { fill: { type: 'gradient', color: '#F59E0B', gradientId: 'grad_sunset_warm' } }),
        vRect(lid, 'Badge Tag', 80, 110, 280, 54, '#E11D48', { rx: 10, ry: 10 }),
        vText(lid, 'Edit Tag Label', 80, 122, 280, 34, 'PRO TUTORIAL', '#FFFFFF', { fontFamily: 'Oswald', fontSize: 26, fontWeight: 700, letterSpacing: 2, textAlign: 'center' }),
        vText(lid, 'Edit Main Title', 80, 210, 640, 220, 'MASTER VECTOR\nDESIGN FAST', '#FFFFFF', { fontFamily: 'Oswald', fontSize: 88, fontWeight: 700, lineHeight: 1.05 }),
        vText(lid, 'Edit Subtitle', 80, 470, 600, 48, 'Step-by-step workflow in VECTOR MASTER 1.0', '#94A3B8', { fontFamily: 'DM Sans', fontSize: 26, fontWeight: 500 }),
      ]),
  },
  ...[
    { id: 'tpl_soc_ig_carousel', name: 'Instagram Carousel Cover (1080×1350)', w: 1080, h: 1350, bg: '#0F172A', accent: '#38BDF8', ink: '#FFFFFF', tag: 'SWIPE TO LEARN · 01/08', title: '7 RULES OF\nCLEAN VECTOR\nHIERARCHY', sub: 'Save this breakdown for your next brand project →', cta: 'SWIPE LEFT →' },
    { id: 'tpl_soc_reels_story', name: 'Instagram Reels & Story (1080×1920)', w: 1080, h: 1920, bg: '#1E1B4B', accent: '#EC4899', ink: '#FFFFFF', tag: 'NEW DROP LIVE', title: 'BEHIND THE\nDESIGN\nWORKFLOW', sub: 'Watch how a sketch turns into vector packaging in 60 seconds.', cta: 'WATCH FULL REEL' },
    { id: 'tpl_soc_linkedin_insight', name: 'LinkedIn Thought Leadership Card', w: 1200, h: 1200, bg: '#F8FAFC', accent: '#2563EB', ink: '#0F172A', tag: 'PRODUCT STRATEGY', title: 'WHY SPEED &\nCRAFT WIN\nEVERY MARKET', sub: 'Great teams treat clarity as a competitive moat—from onboarding to billing.', cta: '@MOSADDAQ · FOLLOW' },
    { id: 'tpl_soc_podcast_cover', name: 'Podcast Cover Art (1400×1400)', w: 1400, h: 1400, bg: '#09090B', accent: '#F59E0B', ink: '#FAFAFA', tag: 'EPISODE WEEKLY', title: 'CREATIVE\nSYSTEMS\nPODCAST', sub: 'Conversations with designers, founders & toolmakers.', cta: 'LISTEN NOW' },
    { id: 'tpl_soc_webinar_invite', name: 'Live Webinar & Workshop Card (1200×628)', w: 1200, h: 628, bg: '#064E3B', accent: '#34D399', ink: '#FFFFFF', tag: 'FREE LIVE SESSION · DEC 22', title: 'ZERO-TO-PRINT\nBROCHURE WORKSHOP', sub: 'Live CMYK prepress, fold guides & typography Q&A at 8 PM.', cta: 'RESERVE SEAT' },
    { id: 'tpl_soc_flash_sale', name: 'E-Commerce Flash Sale Square (1080×1080)', w: 1080, h: 1080, bg: '#881337', accent: '#FACC15', ink: '#FFFFFF', tag: '24 HOURS ONLY', title: 'YEAR-END\n50% OFF\nFLASH SALE', sub: 'Use promo code STUDIO50 at checkout on all bundles.', cta: 'SHOP SALE NOW' },
    { id: 'tpl_soc_yt_tech_review', name: 'YouTube Tech Review Thumbnail (1280×720)', w: 1280, h: 720, bg: '#020617', accent: '#10B981', ink: '#FFFFFF', tag: 'HONEST REVIEW', title: 'WORTH THE\nUPGRADE IN 2026?', sub: 'Full battery, thermal & vector benchmark test', cta: '9.4 / 10 SCORE' },
    { id: 'tpl_soc_quote_editorial', name: 'Editorial Quote Card (1080×1080)', w: 1080, h: 1080, bg: '#FFFBEB', accent: '#B45309', ink: '#1C1917', tag: 'DAILY INSIGHT', title: '“Simplicity is\nabout subtracting\nthe obvious.”', sub: '— John Maeda · Design & Clarity Notes', cta: 'SHARE QUOTE' },
    { id: 'tpl_soc_product_launch', name: 'SaaS Feature Launch Card (1200×675)', w: 1200, h: 675, bg: '#0F172A', accent: '#A855F7', ink: '#FFFFFF', tag: 'VERSION 2.0 LAUNCH', title: 'INTRODUCING LIVE\nVERTEX EDITING', sub: 'Precision Bezier snapping, 100+ offline templates & instant PDF export.', cta: 'TRY NOW FREE' },
    { id: 'tpl_soc_app_promo', name: 'Mobile App Store Promo Graphic (1080×1350)', w: 1080, h: 1350, bg: '#0C4A6E', accent: '#38BDF8', ink: '#FFFFFF', tag: 'ANDROID & WINDOWS', title: 'VECTOR STUDIO\nIN YOUR POCKET', sub: 'Offline vector editing, layers, gradients & SVG export anywhere.', cta: 'DOWNLOAD APK / EXE' },
  ].map((s): DesignTemplate => ({
    id: s.id,
    name: s.name,
    category: 'Social Media & YouTube',
    width: s.w,
    height: s.h,
    accentColor: s.accent,
    description: `${s.w}×${s.h} editable digital social & creator graphic.`,
    build: () =>
      buildDocFromObjects(s.name, s.w, s.h, s.bg, (lid) => {
        const isDark = s.bg !== '#F8FAFC' && s.bg !== '#FFFBEB';
        const pad = Math.round(s.w * 0.075);
        return [
          vCircle(lid, 'Ambient Glow Accent', s.w - Math.round(s.w * 0.35), -Math.round(s.h * 0.1), Math.round(s.w * 0.55), s.accent, {
            opacity: isDark ? 0.2 : 0.15,
          }),
          vRect(lid, 'Frame Hairline', pad / 2, pad / 2, s.w - pad, s.h - pad, 'transparent', {
            fill: { type: 'none', color: s.accent },
            stroke: createDefaultStroke({ color: s.accent, width: 2 }),
            rx: 24,
            ry: 24,
          }),
          ...vBadge(lid, 'Top Tag', pad, Math.round(s.h * 0.11), Math.min(360, s.w - pad * 2), Math.max(38, Math.round(s.h * 0.055)), s.tag, s.accent, '#0F172A', {
            fontSize: Math.max(13, Math.round(s.w * 0.016)),
          }),
          vText(lid, 'Edit Main Headline', pad, Math.round(s.h * 0.26), s.w - pad * 2, Math.round(s.h * 0.4), s.title, s.ink, {
            fontSize: Math.max(36, Math.round(Math.min(s.w, s.h) * 0.088)),
            fontWeight: 700,
            fontFamily: s.id.includes('yt') ? 'Oswald' : 'Plus Jakarta Sans',
            lineHeight: 1.08,
          }),
          vText(lid, 'Edit Subtitle', pad, Math.round(s.h * 0.67), s.w - pad * 2, Math.round(s.h * 0.12), s.sub, isDark ? '#CBD5E1' : '#475569', {
            fontSize: Math.max(18, Math.round(s.w * 0.026)),
            fontFamily: 'DM Sans',
            lineHeight: 1.45,
          }),
          ...vBadge(lid, 'CTA Pill', pad, Math.round(s.h * 0.82), Math.min(320, s.w - pad * 2), Math.max(46, Math.round(s.h * 0.065)), s.cta, s.accent, '#0F172A', {
            fontSize: Math.max(14, Math.round(s.w * 0.018)),
          }),
        ];
      }),
  })),
];

export const POSTER_INVITATION_PACK: DesignTemplate[] = [
  // Preserve legacy ID
  {
    id: 'tpl_poster_bangla',
    name: 'Bangla Event Poster (পোস্টার)',
    category: 'Poster & Invitation',
    width: 794,
    height: 1123,
    accentColor: '#DC2626',
    description: 'Bilingual Bangla & English A4 cultural event poster template.',
    build: () =>
      buildDocFromObjects('Bangla Cultural Poster', 794, 1123, '#FFFBEB', (lid) => [
        vRect(lid, 'Top Header Band', 0, 0, 794, 340, '#064E3B'),
        vCircle(lid, 'Crimson Sun', 257, 190, 280, '#DC2626', { stroke: createDefaultStroke({ color: '#FFFBEB', width: 10 }) }),
        vText(lid, 'Edit Bangla Headline', 60, 520, 674, 96, 'শিল্প ও নকশা প্রদর্শনী ২০২৬', '#0F172A', { fontFamily: 'Noto Sans Bengali', fontSize: 48, fontWeight: 700, textAlign: 'center' }),
        vText(lid, 'Edit English Subtitle', 60, 630, 674, 48, 'ANNUAL VECTOR & TYPOGRAPHY EXHIBITION', '#064E3B', { fontFamily: 'Plus Jakarta Sans', fontSize: 20, fontWeight: 600, letterSpacing: 3, textAlign: 'center' }),
        vText(lid, 'Edit Details', 100, 740, 594, 140, 'তারিখ: ১৫ ডিসেম্বর ২০২৬ · সকাল ১০টা\nস্থান: কেন্দ্রীয় শিল্পকলা গ্যালারি, ঢাকা', '#374151', { fontFamily: 'Hind Siliguri', fontSize: 24, fontWeight: 500, lineHeight: 1.7, textAlign: 'center' }),
      ]),
  },
  ...[
    { id: 'tpl_post_swiss_type', name: 'Swiss Typography Exhibition Poster', w: 794, h: 1123, bg: '#FAFAFA', accent: '#DC2626', dark: '#09090B', ink: '#09090B', tag: 'GALLERY SHOW · NOV 2026', title: 'GRID\nFORM &\nSPACE', sub: 'International Contemporary Print & Vector Art Biennial', meta: 'FRIDAY NOV 14 · 6:00 PM\nCITY MUSEUM PAVILION · FREE ENTRY', font: 'Outfit' },
    { id: 'tpl_post_tech_conf', name: 'Tech Conference Keynote Poster', w: 794, h: 1123, bg: '#090D16', accent: '#38BDF8', dark: '#1E1B4B', ink: '#F8FAFC', tag: 'ANNUAL ENGINEERING SUMMIT', title: 'BUILD THE\nOPEN WEB', sub: '18 Speakers · 4 Live Tracks · Systems, AI & Vector Graphics', meta: 'DECEMBER 20, 2026 · AUDITORIUM HALL A\nREGISTER AT SUMMIT.DEV', font: 'Oswald' },
    { id: 'tpl_post_music_fest', name: 'Acoustic & Music Night Poster', w: 794, h: 1123, bg: '#1E1B4B', accent: '#F43F5E', dark: '#312E81', ink: '#FFFFFF', tag: 'LIVE UNDER THE STARS', title: 'ELECTRIC\nNIGHTS', sub: 'Featuring Indie Synth, Folk Strings & Visual Projection Mapping', meta: 'SATURDAY 7:30 PM · LAKESIDE AMPHITHEATRE\nDOORS OPEN 6:30 PM', font: 'Oswald' },
    { id: 'tpl_post_masterclass', name: 'Creative Masterclass Seminar Poster', w: 794, h: 1123, bg: '#ECFDF5', accent: '#10B981', dark: '#064E3B', ink: '#064E3B', tag: 'HANDS-ON STUDIO LAB', title: 'VECTOR\nMASTERY', sub: 'Learn Bezier Craft, Pen Precision, Branding & Press Export', meta: 'LIMITED TO 25 SEATS · CERTIFICATE INCLUDED\nSTUDIO ANNEX, DHANMONDI', font: 'Plus Jakarta Sans' },
    { id: 'tpl_inv_wedding_gold', name: 'Royal Wedding Formal Invitation (5×7 in)', w: 600, h: 840, bg: '#FFFDF7', accent: '#D97706', dark: '#78350F', ink: '#1C1917', tag: 'TOGETHER WITH THEIR FAMILIES', title: 'Ayaan &\nZara', sub: 'Request the honor of your presence at the celebration of their marriage', meta: 'FRIDAY, DECEMBER 26, 2026 AT 7:00 PM\nTHE GRAND GARDEN PAVILION, GULSHAN\nRSVP BY DEC 15 · +880 1711-000111', font: 'Playfair Display' },
    { id: 'tpl_inv_corporate_gala', name: 'Corporate Annual Gala Dinner Invite', w: 600, h: 840, bg: '#09090B', accent: '#F59E0B', dark: '#18181B', ink: '#FAFAFA', tag: 'BLACK TIE CELEBRATION', title: 'ANNUAL\nGALA NIGHT', sub: 'Celebrating 10 Years of Innovation, Clients & Leadership Awards', meta: 'THURSDAY, DEC 28 · 7:30 PM ONWARDS\nPAN PACIFIC BALLROOM · TABLE RESERVATION REQUIRED', font: 'Playfair Display' },
    { id: 'tpl_inv_grand_opening', name: 'Store & Studio Grand Opening Invite', w: 600, h: 840, bg: '#F8FAFC', accent: '#0EA5E9', dark: '#0F172A', ink: '#0F172A', tag: 'YOU ARE CORDIALLY INVITED', title: 'GRAND\nOPENING', sub: 'Join us for coffee, live design showcases & exclusive opening gifts', meta: 'SATURDAY, DEC 19 · 11:00 AM – 8:00 PM\nFLAGSHIP GALLERY, ROAD 11, BANANI', font: 'Plus Jakarta Sans' },
    { id: 'tpl_inv_birthday_modern', name: 'Modern Geometric Birthday Invite', w: 600, h: 840, bg: '#FAF5FF', accent: '#EC4899', dark: '#4C1D95', ink: '#1E1B4B', tag: 'COME CELEBRATE WITH US', title: '25TH\nMILESTONE\nSOIREE', sub: 'Music, Rooftop Mocktails & Midnight Cake Cutting', meta: 'SUNDAY, JAN 04 · 8:00 PM\nSKYLOUNGE TERRACE · DRESS CODE: SMART CHIC', font: 'Outfit' },
    { id: 'tpl_inv_bangla_biye', name: 'Bangla Biye Invitation (বিয়ের নিমন্ত্রণপত্র)', w: 600, h: 840, bg: '#FFFBF2', accent: '#DC2626', dark: '#064E3B', ink: '#1C1917', tag: 'শুভ বিবাহ ও প্রীতিভোজ', title: 'সাদিক ও\nনুসরাত', sub: 'সাদিকুল ইসলাম ও নুসরাত জাহানের শুভ বিবাহোত্তর সংবর্ধনা অনুষ্ঠানে আপনার উপস্থিতি কামনা করছি।', meta: 'তারিখ: ২৫ ডিসেম্বর ২০২৬ · সন্ধ্যা ৭টা\nস্থান: সেনামালঞ্চ কনভেনশন হল, ঢাকা', font: 'Noto Sans Bengali' },
  ].map((p): DesignTemplate => ({
    id: p.id,
    name: p.name,
    category: 'Poster & Invitation',
    width: p.w,
    height: p.h,
    accentColor: p.accent,
    description: `${p.w}×${p.h} editable poster / invitation layout with custom vector border.`,
    build: () =>
      buildDocFromObjects(
        p.name,
        p.w,
        p.h,
        p.bg,
        (lid) => {
          const isInvite = p.w === 600;
          const isDark = p.bg === '#090D16' || p.bg === '#1E1B4B' || p.bg === '#09090B';
          return [
            vRect(lid, 'Outer Decorative Border', 28, 28, p.w - 56, p.h - 56, 'transparent', {
              fill: { type: 'none', color: p.accent },
              stroke: createDefaultStroke({ color: p.accent, width: isInvite ? 3 : 4 }),
              rx: isInvite ? 12 : 0,
              ry: isInvite ? 12 : 0,
            }),
            vCircle(lid, 'Focal Geometric Halo', p.w / 2 - Math.round(p.w * 0.25), Math.round(p.h * 0.14), Math.round(p.w * 0.5), p.accent, {
              opacity: isDark ? 0.2 : 0.14,
            }),
            ...vBadge(lid, 'Header Kicker', Math.round(p.w / 2 - 150), Math.round(p.h * 0.1), 300, 38, p.tag, p.accent, '#0F172A', {
              fontSize: 12,
            }),
            vText(lid, 'Edit Headline', 56, Math.round(p.h * 0.23), p.w - 112, Math.round(p.h * 0.34), p.title, p.ink, {
              fontSize: isInvite ? 56 : 74,
              fontWeight: 700,
              fontFamily: p.font,
              textAlign: 'center',
              lineHeight: 1.08,
            }),
            vRule(lid, 'Center Rule', Math.round(p.w / 2 - 80), Math.round(p.h * 0.57), 160, 4, p.accent),
            vText(lid, 'Edit Description', 64, Math.round(p.h * 0.61), p.w - 128, Math.round(p.h * 0.12), p.sub, isDark ? '#CBD5E1' : '#475569', {
              fontSize: isInvite ? 19 : 22,
              fontFamily: p.font === 'Noto Sans Bengali' ? 'Hind Siliguri' : 'DM Sans',
              textAlign: 'center',
              lineHeight: 1.5,
            }),
            vText(lid, 'Edit Event Details', 64, Math.round(p.h * 0.76), p.w - 128, 120, p.meta, p.ink, {
              fontSize: isInvite ? 16 : 18,
              fontFamily: p.font === 'Noto Sans Bengali' ? 'Noto Sans Bengali' : 'JetBrains Mono',
              textAlign: 'center',
              lineHeight: 1.7,
            }),
          ];
        },
        'CMYK'
      ),
  })),
];

export const LOGO_PACKAGING_MISC_PACK: DesignTemplate[] = [
  // Preserve all legacy IDs
  {
    id: 'tpl_logo_apex',
    name: 'Geometric Brand Logo',
    category: 'Logo, Packaging & Apparel',
    width: 800,
    height: 800,
    accentColor: '#0EA5E9',
    description: 'Minimalist geometric emblem and wordmark ready for custom colors.',
    build: () =>
      buildDocFromObjects('Brand Logo', 800, 800, '#FFFFFF', (lid) => [
        vRect(lid, 'Logo Tile', 250, 180, 300, 300, '#0F172A', { rx: 64, ry: 64 }),
        createVectorObject('polygon', lid, { name: 'Hex Crest', x: 310, y: 240, width: 180, height: 180, sides: 6, fill: { type: 'gradient', color: '#38BDF8', gradientId: 'grad_sky_ocean' }, stroke: NO_STROKE }),
        createVectorObject('star', lid, { name: 'Center Star', x: 355, y: 285, width: 90, height: 90, spikes: 4, innerRadiusRatio: 0.35, fill: createDefaultFill({ color: '#FFFFFF' }), stroke: NO_STROKE }),
        vText(lid, 'Edit Brand Name', 160, 520, 480, 64, 'NORTHSTAR LABS', '#0F172A', { fontSize: 42, fontWeight: 700, letterSpacing: 4, textAlign: 'center' }),
        vText(lid, 'Edit Tagline', 220, 585, 360, 36, 'PRECISION ENGINEERING', '#64748B', { fontFamily: 'DM Sans', fontSize: 16, fontWeight: 500, letterSpacing: 5, textAlign: 'center' }),
      ]),
  },
  {
    id: 'tpl_product_label',
    name: 'Artisan Product Label',
    category: 'Logo, Packaging & Apparel',
    width: 1000,
    height: 640,
    accentColor: '#059669',
    description: 'Bottle & box packaging label with typographic hierarchy.',
    build: () =>
      buildDocFromObjects('Product Label', 1000, 640, '#F8FAFC', (lid) => [
        vRect(lid, 'Label Border', 32, 32, 936, 576, '#FFFFFF', { rx: 16, ry: 16, stroke: createDefaultStroke({ color: '#064E3B', width: 6 }) }),
        vText(lid, 'Edit Origin Badge', 80, 80, 840, 36, 'SMALL BATCH BOTANICALS · EST. 2026', '#059669', { fontFamily: 'DM Sans', fontSize: 18, fontWeight: 600, letterSpacing: 4, textAlign: 'center' }),
        vText(lid, 'Edit Product Name', 80, 170, 840, 110, 'Sylhet Green Tea', '#0F172A', { fontFamily: 'Playfair Display', fontSize: 78, fontWeight: 700, textAlign: 'center' }),
        vText(lid, 'Edit Net Weight', 80, 480, 840, 42, 'NET WT. 250G · 100% ORGANIC LEAF', '#475569', { fontFamily: 'JetBrains Mono', fontSize: 20, fontWeight: 600, textAlign: 'center' }),
      ]),
  },
  {
    id: 'tpl_tshirt_sticker',
    name: 'T-Shirt & Die-Cut Sticker',
    category: 'Logo, Packaging & Apparel',
    width: 1000,
    height: 1000,
    accentColor: '#F59E0B',
    description: 'Bold crest illustration sized for apparel print and vinyl stickers.',
    build: () =>
      buildDocFromObjects('Apparel Emblem', 1000, 1000, 'transparent', (lid) => [
        vCircle(lid, 'Sticker Outline', 120, 120, 760, '#FFFFFF', { stroke: createDefaultStroke({ color: '#0F172A', width: 18 }) }),
        vCircle(lid, 'Inner Ring', 170, 170, 660, '#0F172A', { stroke: createDefaultStroke({ color: '#F59E0B', width: 8 }) }),
        createVectorObject('star', lid, { name: 'Hero Star', x: 340, y: 260, width: 320, height: 320, spikes: 5, innerRadiusRatio: 0.45, fill: createDefaultFill({ color: '#F59E0B' }), stroke: NO_STROKE }),
        vText(lid, 'Edit Crest Motto', 220, 615, 560, 70, 'CREATE · ILLUSTRATE', '#FFFFFF', { fontFamily: 'Oswald', fontSize: 48, fontWeight: 700, letterSpacing: 4, textAlign: 'center' }),
      ]),
  },
  {
    id: 'tpl_infographic',
    name: 'Analytics Infographic',
    category: 'Logo, Packaging & Apparel',
    width: 1080,
    height: 1350,
    accentColor: '#4F46E5',
    description: 'Editable vector bar chart and KPI comparison infographic.',
    build: () =>
      buildDocFromObjects('Infographic Chart', 1080, 1350, '#FFFFFF', (lid) => [
        vText(lid, 'Edit Title', 80, 80, 920, 70, '2026 DESIGN GROWTH REPORT', '#0F172A', { fontSize: 46, fontWeight: 700 }),
        vRect(lid, 'Bar Q1', 140, 660, 140, 320, '#CBD5E1', { rx: 12, ry: 12 }),
        vRect(lid, 'Bar Q2', 340, 540, 140, 440, '#38BDF8', { rx: 12, ry: 12 }),
        vRect(lid, 'Bar Q3', 540, 400, 140, 580, '#2563EB', { rx: 12, ry: 12 }),
        vRect(lid, 'Bar Q4', 740, 240, 140, 740, '#4F46E5', { rx: 12, ry: 12 }),
        vRect(lid, 'Baseline', 100, 984, 880, 6, '#0F172A'),
        vText(lid, 'Edit Axis Labels', 140, 1010, 740, 40, 'Q1             Q2             Q3             Q4', '#334155', { fontFamily: 'JetBrains Mono', fontSize: 24, fontWeight: 600, textAlign: 'center' }),
      ]),
  },
  {
    id: 'tpl_pkg_coffee_bag',
    name: 'Specialty Coffee Bag Label',
    category: 'Logo, Packaging & Apparel',
    width: 900,
    height: 1120,
    accentColor: '#B45309',
    description: 'Editable artisan coffee pouch label with roast level, tasting notes & QR.',
    build: () =>
      buildDocFromObjects('Coffee Label', 900, 1120, '#FFFDF9', (lid) => [
        vRect(lid, 'Label Outer Frame', 40, 40, 820, 1040, '#FFFFFF', { rx: 24, ry: 24, stroke: createDefaultStroke({ color: '#451A03', width: 6 }) }),
        vRect(lid, 'Top Roast Band', 40, 40, 820, 180, '#451A03', { rx: 20, ry: 20 }),
        vText(lid, 'Edit Roaster Name', 80, 86, 740, 44, 'EMBER ROASTERS CO.', '#F59E0B', { fontSize: 28, fontFamily: 'JetBrains Mono', letterSpacing: 4, textAlign: 'center' }),
        vText(lid, 'Edit Origin', 80, 144, 740, 30, 'SINGLE ORIGIN · ETHIOPIA YIRGACHEFFE', '#FDE68A', { fontSize: 16, fontFamily: 'DM Sans', letterSpacing: 3, textAlign: 'center' }),
        vText(lid, 'Edit Blend Title', 80, 290, 740, 120, 'Velvet Bloom\nFilter Roast', '#1C1917', { fontFamily: 'Playfair Display', fontSize: 64, fontWeight: 700, textAlign: 'center', lineHeight: 1.15 }),
        vRule(lid, 'Divider', 240, 490, 420, 3, '#B45309'),
        vText(lid, 'Edit Tasting Notes', 100, 535, 700, 130, 'TASTING NOTES\nJasmine Blossom · Honey Citrus · Dark Cocoa\nProcess: Washed · Altitude: 2,100 MASL', '#57534E', { fontSize: 22, fontFamily: 'DM Sans', lineHeight: 1.65, textAlign: 'center' }),
        ...vQrMotif(lid, 'Brew Guide QR', 365, 740, 170, '#1C1917', '#FFFFFF'),
        vText(lid, 'Edit Weight Spec', 100, 960, 700, 42, 'WHOLE BEAN · NET WT 340G (12 OZ)', '#1C1917', { fontFamily: 'JetBrains Mono', fontSize: 20, textAlign: 'center' }),
      ], 'CMYK'),
  },
  {
    id: 'tpl_pkg_cosmetic_box',
    name: 'Minimal Skincare Dropper Box Label',
    category: 'Logo, Packaging & Apparel',
    width: 800,
    height: 1200,
    accentColor: '#10B981',
    description: 'Clean botanical cosmetic serum packaging front face label.',
    build: () =>
      buildDocFromObjects('Skincare Box Label', 800, 1200, '#ECFDF5', (lid) => [
        vRect(lid, 'Inner Panel Frame', 48, 48, 704, 1104, '#FFFFFF', { rx: 20, ry: 20, stroke: createDefaultStroke({ color: '#064E3B', width: 3 }) }),
        vCircle(lid, 'Minimal Emblem', 320, 150, 160, '#064E3B'),
        vCircle(lid, 'Emblem Cutout', 358, 188, 84, '#34D399'),
        vText(lid, 'Edit Brand', 80, 360, 640, 36, 'VERDANT LABS', '#059669', { fontSize: 18, fontFamily: 'JetBrains Mono', letterSpacing: 6, textAlign: 'center' }),
        vText(lid, 'Edit Serum Name', 80, 430, 640, 120, 'Hydra-Glow\nVitamin C 15%', '#064E3B', { fontFamily: 'Playfair Display', fontSize: 56, fontWeight: 700, textAlign: 'center', lineHeight: 1.15 }),
        vText(lid, 'Edit Benefits', 100, 630, 600, 140, 'Brightening Antioxidant Facial Serum\nDermatologist Tested · Vegan · Fragrance-Free', '#374151', { fontSize: 20, fontFamily: 'DM Sans', textAlign: 'center', lineHeight: 1.6 }),
        vText(lid, 'Edit Volume Spec', 80, 1020, 640, 40, '30 ML / 1.0 FL OZ e', '#064E3B', { fontFamily: 'JetBrains Mono', fontSize: 20, textAlign: 'center' }),
      ], 'CMYK'),
  },
  {
    id: 'tpl_logo_monogram_crest',
    name: 'Luxury Monogram Crest Logo',
    category: 'Logo, Packaging & Apparel',
    width: 800,
    height: 800,
    accentColor: '#F59E0B',
    description: 'Obsidian & gold hexagonal architectural monogram emblem.',
    build: () =>
      buildDocFromObjects('Crest Logo', 800, 800, '#09090B', (lid) => [
        createVectorObject('polygon', lid, { name: 'Gold Hexagon Frame', x: 240, y: 140, width: 320, height: 320, sides: 6, fill: { type: 'none', color: '#F59E0B' }, stroke: createDefaultStroke({ color: '#F59E0B', width: 10 }) }),
        vText(lid, 'Edit Monogram', 240, 244, 320, 110, 'AV', '#F59E0B', { fontFamily: 'Playfair Display', fontSize: 96, fontWeight: 700, textAlign: 'center' }),
        vText(lid, 'Edit Brand Title', 100, 520, 600, 64, 'AURELIA VENTURES', '#FAFAFA', { fontSize: 40, fontWeight: 700, letterSpacing: 6, textAlign: 'center' }),
        vText(lid, 'Edit Subtitle', 140, 594, 520, 32, 'CAPITAL & REAL ESTATE', '#D4D4D8', { fontFamily: 'JetBrains Mono', fontSize: 16, letterSpacing: 5, textAlign: 'center' }),
      ]),
  },
  {
    id: 'tpl_logo_eco_wave',
    name: 'Modern Eco Tech Gradient Logo',
    category: 'Logo, Packaging & Apparel',
    width: 800,
    height: 800,
    accentColor: '#10B981',
    description: 'Rounded emerald orb badge logo for clean-tech and health startups.',
    build: () =>
      buildDocFromObjects('Eco Tech Logo', 800, 800, '#FFFFFF', (lid) => [
        vCircle(lid, 'Emerald Orb', 260, 150, 280, '#10B981', { fill: { type: 'gradient', color: '#10B981', gradientId: 'grad_emerald_mint' } }),
        createPathObjFromD(lid, 'Leaf Wave Cut', 'M 330 330 C 370 220, 480 210, 470 310 C 460 390, 360 390, 330 330 Z', { fill: createDefaultFill({ color: '#FFFFFF' }), stroke: NO_STROKE }),
        vText(lid, 'Edit Brand Name', 120, 490, 560, 68, 'VERDANT OS', '#064E3B', { fontFamily: 'Outfit', fontSize: 54, fontWeight: 700, letterSpacing: 3, textAlign: 'center' }),
        vText(lid, 'Edit Tagline', 180, 566, 440, 36, 'CLEAN INFRASTRUCTURE', '#059669', { fontFamily: 'JetBrains Mono', fontSize: 18, letterSpacing: 4, textAlign: 'center' }),
      ]),
  },
  {
    id: 'tpl_apparel_hoodie_back',
    name: 'Streetwear Hoodie Back Print Graphic',
    category: 'Logo, Packaging & Apparel',
    width: 1000,
    height: 1200,
    accentColor: '#EF4444',
    description: 'Bold industrial Swiss typography print sized for DTF/screenprint apparel.',
    build: () =>
      buildDocFromObjects('Streetwear Print', 1000, 1200, '#0F172A', (lid) => [
        vRect(lid, 'Print Framing Box', 80, 80, 840, 1040, 'transparent', { fill: { type: 'none', color: '#FFFFFF' }, stroke: createDefaultStroke({ color: '#FFFFFF', width: 5 }) }),
        ...vBadge(lid, 'Edition Badge', 120, 126, 260, 44, 'EST. 2026 · EDITION 01', '#EF4444', '#FFFFFF', { fontSize: 14 }),
        vText(lid, 'Edit Main Graphic Word', 110, 240, 780, 240, 'KINETIC\nSTUDIO\nWORLD', '#FFFFFF', { fontFamily: 'Oswald', fontSize: 96, fontWeight: 700, lineHeight: 1.02 }),
        vCircle(lid, 'Graphic Sun', 620, 540, 220, '#EF4444'),
        vText(lid, 'Edit Back Spec Lines', 120, 860, 760, 180, 'COORDINATES: 23.8103° N, 90.4125° E\nCRAFTED FOR DIGITAL & PRINT CREATORS\nALL RIGHTS RESERVED · VECTOR MASTER', '#94A3B8', { fontFamily: 'JetBrains Mono', fontSize: 20, lineHeight: 1.7 }),
      ]),
  },
  {
    id: 'tpl_infographic_funnel',
    name: 'SaaS Conversion Funnel Chart',
    category: 'Logo, Packaging & Apparel',
    width: 1080,
    height: 1350,
    accentColor: '#0EA5E9',
    description: 'Multi-stage editable vector conversion funnel & KPI breakdown graphic.',
    build: () =>
      buildDocFromObjects('Conversion Funnel', 1080, 1350, '#F8FAFC', (lid) => {
        const tiers = [
          { label: 'IMPRESSIONS · 240,000', w: 860, color: '#0F172A' },
          { label: 'SITE VISITORS · 84,500', w: 680, color: '#1E3A8A' },
          { label: 'TRIAL SIGNUPS · 19,200', w: 500, color: '#0284C7' },
          { label: 'PAID TEAMS · 4,850', w: 340, color: '#10B981' },
        ];
        const objs: VectorObject[] = [
          vText(lid, 'Edit Report Heading', 80, 84, 920, 66, 'Q4 ACQUISITION FUNNEL', '#0F172A', { fontSize: 48, fontWeight: 700, textAlign: 'center' }),
          vText(lid, 'Edit Subheading', 120, 158, 840, 36, 'LIVE EDITABLE VECTOR CONVERSION METRICS', '#64748B', { fontFamily: 'JetBrains Mono', fontSize: 18, letterSpacing: 2, textAlign: 'center' }),
        ];
        tiers.forEach((tier, idx) => {
          const ty = 290 + idx * 210;
          const tx = Math.round((1080 - tier.w) / 2);
          objs.push(
            vRect(lid, `Funnel Tier ${idx + 1}`, tx, ty, tier.w, 132, tier.color, { rx: 22, ry: 22 }),
            vText(lid, `Edit Tier Label ${idx + 1}`, tx, ty + 48, tier.w, 40, tier.label, '#FFFFFF', { fontFamily: 'JetBrains Mono', fontSize: 24, fontWeight: 700, textAlign: 'center' })
          );
        });
        return objs;
      }),
  },
];

export const UI_ISO_EXTRA_PACK: DesignTemplate[] = [
  {
    id: 'tpl_ux_ecommerce_pdp',
    name: 'E-Commerce Product Detail Wireframe',
    category: 'UI/UX Wireframe',
    width: 1440,
    height: 960,
    accentColor: '#10B981',
    description: 'Desktop store PDP wireframe with gallery thumbnails, variant selector & sticky buy box.',
    build: () =>
      buildDocFromObjects('Ecommerce PDP Wireframe', 1440, 960, '#FFFFFF', (lid) => {
        const wire = createDefaultStroke({ color: '#CBD5E1', width: 2 });
        return [
          vRect(lid, 'Store Header', 0, 0, 1440, 78, '#FFFFFF', { stroke: wire }),
          vText(lid, 'Edit Store Name', 80, 24, 240, 32, 'ATELIER STORE', '#0F172A', { fontSize: 22, fontWeight: 700 }),
          vRect(lid, 'Main Product Gallery', 80, 128, 660, 560, '#F1F5F9', { rx: 18, ry: 18, stroke: wire }),
          vCircle(lid, 'Product Placeholder Shape', 290, 288, 240, '#CBD5E1'),
          ...[0, 1, 2, 3].map((i) => vRect(lid, `Thumb ${i + 1}`, 80 + i * 170, 716, 150, 120, '#F8FAFC', { rx: 12, ry: 12, stroke: i === 0 ? createDefaultStroke({ color: '#10B981', width: 3 }) : wire })),
          vText(lid, 'Edit Breadcrumb', 800, 128, 420, 24, 'AUDIO / STUDIO MONITORS', '#64748B', { fontFamily: 'JetBrains Mono', fontSize: 13 }),
          vText(lid, 'Edit Product Title', 800, 168, 560, 90, 'Studio Reference\nHeadphones Pro', '#0F172A', { fontSize: 44, fontWeight: 700, lineHeight: 1.1 }),
          vText(lid, 'Edit Price', 800, 280, 240, 44, '$289.00', '#10B981', { fontFamily: 'JetBrains Mono', fontSize: 34, fontWeight: 700 }),
          vText(lid, 'Edit Spec List', 800, 352, 540, 140, '• Closed-back planar magnetic drivers\n• 60 hours active battery + USB-C lossless\n• Replaceable memory foam ear cushions', '#475569', { fontFamily: 'DM Sans', fontSize: 19, lineHeight: 1.65 }),
          vRect(lid, 'Primary Buy CTA', 800, 540, 520, 64, '#0F172A', { rx: 14, ry: 14 }),
          vText(lid, 'Edit Buy CTA', 800, 558, 520, 28, 'ADD TO BAG — $289', '#FFFFFF', { fontSize: 18, fontWeight: 700, textAlign: 'center' }),
          vRect(lid, 'Shipping Info Card', 800, 636, 520, 120, '#F8FAFC', { rx: 14, ry: 14, stroke: wire }),
          vText(lid, 'Edit Shipping Note', 828, 668, 464, 56, 'Free Express 2-Day Delivery · 30-Day Home Trial', '#334155', { fontSize: 16, fontFamily: 'DM Sans' }),
        ];
      }),
  },
  {
    id: 'tpl_iso_server_cluster',
    name: 'Isometric Server & Data Rack',
    category: 'Isometric Branding',
    width: 1080,
    height: 1080,
    accentColor: '#6366F1',
    description: '3D isometric dual-node server rack cluster with LED status bars.',
    build: () =>
      buildDocFromObjects('Isometric Server Cluster', 1080, 1080, '#090D16', (lid) => {
        const ox = 540;
        const oy = 350;
        const edge = createDefaultStroke({ color: '#020617', width: 3 });
        const rackA = createIsoBoxFaces(lid, 'Rack Tower A', ox, oy, 0, 140, 0, 140, -160, 90, {
          top: { fill: createDefaultFill({ color: '#818CF8' }), stroke: edge },
          left: { fill: createDefaultFill({ color: '#312E81' }), stroke: edge },
          right: { fill: createDefaultFill({ color: '#1E1B4B' }), stroke: edge },
        });
        const rackB = createIsoBoxFaces(lid, 'Rack Tower B', ox, oy, 170, 280, 30, 140, -160, 30, {
          top: { fill: createDefaultFill({ color: '#38BDF8' }), stroke: edge },
          left: { fill: createDefaultFill({ color: '#0284C7' }), stroke: edge },
          right: { fill: createDefaultFill({ color: '#0F172A' }), stroke: edge },
        });
        const ledBand = [isoPt(ox, oy, 20, 140, 48), isoPt(ox, oy, 120, 140, 48), isoPt(ox, oy, 120, 140, 32), isoPt(ox, oy, 20, 140, 32)];
        const ledBand2 = [isoPt(ox, oy, 20, 140, -10), isoPt(ox, oy, 120, 140, -10), isoPt(ox, oy, 120, 140, -26), isoPt(ox, oy, 20, 140, -26)];
        return [
          ...rackA,
          ...rackB,
          createPathObjFromD(lid, 'Status LED 1', polyD(ledBand), { fill: createDefaultFill({ color: '#34D399' }), stroke: NO_STROKE }),
          createPathObjFromD(lid, 'Status LED 2', polyD(ledBand2), { fill: createDefaultFill({ color: '#38BDF8' }), stroke: NO_STROKE }),
          vText(lid, 'Edit Title', 140, 770, 800, 64, 'HYPERCORE CLUSTER', '#F8FAFC', { fontSize: 48, fontWeight: 700, letterSpacing: 4, textAlign: 'center' }),
          vText(lid, 'Edit Subtitle', 180, 842, 720, 36, 'ISOMETRIC INFRASTRUCTURE DIAGRAM', '#818CF8', { fontFamily: 'JetBrains Mono', fontSize: 16, letterSpacing: 4, textAlign: 'center' }),
        ];
      }),
  },
];
