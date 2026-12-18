import { createDefaultStroke, createVectorObject } from '../../engine/documentFactory';
import {
  buildDocFromObjects,
  DesignTemplate,
  NO_STROKE,
  vBadge,
  vBarcodeMotif,
  vCircle,
  vQrMotif,
  vRect,
  vRule,
  vText,
} from '../templateHelpers';

interface IdCardTheme {
  id: string;
  name: string;
  description: string;
  orientation: 'portrait' | 'landscape';
  style: 'header-avatar' | 'lanyard-slot' | 'split-role' | 'pass-badge' | 'barcode-card';
  bg: string;
  headerBg: string;
  accent: string;
  ink: string;
  muted: string;
  org: string;
  orgSub: string;
  person: string;
  role: string;
  idCode: string;
  metaLines: string;
  badgeText: string;
  fontDisplay?: string;
}

function buildThemedIdCard(t: IdCardTheme): DesignTemplate {
  const isLand = t.orientation === 'landscape';
  const w = isLand ? 1013 : 638;
  const h = isLand ? 638 : 1013;
  const disp = t.fontDisplay ?? 'Plus Jakarta Sans';

  return {
    id: t.id,
    name: t.name,
    category: 'ID Card',
    width: w,
    height: h,
    accentColor: t.accent,
    description: t.description,
    build: () =>
      buildDocFromObjects(t.name, w, h, t.bg, (lid) => {
        if (isLand) {
          // Horizontal CR80 Lanyard / Access Badge
          return [
            vRect(lid, 'Card Border', 18, 18, w - 36, h - 36, t.bg, {
              rx: 26,
              ry: 26,
              stroke: createDefaultStroke({ color: '#CBD5E1', width: 2.5 }),
            }),
            vRect(lid, 'Top Header Band', 18, 18, w - 36, 140, t.headerBg, { rx: 24, ry: 24 }),
            vRect(lid, 'Header Square Fix', 18, 118, w - 36, 40, t.headerBg),
            vRect(lid, 'Lanyard Slot', w / 2 - 58, 34, 116, 18, '#E2E8F0', { rx: 9, ry: 9 }),
            vText(lid, 'Edit Organization', 54, 68, 560, 40, t.org, '#FFFFFF', {
              fontSize: 28,
              fontWeight: 700,
              fontFamily: disp,
            }),
            vText(lid, 'Edit Department', 54, 108, 560, 26, t.orgSub, t.accent, {
              fontSize: 15,
              fontFamily: 'JetBrains Mono',
              letterSpacing: 2,
            }),
            ...vBadge(lid, 'Access Tier', w - 260, 74, 210, 44, t.badgeText, t.accent, '#0F172A', { fontSize: 15 }),
            // Photo Box
            vRect(lid, 'Photo Placeholder Frame', 56, 198, 250, 290, '#E2E8F0', {
              rx: 20,
              ry: 20,
              stroke: createDefaultStroke({ color: t.accent, width: 4 }),
            }),
            vCircle(lid, 'Avatar Silhouette Head', 146, 262, 70, '#94A3B8'),
            vRect(lid, 'Avatar Silhouette Torso', 112, 344, 138, 106, '#94A3B8', { rx: 44, ry: 44 }),
            // Info Right Column
            vText(lid, 'Edit Holder Name', 344, 206, 440, 58, t.person, t.ink, {
              fontSize: 40,
              fontWeight: 700,
              fontFamily: disp,
            }),
            vText(lid, 'Edit Designation', 344, 266, 440, 34, t.role, t.accent, {
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: 1.5,
            }),
            vRule(lid, 'Info Rule', 344, 314, 420, 2, t.ink, 0.15),
            vText(lid, 'Edit Holder Details', 344, 338, 430, 140, t.metaLines, t.muted, {
              fontSize: 18,
              fontFamily: 'DM Sans',
              lineHeight: 1.65,
            }),
            ...vQrMotif(lid, 'Access QR', w - 210, 206, 154, t.ink, '#FFFFFF'),
            vRect(lid, 'ID Footer Strip', 56, 520, w - 112, 72, t.headerBg, { rx: 14, ry: 14 }),
            vText(lid, 'Edit ID Number', 84, 540, 420, 34, t.idCode, '#FFFFFF', {
              fontSize: 22,
              fontFamily: 'JetBrains Mono',
            }),
            ...vBarcodeMotif(lid, 'ID Barcode', w - 340, 534, 244, 44, '#FFFFFF'),
          ];
        }

        // Portrait CR80 Variants
        const headerH = t.style === 'split-role' ? 340 : 285;
        return [
          vRect(lid, 'ID Outer Shell', 16, 16, w - 32, h - 32, t.bg, {
            rx: 28,
            ry: 28,
            stroke: createDefaultStroke({ color: '#CBD5E1', width: 2.5 }),
          }),
          vRect(lid, 'Top Header Fill', 16, 16, w - 32, headerH, t.headerBg, { rx: 28, ry: 28 }),
          vRect(lid, 'Top Header Flatten', 16, headerH - 36, w - 32, 52, t.headerBg),
          vRect(lid, 'Lanyard Punch Slot', w / 2 - 52, 38, 104, 16, '#E2E8F0', { rx: 8, ry: 8 }),
          vText(lid, 'Edit Organization', 42, 78, w - 84, 40, t.org, '#FFFFFF', {
            fontSize: 24,
            fontWeight: 700,
            fontFamily: disp,
            textAlign: 'center',
            letterSpacing: 1.5,
          }),
          vText(lid, 'Edit Org Subline', 42, 118, w - 84, 26, t.orgSub, t.accent, {
            fontSize: 13,
            fontFamily: 'JetBrains Mono',
            textAlign: 'center',
            letterSpacing: 2.5,
          }),
          // Photo Avatar
          ...(t.style === 'lanyard-slot'
            ? [
                vRect(lid, 'Photo Square Frame', w / 2 - 125, 174, 250, 270, '#E2E8F0', {
                  rx: 24,
                  ry: 24,
                  stroke: createDefaultStroke({ color: '#FFFFFF', width: 8 }),
                }),
                vCircle(lid, 'Photo Avatar Head', w / 2 - 38, 224, 76, '#94A3B8'),
                vRect(lid, 'Photo Avatar Shoulders', w / 2 - 76, 314, 152, 98, '#94A3B8', { rx: 40, ry: 40 }),
              ]
            : [
                vCircle(lid, 'Photo Circle Frame', w / 2 - 122, 176, 244, '#E2E8F0', {
                  stroke: createDefaultStroke({ color: '#FFFFFF', width: 8 }),
                }),
                vCircle(lid, 'Photo Avatar Head', w / 2 - 36, 226, 72, '#94A3B8'),
                vRect(lid, 'Photo Avatar Torso', w / 2 - 72, 312, 144, 76, '#94A3B8', { rx: 38, ry: 38 }),
              ]),
          ...vBadge(lid, 'Role Ribbon', w / 2 - 130, 456, 260, 38, t.badgeText, t.accent, '#0F172A', { fontSize: 13 }),
          vText(lid, 'Edit Holder Name', 48, 514, w - 96, 56, t.person, t.ink, {
            fontSize: 38,
            fontWeight: 700,
            fontFamily: disp,
            textAlign: 'center',
          }),
          vText(lid, 'Edit Role Title', 48, 574, w - 96, 34, t.role, t.accent, {
            fontSize: 18,
            fontWeight: 700,
            letterSpacing: 2.5,
            textAlign: 'center',
          }),
          vText(lid, 'Edit Metadata Lines', 72, 628, w - 144, 128, t.metaLines, t.muted, {
            fontSize: 18,
            fontFamily: 'DM Sans',
            lineHeight: 1.65,
            textAlign: 'center',
          }),
          ...(t.style === 'barcode-card'
            ? [
                vRect(lid, 'Footer Dark Card', 64, 780, w - 128, 172, t.headerBg, { rx: 16, ry: 16 }),
                ...vBarcodeMotif(lid, 'Bottom Barcode', 124, 804, w - 248, 66, '#FFFFFF'),
                vText(lid, 'Edit ID Number', 80, 892, w - 160, 36, t.idCode, '#FFFFFF', {
                  fontSize: 22,
                  fontFamily: 'JetBrains Mono',
                  textAlign: 'center',
                }),
              ]
            : [
                vRect(lid, 'ID Strip Box', 72, 782, 310, 150, t.headerBg, { rx: 16, ry: 16 }),
                vText(lid, 'Edit ID Label', 92, 808, 270, 24, 'MEMBER / STAFF ID', t.accent, {
                  fontSize: 12,
                  fontFamily: 'JetBrains Mono',
                  letterSpacing: 2,
                }),
                vText(lid, 'Edit ID Number', 92, 846, 270, 36, t.idCode, '#FFFFFF', {
                  fontSize: 22,
                  fontFamily: 'JetBrains Mono',
                }),
                ...vQrMotif(lid, 'Verify QR', w - 222, 782, 150, t.ink, '#FFFFFF'),
              ]),
        ];
      }),
  };
}

export const ID_CARDS_PACK: DesignTemplate[] = [
  // Preserve legacy ID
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
        createVectorObject('rect', lid, {
          name: 'Top Banner',
          x: 0,
          y: 0,
          width: 638,
          height: 280,
          fill: { type: 'gradient', color: '#0EA5E9', gradientId: 'grad_sky_ocean' },
          stroke: NO_STROKE,
        }),
        createVectorObject('ellipse', lid, {
          name: 'Avatar Frame',
          x: 199,
          y: 170,
          width: 240,
          height: 240,
          fill: { type: 'solid', color: '#E2E8F0' },
          stroke: createDefaultStroke({ color: '#FFFFFF', width: 8 }),
        }),
        vText(lid, 'Edit Org Name', 40, 65, 558, 48, 'VECTOR MASTER STUDIO', '#FFFFFF', {
          fontSize: 24,
          fontWeight: 700,
          letterSpacing: 2,
          textAlign: 'center',
        }),
        vText(lid, 'Edit Staff Name', 40, 465, 558, 56, 'Ariana Sultana', '#0F172A', {
          fontSize: 38,
          fontWeight: 700,
          textAlign: 'center',
        }),
        vText(lid, 'Edit Role', 40, 530, 558, 36, 'SENIOR ILLUSTRATOR', '#0284C7', {
          fontSize: 18,
          fontWeight: 600,
          fontFamily: 'DM Sans',
          letterSpacing: 3,
          textAlign: 'center',
        }),
        vRect(lid, 'ID Strip', 119, 650, 400, 90, '#0F172A', { rx: 12, ry: 12 }),
        vText(lid, 'Edit ID Number', 119, 678, 400, 36, 'ID: VM-2026-0418', '#FFFFFF', {
          fontSize: 22,
          fontFamily: 'JetBrains Mono',
          textAlign: 'center',
        }),
      ]),
  },
  buildThemedIdCard({
    id: 'tpl_id_university',
    name: 'University Student ID Card',
    description: 'Clean campus ID card with department, valid-thru year, and library barcode.',
    orientation: 'portrait',
    style: 'barcode-card',
    bg: '#FFFFFF',
    headerBg: '#1E3A8A',
    accent: '#38BDF8',
    ink: '#0F172A',
    muted: '#475569',
    org: 'METROPOLITAN UNIVERSITY',
    orgSub: 'STUDENT IDENTIFICATION',
    person: 'Farhan Sadik',
    role: 'B.SC IN COMPUTER SCIENCE',
    idCode: 'STU-2026-11402',
    metaLines: 'Session: 2024 – 2028\nBlood Group: O+  |  Hall: North Wing\nValid Until: Dec 2028',
    badgeText: 'STUDENT PASS',
  }),
  buildThemedIdCard({
    id: 'tpl_id_hospital',
    name: 'Hospital Doctor & Staff Badge',
    description: 'Clinical medical practitioner badge with emergency contact and QR verification.',
    orientation: 'portrait',
    style: 'lanyard-slot',
    bg: '#F0FDFA',
    headerBg: '#0F766E',
    accent: '#2DD4BF',
    ink: '#0F172A',
    muted: '#475569',
    org: 'CRESCENT GENERAL HOSPITAL',
    orgSub: 'CLINICAL STAFF CREDENTIAL',
    person: 'Dr. Nusrat Jahan',
    role: 'ATTENDING SURGEON',
    idCode: 'MD-4082-ER',
    metaLines: 'Department: General Surgery\nClearance: Level 4 · ICU & OT\nEmergency Ext: 9912',
    badgeText: 'MEDICAL STAFF',
  }),
  buildThemedIdCard({
    id: 'tpl_id_vip_conference',
    name: 'VIP Summit & Conference Pass',
    description: 'Bold dark-mode horizontal event credential with stage access badge and QR.',
    orientation: 'landscape',
    style: 'pass-badge',
    bg: '#090D16',
    headerBg: '#1E1B4B',
    accent: '#F59E0B',
    ink: '#F8FAFC',
    muted: '#94A3B8',
    org: 'DESIGN SUMMIT 2026',
    orgSub: 'GLOBAL CREATIVE FORUM · DHAKA',
    person: 'Samiul Islam',
    role: 'KEYNOTE SPEAKER',
    idCode: 'PASS: VIP-0094',
    metaLines: 'Track: Typography & AI Systems\nAccess: Main Stage + Speaker Lounge\nDates: Nov 18 – 20, 2026',
    badgeText: 'ALL ACCESS VIP',
  }),
  buildThemedIdCard({
    id: 'tpl_id_press_media',
    name: 'Press & Media Official Pass',
    description: 'High-visibility crimson press credential for photographers and journalists.',
    orientation: 'portrait',
    style: 'header-avatar',
    bg: '#FFFFFF',
    headerBg: '#991B1B',
    accent: '#FACC15',
    ink: '#0F172A',
    muted: '#475569',
    org: 'NATIONAL PRESS BUREAU',
    orgSub: 'ACCREDITED JOURNALIST',
    person: 'Imran Hossain',
    role: 'PHOTOJOURNALIST',
    idCode: 'PRESS-8821',
    metaLines: 'Outlet: Daily Horizon Media\nZone Access: Press Box & Pit\nIssued: Jan 2026',
    badgeText: 'PRESS / MEDIA',
  }),
  buildThemedIdCard({
    id: 'tpl_id_school_academy',
    name: 'School & College Student ID',
    description: 'Vibrant emerald student identity card with guardian contact & roll fields.',
    orientation: 'portrait',
    style: 'lanyard-slot',
    bg: '#FFFFFF',
    headerBg: '#064E3B',
    accent: '#34D399',
    ink: '#0F172A',
    muted: '#475569',
    org: 'GREENWOOD ACADEMY',
    orgSub: 'SESSION 2026 · HIGH SCHOOL',
    person: 'Ayaan Chowdhury',
    role: 'CLASS X · SECTION A',
    idCode: 'ROLL: 2026-014',
    metaLines: 'Guardian: +880 1712-998877\nHouse: Emerald  |  Blood: B+\nBus Route: Banani – Gulshan',
    badgeText: 'STUDENT ID',
  }),
  buildThemedIdCard({
    id: 'tpl_id_security_contractor',
    name: 'Contractor & Facility Security Badge',
    description: 'Industrial dark-slate & amber security badge for engineering sites.',
    orientation: 'landscape',
    style: 'split-role',
    bg: '#F8FAFC',
    headerBg: '#0F172A',
    accent: '#F97316',
    ink: '#0F172A',
    muted: '#475569',
    org: 'TITAN INFRASTRUCTURE',
    orgSub: 'SITE SAFETY & CLEARANCE',
    person: 'Kamrul Hasan',
    role: 'LEAD SITE ENGINEER',
    idCode: 'SEC-904-ZN3',
    metaLines: 'Zone Access: Sector A, B & Substation\nSafety Cert: OSHA-30 Verified\nSupervisor: Eng. R. Karim',
    badgeText: 'CONTRACTOR',
  }),
  buildThemedIdCard({
    id: 'tpl_id_visitor_pass',
    name: 'Corporate Visitor Day Pass',
    description: 'Clean purple visitor credential with host name, date, and barcode checkout.',
    orientation: 'portrait',
    style: 'barcode-card',
    bg: '#FFFFFF',
    headerBg: '#4C1D95',
    accent: '#A78BFA',
    ink: '#0F172A',
    muted: '#475569',
    org: 'APEX INNOVATION TOWER',
    orgSub: 'GUEST ACCESS CREDENTIAL',
    person: 'Maliha Tabassum',
    role: 'VISITING PARTNER',
    idCode: 'VIS-2026-109',
    metaLines: 'Host: Product Engineering (Floor 12)\nValid Date: 18 Dec 2026\nEscort Required: No',
    badgeText: 'VISITOR PASS',
  }),
  buildThemedIdCard({
    id: 'tpl_id_club_fitness',
    name: 'Gym & Club Membership Card',
    description: 'Bold neon-emerald dark fitness club card with scannable member QR.',
    orientation: 'landscape',
    style: 'pass-badge',
    bg: '#111827',
    headerBg: '#064E3B',
    accent: '#10B981',
    ink: '#FFFFFF',
    muted: '#9CA3AF',
    org: 'PULSE ATHLETIC CLUB',
    orgSub: 'PLATINUM TIER MEMBERSHIP',
    person: 'Rohan Ahmed',
    role: 'PLATINUM MEMBER',
    idCode: 'MEM-77310',
    metaLines: 'Branch: All Metro Clubs\nLocker #412 · Pool & Spa Access\nMember Since: 2025',
    badgeText: '24/7 ACCESS',
  }),
  buildThemedIdCard({
    id: 'tpl_id_tech_rfid',
    name: 'Tech Enterprise RFID Smart Badge',
    description: 'Futuristic cyan & slate office smart badge for software teams.',
    orientation: 'portrait',
    style: 'split-role',
    bg: '#F8FAFC',
    headerBg: '#020617',
    accent: '#38BDF8',
    ink: '#0F172A',
    muted: '#475569',
    org: 'QUANTUM SYSTEMS',
    orgSub: 'ENGINEERING HQ · RFID',
    person: 'Tasnia Rahman',
    role: 'SECURITY ARCHITECT',
    idCode: 'QS-ENG-319',
    metaLines: 'Clearance: Tier 3 Data Center\nTeam: Core Infrastructure\nIssued: Feb 2026',
    badgeText: 'FULL TIME',
  }),
  buildThemedIdCard({
    id: 'tpl_id_logistics',
    name: 'Logistics & Courier Fleet ID',
    description: 'High-contrast amber & charcoal dispatch driver identity badge.',
    orientation: 'landscape',
    style: 'barcode-card',
    bg: '#FFFFFF',
    headerBg: '#1C1917',
    accent: '#F59E0B',
    ink: '#1C1917',
    muted: '#57534E',
    org: 'SWIFTEXPRESS LOGISTICS',
    orgSub: 'AUTHORIZED FLEET OPERATOR',
    person: 'Jahidul Islam',
    role: 'SENIOR ROUTE CAPTAIN',
    idCode: 'FLT-DHK-552',
    metaLines: 'Hub: Central Dispatch Terminal\nLicense Class: Commercial Heavy\nHotline: +880 9612-004400',
    badgeText: 'VERIFIED DRIVER',
  }),
  buildThemedIdCard({
    id: 'tpl_id_bangla_gov',
    name: 'Bangla Official Staff ID (পরিচয়পত্র)',
    description: 'Bilingual Bangla official institution ID card with QR & emergency info.',
    orientation: 'portrait',
    style: 'header-avatar',
    bg: '#FFFDF9',
    headerBg: '#006A4E',
    accent: '#F42A41',
    ink: '#0F172A',
    muted: '#475569',
    org: 'জাতীয় প্রযুক্তি প্রতিষ্ঠান',
    orgSub: 'প্রশাসনিক পরিচয়পত্র · ২০২৬',
    person: 'মোঃ সাইফুল ইসলাম',
    role: 'সহকারী পরিচালক (আইটি)',
    idCode: 'ID: NTI-2026-088',
    metaLines: 'বিভাগ: তথ্য ও যোগাযোগ প্রযুক্তি\nরক্তের গ্রুপ: AB+  |  জরুরি: +৮৮০ ১৭১১-০০১১২২\nমেয়াদ: ডিসেম্বর ২০২৮',
    badgeText: 'অফিশিয়াল কার্ড',
    fontDisplay: 'Noto Sans Bengali',
  }),
];
