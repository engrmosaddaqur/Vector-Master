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

interface LeafletTheme {
  id: string;
  name: string;
  description: string;
  size: 'A5' | 'A4' | 'DL';
  layout: 'split-hero' | 'editorial-grid' | 'diagonal-promo' | 'dark-launch' | 'menu-columns' | 'pill-cards';
  bg: string;
  headerBg: string;
  accent: string;
  accent2: string;
  ink: string;
  muted: string;
  kicker: string;
  headline: string;
  subline: string;
  cards: [string, string, string];
  offerTitle: string;
  offerValue: string;
  contact: string;
  ctaLabel: string;
  fontDisplay?: string;
}

function buildThemedLeaflet(t: LeafletTheme): DesignTemplate {
  const dims = t.size === 'DL' ? { w: 374, h: 794 } : t.size === 'A5' ? { w: 559, h: 794 } : { w: 794, h: 1123 };
  const w = dims.w;
  const h = dims.h;
  const s = w / 794; // proportional scale
  const px = (n: number) => Math.round(n * s);
  const py = (n: number) => Math.round(n * (h / 1123));
  const disp = t.fontDisplay ?? 'Plus Jakarta Sans';

  return {
    id: t.id,
    name: t.name,
    category: 'Leaflet & Flyer',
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
          const objs: VectorObject[] = [];

          if (t.layout === 'diagonal-promo') {
            objs.push(
              createPathObjFromD(lid, 'Diagonal Hero Shape', `M 0 0 L ${w} 0 L ${w} ${py(390)} L 0 ${py(490)} Z`, {
                fill: createDefaultFill({ color: t.headerBg }),
                stroke: NO_STROKE,
              }),
              createPathObjFromD(lid, 'Accent Slash', `M 0 ${py(490)} L ${w} ${py(390)} L ${w} ${py(418)} L 0 ${py(518)} Z`, {
                fill: createDefaultFill({ color: t.accent }),
                stroke: NO_STROKE,
              })
            );
          } else if (t.layout === 'dark-launch' || t.layout === 'split-hero') {
            objs.push(
              vRect(lid, 'Top Hero Block', 0, 0, w, py(430), t.headerBg),
              vCircle(lid, 'Hero Decorative Circle', w - px(250), -py(70), px(340), t.accent, { opacity: 0.22 }),
              vCircle(lid, 'Hero Inner Accent', w - px(190), py(70), px(180), t.accent2, { opacity: 0.3 })
            );
          } else {
            objs.push(
              vRect(lid, 'Header Band', 0, 0, w, py(265), t.headerBg),
              vRect(lid, 'Accent Ribbon', 0, py(265), w, py(12), t.accent)
            );
          }

          objs.push(
            ...vBadge(lid, 'Kicker Badge', px(54), py(52), px(280), py(38), t.kicker, t.accent, '#0F172A', {
              fontSize: Math.max(10, px(13)),
            }),
            vText(lid, 'Edit Main Headline', px(54), py(112), w - px(108), py(140), t.headline, '#FFFFFF', {
              fontSize: Math.max(24, px(52)),
              fontWeight: 700,
              fontFamily: disp,
              lineHeight: 1.08,
            }),
            vText(
              lid,
              'Edit Subheadline',
              px(54),
              py(t.layout === 'editorial-grid' || t.layout === 'menu-columns' ? 310 : 280),
              w - px(108),
              py(80),
              t.subline,
              t.layout === 'editorial-grid' || t.layout === 'menu-columns' ? t.ink : '#E2E8F0',
              {
                fontSize: Math.max(13, px(21)),
                fontWeight: 500,
                fontFamily: 'DM Sans',
                lineHeight: 1.45,
              }
            )
          );

          // 3 Editable Feature / Service Cards
          const cardStartY = t.layout === 'dark-launch' || t.layout === 'split-hero' || t.layout === 'diagonal-promo' ? py(485) : py(410);
          const cardH = py(108);
          t.cards.forEach((cardTxt, idx) => {
            const cy = cardStartY + idx * (cardH + py(18));
            objs.push(
              vRect(lid, `Feature Card ${idx + 1}`, px(54), cy, w - px(108), cardH, t.layout === 'dark-launch' ? '#1E293B' : '#FFFFFF', {
                rx: 14,
                ry: 14,
                stroke: createDefaultStroke({ color: t.accent, width: 1.5 }),
              }),
              vRect(lid, `Card Index ${idx + 1}`, px(74), cy + py(28), px(48), py(48), t.accent, { rx: 10, ry: 10 }),
              vText(lid, `Card Num ${idx + 1}`, px(74), cy + py(38), px(48), py(30), `0${idx + 1}`, '#FFFFFF', {
                fontSize: Math.max(13, px(20)),
                fontFamily: 'JetBrains Mono',
                textAlign: 'center',
              }),
              vText(lid, `Edit Feature ${idx + 1}`, px(142), cy + py(22), w - px(220), py(66), cardTxt, t.layout === 'dark-launch' ? '#F8FAFC' : t.ink, {
                fontSize: Math.max(12, px(19)),
                fontWeight: 600,
                fontFamily: 'DM Sans',
                lineHeight: 1.4,
              })
            );
          });

          // Highlight Offer / Pricing Strip
          const offerY = cardStartY + 3 * (cardH + py(18)) + py(14);
          objs.push(
            vRect(lid, 'Offer Callout Box', px(54), offerY, w - px(108), py(110), t.headerBg, { rx: 16, ry: 16 }),
            vText(lid, 'Edit Offer Title', px(80), offerY + py(20), px(390), py(28), t.offerTitle, t.accent, {
              fontSize: Math.max(11, px(15)),
              fontFamily: 'JetBrains Mono',
              letterSpacing: 1.5,
            }),
            vText(lid, 'Edit Offer Value', px(80), offerY + py(50), px(400), py(42), t.offerValue, '#FFFFFF', {
              fontSize: Math.max(16, px(28)),
              fontWeight: 700,
              fontFamily: disp,
            }),
            ...vBadge(lid, 'Action CTA', w - px(246), offerY + py(32), px(166), py(46), t.ctaLabel, t.accent, '#0F172A', {
              fontSize: Math.max(11, px(14)),
            })
          );

          // Footer Contact + QR
          const footY = h - py(132);
          objs.push(
            vRule(lid, 'Footer Divider', px(54), footY - py(14), w - px(108), 2, t.ink, 0.12),
            vText(lid, 'Edit Contact & Venue', px(54), footY, w - px(230), py(104), t.contact, t.muted, {
              fontSize: Math.max(11, px(17)),
              fontFamily: 'DM Sans',
              lineHeight: 1.55,
            }),
            ...vQrMotif(lid, 'Leaflet QR', w - px(158), footY - py(4), px(104), t.ink, '#FFFFFF')
          );

          return objs;
        },
        'CMYK'
      ),
  };
}

export const LEAFLETS_PACK: DesignTemplate[] = [
  buildThemedLeaflet({
    id: 'tpl_leaf_corporate_a5',
    name: 'Corporate Advisory A5 Leaflet',
    description: 'Crisp A5 modern business leaflet with three service pillars and QR CTA.',
    size: 'A5',
    layout: 'split-hero',
    bg: '#F8FAFC',
    headerBg: '#0F172A',
    accent: '#38BDF8',
    accent2: '#4F46E5',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'STRATEGIC CONSULTING · 2026',
    headline: 'GROW SMARTER\nSCALE FASTER',
    subline: 'Tailored financial clarity, cloud modernization, and operational automation for growing teams.',
    cards: [
      'Financial Modeling & Audit Readiness\nQuarterly forecasting and board reporting decks.',
      'Cloud Infrastructure Migration\nZero-downtime deployment across global regions.',
      'Dedicated Growth Engineering\nWeekly sprint velocity and KPI telemetry.',
    ],
    offerTitle: 'LIMITED CONSULTATION OFFER',
    offerValue: 'FREE 60-MIN AUDIT',
    contact: 'Apex Advisory Group · Level 9, Gulshan 1\n+880 1700-112233 · hello@apexadvisory.co',
    ctaLabel: 'BOOK AUDIT',
  }),
  buildThemedLeaflet({
    id: 'tpl_leaf_restaurant_menu',
    name: 'Bistro & Cafe Specials Leaflet',
    description: 'Warm culinary promotional A5 flyer with featured combo dishes and table QR.',
    size: 'A5',
    layout: 'diagonal-promo',
    bg: '#FFFBEB',
    headerBg: '#7C2D12',
    accent: '#F59E0B',
    accent2: '#DC2626',
    ink: '#1C1917',
    muted: '#57534E',
    kicker: 'CHEF SEASONAL MENU',
    headline: 'ARTISAN ROAST\n& WOODFIRED GRILL',
    subline: 'Hand-crafted sourdough, slow-roasted espresso, and weekend chef platters.',
    cards: [
      'Signature Truffle Flatbread — $14.50\nStone-baked crust, aged parmesan, wild herbs.',
      'Smoked Brisket Platter — $22.00\n12-hour oak smoked cuts with charred corn.',
      'Single-Origin Cold Brew — $5.50\n24-hour steeped Ethiopian roast over ice.',
    ],
    offerTitle: 'WEEKEND DINING SPECIAL',
    offerValue: '20% OFF FOR 2+ GUESTS',
    contact: 'Ember Kitchen · 44 Lake Road, Banani\nOpen Daily 8 AM – 11 PM · @emberkitchen',
    ctaLabel: 'RESERVE NOW',
    fontDisplay: 'Playfair Display',
  }),
  buildThemedLeaflet({
    id: 'tpl_leaf_fitness_gym',
    name: 'Fitness Studio Promo Flyer',
    description: 'High-energy dark slate & neon emerald gym membership leaflet.',
    size: 'A4',
    layout: 'dark-launch',
    bg: '#090D16',
    headerBg: '#064E3B',
    accent: '#10B981',
    accent2: '#34D399',
    ink: '#F8FAFC',
    muted: '#94A3B8',
    kicker: '2026 TRANSFORMATION PASS',
    headline: 'TRAIN HARDER\nFEEL UNSTOPPABLE',
    subline: 'Olympic lifting bays, metabolic HIIT coaching, and recovery sauna under one roof.',
    cards: [
      'Unlimited HIIT & Strength Classes\n35+ weekly coach-led morning & evening sessions.',
      'Personal Body Composition Scans\nMonthly biometric tracking with certified trainers.',
      '24/7 Keyless Smart Gym Access\nTrain early morning or late night on your schedule.',
    ],
    offerTitle: 'FOUNDING MEMBER RATE',
    offerValue: 'SAVE 40% FIRST 3 MONTHS',
    contact: 'IronPulse Athletics · Plot 12, Dhanmondi 27\n+880 1899-445566 · pulseathletics.fit',
    ctaLabel: 'CLAIM PASS',
    fontDisplay: 'Oswald',
  }),
  buildThemedLeaflet({
    id: 'tpl_leaf_medical_dental',
    name: 'Dental & Medical Clinic DL Leaflet',
    description: 'Tall rack-card DL leaflet built for clinic receptions and pharmacy counters.',
    size: 'DL',
    layout: 'editorial-grid',
    bg: '#FFFFFF',
    headerBg: '#0F766E',
    accent: '#14B8A6',
    accent2: '#0EA5E9',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'FAMILY DENTAL CARE',
    headline: 'SMILE WITH\nCONFIDENCE',
    subline: 'Gentle digital dentistry, painless aligners, and same-day emergency care.',
    cards: [
      '3D Digital Smile Screening\nRadiation-low CBCT imaging in 15 mins.',
      'Invisible Clear Aligners\nCustom orthodontic trays with monthly checkups.',
      'Pediatric Gentle Care\nAnxiety-free checkups for kids & teens.',
    ],
    offerTitle: 'NEW PATIENT WELCOME',
    offerValue: 'FREE SCALING + EXAM',
    contact: 'CareDent Studio · Satmasjid Rd\nHotline: +880 1755-221100',
    ctaLabel: 'BOOK VISIT',
  }),
  buildThemedLeaflet({
    id: 'tpl_leaf_real_estate',
    name: 'Real Estate Open House Flyer',
    description: 'A4 architectural property showcase flyer with specs, price, and tour QR.',
    size: 'A4',
    layout: 'editorial-grid',
    bg: '#F8FAFC',
    headerBg: '#1E293B',
    accent: '#D97706',
    accent2: '#0F172A',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'EXCLUSIVE OPEN HOUSE · SUNDAY',
    headline: 'THE SKYLINE\nGARDEN RESIDENCES',
    subline: 'Sunlit 3 & 4-bedroom panoramic duplexes overlooking Lakeside Park.',
    cards: [
      '2,650 – 3,400 Sq.Ft Floorplans\nPrivate sky terraces, Italian marble, smart locks.',
      'Rooftop Infinity Pool & Lounge\nEV charging bays, 24/7 concierge, fitness deck.',
      'Flexible 36-Month Payment Plan\nZero hidden handover fees · Ready to move Q4.',
    ],
    offerTitle: 'STARTING INVESTMENT PRICE',
    offerValue: '$285,000 · BOOKING OPEN',
    contact: 'Haven Estates · Plot 88, Baridhara Diplomatic Zone\nPrivate Tours: +880 1711-909090 · havenestates.com',
    ctaLabel: 'TOUR NOW',
    fontDisplay: 'Playfair Display',
  }),
  buildThemedLeaflet({
    id: 'tpl_leaf_tech_launch',
    name: 'SaaS Product Launch Flyer',
    description: 'Vibrant indigo & cyan digital event/product announcement leaflet.',
    size: 'A4',
    layout: 'dark-launch',
    bg: '#020617',
    headerBg: '#1E1B4B',
    accent: '#38BDF8',
    accent2: '#A855F7',
    ink: '#F8FAFC',
    muted: '#94A3B8',
    kicker: 'RELEASE v2.5 KEYNOTE',
    headline: 'AUTOMATE WORKFLOWS\nIN MINUTES',
    subline: 'Meet VectorFlow AI: real-time vector pipelines, cloud sync, and instant PDF delivery.',
    cards: [
      '10x Faster Batch Processing\nExport 500+ localized assets in a single click.',
      'Zero-Code API Connectors\nSync directly with Slack, Drive, and Figma.',
      'SOC2 & Offline Vault Mode\nEnterprise security even without internet.',
    ],
    offerTitle: 'EARLY ADOPTER LICENSE',
    offerValue: '3 MONTHS PRO FREE',
    contact: 'VectorFlow Systems · team@vectorflow.io\nLive Demo Daily · vectorflow.io/launch',
    ctaLabel: 'TRY FREE',
  }),
  buildThemedLeaflet({
    id: 'tpl_leaf_education_admission',
    name: 'University & Academy Admission Leaflet',
    description: 'Academic A4 enrollment flyer for universities, bootcamps, and coaching centers.',
    size: 'A4',
    layout: 'split-hero',
    bg: '#FFFFFF',
    headerBg: '#1E3A8A',
    accent: '#F59E0B',
    accent2: '#2563EB',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'FALL 2026 ADMISSIONS OPEN',
    headline: 'SHAPE YOUR\nFUTURE CAREER',
    subline: 'Merit scholarships up to 75%, industry labs, and 100% career placement guidance.',
    cards: [
      'B.Sc. in Computer Science & AI\nHands-on robotics, LLM engineering & cloud labs.',
      'B.Des. in Digital Product & Graphics\nModern studio workstations & portfolio mentorship.',
      'BBA in Global FinTech & Analytics\nReal-time trading simulation & internships.',
    ],
    offerTitle: 'EARLY APPLICATION DEADLINE',
    offerValue: 'UP TO 75% SCHOLARSHIP',
    contact: 'Metropolitan Institute · Campus Gate 2, Uttara\nAdmissions: +880 9611-778899 · metrouni.edu',
    ctaLabel: 'APPLY NOW',
  }),
  buildThemedLeaflet({
    id: 'tpl_leaf_fashion_sale',
    name: 'Fashion Boutique Seasonal Sale Leaflet',
    description: 'Chic minimalist retail A5 sale leaflet with bold discount typography.',
    size: 'A5',
    layout: 'diagonal-promo',
    bg: '#FFF1F2',
    headerBg: '#881337',
    accent: '#FB7185',
    accent2: '#E11D48',
    ink: '#18181B',
    muted: '#52525B',
    kicker: 'AUTUMN COLLECTION DROP',
    headline: 'MID-SEASON\nATELIER SALE',
    subline: 'Linen tailoring, handwoven silk scarves, and limited capsule essentials.',
    cards: [
      'Handloom Silk & Linen Edit\nBreathable silhouettes in 12 botanical dyes.',
      'Custom Tailoring Included\nComplimentary alterations within 48 hours.',
      'VIP Member Early Access\nExtra 10% loyalty credit on in-store pickups.',
    ],
    offerTitle: 'STOREWIDE & ONLINE CODE: ATELIER50',
    offerValue: 'UP TO 50% OFF',
    contact: 'Maison Noor · Road 27, Dhanmondi\n@maisonnoor.bd · maisonnoor.shop',
    ctaLabel: 'SHOP SALE',
    fontDisplay: 'Playfair Display',
  }),
  buildThemedLeaflet({
    id: 'tpl_leaf_travel_tour',
    name: 'Travel Agency Holiday Package Leaflet',
    description: 'Rack-size DL travel itinerary flyer highlighting flight, hotel, and pricing.',
    size: 'DL',
    layout: 'split-hero',
    bg: '#F0F9FF',
    headerBg: '#0369A1',
    accent: '#FACC15',
    accent2: '#0EA5E9',
    ink: '#0F172A',
    muted: '#475569',
    kicker: '4 DAYS · 3 NIGHTS ESCAPE',
    headline: 'EXPLORE SUNLIT\nISLAND RETREATS',
    subline: 'Return flights, beachfront villa, island boat tour, and daily breakfast included.',
    cards: [
      'Day 1–2: Coastal Cliff Resort\nSunset catamaran cruise & reef snorkeling.',
      'Day 3: Rainforest & Waterfall\nGuided eco-trail & local spice village lunch.',
      'All Transfers & Visa Support\nZero hidden taxes · Group & family discounts.',
    ],
    offerTitle: 'ALL-INCLUSIVE PACKAGE',
    offerValue: '$499 PER PERSON',
    contact: 'Horizon Voyages · Dhaka & Dubai\nWhatsApp: +880 1799-001122',
    ctaLabel: 'BOOK TRIP',
  }),
  buildThemedLeaflet({
    id: 'tpl_leaf_solar_green',
    name: 'Clean Energy & Solar Solutions Flyer',
    description: 'Eco-forward A4 technical promotional leaflet with ROI highlights.',
    size: 'A4',
    layout: 'editorial-grid',
    bg: '#ECFDF5',
    headerBg: '#064E3B',
    accent: '#10B981',
    accent2: '#059669',
    ink: '#064E3B',
    muted: '#334155',
    kicker: 'COMMERCIAL & HOME SOLAR',
    headline: 'CUT ENERGY BILLS\nBY 70% FOREVER',
    subline: 'Tier-1 monocrystalline rooftop arrays with 25-year performance warranty.',
    cards: [
      '3kW – 50kW Hybrid Systems\nSeamless grid + lithium battery backup switchover.',
      '3.5-Year Average Payback\nNet-metering ready with smart mobile telemetry.',
      'Certified 48-Hour Installation\nTurnkey structural mount, inverter & safety audit.',
    ],
    offerTitle: 'GOVERNMENT & GREEN SUBSIDY',
    offerValue: '0% EMI FOR 18 MONTHS',
    contact: 'SunGrid Renewables · Industrial Zone B, Gazipur\nHotline: +880 1800-334455 · sungrid.energy',
    ctaLabel: 'GET QUOTE',
  }),
  buildThemedLeaflet({
    id: 'tpl_leaf_agency_services',
    name: 'Digital Marketing Agency Flyer',
    description: 'Sharp violet & slate creative agency capabilities leaflet.',
    size: 'A5',
    layout: 'menu-columns',
    bg: '#FFFFFF',
    headerBg: '#3B0764',
    accent: '#C084FC',
    accent2: '#7C3AED',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'FULL-FUNNEL STUDIO',
    headline: 'BRANDS THAT\nCOMMAND ATTENTION',
    subline: 'Performance ads, conversion landing pages, and brand identity systems.',
    cards: [
      'Brand Identity & Packaging\nLogo systems, vector guidelines, print-ready kits.',
      'Performance Paid Social\nROAS-driven Meta, Google & YouTube funnels.',
      'Motion Reels & 3D Product Ads\nHigh-retention short-form creative packs.',
    ],
    offerTitle: 'MONTHLY RETAINER STARTER',
    offerValue: '$1,250 / MONTH',
    contact: 'Prism Growth Labs · hello@prismgrowth.co\nBanani Commercial Area · +880 1600-887766',
    ctaLabel: 'START PROJECT',
    fontDisplay: 'Outfit',
  }),
  buildThemedLeaflet({
    id: 'tpl_leaf_bangla_coaching',
    name: 'Bangla Promotional Leaflet (লিফলেট)',
    description: 'Bilingual Bangla A5 training & business promotion leaflet ready to edit.',
    size: 'A5',
    layout: 'split-hero',
    bg: '#FFFDF8',
    headerBg: '#006A4E',
    accent: '#F59E0B',
    accent2: '#F42A41',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'নতুন ব্যাচে ভর্তি চলছে · ২০২৬',
    headline: 'গ্রাফিক ডিজাইন ও\nভেক্টর মাস্টারি কোর্স',
    subline: 'হাতে-কলমে প্রজেক্ট, প্রিন্ট মিডিয়া এবং ফ্রিল্যান্সিং গাইডলাইনসহ সম্পূর্ণ প্রশিক্ষণ।',
    cards: [
      'ভিজিটিং কার্ড, ব্রোশিউর ও লোগো ডিজাইন\nআধুনিক প্রিন্ট ও ডিজিটাল লেআউট কৌশল।',
      'আসল ক্লায়েন্ট প্রজেক্ট ও পোর্টফোলিও\nপ্রতি সপ্তাহে লাইভ রিভিউ এবং প্র্যাকটিস সেশন।',
      'কোর্স শেষে সার্টিফিকেট ও ক্যারিয়ার সাপোর্ট\nঅনলাইন ও অফলাইন — উভয় মাধ্যমেই ক্লাসের সুবিধা।',
    ],
    offerTitle: 'প্রথম ৩০ জন শিক্ষার্থীর জন্য ছাড়',
    offerValue: '৫০% বিশেষ স্কলারশিপ',
    contact: 'দক্ষতা আইটি ইনস্টিটিউট · ফার্মগেট, ঢাকা\nযোগাযোগ: +৮৮০ ১৭০০-৫৫৪৪৩৩ · dokkhota.bd',
    ctaLabel: 'ভর্তি হোন',
    fontDisplay: 'Noto Sans Bengali',
  }),
];
