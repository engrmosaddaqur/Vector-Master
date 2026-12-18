import { createDefaultStroke, createVectorObject } from '../../engine/documentFactory';
import { VectorObject } from '../../engine/types';
import {
  buildDocFromObjects,
  DesignTemplate,
  NO_STROKE,
  vBadge,
  vCircle,
  vQrMotif,
  vRect,
  vRule,
  vText,
} from '../templateHelpers';

interface CertTheme {
  id: string;
  name: string;
  description: string;
  orientation: 'landscape' | 'portrait';
  style: 'classic-frame' | 'modern-ribbon' | 'dark-tech' | 'crest-arch';
  bg: string;
  accent: string;
  accent2: string;
  ink: string;
  muted: string;
  kicker: string;
  title: string;
  recipient: string;
  citation: string;
  signerLeft: string;
  signerRight: string;
  serial: string;
  fontDisplay?: string;
}

function buildThemedCert(t: CertTheme): DesignTemplate {
  const isLand = t.orientation === 'landscape';
  const w = isLand ? 1123 : 794;
  const h = isLand ? 794 : 1123;
  const disp = t.fontDisplay ?? 'Playfair Display';

  return {
    id: t.id,
    name: t.name,
    category: 'Certificate',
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
          if (t.style === 'modern-ribbon') {
            objs.push(
              vRect(lid, 'Left Accent Ribbon', 0, 0, isLand ? 160 : 96, h, t.accent2),
              vRect(lid, 'Inner Frame Border', isLand ? 190 : 126, 40, w - (isLand ? 230 : 166), h - 80, 'transparent', {
                fill: { type: 'none', color: t.accent },
                stroke: createDefaultStroke({ color: t.accent, width: 2 }),
              })
            );
          } else if (t.style === 'dark-tech') {
            objs.push(
              vRect(lid, 'Outer Neon Border', 32, 32, w - 64, h - 64, 'transparent', {
                fill: { type: 'none', color: t.accent },
                stroke: createDefaultStroke({ color: t.accent, width: 3 }),
                rx: 20,
                ry: 20,
              }),
              vRect(lid, 'Inner Hairline', 48, 48, w - 96, h - 96, 'transparent', {
                fill: { type: 'none', color: t.accent2 },
                stroke: createDefaultStroke({ color: t.accent2, width: 1.5 }),
                rx: 14,
                ry: 14,
              })
            );
          } else {
            objs.push(
              vRect(lid, 'Outer Border', 36, 36, w - 72, h - 72, 'transparent', {
                fill: { type: 'none', color: t.accent },
                stroke: createDefaultStroke({ color: t.accent2, width: 6 }),
              }),
              vRect(lid, 'Inner Border', 52, 52, w - 104, h - 104, 'transparent', {
                fill: { type: 'none', color: t.accent },
                stroke: createDefaultStroke({ color: t.accent, width: 2 }),
              })
            );
          }

          const contentX = t.style === 'modern-ribbon' ? (isLand ? 220 : 150) : 110;
          const contentW = t.style === 'modern-ribbon' ? w - contentX - 70 : w - 220;
          const cy = isLand ? 105 : 170;

          objs.push(
            ...vBadge(lid, 'Cert Badge', contentX + Math.round((contentW - 260) / 2), cy - 32, 260, 34, t.kicker, t.accent, t.style === 'dark-tech' ? '#0F172A' : '#FFFFFF', {
              fontSize: 12,
            }),
            vText(lid, 'Edit Certificate Title', contentX, cy + 28, contentW, 74, t.title, t.accent2 === '#0F172A' || t.style === 'dark-tech' ? t.ink : t.accent2, {
              fontSize: isLand ? 44 : 38,
              fontWeight: 700,
              fontFamily: disp,
              letterSpacing: 2,
              textAlign: 'center',
            }),
            vText(lid, 'Edit Presentation Label', contentX, cy + 126, contentW, 30, 'THIS CREDENTIAL IS PROUDLY AWARDED TO', t.muted, {
              fontSize: 14,
              fontFamily: 'JetBrains Mono',
              letterSpacing: 3,
              textAlign: 'center',
            }),
            vText(lid, 'Edit Recipient Name', contentX, cy + 186, contentW, 86, t.recipient, t.ink, {
              fontSize: isLand ? 58 : 48,
              fontWeight: 700,
              fontFamily: disp,
              textAlign: 'center',
            }),
            vRule(lid, 'Name Underline', contentX + Math.round(contentW * 0.2), cy + 278, Math.round(contentW * 0.6), 2, t.accent),
            vText(lid, 'Edit Citation Body', contentX + 20, cy + 310, contentW - 40, 110, t.citation, t.muted, {
              fontSize: isLand ? 20 : 19,
              fontFamily: 'Lora',
              lineHeight: 1.55,
              textAlign: 'center',
            }),
            createVectorObject('star', lid, {
              name: 'Official Seal',
              x: contentX + Math.round(contentW / 2 - 54),
              y: h - (isLand ? 205 : 275),
              width: 108,
              height: 108,
              spikes: 14,
              innerRadiusRatio: 0.78,
              fill: { type: 'solid', color: t.accent },
              stroke: createDefaultStroke({ color: t.accent2, width: 2.5 }),
            }),
            vRule(lid, 'Signature Line Left', contentX, h - 148, 220, 2, t.ink, 0.35),
            vText(lid, 'Edit Signer Left', contentX, h - 134, 220, 48, t.signerLeft, t.muted, {
              fontSize: 14,
              fontFamily: 'DM Sans',
              textAlign: 'center',
              lineHeight: 1.4,
            }),
            vRule(lid, 'Signature Line Right', contentX + contentW - 220, h - 148, 220, 2, t.ink, 0.35),
            vText(lid, 'Edit Signer Right', contentX + contentW - 220, h - 134, 220, 48, t.signerRight, t.muted, {
              fontSize: 14,
              fontFamily: 'DM Sans',
              textAlign: 'center',
              lineHeight: 1.4,
            }),
            vText(lid, 'Edit Verify Serial', contentX, h - 66, contentW, 24, t.serial, t.muted, {
              fontSize: 11,
              fontFamily: 'JetBrains Mono',
              textAlign: 'center',
            })
          );
          return objs;
        },
        'CMYK'
      ),
  };
}

export const CERTIFICATES_PACK: DesignTemplate[] = [
  // Preserve legacy ID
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
        vRect(lid, 'Outer Border', 36, 36, 1051, 722, 'transparent', {
          fill: { type: 'none', color: '#78350F' },
          stroke: createDefaultStroke({ color: '#78350F', width: 6 }),
        }),
        vRect(lid, 'Inner Border', 52, 52, 1019, 690, 'transparent', {
          fill: { type: 'none', color: '#D97706' },
          stroke: createDefaultStroke({ color: '#D97706', width: 2 }),
        }),
        vText(lid, 'Edit Header', 120, 120, 883, 64, 'CERTIFICATE OF EXCELLENCE', '#78350F', {
          fontFamily: 'Playfair Display',
          fontSize: 44,
          fontWeight: 700,
          letterSpacing: 3,
          textAlign: 'center',
        }),
        vText(lid, 'Edit Presented To', 120, 225, 883, 34, 'PROUDLY PRESENTED TO', '#92400E', {
          fontFamily: 'DM Sans',
          fontSize: 16,
          fontWeight: 600,
          letterSpacing: 4,
          textAlign: 'center',
        }),
        vText(lid, 'Edit Recipient', 120, 290, 883, 84, 'Tanvir Ahmed', '#111827', {
          fontFamily: 'Playfair Display',
          fontSize: 64,
          fontWeight: 700,
          textAlign: 'center',
        }),
        vText(
          lid,
          'Edit Citation',
          180,
          410,
          763,
          80,
          'In recognition of outstanding mastery in vector illustration and creative craftsmanship.',
          '#4B5563',
          { fontFamily: 'Lora', fontSize: 22, fontWeight: 400, lineHeight: 1.5, textAlign: 'center' }
        ),
        createVectorObject('star', lid, {
          name: 'Gold Seal',
          x: 501,
          y: 535,
          width: 120,
          height: 120,
          spikes: 12,
          innerRadiusRatio: 0.78,
          fill: { type: 'solid', color: '#D97706' },
          stroke: createDefaultStroke({ color: '#78350F', width: 3 }),
        }),
      ]),
  },
  buildThemedCert({
    id: 'tpl_cert_graduation_diploma',
    name: 'University Graduation Diploma',
    description: 'Formal vertical university degree & honors diploma certificate.',
    orientation: 'portrait',
    style: 'classic-frame',
    bg: '#FFFEF7',
    accent: '#D97706',
    accent2: '#1E3A8A',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'CLASS OF 2026 · HONORS',
    title: 'ACADEMIC DIPLOMA',
    recipient: 'Nusrat Jahan',
    citation: 'Having fulfilled all academic requirements for the Bachelor of Science in Computer Science with First-Class Honors.',
    signerLeft: 'Dr. M. Rahman\nDean of Engineering',
    signerRight: 'Prof. S. Karim\nVice Chancellor',
    serial: 'CREDENTIAL ID: MU-2026-88412 · VERIFIED',
  }),
  buildThemedCert({
    id: 'tpl_cert_modern_workshop',
    name: 'Modern Workshop Completion Certificate',
    description: 'Contemporary split-ribbon landscape training completion certificate.',
    orientation: 'landscape',
    style: 'modern-ribbon',
    bg: '#FFFFFF',
    accent: '#0EA5E9',
    accent2: '#0F172A',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'CERTIFIED GRADUATE',
    title: 'COURSE COMPLETION',
    recipient: 'Farhan Sadik',
    citation: 'Successfully completed 48 hours of intensive studio training in Digital Vector Systems, Print Prepress & UI Design.',
    signerLeft: 'Ariana Sultana\nLead Instructor',
    signerRight: 'Zayed Mahmud\nProgram Director',
    serial: 'CERT #VM-2026-0912 · ISSUED DEC 2026',
    fontDisplay: 'Plus Jakarta Sans',
  }),
  buildThemedCert({
    id: 'tpl_cert_hackathon_dark',
    name: 'Hackathon & Tech Award (Dark Edition)',
    description: 'Futuristic dark-mode cyber cyan winner certificate for tech challenges.',
    orientation: 'landscape',
    style: 'dark-tech',
    bg: '#090D16',
    accent: '#38BDF8',
    accent2: '#818CF8',
    ink: '#F8FAFC',
    muted: '#94A3B8',
    kicker: 'FIRST PLACE WINNER',
    title: 'GLOBAL AI HACKATHON',
    recipient: 'Team Quantum',
    citation: 'Awarded First Prize overall among 240+ engineering teams for shipping an accessible real-time assistive platform.',
    signerLeft: 'Tariq Hassan\nChief Judge',
    signerRight: 'Nadia Chowdhury\nSummit Chair',
    serial: 'HASH VERIFIED: 0x9F82-HACK-2026',
    fontDisplay: 'Outfit',
  }),
  buildThemedCert({
    id: 'tpl_cert_employee_month',
    name: 'Employee of the Month Recognition',
    description: 'Clean emerald & slate HR staff appreciation certificate.',
    orientation: 'landscape',
    style: 'modern-ribbon',
    bg: '#ECFDF5',
    accent: '#10B981',
    accent2: '#064E3B',
    ink: '#064E3B',
    muted: '#334155',
    kicker: 'EMPLOYEE SPOTLIGHT · DEC 2026',
    title: 'STAR PERFORMER AWARD',
    recipient: 'Rafiul Islam',
    citation: 'In grateful appreciation of exemplary leadership, cross-team collaboration, and dedication to craft.',
    signerLeft: 'People Operations\nHR Director',
    signerRight: 'Chief Executive\nNorthstar Ltd.',
    serial: 'HR-REC-2026-12 · EXCELLENCE SERIES',
    fontDisplay: 'Plus Jakarta Sans',
  }),
  buildThemedCert({
    id: 'tpl_cert_corporate_appreciation',
    name: 'Corporate Partnership & Speaker Award',
    description: 'Royal burgundy & gold frame certificate of appreciation.',
    orientation: 'landscape',
    style: 'classic-frame',
    bg: '#FFFBF7',
    accent: '#E11D48',
    accent2: '#881337',
    ink: '#18181B',
    muted: '#52525B',
    kicker: 'KEYNOTE APPRECIATION',
    title: 'CERTIFICATE OF GRATITUDE',
    recipient: 'Sadia Chowdhury',
    citation: 'For sharing inspiring insights as Featured Speaker at the Annual Asia Creative & Engineering Summit 2026.',
    signerLeft: 'Organizer Chair\nDesign Forum',
    signerRight: 'Managing Partner\nForum Hosts',
    serial: 'SPEAKER BADGE #SPK-2026-044',
  }),
  buildThemedCert({
    id: 'tpl_cert_sports_championship',
    name: 'Sports Championship Merit Certificate',
    description: 'Energetic amber & obsidian athletic tournament certificate.',
    orientation: 'landscape',
    style: 'modern-ribbon',
    bg: '#F8FAFC',
    accent: '#F59E0B',
    accent2: '#18181B',
    ink: '#09090B',
    muted: '#52525B',
    kicker: 'INTER-CLUB TOURNAMENT',
    title: 'CHAMPIONSHIP MERIT',
    recipient: 'Ayaan Karim',
    citation: 'Awarded Gold Medal honors in Men Singles Badminton Finals demonstrating fairness and athletic spirit.',
    signerLeft: 'Tournament Referee\nAthletic Board',
    signerRight: 'Club President\nMetro Sports',
    serial: 'ATH-2026-GOLD-101',
    fontDisplay: 'Oswald',
  }),
  buildThemedCert({
    id: 'tpl_cert_iso_compliance',
    name: 'Quality & Safety Compliance Certificate',
    description: 'Authoritative vertical compliance & ISO audit verification certificate.',
    orientation: 'portrait',
    style: 'classic-frame',
    bg: '#FFFFFF',
    accent: '#0284C7',
    accent2: '#0F172A',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'ISO-STYLE QUALITY AUDIT',
    title: 'COMPLIANCE VERIFIED',
    recipient: 'Apex Manufacturing',
    citation: 'Certified to have passed 2026 Annual Facility Safety, Environmental Stewardship, and Digital QA Audits.',
    signerLeft: 'Lead Auditor\nQA Registry',
    signerRight: 'Compliance Head\nBoard Seal',
    serial: 'REG-CERT-9001-2026-BD',
    fontDisplay: 'Plus Jakarta Sans',
  }),
  buildThemedCert({
    id: 'tpl_cert_bootcamp_violet',
    name: 'Design & Coding Bootcamp Certificate',
    description: 'Contemporary violet ribbon certificate for UX, React & product bootcamps.',
    orientation: 'landscape',
    style: 'modern-ribbon',
    bg: '#FAF5FF',
    accent: '#8B5CF6',
    accent2: '#2E1065',
    ink: '#1E1B4B',
    muted: '#4C1D95',
    kicker: 'FELLOWSHIP COHORT 12',
    title: 'HONORS CERTIFICATION',
    recipient: 'Maliha Tabassum',
    citation: 'Completed the 16-week Full-Stack Product Engineering & Vector UI Capstone with Distinction.',
    signerLeft: 'Lead Mentor\nEngineering',
    signerRight: 'Academic Dean\nCohort Labs',
    serial: 'VERIFY AT FELLOWS.DEV/2026-412',
    fontDisplay: 'Outfit',
  }),
  buildThemedCert({
    id: 'tpl_cert_bangla_honor',
    name: 'Bangla Honor Certificate (সম্মাননা সনদ)',
    description: 'Formal Bangla cultural & academic honor certificate ready to edit.',
    orientation: 'landscape',
    style: 'classic-frame',
    bg: '#FFFDF6',
    accent: '#006A4E',
    accent2: '#F42A41',
    ink: '#0F172A',
    muted: '#475569',
    kicker: 'বার্ষিক সম্মাননা ২০২৬',
    title: 'সম্মাননা ও কৃতিত্ব সনদ',
    recipient: 'তাসনিয়া রহমান',
    citation: 'সৃজনশীল গ্রাফিক ডিজাইন ও ডিজিটাল শিল্পকলা প্রতিযোগিতায় অসামান্য মেধা ও দক্ষতার স্বীকৃতিস্বরূপ এই সম্মাননা সনদ প্রদান করা হলো।',
    signerLeft: 'আহ্বায়ক\nউৎসব পরিষদ',
    signerRight: 'সভাপতি\nসৃজন একাডেমি',
    serial: 'সনদ নং: ২০২৬-ঢা-১০৮২',
    fontDisplay: 'Noto Sans Bengali',
  }),
];

interface StationeryTheme {
  id: string;
  name: string;
  description: string;
  docType: 'invoice' | 'letterhead' | 'quotation' | 'resume' | 'envelope' | 'proposal' | 'agenda' | 'receipt';
  width: number;
  height: number;
  bg: string;
  accent: string;
  dark: string;
  brand: string;
  title: string;
  metaLeft: string;
  metaRight: string;
  bodyHeading: string;
  rows: Array<[string, string, string]>;
  totalLabel?: string;
  totalValue?: string;
  footer: string;
}

function buildStationery(t: StationeryTheme): DesignTemplate {
  const { width: w, height: h } = t;
  return {
    id: t.id,
    name: t.name,
    category: 'Invoice & Stationery',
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
          if (t.docType === 'envelope') {
            // DL Envelope (832 x 396)
            return [
              vRect(lid, 'Top Edge Accent', 0, 0, w, 12, t.accent),
              vCircle(lid, 'Brand Monogram Dot', 52, 46, 52, t.dark),
              vText(lid, 'Edit Sender Brand', 120, 48, 360, 28, t.brand, t.dark, { fontSize: 18, fontWeight: 700 }),
              vText(lid, 'Edit Return Address', 120, 78, 360, 44, t.metaLeft, '#64748B', { fontSize: 12, fontFamily: 'DM Sans', lineHeight: 1.45 }),
              vRect(lid, 'Stamp Guide Box', w - 126, 44, 78, 88, '#F8FAFC', {
                rx: 8,
                ry: 8,
                stroke: createDefaultStroke({ color: '#CBD5E1', width: 2, dashArray: [5, 4] }),
              }),
              vText(lid, 'Edit Recipient Block', Math.round(w * 0.4), Math.round(h * 0.5), 420, 120, t.metaRight, t.dark, {
                fontSize: 18,
                fontFamily: 'DM Sans',
                lineHeight: 1.6,
              }),
              vText(lid, 'Edit Footer Strip', 52, h - 42, w - 104, 24, t.footer, '#64748B', { fontSize: 11, fontFamily: 'JetBrains Mono' }),
            ];
          }

          if (t.docType === 'letterhead') {
            return [
              vRect(lid, 'Top Brand Bar', 0, 0, w, 24, t.dark),
              vRect(lid, 'Accent Highlight', 0, 24, 240, 8, t.accent),
              vText(lid, 'Edit Company Wordmark', 64, 68, 420, 44, t.brand, t.dark, { fontSize: 28, fontWeight: 700 }),
              vText(lid, 'Edit Company Info', w - 320, 68, 256, 70, t.metaRight, '#64748B', {
                fontSize: 13,
                fontFamily: 'DM Sans',
                textAlign: 'right',
                lineHeight: 1.5,
              }),
              vRule(lid, 'Header Divider', 64, 152, w - 128, 2, t.dark, 0.12),
              vText(lid, 'Edit Date & Recipient', 64, 198, 480, 110, t.metaLeft, '#334155', {
                fontSize: 16,
                fontFamily: 'DM Sans',
                lineHeight: 1.65,
              }),
              vText(lid, 'Edit Subject Line', 64, 340, w - 128, 36, t.bodyHeading, t.dark, {
                fontSize: 22,
                fontWeight: 700,
              }),
              vText(
                lid,
                'Edit Letter Content',
                64,
                404,
                w - 128,
                440,
                t.rows.map((r) => `${r[0]} — ${r[1]}`).join('\n\n'),
                '#334155',
                { fontSize: 16, fontFamily: 'DM Sans', lineHeight: 1.75 }
              ),
              vRect(lid, 'Footer Band', 0, h - 78, w, 78, '#F8FAFC'),
              vRule(lid, 'Footer Accent Rule', 0, h - 78, w, 3, t.accent),
              vText(lid, 'Edit Footer Contact', 64, h - 50, w - 128, 26, t.footer, '#475569', {
                fontSize: 13,
                fontFamily: 'JetBrains Mono',
                textAlign: 'center',
              }),
            ];
          }

          if (t.docType === 'proposal') {
            return [
              vRect(lid, 'Proposal Cover Band', 0, 0, w, 460, t.dark),
              vRect(lid, 'Accent Block', 64, 88, 72, 12, t.accent, { rx: 6, ry: 6 }),
              vText(lid, 'Edit Studio Brand', 64, 122, 520, 34, t.brand, t.accent, {
                fontSize: 18,
                fontFamily: 'JetBrains Mono',
                letterSpacing: 3,
              }),
              vText(lid, 'Edit Proposal Headline', 64, 184, w - 128, 170, t.title, '#FFFFFF', {
                fontSize: 54,
                fontWeight: 700,
                lineHeight: 1.12,
              }),
              vText(lid, 'Edit Prepared For Block', 64, 530, 320, 140, t.metaLeft, t.dark, {
                fontSize: 17,
                fontFamily: 'DM Sans',
                lineHeight: 1.65,
              }),
              vText(lid, 'Edit Scope Dates Block', 420, 530, 310, 140, t.metaRight, '#475569', {
                fontSize: 17,
                fontFamily: 'DM Sans',
                lineHeight: 1.65,
              }),
              ...t.rows.flatMap(([k, v, d], idx) => {
                const ry = 720 + idx * 94;
                return [
                  vRect(lid, `Scope Box ${idx + 1}`, 64, ry, w - 128, 74, '#F8FAFC', {
                    rx: 12,
                    ry: 12,
                    stroke: createDefaultStroke({ color: t.accent, width: 1.5 }),
                  }),
                  vText(lid, `Edit Scope Row ${idx + 1}`, 88, ry + 22, 460, 30, `${k} — ${v}`, t.dark, { fontSize: 17, fontWeight: 700 }),
                  vText(lid, `Edit Scope Value ${idx + 1}`, w - 230, ry + 22, 140, 30, d, t.accent, {
                    fontSize: 17,
                    fontFamily: 'JetBrains Mono',
                    textAlign: 'right',
                  }),
                ];
              }),
              vText(lid, 'Edit Proposal Footer', 64, h - 68, w - 128, 28, t.footer, '#64748B', {
                fontSize: 13,
                fontFamily: 'JetBrains Mono',
              }),
            ];
          }

          // Structured Invoice / Quotation / Receipt / Resume / Agenda Table Layout (A4 794x1123)
          const objs: VectorObject[] = [
            vRect(lid, 'Top Banner Strip', 0, 0, w, 176, t.dark),
            vText(lid, 'Edit Doc Type Title', 56, 46, 360, 54, t.title, '#FFFFFF', {
              fontSize: 38,
              fontWeight: 700,
              letterSpacing: 1.5,
            }),
            vText(lid, 'Edit Brand Subtitle', 56, 108, 360, 28, t.brand, t.accent, {
              fontSize: 16,
              fontFamily: 'JetBrains Mono',
            }),
            vText(lid, 'Edit Right Reference', w - 340, 52, 284, 86, t.metaRight, '#E2E8F0', {
              fontSize: 14,
              fontFamily: 'JetBrains Mono',
              textAlign: 'right',
              lineHeight: 1.6,
            }),
            vText(lid, 'Edit Bill To / Profile Info', 56, 212, w - 260, 128, t.metaLeft, t.dark, {
              fontSize: 16,
              fontFamily: 'DM Sans',
              lineHeight: 1.6,
            }),
            ...vQrMotif(lid, 'Payment / Contact QR', w - 170, 206, 114, t.dark, '#FFFFFF'),
            vRect(lid, 'Table Header Bar', 56, 370, w - 112, 46, t.accent, { rx: 8, ry: 8 }),
            vText(lid, 'Edit Table Header', 76, 382, w - 152, 24, t.bodyHeading, '#FFFFFF', {
              fontSize: 13,
              fontFamily: 'JetBrains Mono',
              letterSpacing: 1.5,
            }),
          ];

          t.rows.forEach(([colA, colB, colC], idx) => {
            const ry = 434 + idx * 88;
            objs.push(
              vRect(lid, `Line Item ${idx + 1}`, 56, ry, w - 112, 74, idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF', {
                rx: 8,
                ry: 8,
                stroke: createDefaultStroke({ color: '#E2E8F0', width: 1.5 }),
              }),
              vText(lid, `Edit Row Title ${idx + 1}`, 76, ry + 14, 380, 26, colA, t.dark, { fontSize: 16, fontWeight: 700 }),
              vText(lid, `Edit Row Desc ${idx + 1}`, 76, ry + 42, 420, 22, colB, '#64748B', { fontSize: 13, fontFamily: 'DM Sans' }),
              vText(lid, `Edit Row Value ${idx + 1}`, w - 226, ry + 22, 150, 28, colC, t.dark, {
                fontSize: 17,
                fontFamily: 'JetBrains Mono',
                textAlign: 'right',
              })
            );
          });

          if (t.totalLabel && t.totalValue) {
            const ty = 816;
            objs.push(
              vRect(lid, 'Summary Total Box', w - 356, ty, 300, 96, t.dark, { rx: 14, ry: 14 }),
              vText(lid, 'Edit Total Label', w - 332, ty + 18, 252, 22, t.totalLabel, t.accent, {
                fontSize: 12,
                fontFamily: 'JetBrains Mono',
                letterSpacing: 1.5,
              }),
              vText(lid, 'Edit Total Amount', w - 332, ty + 46, 252, 36, t.totalValue, '#FFFFFF', {
                fontSize: 28,
                fontWeight: 700,
                fontFamily: 'JetBrains Mono',
              })
            );
          }

          objs.push(
            vRule(lid, 'Bottom Divider', 56, h - 122, w - 112, 2, t.dark, 0.14),
            vText(lid, 'Edit Footer Payment Note', 56, h - 98, w - 112, 54, t.footer, '#475569', {
              fontSize: 14,
              fontFamily: 'DM Sans',
              lineHeight: 1.55,
            })
          );
          return objs;
        },
        'CMYK'
      ),
  };
}

export const STATIONERY_PACK: DesignTemplate[] = [
  buildStationery({
    id: 'tpl_stat_invoice_modern',
    name: 'Modern Agency Invoice (A4)',
    description: 'Editable itemized agency invoice with QR payment link & summary box.',
    docType: 'invoice',
    width: 794,
    height: 1123,
    bg: '#FFFFFF',
    accent: '#0EA5E9',
    dark: '#0F172A',
    brand: 'VECTOR MASTER STUDIO',
    title: 'INVOICE',
    metaLeft: 'BILL TO:\nApex Enterprise Ltd.\n42 Gulshan Avenue, Dhaka 1212\naccounts@apex.co',
    metaRight: 'INVOICE #: INV-2026-0148\nISSUE DATE: 18 DEC 2026\nDUE DATE: 02 JAN 2027',
    bodyHeading: 'DESCRIPTION                                            AMOUNT',
    rows: [
      ['Brand Identity & Logo System', 'Primary marks, CMYK print pack & guidelines PDF', '$1,800.00'],
      ['Product Catalog Booklet (24 Pages)', 'Editorial layout, typography & press export', '$1,450.00'],
      ['Roll-Up & Booth Banner Kit', 'Large-format CMYK production vector masters', '$650.00'],
      ['Social Launch Templates (15 Assets)', 'Editable Instagram, LinkedIn & YouTube kit', '$500.00'],
    ],
    totalLabel: 'TOTAL AMOUNT DUE (USD)',
    totalValue: '$4,400.00',
    footer: 'Bank Wire / SWIFT: APEXBDDH · Account: 0102-884412-001\nThank you for your business. Questions? billing@vectormaster.studio',
  }),
  buildStationery({
    id: 'tpl_stat_letterhead_a4',
    name: 'Executive Corporate Letterhead (A4)',
    description: 'Clean A4 official letterhead with header strip, body frame & footer.',
    docType: 'letterhead',
    width: 794,
    height: 1123,
    bg: '#FFFFFF',
    accent: '#2563EB',
    dark: '#0F172A',
    brand: 'NORTHSTAR SYSTEMS',
    title: 'OFFICIAL LETTERHEAD',
    metaLeft: 'Date: December 18, 2026\nTo: Managing Director\nHorizon Ventures Group, Dhaka',
    metaRight: 'Level 14, Northstar Tower\nGulshan 1, Dhaka 1212\nhello@northstar.co · +880 1700-112233',
    bodyHeading: 'RE: Strategic Partnership & Annual Service Agreement 2027',
    rows: [
      ['Dear Partner,', 'Following our executive review meeting, please find enclosed the finalized milestone schedule and technical deliverables for Q1–Q4 2027.', ''],
      ['Scope Overview:', 'Our dedicated product, infrastructure, and vector design teams will provide continuous delivery sprints, monthly KPI reviews, and 24/7 SLA monitoring.', ''],
      ['Sincerely,', 'Mosaddaq Rahman — Chief Executive Officer, Northstar Systems Ltd.', ''],
    ],
    footer: 'NORTHSTAR SYSTEMS LTD. · REG #C-148820 · WWW.NORTHSTAR.CO',
  }),
  buildStationery({
    id: 'tpl_stat_quotation_sheet',
    name: 'Commercial Quotation / Estimate Sheet',
    description: 'Structured price quotation & cost breakdown sheet ready for clients.',
    docType: 'quotation',
    width: 794,
    height: 1123,
    bg: '#FFFFFF',
    accent: '#10B981',
    dark: '#064E3B',
    brand: 'APEX PRINT & DESIGN',
    title: 'QUOTATION',
    metaLeft: 'PREPARED FOR:\nGreenfield Foods Ltd.\nPlot 8, Tejgaon Industrial Area\nprocurement@greenfield.bd',
    metaRight: 'QUOTE #: QT-2026-883\nVALID UNTIL: 15 JAN 2027\nTERMS: 50% ADVANCE',
    bodyHeading: 'LINE ITEM & SPECIFICATION                              ESTIMATE',
    rows: [
      ['Packaging Box Die-Cut Printing (5,000 pcs)', '350 GSM Art Card · Matte Lamination + Spot UV', '$2,100.00'],
      ['Tri-Fold Product Brochures (2,000 pcs)', '170 GSM Gloss Art Paper · Full CMYK Double Side', '$480.00'],
      ['Corporate Visiting Cards (10 Boxes)', '400 GSM Velvet Touch · Raised Gold Foil Logo', '$160.00'],
      ['PVC Staff ID Cards & Lanyards (100 Sets)', 'CR80 Smart Card + Custom Sublimation Lanyard', '$320.00'],
    ],
    totalLabel: 'ESTIMATED TOTAL (INCL. TAX)',
    totalValue: '$3,060.00',
    footer: 'Production lead time: 7 working days upon final artwork approval.\nApex Print & Design · print@apexdesign.co',
  }),
  buildStationery({
    id: 'tpl_stat_resume_cv',
    name: 'Modern Editorial Resume / CV (A4)',
    description: 'Clean structured A4 career resume with summary, experience & education blocks.',
    docType: 'resume',
    width: 794,
    height: 1123,
    bg: '#FFFFFF',
    accent: '#4F46E5',
    dark: '#1E1B4B',
    brand: 'SENIOR PRODUCT & GRAPHIC DESIGNER',
    title: 'ARIANA SULTANA',
    metaLeft: 'PROFILE SUMMARY:\n8+ years crafting design systems, vector illustrations,\nbrand identities, and cross-platform web/mobile interfaces.',
    metaRight: 'ariana@designmail.co\n+880 1711-009988\ndhaka · portfolio.ariana.design',
    bodyHeading: 'EXPERIENCE & EDUCATION                                 TIMELINE',
    rows: [
      ['Lead Visual Designer — Kinetic Studio', 'Led 12-designer brand & print packaging practice globally', '2023 – NOW'],
      ['Senior UI/UX Designer — Orbital Tech', 'Shipped cross-platform SaaS design system (400+ tokens)', '2020 – 2023'],
      ['Graphic & Print Specialist — Prism House', 'Delivered 100+ commercial brochures, packaging & cards', '2018 – 2020'],
      ['B.F.A. in Graphic Design — Dhaka University', 'Graduated Dean Honor List · Vector Typography Focus', '2014 – 2018'],
    ],
    totalLabel: 'CORE TOOLKIT & SKILLS',
    totalValue: 'VECTOR · UI/UX · PRINT',
    footer: 'References & complete vector portfolio available via QR code above.',
  }),
  buildStationery({
    id: 'tpl_stat_receipt_voucher',
    name: 'Official Payment Receipt Voucher',
    description: 'Crisp payment confirmation & cash receipt voucher for studios & retail.',
    docType: 'receipt',
    width: 794,
    height: 1123,
    bg: '#FFFFFF',
    accent: '#0284C7',
    dark: '#0C4A6E',
    brand: 'HORIZON SERVICES LTD.',
    title: 'RECEIPT',
    metaLeft: 'RECEIVED FROM:\nDr. Mahmud Hasan\nCrescent Medical Diagnostic Center',
    metaRight: 'RECEIPT #: RCP-9942\nDATE: 18 DEC 2026\nMETHOD: BANK TRANSFER',
    bodyHeading: 'PAYMENT BREAKDOWN                                      PAID',
    rows: [
      ['Annual Maintenance Contract — Q4', 'Full server backup, SLA support & patching', '$900.00'],
      ['Clinic Brochures & Patient ID Print Run', 'Delivered Dec 14, 2026 · Signed Delivery Note #41', '$350.00'],
      ['Custom SSL & Domain Renewal (2 Years)', 'carewell.org + portal subdomain certificates', '$120.00'],
      ['Priority Emergency On-Site Support', '2 hours technician calibration', '$80.00'],
    ],
    totalLabel: 'TOTAL PAID IN FULL',
    totalValue: '$1,450.00',
    footer: 'Authorized Signature: Accounts Desk · This is an electronically verifiable vector receipt.',
  }),
  buildStationery({
    id: 'tpl_stat_envelope_dl',
    name: 'Corporate DL Envelope (220×110 mm)',
    description: 'Print-ready standard DL business windowless envelope with return & stamp box.',
    docType: 'envelope',
    width: 832,
    height: 416,
    bg: '#FFFFFF',
    accent: '#0EA5E9',
    dark: '#0F172A',
    brand: 'VECTOR MASTER STUDIO',
    title: 'DL ENVELOPE',
    metaLeft: 'Level 8, Creative Tower, Banani\nDhaka 1213 · hello@vectormaster.studio',
    metaRight: 'ATTN: EXECUTIVE DIRECTOR\nORBITAL TECHNOLOGIES LTD.\nPLOT 19, GULSHAN AVENUE\nDHAKA 1212, BANGLADESH',
    bodyHeading: '',
    rows: [],
    footer: 'CONFIDENTIAL COMMERCIAL CORRESPONDENCE · WWW.VECTORMASTER.STUDIO',
  }),
  buildStationery({
    id: 'tpl_stat_proposal_cover',
    name: 'Client Project Proposal Cover (A4)',
    description: 'Bold executive A4 project proposal cover sheet with milestone preview.',
    docType: 'proposal',
    width: 794,
    height: 1123,
    bg: '#FFFFFF',
    accent: '#F59E0B',
    dark: '#0F172A',
    brand: 'ORBITAL STRATEGY PARTNERS',
    title: 'DIGITAL\nREBRAND &\nPLATFORM\nPROPOSAL',
    metaLeft: 'PREPARED FOR:\nApex Holdings Group\nAttn: Board of Directors',
    metaRight: 'PROPOSAL ID: PRP-2026-19\nSUBMITTED: 18 DEC 2026\nTIMELINE: 10 WEEKS',
    bodyHeading: 'PHASE BREAKDOWN',
    rows: [
      ['Phase 01: Brand Audit & Architecture', 'Weeks 1–2 · Stakeholder Workshops', '$3,200'],
      ['Phase 02: Complete Visual System', 'Weeks 3–6 · Print + Digital Kits', '$5,800'],
      ['Phase 03: Launch & QA Rollout', 'Weeks 7–10 · Web & Packaging', '$4,000'],
    ],
    footer: 'CONFIDENTIAL PROPOSAL · PREPARED BY ORBITAL STRATEGY PARTNERS',
  }),
  buildStationery({
    id: 'tpl_stat_meeting_agenda',
    name: 'Executive Board Meeting Agenda (A4)',
    description: 'Clean structured meeting agenda & action-item tracker sheet.',
    docType: 'agenda',
    width: 794,
    height: 1123,
    bg: '#FFFFFF',
    accent: '#6366F1',
    dark: '#0F172A',
    brand: 'QUARTERLY LEADERSHIP SYNC',
    title: 'AGENDA',
    metaLeft: 'MEETING DETAILS:\nBoardroom A & Zoom Link #884-120\nChair: Zayed Mahmud  |  Notes: Nadia Rahman',
    metaRight: 'DATE: 22 DEC 2026\nTIME: 10:00 – 11:30 AM\nQUARTER: Q4 REVIEW',
    bodyHeading: 'SESSION TOPICS & PRESENTER                             DURATION',
    rows: [
      ['01. Q4 Revenue & Export Growth Review', 'Presented by Chief Financial Officer', '20 MIN'],
      ['02. 2027 Product Roadmap & Android/Win Releases', 'Presented by Head of Engineering', '25 MIN'],
      ['03. Regional Partner & Reseller Program', 'Presented by VP Partnerships', '20 MIN'],
      ['04. Hiring Plan & Action Item Sign-Off', 'All Department Leads · Open Q&A', '25 MIN'],
    ],
    totalLabel: 'TOTAL SESSION TIME',
    totalValue: '90 MINUTES',
    footer: 'Please review pre-read KPI packet 24 hours prior to kickoff.',
  }),
  buildStationery({
    id: 'tpl_stat_purchase_order',
    name: 'Official Purchase Order (PO) Form',
    description: 'Standard B2B vendor purchase order with SKU quantities and totals.',
    docType: 'invoice',
    width: 794,
    height: 1123,
    bg: '#FFFFFF',
    accent: '#EA580C',
    dark: '#1C1917',
    brand: 'TITAN MANUFACTURING',
    title: 'PURCHASE ORDER',
    metaLeft: 'VENDOR:\nMetro Paper & Packaging Mills\nIndustrial Estate Plot 4, Gazipur',
    metaRight: 'PO #: PO-2026-4410\nORDER DATE: 18 DEC 2026\nDELIVERY: 28 DEC 2026',
    bodyHeading: 'SKU / MATERIAL DESCRIPTION                             LINE TOTAL',
    rows: [
      ['A4 Offset Uncoated 120 GSM Paper (50 Reams)', 'Lot #OP-120 · Bright White FSC Certified', '$450.00'],
      ['350 GSM Coated Art Card Sheets (20,000 pcs)', 'Size 23×36 in · High-gloss archival finish', '$1,600.00'],
      ['CMYK Archival Process Ink Drums (4 Colors)', 'Cyan, Magenta, Yellow, Key Black · 20kg each', '$780.00'],
      ['Matte Thermal Lamination Film Rolls (12 Rolls)', '30 Micron · Anti-scuff commercial grade', '$360.00'],
    ],
    totalLabel: 'AUTHORIZED PO VALUE',
    totalValue: '$3,190.00',
    footer: 'Deliver to Warehouse Dock 3 · Reference PO-2026-4410 on all packing slips.',
  }),
  buildStationery({
    id: 'tpl_stat_freelance_minimal',
    name: 'Minimal Freelancer Invoice (Dark Slate)',
    description: 'Crisp minimalist consultant billing invoice for solo designers & developers.',
    docType: 'invoice',
    width: 794,
    height: 1123,
    bg: '#FAFAFA',
    accent: '#18181B',
    dark: '#09090B',
    brand: 'SHORON STUDIO · CONSULTING',
    title: 'BILLING',
    metaLeft: 'CLIENT:\nNexus Cloud Systems\nSeattle, WA · ap@nexuscloud.dev',
    metaRight: 'INV-042 · DEC 2026\nSTATUS: DUE ON RECEIPT\nNET TERMS: 7 DAYS',
    bodyHeading: 'DELIVERABLE & HOURS                                    FEE',
    rows: [
      ['Vector Iconography Pack (64 Custom Icons)', '2px consistent stroke grid + SVG sprites', '$960.00'],
      ['Dark & Light Dashboard UI Wireframes', 'Figma + Vector Master layered masterboards', '$1,200.00'],
      ['Interactive Prototype & Handoff Specs', 'Spacing tokens, typography & CSS variables', '$540.00'],
      ['Expedited Weekend Delivery Revision', 'Same-day turnaround', '$200.00'],
    ],
    totalLabel: 'BALANCE DUE (USD)',
    totalValue: '$2,900.00',
    footer: 'Pay via Wise / Stripe / PayPal: shoron@shoronart.design',
  }),
];
