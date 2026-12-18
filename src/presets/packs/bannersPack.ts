import { createDefaultFill, createDefaultStroke } from '../../engine/documentFactory';
import { VectorObject } from '../../engine/types';
import {
  buildDocFromObjects,
  createPathObjFromD,
  DesignTemplate,
  NO_STROKE,
  vBadge,
  vCircle,
  vQrMotif,
  vRect,
  vRule,
  vText,
} from '../templateHelpers';

interface BannerTheme {
  id: string;
  name: string;
  description: string;
  width: number;
  height: number;
  mode: 'wide-hero' | 'rollup-standee' | 'leaderboard' | 'channel-cover' | 'stage-backdrop' | 'billboard';
  bg: string;
  accent: string;
  accent2: string;
  ink: string;
  muted: string;
  kicker: string;
  headline: string;
  subline: string;
  cta: string;
  footerMeta: string;
  colorMode?: 'RGB' | 'CMYK';
  fontDisplay?: string;
}

function buildThemedBanner(t: BannerTheme): DesignTemplate {
  const { width: w, height: h } = t;
  const disp = t.fontDisplay ?? 'Plus Jakarta Sans';

  return {
    id: t.id,
    name: t.name,
    category: 'Banner',
    width: w,
    height: h,
    accentColor: t.accent,
    description: t.description,
    build: () =>
      buildDocFromObjects(
        t.name,
        w,
        h,
        t.bg,
        (lid) => {
          if (t.mode === 'rollup-standee') {
            return [
              createPathObjFromD(lid, 'Rollup Top Wing', `M 0 0 L ${w} 0 L ${w} 560 L 0 680 Z`, {
                fill: createDefaultFill({ color: t.accent2 }),
                stroke: NO_STROKE,
              }),
              vCircle(lid, 'Rollup Graphic Halo', w - 340, 220, 420, t.accent, { opacity: 0.25 }),
              ...vBadge(lid, 'Rollup Kicker', 64, 96, 360, 52, t.kicker, t.accent, '#0F172A', { fontSize: 18 }),
              vText(lid, 'Edit Standee Headline', 64, 210, w - 128, 250, t.headline, '#FFFFFF', {
                fontSize: 72,
                fontWeight: 700,
                fontFamily: disp,
                lineHeight: 1.08,
              }),
              vText(lid, 'Edit Subheadline', 64, 740, w - 128, 130, t.subline, t.ink, {
                fontSize: 30,
                fontWeight: 600,
                fontFamily: 'DM Sans',
                lineHeight: 1.45,
              }),
              ...['01 · Precision Vector Workflows', '02 · Print-Ready CMYK & PDF', '03 · Cross-Platform Cloud Sync'].flatMap(
                (pt, idx) => {
                  const py = 930 + idx * 140;
                  return [
                    vRect(lid, `Feature Card ${idx + 1}`, 64, py, w - 128, 112, '#FFFFFF', {
                      rx: 18,
                      ry: 18,
                      stroke: createDefaultStroke({ color: t.accent, width: 2 }),
                    }),
                    vText(lid, `Edit Feature ${idx + 1}`, 96, py + 36, w - 192, 42, pt, '#0F172A', {
                      fontSize: 26,
                      fontWeight: 700,
                      fontFamily: 'DM Sans',
                    }),
                  ];
                }
              ),
              ...vQrMotif(lid, 'Standee QR', 64, h - 310, 210, t.ink, '#FFFFFF'),
              ...vBadge(lid, 'Standee CTA', 310, h - 250, 420, 84, t.cta, t.accent, '#0F172A', { fontSize: 26 }),
              vText(lid, 'Edit Contact Footer', 310, h - 140, 430, 56, t.footerMeta, t.muted, {
                fontSize: 22,
                fontFamily: 'JetBrains Mono',
              }),
            ];
          }

          if (t.mode === 'leaderboard') {
            return [
              createPathObjFromD(lid, 'Leaderboard Slash', `M ${w - 230} 0 L ${w} 0 L ${w} ${h} L ${w - 280} ${h} Z`, {
                fill: createDefaultFill({ color: t.accent2 }),
                stroke: NO_STROKE,
              }),
              vRect(lid, 'Left Edge Accent', 0, 0, 10, h, t.accent),
              vText(lid, 'Edit Banner Title', 30, 14, 410, 34, t.headline.replace(/\n/g, ' '), t.ink, {
                fontSize: 24,
                fontWeight: 700,
                fontFamily: disp,
              }),
              vText(lid, 'Edit Subline', 30, 50, 420, 24, t.subline, t.muted, {
                fontSize: 13,
                fontFamily: 'DM Sans',
              }),
              ...vBadge(lid, 'Leaderboard CTA', w - 196, 22, 168, 46, t.cta, t.accent, '#0F172A', { fontSize: 13 }),
            ];
          }

          if (t.mode === 'stage-backdrop' || t.mode === 'channel-cover') {
            const safeW = Math.round(w * 0.62);
            const safeX = Math.round((w - safeW) / 2);
            const padY = Math.round(h * 0.22);
            return [
              vCircle(lid, 'Backdrop Orbit Left', -Math.round(w * 0.08), -Math.round(h * 0.18), Math.round(h * 0.72), t.accent, {
                opacity: 0.14,
              }),
              vCircle(lid, 'Backdrop Orbit Right', w - Math.round(h * 0.45), Math.round(h * 0.35), Math.round(h * 0.65), t.accent2, {
                opacity: 0.22,
              }),
              vRect(lid, 'Center Safe Frame', safeX, padY, safeW, h - padY * 2, t.bg, {
                opacity: 0.4,
                rx: 24,
                ry: 24,
                stroke: createDefaultStroke({ color: t.accent, width: 2 }),
              }),
              ...vBadge(
                lid,
                'Event Kicker',
                Math.round(w / 2 - Math.min(260, safeW * 0.4) / 2),
                padY + Math.round(h * 0.06),
                Math.min(260, safeW * 0.4),
                Math.max(30, Math.round(h * 0.055)),
                t.kicker,
                t.accent,
                '#0F172A',
                { fontSize: Math.max(12, Math.round(h * 0.022)) }
              ),
              vText(
                lid,
                'Edit Stage Headline',
                safeX + 36,
                Math.round(h * 0.37),
                safeW - 72,
                Math.round(h * 0.26),
                t.headline,
                t.ink,
                {
                  fontSize: Math.max(26, Math.round(h * 0.08)),
                  fontWeight: 700,
                  fontFamily: disp,
                  textAlign: 'center',
                  lineHeight: 1.08,
                }
              ),
              vText(
                lid,
                'Edit Subheadline',
                safeX + 48,
                Math.round(h * 0.63),
                safeW - 96,
                Math.round(h * 0.1),
                t.subline,
                t.muted,
                {
                  fontSize: Math.max(14, Math.round(h * 0.03)),
                  fontFamily: 'DM Sans',
                  textAlign: 'center',
                }
              ),
            ];
          }

          // Wide Hero / Billboard / Social Cover
          const s = h / 480;
          const sy = (n: number) => Math.round(n * s);
          const sx = (n: number) => Math.round(n * (w / 1440));
          return [
            createPathObjFromD(
              lid,
              'Right Angled Graphic',
              `M ${Math.round(w * 0.62)} 0 L ${w} 0 L ${w} ${h} L ${Math.round(w * 0.54)} ${h} Z`,
              { fill: createDefaultFill({ color: t.accent2 }), opacity: 0.25, stroke: NO_STROKE }
            ),
            vCircle(lid, 'Accent Orb', Math.round(w * 0.72), -sy(40), sy(360), t.accent, { opacity: 0.2 }),
            vRect(lid, 'Bottom Accent Strip', 0, h - Math.max(8, sy(10)), w, Math.max(8, sy(10)), t.accent),
            ...vBadge(lid, 'Banner Tag', sx(80), sy(58), Math.max(190, sx(260)), Math.max(28, sy(38)), t.kicker, t.accent, '#0F172A', {
              fontSize: Math.max(10, sy(13)),
            }),
            vText(lid, 'Edit Banner Headline', sx(80), sy(118), Math.round(w * 0.58), sy(175), t.headline, t.ink, {
              fontSize: Math.max(26, sy(56)),
              fontWeight: 700,
              fontFamily: disp,
              lineHeight: 1.08,
            }),
            vText(lid, 'Edit Banner Copy', sx(80), sy(298), Math.round(w * 0.52), sy(72), t.subline, t.muted, {
              fontSize: Math.max(13, sy(21)),
              fontFamily: 'DM Sans',
              lineHeight: 1.45,
            }),
            ...vBadge(lid, 'Banner CTA', sx(80), sy(380), Math.max(170, sx(220)), Math.max(36, sy(50)), t.cta, t.accent, '#0F172A', {
              fontSize: Math.max(12, sy(15)),
            }),
            vText(lid, 'Edit Brand Meta', Math.round(w * 0.66), sy(390), Math.round(w * 0.29), sy(34), t.footerMeta, t.ink, {
              fontSize: Math.max(12, sy(18)),
              fontFamily: 'JetBrains Mono',
              textAlign: 'right',
            }),
          ];
        },
        t.colorMode ?? 'RGB'
      ),
  };
}

export const BANNERS_PACK: DesignTemplate[] = [
  buildThemedBanner({
    id: 'tpl_ban_web_hero',
    name: 'SaaS Website Hero Banner (1440×480)',
    description: 'Modern wide dark-slate website hero banner with badge, headline & CTA.',
    width: 1440,
    height: 480,
    mode: 'wide-hero',
    bg: '#090D16',
    accent: '#38BDF8',
    accent2: '#4F46E5',
    ink: '#F8FAFC',
    muted: '#94A3B8',
    kicker: 'NEXT-GEN VECTOR SUITE',
    headline: 'DESIGN PRECISION\nAT ENTERPRISE SPEED',
    subline: 'Build scalable illustrations, print brochures, and crisp UI kits offline.',
    cta: 'START FREE TRIAL',
    footerMeta: 'VECTORMASTER.STUDIO',
  }),
  buildThemedBanner({
    id: 'tpl_ban_rollup_standee',
    name: 'Roll-Up Standee Banner (80×200 cm)',
    description: 'Vertical exhibition & trade-show roll-up standee banner with QR & pillars.',
    width: 800,
    height: 2000,
    mode: 'rollup-standee',
    bg: '#F8FAFC',
    accent: '#38BDF8',
    accent2: '#0F172A',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'TRADE EXPO 2026',
    headline: 'SMART\nAUTOMATION\nSOLUTIONS',
    subline: 'Visit Booth #B-14 for live hardware demos & enterprise pricing.',
    cta: 'BOOK LIVE DEMO',
    footerMeta: '+880 1700-112233\napexrobotics.io',
    colorMode: 'CMYK',
  }),
  buildThemedBanner({
    id: 'tpl_ban_leaderboard_728',
    name: 'Web Leaderboard Ad Banner (728×90)',
    description: 'Standard IAB 728×90 digital display ad banner with sharp call-to-action.',
    width: 728,
    height: 90,
    mode: 'leaderboard',
    bg: '#0F172A',
    accent: '#F59E0B',
    accent2: '#B45309',
    ink: '#FFFFFF',
    muted: '#CBD5E1',
    kicker: 'PRO OFFER',
    headline: 'SAVE 40% ON PRO STUDIO',
    subline: 'Unlimited vector exports, CMYK press PDFs & batch branding.',
    cta: 'UPGRADE NOW →',
    footerMeta: 'vectormaster.studio',
  }),
  buildThemedBanner({
    id: 'tpl_ban_linkedin_cover',
    name: 'LinkedIn Company Cover (1584×396)',
    description: 'Executive LinkedIn header banner proportioned for brand storytelling.',
    width: 1584,
    height: 396,
    mode: 'wide-hero',
    bg: '#1E3A8A',
    accent: '#38BDF8',
    accent2: '#0F172A',
    ink: '#FFFFFF',
    muted: '#DBEAFE',
    kicker: 'GLOBAL ENGINEERING',
    headline: 'CLOUD INFRASTRUCTURE\nBUILT FOR SCALE',
    subline: 'Powering 500+ fintech & logistics teams across Asia and Europe.',
    cta: 'MEET OUR TEAM',
    footerMeta: 'WE ARE HIRING · APPLY NOW',
  }),
  buildThemedBanner({
    id: 'tpl_ban_fb_cover',
    name: 'Facebook Brand Page Cover (820×312)',
    description: 'Clean responsive Facebook business cover with safe center margins.',
    width: 820,
    height: 312,
    mode: 'wide-hero',
    bg: '#064E3B',
    accent: '#34D399',
    accent2: '#10B981',
    ink: '#FFFFFF',
    muted: '#D1FAE5',
    kicker: 'ORGANIC WELLNESS',
    headline: 'PURE BOTANICAL\nSKINCARE LAB',
    subline: 'Small-batch formulas · Cruelty-free · Nationwide delivery.',
    cta: 'SHOP COLLECTION',
    footerMeta: '@VERDANTBOTANICALS',
  }),
  buildThemedBanner({
    id: 'tpl_ban_youtube_channel',
    name: 'YouTube Channel Art Banner (2560×1440)',
    description: 'Full 2560×1440 YouTube channel banner with centered TV/Desktop/Mobile safe zone.',
    width: 2560,
    height: 1440,
    mode: 'channel-cover',
    bg: '#090D16',
    accent: '#F43F5E',
    accent2: '#4F46E5',
    ink: '#FFFFFF',
    muted: '#CBD5E1',
    kicker: 'NEW VIDEOS WEEKLY',
    headline: 'DESIGN & CODE\nSTUDIO LABS',
    subline: 'Vector Illustration · Typography · Motion Graphics · App Engineering',
    cta: 'SUBSCRIBE',
    footerMeta: '@DESIGNCODELABS',
    fontDisplay: 'Oswald',
  }),
  buildThemedBanner({
    id: 'tpl_ban_stage_backdrop',
    name: 'Conference Stage Backdrop (1920×1080)',
    description: 'Widescreen LED event stage backdrop banner for conferences and summits.',
    width: 1920,
    height: 1080,
    mode: 'stage-backdrop',
    bg: '#1E1B4B',
    accent: '#F59E0B',
    accent2: '#EC4899',
    ink: '#FFFFFF',
    muted: '#E0E7FF',
    kicker: 'DECEMBER 18–20 · MAIN HALL',
    headline: 'FUTURE DESIGN\nSUMMIT 2026',
    subline: 'KEYNOTE CONVERSATIONS ON CREATIVE TOOLS, AI & PRINT CRAFT',
    cta: 'KEYNOTE STAGE',
    footerMeta: 'DESIGNFORUM.ASIA',
  }),
  buildThemedBanner({
    id: 'tpl_ban_retail_sale',
    name: 'Retail Storefront Vinyl Banner (1800×600)',
    description: 'Bold storefront seasonal discount vinyl banner ready for large-format print.',
    width: 1800,
    height: 600,
    mode: 'wide-hero',
    bg: '#881337',
    accent: '#FACC15',
    accent2: '#E11D48',
    ink: '#FFFFFF',
    muted: '#FFE4E6',
    kicker: 'LIMITED WEEKEND EVENT',
    headline: 'GRAND WINTER\nCLEARANCE 60% OFF',
    subline: 'Apparel, footwear, accessories & gift hampers — in-store & online.',
    cta: 'SHOP NOW',
    footerMeta: 'OPEN DAILY 10AM – 10PM',
    colorMode: 'CMYK',
    fontDisplay: 'Oswald',
  }),
  buildThemedBanner({
    id: 'tpl_ban_tradeshow_booth',
    name: 'Trade Show Fascia Booth Header (1600×500)',
    description: 'Exhibition booth top fascia banner with company badge and booth ID.',
    width: 1600,
    height: 500,
    mode: 'wide-hero',
    bg: '#FFFFFF',
    accent: '#0EA5E9',
    accent2: '#1E3A8A',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'PAVILION 4 · BOOTH C-12',
    headline: 'APEX INDUSTRIAL\nPRECISION CNC',
    subline: '5-Axis automated milling · Aerospace tolerances · Live calibration',
    cta: 'REQUEST SPEC SHEET',
    footerMeta: 'APEXCNC.COM',
    colorMode: 'CMYK',
  }),
  buildThemedBanner({
    id: 'tpl_ban_ecommerce_promo',
    name: 'E-Commerce OpenGraph Promo (1200×628)',
    description: '1200×628 social ad & link preview card for product drops.',
    width: 1200,
    height: 628,
    mode: 'wide-hero',
    bg: '#18181B',
    accent: '#A855F7',
    accent2: '#6366F1',
    ink: '#FFFFFF',
    muted: '#D4D4D8',
    kicker: 'FLASH DROP · 48 HOURS',
    headline: 'STUDIO AUDIO\nPRO HEADPHONES',
    subline: 'Planar magnetic drivers · 60-hr battery · Lossless USB-C DAC.',
    cta: 'PRE-ORDER $249',
    footerMeta: 'KINETICAUDIO.CO',
  }),
  buildThemedBanner({
    id: 'tpl_ban_outdoor_billboard',
    name: 'Outdoor Highway Billboard (1920×640)',
    description: 'High-contrast 3:1 roadside billboard built for 3-second readability.',
    width: 1920,
    height: 640,
    mode: 'wide-hero',
    bg: '#020617',
    accent: '#10B981',
    accent2: '#059669',
    ink: '#FFFFFF',
    muted: '#CBD5E1',
    kicker: 'ZERO-EMISSION TRANSIT',
    headline: 'DRIVE ELECTRIC.\nZERO FUEL COST.',
    subline: '520 km range per charge · 8-year battery warranty · Test drive today.',
    cta: 'VISIT SHOWROOM',
    footerMeta: 'VOLTMOTORS.BD · CALL 16500',
    colorMode: 'CMYK',
    fontDisplay: 'Oswald',
  }),
  buildThemedBanner({
    id: 'tpl_ban_hiring_recruitment',
    name: 'Talent & Hiring Announcement Banner (1200×628)',
    description: 'Modern recruitment social & careers banner with open roles & perks.',
    width: 1200,
    height: 628,
    mode: 'wide-hero',
    bg: '#F8FAFC',
    accent: '#4F46E5',
    accent2: '#0EA5E9',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'WE ARE HIRING · REMOTE & HYBRID',
    headline: 'JOIN OUR CORE\nENGINEERING TEAM',
    subline: 'Open Roles: Senior React/TS, Vector Graphics Engine, Product Designer.',
    cta: 'APPLY AT CAREERS',
    footerMeta: 'CAREERS.ORBITAL.IO',
  }),
];
