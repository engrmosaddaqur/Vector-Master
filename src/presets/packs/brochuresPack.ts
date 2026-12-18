import { createDefaultFill, createDefaultStroke } from '../../engine/documentFactory';
import { VectorObject } from '../../engine/types';
import {
  buildDocFromObjects,
  buildMultiArtboardDoc,
  DesignTemplate,
  NO_STROKE,
  vBadge,
  vCircle,
  vQrMotif,
  vRect,
  vRule,
  vText,
} from '../templateHelpers';

interface BrochureTheme {
  id: string;
  name: string;
  description: string;
  foldType: 'tri-fold' | 'bi-fold';
  bg: string;
  panelDark: string;
  accent: string;
  accent2: string;
  ink: string;
  muted: string;
  brand: string;
  tagline: string;
  coverHeadline: string;
  coverSub: string;
  leftHeading: string;
  leftPoints: [string, string, string];
  midHeading: string;
  midStats: Array<[string, string]>;
  midBody: string;
  contactInfo: string;
  fontDisplay?: string;
}

function buildThemedBrochure(t: BrochureTheme): DesignTemplate {
  const w = 1123; // A4 Landscape Spread
  const h = 794;
  const disp = t.fontDisplay ?? 'Plus Jakarta Sans';

  return {
    id: t.id,
    name: t.name,
    category: 'Brochure',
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
            artboardName: t.foldType === 'tri-fold' ? 'Outside Spread (Back | Flap | Front Cover)' : 'Outside Cover (Back | Front Cover)',
            background: t.bg,
            buildObjects: (lid, ox, oy) => {
              const objs: VectorObject[] = [];
              if (t.foldType === 'tri-fold') {
                const pw = Math.round(w / 3); // ~374
                // Fold lines
                objs.push(
                  vRect(lid, 'Fold Guide 1', ox + pw - 1, oy, 2, h, t.ink, { opacity: 0.14 }),
                  vRect(lid, 'Fold Guide 2', ox + pw * 2 - 1, oy, 2, h, t.ink, { opacity: 0.14 }),
                  // Left Panel: Back Contact Page
                  vRect(lid, 'Back Header Strip', ox, oy, pw, 16, t.panelDark),
                  vText(lid, 'Edit Back Heading', ox + 36, oy + 68, pw - 72, 40, 'CONNECT WITH US', t.ink, {
                    fontSize: 22,
                    fontWeight: 700,
                    fontFamily: disp,
                  }),
                  vRule(lid, 'Back Rule', ox + 36, oy + 116, 80, 4, t.accent),
                  vText(lid, 'Edit Address & Contact', ox + 36, oy + 148, pw - 72, 220, t.contactInfo, t.muted, {
                    fontSize: 16,
                    fontFamily: 'DM Sans',
                    lineHeight: 1.75,
                  }),
                  ...vQrMotif(lid, 'Back Scan QR', ox + 36, oy + 410, 148, t.ink, '#FFFFFF'),
                  vText(lid, 'Edit Scan Caption', ox + 36, oy + 570, 160, 24, 'SCAN FOR DIGITAL KIT', t.muted, {
                    fontSize: 11,
                    fontFamily: 'JetBrains Mono',
                  }),
                  vText(lid, 'Edit Back Brand Stamp', ox + 36, oy + h - 74, pw - 72, 32, t.brand, t.ink, {
                    fontSize: 16,
                    fontWeight: 700,
                    fontFamily: 'JetBrains Mono',
                  }),

                  // Middle Panel: Inside Flap
                  vRect(lid, 'Middle Flap Tint', ox + pw, oy, pw, h, '#FFFFFF', { opacity: 0.55 }),
                  vText(lid, 'Edit Flap Heading', ox + pw + 36, oy + 68, pw - 72, 42, t.leftHeading, t.ink, {
                    fontSize: 24,
                    fontWeight: 700,
                    fontFamily: disp,
                  }),
                  vRule(lid, 'Flap Rule', ox + pw + 36, oy + 120, 96, 4, t.accent2)
                );

                t.leftPoints.forEach((pt, idx) => {
                  const py = oy + 162 + idx * 170;
                  objs.push(
                    vRect(lid, `Flap Card ${idx + 1}`, ox + pw + 36, py, pw - 72, 144, '#FFFFFF', {
                      rx: 12,
                      ry: 12,
                      stroke: createDefaultStroke({ color: t.accent, width: 1.5 }),
                    }),
                    vText(lid, `Edit Flap Item ${idx + 1}`, ox + pw + 56, py + 24, pw - 112, 100, pt, t.ink, {
                      fontSize: 16,
                      fontFamily: 'DM Sans',
                      lineHeight: 1.5,
                    })
                  );
                });

                // Right Panel: Front Cover
                const fx = ox + pw * 2;
                objs.push(
                  vRect(lid, 'Front Cover Backdrop', fx, oy, w - pw * 2, h, t.panelDark),
                  vCircle(lid, 'Front Graphic Ring', fx + 190, oy + 140, 260, t.accent, { opacity: 0.18 }),
                  vCircle(lid, 'Front Accent Dot', fx + 240, oy + 200, 140, t.accent2, { opacity: 0.35 }),
                  ...vBadge(lid, 'Front Cover Tag', fx + 36, oy + 64, 210, 34, t.tagline, t.accent, '#0F172A', { fontSize: 11 }),
                  vText(lid, 'Edit Front Cover Title', fx + 36, oy + 270, pw - 72, 190, t.coverHeadline, '#FFFFFF', {
                    fontSize: 40,
                    fontWeight: 700,
                    fontFamily: disp,
                    lineHeight: 1.12,
                  }),
                  vText(lid, 'Edit Front Cover Subline', fx + 36, oy + 485, pw - 72, 120, t.coverSub, '#CBD5E1', {
                    fontSize: 17,
                    fontFamily: 'DM Sans',
                    lineHeight: 1.55,
                  }),
                  vRule(lid, 'Cover Bottom Bar', fx + 36, oy + h - 98, pw - 72, 3, t.accent),
                  vText(lid, 'Edit Cover Brand', fx + 36, oy + h - 76, pw - 72, 34, t.brand, '#FFFFFF', {
                    fontSize: 18,
                    fontWeight: 700,
                    letterSpacing: 3,
                  })
                );
              } else {
                // Bi-fold Outside: Left Back Cover + Right Front Cover
                const half = Math.round(w / 2);
                objs.push(
                  vRect(lid, 'Center Spine Fold', ox + half - 1, oy, 2, h, t.ink, { opacity: 0.18 }),
                  // Back Cover Left
                  vText(lid, 'Edit Back Brand', ox + 64, oy + 90, half - 128, 40, t.brand, t.ink, {
                    fontSize: 24,
                    fontWeight: 700,
                    fontFamily: disp,
                  }),
                  vText(lid, 'Edit Back Summary', ox + 64, oy + 150, half - 128, 120, t.midBody, t.muted, {
                    fontSize: 17,
                    fontFamily: 'DM Sans',
                    lineHeight: 1.65,
                  }),
                  ...vQrMotif(lid, 'BiFold Back QR', ox + 64, oy + 420, 148, t.ink, '#FFFFFF'),
                  vText(lid, 'Edit Back Contact', ox + 64, oy + 590, half - 128, 140, t.contactInfo, t.muted, {
                    fontSize: 15,
                    fontFamily: 'DM Sans',
                    lineHeight: 1.65,
                  }),
                  // Front Cover Right
                  vRect(lid, 'Front Half Cover', ox + half, oy, w - half, h, t.panelDark),
                  vRect(lid, 'Front Accent Strip', ox + half, oy + h - 18, w - half, 18, t.accent),
                  vCircle(lid, 'Front Geometric Circle', ox + half + 300, oy + 90, 260, t.accent, { opacity: 0.2 }),
                  ...vBadge(lid, 'Cover Kicker', ox + half + 56, oy + 76, 220, 36, t.tagline, t.accent, '#0F172A', { fontSize: 12 }),
                  vText(lid, 'Edit Cover Title', ox + half + 56, oy + 250, half - 112, 200, t.coverHeadline, '#FFFFFF', {
                    fontSize: 48,
                    fontWeight: 700,
                    fontFamily: disp,
                    lineHeight: 1.1,
                  }),
                  vText(lid, 'Edit Cover Subtitle', ox + half + 56, oy + 480, half - 112, 110, t.coverSub, '#CBD5E1', {
                    fontSize: 19,
                    fontFamily: 'DM Sans',
                    lineHeight: 1.55,
                  }),
                  vText(lid, 'Edit Front Footer Brand', ox + half + 56, oy + h - 84, half - 112, 34, t.brand, '#FFFFFF', {
                    fontSize: 18,
                    fontWeight: 700,
                    letterSpacing: 3,
                  })
                );
              }
              return objs;
            },
          },
          {
            artboardName: t.foldType === 'tri-fold' ? 'Inside Spread (3 Content Panels)' : 'Inside Spread (2 Content Panels)',
            background: '#FFFFFF',
            buildObjects: (lid, ox, oy) => {
              const cols = t.foldType === 'tri-fold' ? 3 : 2;
              const pw = Math.round(w / cols);
              const objs: VectorObject[] = [];
              for (let c = 1; c < cols; c++) {
                objs.push(vRect(lid, `Inside Fold Line ${c}`, ox + pw * c - 1, oy, 2, h, t.ink, { opacity: 0.14 }));
              }
              // Column 1: Pillars
              objs.push(
                vRect(lid, 'Col 1 Header Band', ox, oy, pw, 128, t.panelDark),
                vText(lid, 'Edit Inside Title', ox + 36, oy + 42, pw - 72, 46, t.leftHeading, '#FFFFFF', {
                  fontSize: 24,
                  fontWeight: 700,
                  fontFamily: disp,
                })
              );
              t.leftPoints.forEach((pt, idx) => {
                const py = oy + 172 + idx * 185;
                objs.push(
                  vRect(lid, `Inside Box ${idx + 1}`, ox + 36, py, pw - 72, 152, t.bg, {
                    rx: 12,
                    ry: 12,
                    stroke: createDefaultStroke({ color: t.accent, width: 1.5 }),
                  }),
                  vText(lid, `Edit Section ${idx + 1}`, ox + 56, py + 24, pw - 112, 110, pt, t.ink, {
                    fontSize: 16,
                    fontFamily: 'DM Sans',
                    lineHeight: 1.55,
                  })
                );
              });

              // Column 2 (and 3 if tri-fold): KPI Stats & Narrative
              const c2x = ox + pw;
              objs.push(
                vText(lid, 'Edit Center Heading', c2x + 40, oy + 56, pw - 80, 44, t.midHeading, t.ink, {
                  fontSize: 26,
                  fontWeight: 700,
                  fontFamily: disp,
                }),
                vRule(lid, 'Center Rule', c2x + 40, oy + 108, 110, 4, t.accent),
                vText(lid, 'Edit Center Narrative', c2x + 40, oy + 136, pw - 80, 160, t.midBody, t.muted, {
                  fontSize: 17,
                  fontFamily: 'DM Sans',
                  lineHeight: 1.65,
                })
              );
              t.midStats.forEach(([val, lbl], sidx) => {
                const sy = oy + 340 + sidx * 126;
                objs.push(
                  vRect(lid, `Stat Card ${sidx + 1}`, c2x + 40, sy, pw - 80, 102, t.panelDark, { rx: 14, ry: 14 }),
                  vText(lid, `Edit Stat Value ${sidx + 1}`, c2x + 64, sy + 18, pw - 128, 42, val, t.accent, {
                    fontSize: 32,
                    fontWeight: 700,
                    fontFamily: 'JetBrains Mono',
                  }),
                  vText(lid, `Edit Stat Label ${sidx + 1}`, c2x + 64, sy + 62, pw - 128, 24, lbl, '#E2E8F0', {
                    fontSize: 14,
                    fontFamily: 'DM Sans',
                  })
                );
              });

              if (t.foldType === 'tri-fold') {
                const c3x = ox + pw * 2;
                objs.push(
                  vRect(lid, 'Col 3 Accent Block', c3x + 36, oy + 56, pw - 72, 260, t.bg, {
                    rx: 16,
                    ry: 16,
                    stroke: createDefaultStroke({ color: t.accent2, width: 2 }),
                  }),
                  vText(lid, 'Edit Col 3 Highlight', c3x + 56, oy + 92, pw - 112, 40, 'HOW TO GET STARTED', t.accent2, {
                    fontSize: 15,
                    fontFamily: 'JetBrains Mono',
                    letterSpacing: 1.5,
                  }),
                  vText(lid, 'Edit Col 3 Copy', c3x + 56, oy + 142, pw - 112, 150, t.midBody, t.ink, {
                    fontSize: 16,
                    fontFamily: 'DM Sans',
                    lineHeight: 1.6,
                  }),
                  vRect(lid, 'Col 3 Footer Box', c3x + 36, oy + 360, pw - 72, 360, t.panelDark, { rx: 16, ry: 16 }),
                  vText(lid, 'Edit Col 3 Contact Title', c3x + 58, oy + 400, pw - 116, 36, 'DIRECT DESK', t.accent, {
                    fontSize: 16,
                    fontFamily: 'JetBrains Mono',
                    letterSpacing: 2,
                  }),
                  vText(lid, 'Edit Col 3 Contact', c3x + 58, oy + 452, pw - 116, 220, t.contactInfo, '#F8FAFC', {
                    fontSize: 16,
                    fontFamily: 'DM Sans',
                    lineHeight: 1.75,
                  })
                );
              }
              return objs;
            },
          },
        ],
        'CMYK'
      ),
  };
}

export const BROCHURES_PACK: DesignTemplate[] = [
  buildThemedBrochure({
    id: 'tpl_bro_corporate_trifold',
    name: 'Corporate Profile Tri-Fold Brochure',
    description: 'Two-artboard (6-panel outside & inside) corporate profile tri-fold.',
    foldType: 'tri-fold',
    bg: '#F8FAFC',
    panelDark: '#0F172A',
    accent: '#38BDF8',
    accent2: '#4F46E5',
    ink: '#0F172A',
    muted: '#475569',
    brand: 'NORTHSTAR CONSULTING',
    tagline: 'COMPANY PROFILE 2026',
    coverHeadline: 'BUILDING\nRESILIENT\nENTERPRISES',
    coverSub: 'Strategy, engineering, and scalable digital operations across 14 countries.',
    leftHeading: 'CORE CAPABILITIES',
    leftPoints: [
      '01. Digital Strategy\nRoadmaps, market intelligence & executive KPI architecture.',
      '02. Cloud Systems\nZero-trust cloud migration and automated CI/CD governance.',
      '03. Product Design\nUnified vector systems, accessibility & multi-platform UI.',
    ],
    midHeading: 'PROVEN IMPACT',
    midStats: [
      ['180+', 'Enterprise Deployments'],
      ['99.98%', 'Production Uptime SLA'],
      ['42%', 'Avg. Operational Cost Saved'],
    ],
    midBody: 'Our multidisciplinary teams partner from initial architecture blueprint through long-term managed reliability.',
    contactInfo: 'Northstar Tower, Level 14\nGulshan Avenue, Dhaka 1212\n+880 1700-112233\nhello@northstar.co',
  }),
  buildThemedBrochure({
    id: 'tpl_bro_medical_trifold',
    name: 'Medical Clinic Tri-Fold Brochure',
    description: 'Healthcare patient information tri-fold with services, doctors & emergency QR.',
    foldType: 'tri-fold',
    bg: '#F0FDFA',
    panelDark: '#0F766E',
    accent: '#2DD4BF',
    accent2: '#0284C7',
    ink: '#0F172A',
    muted: '#475569',
    brand: 'CAREWELL MEDICAL',
    tagline: 'PATIENT CARE GUIDE',
    coverHeadline: 'COMPASSIONATE\nMODERN\nHEALTHCARE',
    coverSub: '24/7 diagnostics, family physicians, and cardiac specialist outpatient care.',
    leftHeading: 'CLINICAL DEPARTMENTS',
    leftPoints: [
      'Cardiology & Diagnostics\nEchocardiography, ECG & stress labs.',
      'Pediatrics & Wellness\nRoutine vaccinations and developmental checkups.',
      '24/7 Urgent Pharmacy\nLicensed pharmacists & home delivery.',
    ],
    midHeading: 'PATIENT OUTCOMES',
    midStats: [
      ['45+', 'Board-Certified Physicians'],
      ['15 Min', 'Average Lab Turnaround'],
      ['24/7', 'Emergency Triage Desk'],
    ],
    midBody: 'Digital medical records ensure seamless follow-ups across primary and specialist clinics.',
    contactInfo: 'CareWell Clinic\nHouse 22, Road 27, Dhanmondi\nHotline: +880 9612-880099\ncarewellclinic.org',
  }),
  buildThemedBrochure({
    id: 'tpl_bro_university_bifold',
    name: 'University Admissions Bi-Fold Brochure',
    description: 'Clean 4-panel bi-fold academic prospectus for faculties, scholarships & campus.',
    foldType: 'bi-fold',
    bg: '#F8FAFC',
    panelDark: '#1E3A8A',
    accent: '#F59E0B',
    accent2: '#2563EB',
    ink: '#0F172A',
    muted: '#475569',
    brand: 'METROPOLITAN UNI',
    tagline: 'PROSPECTUS 2026–2027',
    coverHeadline: 'WHERE IDEAS\nBECOME\nLEADERSHIP',
    coverSub: 'Undergraduate & graduate fellowships across Engineering, Design & Business.',
    leftHeading: 'FACULTY PROGRAMS',
    leftPoints: [
      'School of Computing & AI\nRobotics, Cybersecurity, Data Science.',
      'School of Architecture & Design\nUrban Design, Vector Systems & 3D Lab.',
      'School of Global Business\nFinTech, Supply Chain & Economics.',
    ],
    midHeading: 'CAMPUS BY THE NUMBERS',
    midStats: [
      ['94%', 'Graduate Employment Rate'],
      ['$4.2M', 'Annual Merit Scholarships'],
      ['12:1', 'Student-to-Faculty Ratio'],
    ],
    midBody: 'Apply online with official transcripts or schedule an on-campus tour with academic advisors.',
    contactInfo: 'Admissions Pavilion\nPlot 10, Knowledge Park, Uttara\n+880 1755-667788\nadmissions@metrouni.edu',
  }),
  buildThemedBrochure({
    id: 'tpl_bro_real_estate_bifold',
    name: 'Luxury Real Estate Bi-Fold Brochure',
    description: 'Architectural property investment bi-fold with floor specs and tour booking.',
    foldType: 'bi-fold',
    bg: '#FFFBEB',
    panelDark: '#1C1917',
    accent: '#D97706',
    accent2: '#B45309',
    ink: '#1C1917',
    muted: '#57534E',
    brand: 'HAVEN RESIDENCES',
    tagline: 'ARCHITECTURAL COLLECTION',
    coverHeadline: 'TIMELESS\nLAKESIDE\nLIVING',
    coverSub: 'Private penthouse terraces, acoustic glazing, and curated concierge hospitality.',
    leftHeading: 'SIGNATURE AMENITIES',
    leftPoints: [
      'Panoramic Private Decks\nDouble-height living rooms facing West Lake.',
      'Wellness Sanctuary\nHeated lap pool, sauna & yoga studio.',
      'Smart Security Automation\nBiometric elevators & EV valet bays.',
    ],
    midHeading: 'RESIDENCE SPECIFICATIONS',
    midStats: [
      ['3,200 SF', 'Typical Duplex Floorplate'],
      ['11.5 FT', 'Clear Floor-to-Ceiling Height'],
      ['Q4 2026', 'Scheduled Key Handover'],
    ],
    midBody: 'Designed by award-winning structural architects using sustainable limestone and timber.',
    contactInfo: 'Haven Sales Gallery\nRoad 71, Gulshan-2, Dhaka\n+880 1711-909090\nhavenestates.com',
    fontDisplay: 'Playfair Display',
  }),
  buildThemedBrochure({
    id: 'tpl_bro_saas_datasheet',
    name: 'SaaS Platform Tri-Fold Datasheet',
    description: 'Modern dark-indigo B2B product brochure highlighting specs, SLA & pricing.',
    foldType: 'tri-fold',
    bg: '#EEF2FF',
    panelDark: '#1E1B4B',
    accent: '#38BDF8',
    accent2: '#6366F1',
    ink: '#0F172A',
    muted: '#475569',
    brand: 'CLOUDGRID AI',
    tagline: 'PRODUCT BRIEF v3.0',
    coverHeadline: 'UNIFIED DATA\nOBSERVABILITY\nAT SCALE',
    coverSub: 'Ingest, query, and trigger automated alerts across every production microservice.',
    leftHeading: 'PLATFORM MODULES',
    leftPoints: [
      'Real-Time Stream Engine\nSub-50ms telemetry indexing & SQL.',
      'Anomaly Detection\nZero-config ML alerts via Slack/PagerDuty.',
      'Compliance Vault\nSOC2 Type II, GDPR & audit exports.',
    ],
    midHeading: 'BENCHMARK METRICS',
    midStats: [
      ['1.2B', 'Daily Events Processed'],
      ['< 40ms', 'Median Dashboard Query'],
      ['65%', 'Lower Cloud Observability Bill'],
    ],
    midBody: 'Deploy via Helm chart in 5 minutes or connect our zero-egress cloud collectors.',
    contactInfo: 'CloudGrid Inc.\nhello@cloudgrid.dev\ncloudgrid.dev/enterprise',
  }),
  buildThemedBrochure({
    id: 'tpl_bro_spa_wellness',
    name: 'Spa & Wellness Retreat Tri-Fold',
    description: 'Calming botanical emerald tri-fold menu for spas, yoga retreats, and salons.',
    foldType: 'tri-fold',
    bg: '#ECFDF5',
    panelDark: '#064E3B',
    accent: '#34D399',
    accent2: '#059669',
    ink: '#064E3B',
    muted: '#374151',
    brand: 'VERDANT SPA',
    tagline: 'HOLISTIC MENU 2026',
    coverHeadline: 'RESTORE\nBALANCE &\nSERENITY',
    coverSub: 'Botanical hydrotherapy, deep tissue bodywork, and organic facial rituals.',
    leftHeading: 'SIGNATURE RITUALS',
    leftPoints: [
      'Aromatherapy Hot Stone (75m)\nVolcanic basalt & lemongrass oil — $95.',
      'Botanical Glow Facial (60m)\nVitamin-C serum & jade lymphatic lift — $85.',
      'Private Couple Sanctuary\nHerbal steam bath & tea pairing — $210.',
    ],
    midHeading: 'GUEST EXPERIENCE',
    midStats: [
      ['100%', 'Certified Organic Oils'],
      ['8 Suites', 'Private Soundproof Rooms'],
      ['4.9 ★', 'Verified Guest Rating'],
    ],
    midBody: 'Arrive 20 minutes early to enjoy complimentary ginger-hibiscus infusion in our garden lounge.',
    contactInfo: 'Verdant Botanical Spa\nHouse 14, Baridhara Park\n+880 1811-776655\nverdantspa.co',
    fontDisplay: 'Playfair Display',
  }),
  buildThemedBrochure({
    id: 'tpl_bro_restaurant_menu',
    name: 'Fine Dining & Takeaway Tri-Fold Menu',
    description: 'Crisp warm cream & burgundy tri-fold restaurant menu with dish pricing.',
    foldType: 'tri-fold',
    bg: '#FFF7ED',
    panelDark: '#7C2D12',
    accent: '#F59E0B',
    accent2: '#C2410C',
    ink: '#1C1917',
    muted: '#57534E',
    brand: 'SAFFRON & OAK',
    tagline: 'TAKEAWAY & CATERING MENU',
    coverHeadline: 'CRAFTED\nFLAVORS\nEVERY DAY',
    coverSub: 'Artisan wood-fired plates, slow-simmered curries, and seasonal pastries.',
    leftHeading: 'CHEF RECOMMENDATIONS',
    leftPoints: [
      'Saffron Lamb Shank — $24\nSlow-braised 6 hrs with herb pilaf.',
      'Charred Herb Salmon — $21\nCitrus butter glaze & asparagus.',
      'Pistachio Rose Tart — $9\nCrisp almond shell & light cream.',
    ],
    midHeading: 'CATERING PACKAGES',
    midStats: [
      ['$18/pp', 'Corporate Lunch Boxes'],
      ['30 Min', 'Local Express Delivery'],
      ['100%', 'Fresh Locally Sourced'],
    ],
    midBody: 'Custom vegetarian, vegan, and allergen-free event menus prepared daily on request.',
    contactInfo: 'Saffron & Oak Bistro\nRoad 11, Banani · Open 11 AM – 11 PM\nOrders: +880 1799-223344',
    fontDisplay: 'Playfair Display',
  }),
  buildThemedBrochure({
    id: 'tpl_bro_travel_holiday',
    name: 'Travel & Expedition Tri-Fold Brochure',
    description: 'Sky-blue travel agency tri-fold covering multi-day tour itineraries.',
    foldType: 'tri-fold',
    bg: '#F0F9FF',
    panelDark: '#0C4A6E',
    accent: '#38BDF8',
    accent2: '#F59E0B',
    ink: '#0F172A',
    muted: '#475569',
    brand: 'HORIZON EXPEDITIONS',
    tagline: '2026 TOUR COLLECTION',
    coverHeadline: 'JOURNEYS\nBEYOND THE\nORDINARY',
    coverSub: 'Small-group cultural tours, Himalayan treks, and luxury island escapes.',
    leftHeading: 'FEATURED ROUTES',
    leftPoints: [
      'Alpine Lakes & Rail (7 Days)\nScenic glass-dome train & boutique chalets.',
      'Silk Road Heritage (10 Days)\nPrivate historians, bazaars & desert camps.',
      'Coral Islands Sail (5 Days)\nAll-inclusive catamaran & dive guides.',
    ],
    midHeading: 'WHY TRAVEL WITH US',
    midStats: [
      ['Max 12', 'Travelers Per Departure'],
      ['24/7', 'Dedicated Concierge Support'],
      ['Zero', 'Single Supplement Fees'],
    ],
    midBody: 'Every itinerary includes visa documentation review, vetted hotels, and flexible rescheduling.',
    contactInfo: 'Horizon Expeditions\nMotijheel & Banani Offices\n+880 1711-443322\nhorizonvoyages.com',
  }),
  buildThemedBrochure({
    id: 'tpl_bro_architecture_bifold',
    name: 'Architecture Studio Portfolio Bi-Fold',
    description: 'Swiss minimalist charcoal & crimson bi-fold brochure for architectural practices.',
    foldType: 'bi-fold',
    bg: '#F8FAFC',
    panelDark: '#18181B',
    accent: '#EF4444',
    accent2: '#DC2626',
    ink: '#09090B',
    muted: '#52525B',
    brand: 'ATELIER MODULO',
    tagline: 'MONOGRAPH & SERVICES',
    coverHeadline: 'FORM,\nLIGHT AND\nSTRUCTURE',
    coverSub: 'Sustainable civic landmarks, timber pavilions, and adaptive urban interiors.',
    leftHeading: 'PRACTICE DISCIPLINES',
    leftPoints: [
      'Masterplanning & Urbanism\nClimate-resilient mixed-use districts.',
      'Commercial & Cultural Buildings\nPassive solar facades & cross-laminated timber.',
      'Bespoke Interior Architecture\nAcoustic millwork & gallery lighting.',
    ],
    midHeading: 'STUDIO RECOGNITION',
    midStats: [
      ['28', 'Completed Built Works'],
      ['LEED Gold', 'Standard Sustainability Target'],
      ['14 Awards', 'Regional Design Honors'],
    ],
    midBody: 'From feasibility masterplans through site supervision, we steward every structural millimeter.',
    contactInfo: 'Atelier Modulo\nStudio 4B, Kemal Ataturk Ave\nstudio@modulo.arch · modulo.arch',
  }),
  buildThemedBrochure({
    id: 'tpl_bro_solar_industrial',
    name: 'Industrial & Logistics Tri-Fold Catalog',
    description: 'High-clarity amber & navy engineering/freight services tri-fold brochure.',
    foldType: 'tri-fold',
    bg: '#F8FAFC',
    panelDark: '#0F172A',
    accent: '#F59E0B',
    accent2: '#0284C7',
    ink: '#0F172A',
    muted: '#475569',
    brand: 'TITAN LOGISTICS',
    tagline: 'SUPPLY CHAIN SOLUTIONS',
    coverHeadline: 'GLOBAL\nFREIGHT\nPRECISION',
    coverSub: 'Cold-chain air cargo, bonded warehousing, and real-time customs telemetry.',
    leftHeading: 'FREIGHT NETWORK',
    leftPoints: [
      'Air & Ocean Consolidation\nWeekly scheduled containers across 40 ports.',
      'Smart Bonded Warehouses\nTemperature-controlled RFID pallet bays.',
      'Customs & Trade Advisory\nAutomated HS classification & duty audit.',
    ],
    midHeading: 'NETWORK RELIABILITY',
    midStats: [
      ['99.4%', 'On-Time Port Clearance'],
      ['140K SF', 'Managed Warehouse Space'],
      ['Real-Time', 'GPS Shipment Portal'],
    ],
    midBody: 'Direct EDI/API integration links your ERP inventory seamlessly with our global fleet.',
    contactInfo: 'Titan Logistics Park\nAirport Cargo Complex & Chittagong Port\n+880 9612-770011 · titanfreight.com',
  }),
  buildThemedBrochure({
    id: 'tpl_bro_ngo_impact',
    name: 'NGO & Nonprofit Impact Tri-Fold',
    description: 'Clean teal community & donor impact report tri-fold brochure.',
    foldType: 'tri-fold',
    bg: '#F0FDF4',
    panelDark: '#065F46',
    accent: '#10B981',
    accent2: '#F59E0B',
    ink: '#0F172A',
    muted: '#475569',
    brand: 'BRIGHTPATH CHARITY',
    tagline: 'ANNUAL IMPACT BRIEF 2026',
    coverHeadline: 'EMPOWERING\nCLEAN WATER\n& SCHOOLS',
    coverSub: 'Community-led solar water hubs and rural digital classrooms across 64 districts.',
    leftHeading: 'CORE INITIATIVES',
    leftPoints: [
      'Clean Water Wells\nSolar filtration stations serving 400+ families.',
      'Girls STEM Scholarships\nFull tuition, books & coding tablets.',
      'Mobile Health Clinics\nMaternal nutrition & preventative screenings.',
    ],
    midHeading: 'TRANSPARENT STEWARDSHIP',
    midStats: [
      ['91%', 'Goes Directly to Field Aid'],
      ['120,000', 'Lives Reached in 2025'],
      ['38', 'New Rural Schools Built'],
    ],
    midBody: 'Every contribution is tracked via audited public ledger reports published quarterly.',
    contactInfo: 'BrightPath Foundation\ncontact@brightpath.org\n+880 1700-998811 · brightpath.org',
  }),
  buildThemedBrochure({
    id: 'tpl_bro_creative_agency',
    name: 'Creative Agency Lookbook Bi-Fold',
    description: 'Bold violet & coral creative agency services and retainer pricing bi-fold.',
    foldType: 'bi-fold',
    bg: '#FAF5FF',
    panelDark: '#2E1065',
    accent: '#EC4899',
    accent2: '#8B5CF6',
    ink: '#1E1B4B',
    muted: '#4C1D95',
    brand: 'PRISM STUDIO',
    tagline: 'CREATIVE CAPABILITIES',
    coverHeadline: 'DESIGNING\nICONIC\nCULTURE',
    coverSub: 'Visual identity, packaging systems, and interactive 3D web launches.',
    leftHeading: 'STUDIO DELIVERABLES',
    leftPoints: [
      'Brand Worlds & Vector Kits\nLogo systems, custom typography & style guides.',
      'Packaging & Retail Print\nDie-lines, foil stamping & POS displays.',
      'Campaign Motion Systems\nSocial reels, launch films & UI prototypes.',
    ],
    midHeading: 'PARTNERSHIP MODELS',
    midStats: [
      ['2 Weeks', 'Brand Sprint Turnaround'],
      ['60+', 'Consumer Brands Launched'],
      ['100%', 'Vector Source Ownership'],
    ],
    midBody: 'Every client receives full editable vector master files alongside print-ready CMYK PDFs.',
    contactInfo: 'Prism Creative Studio\nstudio@prismcreative.co\ninstagram.com/prismstudio',
    fontDisplay: 'Outfit',
  }),
];
