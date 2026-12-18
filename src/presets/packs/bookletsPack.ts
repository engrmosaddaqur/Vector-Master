import { createDefaultStroke } from '../../engine/documentFactory';
import { VectorObject } from '../../engine/types';
import {
  buildMultiArtboardDoc,
  DesignTemplate,
  vBadge,
  vCircle,
  vQrMotif,
  vRect,
  vRule,
  vText,
} from '../templateHelpers';

interface BookletTheme {
  id: string;
  name: string;
  description: string;
  coverBg: string;
  spreadBg: string;
  accent: string;
  accent2: string;
  ink: string;
  muted: string;
  kicker: string;
  title: string;
  subtitle: string;
  edition: string;
  publisher: string;
  chapters: Array<{ num: string; title: string; summary: string; page: string }>;
  fontDisplay?: string;
}

function buildThemedBooklet(t: BookletTheme): DesignTemplate {
  const w = 794; // A4 Portrait per page/artboard
  const h = 1123;
  const disp = t.fontDisplay ?? 'Plus Jakarta Sans';

  return {
    id: t.id,
    name: t.name,
    category: 'Booklet & Catalog',
    width: w,
    height: h,
    accentColor: t.accent,
    description: t.description,
    artboards: 2,
    build: () =>
      buildMultiArtboardDoc(
        t.name,
        w,
        h,
        [
          {
            artboardName: 'Page 1 — Cover',
            background: t.coverBg,
            buildObjects: (lid, ox, oy) => [
              vRect(lid, 'Spine Accent Bar', ox, oy, 26, h, t.accent),
              vCircle(lid, 'Cover Graphic Orbit', ox + 420, oy + 110, 420, t.accent, { opacity: 0.16 }),
              vCircle(lid, 'Cover Inner Orb', ox + 510, oy + 220, 210, t.accent2, { opacity: 0.28 }),
              ...vBadge(lid, 'Cover Edition Badge', ox + 78, oy + 86, 260, 40, t.kicker, t.accent, '#0F172A', { fontSize: 12 }),
              vText(lid, 'Edit Booklet Title', ox + 78, oy + 360, w - 156, 240, t.title, '#FFFFFF', {
                fontSize: 58,
                fontWeight: 700,
                fontFamily: disp,
                lineHeight: 1.08,
              }),
              vRule(lid, 'Cover Divider', ox + 78, oy + 636, 180, 5, t.accent),
              vText(lid, 'Edit Booklet Subtitle', ox + 78, oy + 672, w - 156, 120, t.subtitle, '#CBD5E1', {
                fontSize: 22,
                fontFamily: 'DM Sans',
                lineHeight: 1.5,
              }),
              vRect(lid, 'Cover Bottom Bar', ox + 78, oy + h - 156, w - 156, 92, '#FFFFFF', { opacity: 0.08, rx: 14, ry: 14 }),
              vText(lid, 'Edit Publisher Name', ox + 102, oy + h - 134, 420, 30, t.publisher, '#FFFFFF', {
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: 2,
              }),
              vText(lid, 'Edit Edition Info', ox + 102, oy + h - 98, 420, 24, t.edition, t.accent, {
                fontSize: 14,
                fontFamily: 'JetBrains Mono',
              }),
            ],
          },
          {
            artboardName: 'Page 2 — Contents & Overview',
            background: t.spreadBg,
            buildObjects: (lid, ox, oy) => {
              const objs: VectorObject[] = [
                vRect(lid, 'Page Top Hairline', ox, oy, w, 14, t.coverBg),
                vText(lid, 'Edit Page Section Label', ox + 64, oy + 62, 420, 28, 'TABLE OF CONTENTS & OVERVIEW', t.accent2, {
                  fontSize: 14,
                  fontFamily: 'JetBrains Mono',
                  letterSpacing: 2.5,
                }),
                vText(lid, 'Edit Contents Heading', ox + 64, oy + 96, w - 128, 58, t.title.replace(/\n/g, ' '), t.ink, {
                  fontSize: 34,
                  fontWeight: 700,
                  fontFamily: disp,
                }),
                vRule(lid, 'Header Rule', ox + 64, oy + 168, w - 128, 2, t.ink, 0.14),
              ];

              t.chapters.forEach((ch, idx) => {
                const cy = oy + 206 + idx * 176;
                objs.push(
                  vRect(lid, `Chapter Card ${idx + 1}`, ox + 64, cy, w - 128, 152, '#FFFFFF', {
                    rx: 14,
                    ry: 14,
                    stroke: createDefaultStroke({ color: '#CBD5E1', width: 1.5 }),
                  }),
                  vRect(lid, `Chapter Number Box ${idx + 1}`, ox + 84, cy + 28, 78, 96, t.coverBg, { rx: 10, ry: 10 }),
                  vText(lid, `Edit Chapter Num ${idx + 1}`, ox + 84, cy + 54, 78, 42, ch.num, t.accent, {
                    fontSize: 28,
                    fontWeight: 700,
                    fontFamily: 'JetBrains Mono',
                    textAlign: 'center',
                  }),
                  vText(lid, `Edit Chapter Title ${idx + 1}`, ox + 186, cy + 28, 410, 36, ch.title, t.ink, {
                    fontSize: 22,
                    fontWeight: 700,
                    fontFamily: disp,
                  }),
                  vText(lid, `Edit Chapter Summary ${idx + 1}`, ox + 186, cy + 70, 410, 64, ch.summary, t.muted, {
                    fontSize: 16,
                    fontFamily: 'DM Sans',
                    lineHeight: 1.45,
                  }),
                  vText(lid, `Edit Page Num ${idx + 1}`, ox + w - 156, cy + 56, 70, 32, ch.page, t.accent2, {
                    fontSize: 18,
                    fontWeight: 700,
                    fontFamily: 'JetBrains Mono',
                    textAlign: 'right',
                  })
                );
              });

              objs.push(
                vRule(lid, 'Footer Rule', ox + 64, oy + h - 134, w - 128, 2, t.ink, 0.12),
                vText(lid, 'Edit Footer Info', ox + 64, oy + h - 104, 480, 44, `${t.publisher} · ${t.edition}\nFully editable multi-page vector booklet template`, t.muted, {
                  fontSize: 14,
                  fontFamily: 'DM Sans',
                  lineHeight: 1.5,
                }),
                ...vQrMotif(lid, 'Booklet QR', ox + w - 152, oy + h - 118, 88, t.ink, '#FFFFFF')
              );
              return objs;
            },
          },
        ],
        'CMYK'
      ),
  };
}

export const BOOKLETS_PACK: DesignTemplate[] = [
  buildThemedBooklet({
    id: 'tpl_book_annual_report',
    name: 'Annual Corporate Report Booklet',
    description: '2-artboard A4 annual report cover & financial contents booklet.',
    coverBg: '#0F172A',
    spreadBg: '#F8FAFC',
    accent: '#38BDF8',
    accent2: '#0284C7',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'FISCAL YEAR 2026',
    title: 'ANNUAL\nIMPACT &\nGROWTH REPORT',
    subtitle: 'Financial highlights, regional expansion, and ESG sustainability benchmarks.',
    edition: 'VOLUME 08 · PRINT & DIGITAL',
    publisher: 'ORBITAL HOLDINGS LTD.',
    chapters: [
      { num: '01', title: 'Executive Chairman Letter', summary: 'Key milestones across 14 markets and FY26 capital allocation.', page: 'P. 04' },
      { num: '02', title: 'Revenue & Margin Breakdown', summary: 'Audited ARR growth (+42% YoY) and regional profit centers.', page: 'P. 12' },
      { num: '03', title: 'Product R&D Pipeline', summary: 'AI infrastructure investments and next-gen enterprise releases.', page: 'P. 24' },
      { num: '04', title: 'ESG & Net-Zero Commitments', summary: 'Renewable transition milestones and governance disclosures.', page: 'P. 36' },
    ],
  }),
  buildThemedBooklet({
    id: 'tpl_book_product_catalog',
    name: 'Modern Hardware & Tech Catalog',
    description: 'Product showcase catalog with cover and structured SKU directory spread.',
    coverBg: '#18181B',
    spreadBg: '#FAFAFA',
    accent: '#F59E0B',
    accent2: '#D97706',
    ink: '#09090B',
    muted: '#52525B',
    kicker: '2026 HARDWARE LINEUP',
    title: 'STUDIO\nPRECISION\nCATALOG',
    subtitle: 'Modular audio consoles, anodized stands, and calibration accessories.',
    edition: 'SKU DIRECTORY · AUTUMN 2026',
    publisher: 'KINETIC HARDWARE',
    chapters: [
      { num: '01', title: 'Series A — Studio Monitors', summary: 'Near-field reference transducers with DSP room correction.', page: 'P. 06' },
      { num: '02', title: 'Series M — Modular Interfaces', summary: 'Thunderbolt 5 preamps and ultra-low latency converters.', page: 'P. 16' },
      { num: '03', title: 'Cables & Acoustic Rigs', summary: 'Braided copper interconnects and isolation desktop mounts.', page: 'P. 28' },
      { num: '04', title: 'Authorized Dealers & Warranty', summary: 'Global distributor pricing tiers and 5-year protection plan.', page: 'P. 40' },
    ],
  }),
  buildThemedBooklet({
    id: 'tpl_book_brand_guidelines',
    name: 'Brand Identity Guidelines Booklet',
    description: 'Complete identity manual cover + chapters for logos, typography & color tokens.',
    coverBg: '#1E1B4B',
    spreadBg: '#F8FAFC',
    accent: '#EC4899',
    accent2: '#6366F1',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'DESIGN SYSTEM v2.0',
    title: 'BRAND\nIDENTITY\nHANDBOOK',
    subtitle: 'Logo clearspace rules, Pantone & CMYK inks, typographic scale, and motion.',
    edition: 'INTERNAL & PARTNER KIT',
    publisher: 'PRISM DESIGN LABS',
    chapters: [
      { num: '01', title: 'Logo Mark & Clearspace', summary: 'Minimum print sizes, monochrome lockups, and misuse rules.', page: 'P. 03' },
      { num: '02', title: 'Color Architecture', summary: 'Primary sRGB hex codes paired with SWOP CMYK print formulas.', page: 'P. 09' },
      { num: '03', title: 'Typography & Grid Scale', summary: 'Display, UI, and monospace font pairings across breakpoints.', page: 'P. 15' },
      { num: '04', title: 'Packaging & Digital Templates', summary: 'Stationery layouts, booth banners, and social post kits.', page: 'P. 22' },
    ],
    fontDisplay: 'Outfit',
  }),
  buildThemedBooklet({
    id: 'tpl_book_fashion_lookbook',
    name: 'Fashion Editorial Lookbook Booklet',
    description: 'High-fashion editorial A4 lookbook with serif display typography.',
    coverBg: '#27131D',
    spreadBg: '#FFFDFB',
    accent: '#FB7185',
    accent2: '#BE123C',
    ink: '#1C1917',
    muted: '#57534E',
    kicker: 'SEASONAL COLLECTION',
    title: 'AUTUMN\nATELIER\nLOOKBOOK',
    subtitle: 'Structured wool coats, raw silk drapery, and tailored minimalism.',
    edition: 'COLLECTION NO. 14 · 2026',
    publisher: 'MAISON NOOR',
    chapters: [
      { num: '01', title: 'Look 01–06 · Tailored Wool', summary: 'Architectural coats in espresso, slate, and warm bone.', page: 'P. 04' },
      { num: '02', title: 'Look 07–12 · Handloom Silk', summary: 'Fluid evening silhouettes crafted by master weavers.', page: 'P. 14' },
      { num: '03', title: 'Leather & Brass Accessories', summary: 'Minimalist totes, belts, and sculptural hardware.', page: 'P. 24' },
      { num: '04', title: 'Size Matrix & Wholesale Orders', summary: 'International measurement guide and boutique stockists.', page: 'P. 32' },
    ],
    fontDisplay: 'Playfair Display',
  }),
  buildThemedBooklet({
    id: 'tpl_book_university_prospectus',
    name: 'University Academic Prospectus Booklet',
    description: 'Multi-page academic degree guide cover & faculty directory spread.',
    coverBg: '#1E3A8A',
    spreadBg: '#F8FAFC',
    accent: '#FACC15',
    accent2: '#1D4ED8',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'ADMISSIONS 2026–2027',
    title: 'ACADEMIC\nDEGREE\nPROSPECTUS',
    subtitle: 'Undergraduate majors, research fellowships, tuition waivers & campus life.',
    edition: 'OFFICE OF ADMISSIONS',
    publisher: 'METROPOLITAN UNIVERSITY',
    chapters: [
      { num: '01', title: 'School of Engineering & AI', summary: 'CSE, EEE, Mechatronics, and accredited research centers.', page: 'P. 05' },
      { num: '02', title: 'School of Business & FinTech', summary: 'BBA, MBA, and quantitative finance tracks.', page: 'P. 14' },
      { num: '03', title: 'Architecture & Visual Arts', summary: 'Studio-based B.Arch and Communication Design.', page: 'P. 22' },
      { num: '04', title: 'Scholarships & Campus Life', summary: 'Merit waiver tiers, residential halls & student clubs.', page: 'P. 30' },
    ],
  }),
  buildThemedBooklet({
    id: 'tpl_book_restaurant_menu',
    name: 'Dine-In Restaurant Menu Booklet',
    description: 'Multi-page culinary menu booklet with cover & structured course listing.',
    coverBg: '#451A03',
    spreadBg: '#FFFBEB',
    accent: '#F59E0B',
    accent2: '#B45309',
    ink: '#1C1917',
    muted: '#57534E',
    kicker: 'FINE DINING EDITION',
    title: 'THE GRAND\nTABLE\nMENU',
    subtitle: 'Seasonal wood-fired dishes, small plates, artisan coffee & tasting pairings.',
    edition: 'WINTER / SPRING MENU',
    publisher: 'SAFFRON & OAK KITCHEN',
    chapters: [
      { num: '01', title: 'Small Plates & Appetizers', summary: 'Burrata bruschetta, truffle soup & crispy calamari.', page: 'P. 02' },
      { num: '02', title: 'Wood-Fired Mains & Grill', summary: 'Slow-braised lamb shank, glazed salmon & ribeye.', page: 'P. 04' },
      { num: '03', title: 'Vegetarian & Grain Bowls', summary: 'Roasted harvest squash, wild mushroom risotto.', page: 'P. 07' },
      { num: '04', title: 'Patisserie & Roastery Drinks', summary: 'Signature desserts, mocktails & pour-over coffee.', page: 'P. 09' },
    ],
    fontDisplay: 'Playfair Display',
  }),
  buildThemedBooklet({
    id: 'tpl_book_real_estate_portfolio',
    name: 'Real Estate Property Portfolio Booklet',
    description: 'Architectural luxury residential portfolio cover & floorplan index.',
    coverBg: '#064E3B',
    spreadBg: '#F8FAFC',
    accent: '#34D399',
    accent2: '#059669',
    ink: '#064E3B',
    muted: '#475569',
    kicker: 'PRIVATE DEVELOPMENTS',
    title: 'VERDANT\nTOWERS\nPORTFOLIO',
    subtitle: 'Biophilic urban residences with sky gardens, solar facades & marina views.',
    edition: 'INVESTOR BOOKLET 2026',
    publisher: 'VERDANT DEVELOPMENTS',
    chapters: [
      { num: '01', title: 'Architectural Masterplan', summary: 'Site orientation, lakeside promenade & green terraces.', page: 'P. 04' },
      { num: '02', title: 'Floorplans (2–4 Bedroom)', summary: 'Detailed CAD room dimensions & balcony ratios.', page: 'P. 10' },
      { num: '03', title: 'Interior Material Finishes', summary: 'Stone countertops, engineered oak & smart HVAC.', page: 'P. 18' },
      { num: '04', title: 'Payment Milestones & Handover', summary: 'Booking deposit schedule & bank financing partners.', page: 'P. 26' },
    ],
  }),
  buildThemedBooklet({
    id: 'tpl_book_employee_handbook',
    name: 'Company Onboarding Handbook Booklet',
    description: 'Modern HR onboarding guide for remote/hybrid engineering & product teams.',
    coverBg: '#020617',
    spreadBg: '#FFFFFF',
    accent: '#38BDF8',
    accent2: '#4F46E5',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'WELCOME ABOARD',
    title: 'TEAM\nPLAYBOOK &\nHANDBOOK',
    subtitle: 'Culture principles, async workflows, benefits, and your first 90 days.',
    edition: 'PEOPLE OPS · v4.2',
    publisher: 'VECTORFLOW SYSTEMS',
    chapters: [
      { num: '01', title: 'Mission & Operating Values', summary: 'How we ship high-craft software with autonomy.', page: 'P. 03' },
      { num: '02', title: 'First 30 / 60 / 90 Days', summary: 'Hardware setup, buddy pairing & onboarding sprints.', page: 'P. 08' },
      { num: '03', title: 'Benefits, Leave & Stipends', summary: 'Health coverage, home-office budget & learning credits.', page: 'P. 15' },
      { num: '04', title: 'Tools & Security Practices', summary: 'Password hygiene, Git workflow & incident channels.', page: 'P. 21' },
    ],
  }),
  buildThemedBooklet({
    id: 'tpl_book_medical_wellness',
    name: 'Patient Wellness & Diagnostics Guide',
    description: 'Clean clinical booklet outlining annual checkup packages and preparation.',
    coverBg: '#0F766E',
    spreadBg: '#F0FDFA',
    accent: '#5EEAD4',
    accent2: '#0284C7',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'PREVENTIVE HEALTH',
    title: 'EXECUTIVE\nWELLNESS\nBOOKLET',
    subtitle: 'Comprehensive cardiac, metabolic, and preventive screening schedules.',
    edition: 'CLINICAL GUIDE 2026',
    publisher: 'APEX HEART & DIAGNOSTICS',
    chapters: [
      { num: '01', title: 'Essential Screening Panel', summary: 'Lipid profile, HbA1c, thyroid & kidney baseline tests.', page: 'P. 03' },
      { num: '02', title: 'Cardiac & Vascular Check', summary: 'ECG, Echocardiogram, and stress test protocols.', page: 'P. 08' },
      { num: '03', title: 'Nutrition & Sleep Coaching', summary: 'Personalized meal plans and circadian health guidance.', page: 'P. 14' },
      { num: '04', title: 'Preparation & Booking Desk', summary: 'Fasting guidelines and priority clinic phone lines.', page: 'P. 19' },
    ],
  }),
  buildThemedBooklet({
    id: 'tpl_book_event_program',
    name: 'Conference & Event Souvenir Program',
    description: 'Keynote schedule, speaker directory & venue map program booklet.',
    coverBg: '#3B0764',
    spreadBg: '#FAF5FF',
    accent: '#FACC15',
    accent2: '#A855F7',
    ink: '#1E1B4B',
    muted: '#581C87',
    kicker: 'NOV 18–20 · DHAKA',
    title: 'CREATIVE\nSUMMIT\nPROGRAM',
    subtitle: 'Main-stage talks, hands-on vector workshops, and evening networking mixer.',
    edition: 'OFFICIAL ATTENDEE GUIDE',
    publisher: 'DESIGN FORUM ASIA',
    chapters: [
      { num: '01', title: 'Day 1 — Typography & Craft', summary: 'Keynotes on multilingual glyph engineering & print.', page: 'P. 04' },
      { num: '02', title: 'Day 2 — Interactive Systems', summary: 'Design tokens, SVG engines & cross-platform apps.', page: 'P. 10' },
      { num: '03', title: 'Workshop Room Directory', summary: 'Hands-on labs in Hall B, C, and Studio Annex.', page: 'P. 18' },
      { num: '04', title: 'Sponsors & Venue Floorplan', summary: 'Exhibition booths, Wi-Fi codes & coffee lounges.', page: 'P. 24' },
    ],
    fontDisplay: 'Outfit',
  }),
];
