import { createDefaultFill, createDefaultStroke, createVectorObject } from '../../engine/documentFactory';
import { VectorObject } from '../../engine/types';
import {
  buildDocFromObjects,
  buildMultiArtboardDoc,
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

interface VisitingCardTheme {
  id: string;
  name: string;
  description: string;
  layout:
    | 'sidebar'
    | 'minimal-center'
    | 'diagonal-sash'
    | 'dark-bento'
    | 'luxury-frame'
    | 'split-qr'
    | 'ribbon-corner'
    | 'swiss-grid'
    | 'arch-badge'
    | 'two-sided'
    | 'wave-footer';
  width?: number;
  height?: number;
  bg: string;
  panel: string;
  accent: string;
  accent2: string;
  ink: string;
  muted: string;
  monogram: string;
  company: string;
  person: string;
  role: string;
  contact: string;
  website: string;
  fontDisplay?: string;
  fontBody?: string;
}

function buildThemedVisitingCard(t: VisitingCardTheme): DesignTemplate {
  const w = t.width ?? 1050;
  const h = t.height ?? 600;
  const disp = t.fontDisplay ?? 'Plus Jakarta Sans';
  const body = t.fontBody ?? 'DM Sans';

  return {
    id: t.id,
    name: t.name,
    category: 'Visiting Card',
    width: w,
    height: h,
    accentColor: t.accent,
    description: t.description,
    artboards: t.layout === 'two-sided' ? 2 : 1,
    build: () => {
      if (t.layout === 'two-sided') {
        return buildMultiArtboardDoc(
          t.name,
          w,
          h,
          [
            {
              artboardName: 'Front Face',
              background: t.panel,
              buildObjects: (lid, ox, oy) => [
                vRect(lid, 'Front Accent Band', ox, oy + h - 18, w, 18, t.accent),
                vCircle(lid, 'Brand Mark Ring', ox + w / 2 - 74, oy + 120, 148, 'transparent', {
                  fill: { type: 'none', color: t.accent },
                  stroke: createDefaultStroke({ color: t.accent, width: 4 }),
                }),
                vText(lid, 'Edit Monogram', ox + w / 2 - 74, oy + 162, 148, 60, t.monogram, '#FFFFFF', {
                  fontSize: 48,
                  fontWeight: 700,
                  fontFamily: disp,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Company Name', ox + 120, oy + 310, w - 240, 56, t.company, '#FFFFFF', {
                  fontSize: 34,
                  fontWeight: 700,
                  fontFamily: disp,
                  letterSpacing: 6,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Website', ox + 160, oy + 372, w - 320, 32, t.website, t.accent, {
                  fontSize: 18,
                  fontWeight: 500,
                  fontFamily: 'JetBrains Mono',
                  letterSpacing: 3,
                  textAlign: 'center',
                }),
              ],
            },
            {
              artboardName: 'Back Contact Face',
              background: t.bg,
              buildObjects: (lid, ox, oy) => [
                vRect(lid, 'Back Left Rail', ox, oy, 24, h, t.accent),
                vText(lid, 'Edit Person Name', ox + 88, oy + 115, 560, 58, t.person, t.ink, {
                  fontSize: 44,
                  fontWeight: 700,
                  fontFamily: disp,
                }),
                vText(lid, 'Edit Job Title', ox + 88, oy + 178, 560, 34, t.role, t.accent2, {
                  fontSize: 20,
                  fontWeight: 600,
                  fontFamily: body,
                  letterSpacing: 1.5,
                }),
                vRule(lid, 'Divider Line', ox + 88, oy + 238, 160, 4, t.accent),
                vText(lid, 'Edit Contact Details', ox + 88, oy + 280, 560, 210, t.contact, t.muted, {
                  fontSize: 20,
                  fontWeight: 400,
                  fontFamily: body,
                  lineHeight: 1.75,
                }),
                ...vQrMotif(lid, 'Contact QR', ox + w - 250, oy + 195, 168, t.ink, '#FFFFFF'),
                vText(lid, 'Edit Scan Label', ox + w - 250, oy + 378, 168, 24, 'SCAN VCARD', t.muted, {
                  fontSize: 12,
                  fontFamily: 'JetBrains Mono',
                  textAlign: 'center',
                  letterSpacing: 2,
                }),
              ],
            },
          ],
          'CMYK'
        );
      }

      return buildDocFromObjects(
        t.name,
        w,
        h,
        t.bg,
        (lid) => {
          switch (t.layout) {
            case 'minimal-center':
              return [
                vRect(lid, 'Outer Frame', 28, 28, w - 56, h - 56, 'transparent', {
                  fill: { type: 'none', color: t.accent },
                  stroke: createDefaultStroke({ color: t.accent, width: 2 }),
                }),
                vRect(lid, 'Center Accent Pill', w / 2 - 48, 92, 96, 8, t.accent, { rx: 4, ry: 4 }),
                vText(lid, 'Edit Company Name', 120, 128, w - 240, 32, t.company, t.muted, {
                  fontSize: 15,
                  fontFamily: 'JetBrains Mono',
                  letterSpacing: 5,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Person Name', 100, 200, w - 200, 68, t.person, t.ink, {
                  fontSize: 50,
                  fontWeight: 700,
                  fontFamily: disp,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Role', 140, 276, w - 280, 36, t.role, t.accent, {
                  fontSize: 20,
                  fontWeight: 500,
                  fontFamily: body,
                  letterSpacing: 2,
                  textAlign: 'center',
                }),
                vRule(lid, 'Rule', w / 2 - 110, 342, 220, 2, t.accent, 0.5),
                vText(lid, 'Edit Contact Details', 120, 378, w - 240, 140, t.contact, t.muted, {
                  fontSize: 18,
                  fontWeight: 400,
                  fontFamily: body,
                  lineHeight: 1.7,
                  textAlign: 'center',
                }),
              ];

            case 'diagonal-sash':
              return [
                createPathObjFromD(lid, 'Diagonal Accent Wing', `M 0 0 L 420 0 L 290 ${h} L 0 ${h} Z`, {
                  fill: createDefaultFill({ color: t.panel }),
                  stroke: NO_STROKE,
                }),
                createPathObjFromD(lid, 'Diagonal Stripe', `M 420 0 L 448 0 L 318 ${h} L 290 ${h} Z`, {
                  fill: createDefaultFill({ color: t.accent }),
                  stroke: NO_STROKE,
                }),
                vCircle(lid, 'Monogram Crest', 94, 168, 128, t.accent),
                vText(lid, 'Edit Monogram', 94, 206, 128, 52, t.monogram, '#FFFFFF', {
                  fontSize: 38,
                  fontWeight: 700,
                  fontFamily: disp,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Company', 42, 336, 232, 36, t.company, '#F8FAFC', {
                  fontSize: 16,
                  fontFamily: 'JetBrains Mono',
                  letterSpacing: 2,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Person Name', 470, 122, 520, 62, t.person, t.ink, {
                  fontSize: 44,
                  fontWeight: 700,
                  fontFamily: disp,
                }),
                vText(lid, 'Edit Job Title', 470, 186, 520, 36, t.role, t.accent2, {
                  fontSize: 20,
                  fontWeight: 600,
                  fontFamily: body,
                }),
                vRule(lid, 'Accent Bar', 470, 248, 130, 4, t.accent),
                vText(lid, 'Edit Contact Details', 470, 294, 520, 210, t.contact, t.muted, {
                  fontSize: 19,
                  fontFamily: body,
                  lineHeight: 1.75,
                }),
              ];

            case 'dark-bento':
              return [
                vRect(lid, 'Top Left Bento Box', 48, 48, 580, 286, t.panel, {
                  rx: 20,
                  ry: 20,
                  stroke: createDefaultStroke({ color: t.accent, width: 1.5 }),
                }),
                vRect(lid, 'Right QR Bento Box', 654, 48, 348, 504, t.panel, {
                  rx: 20,
                  ry: 20,
                  stroke: createDefaultStroke({ color: t.accent2, width: 1.5 }),
                }),
                vRect(lid, 'Bottom Contact Bento', 48, 358, 580, 194, t.panel, {
                  rx: 20,
                  ry: 20,
                  stroke: createDefaultStroke({ color: '#334155', width: 1 }),
                }),
                ...vBadge(lid, 'Role Tag', 82, 82, 190, 34, t.company, t.accent, '#0F172A', { fontSize: 12 }),
                vText(lid, 'Edit Person Name', 82, 140, 512, 60, t.person, t.ink, {
                  fontSize: 44,
                  fontWeight: 700,
                  fontFamily: disp,
                }),
                vText(lid, 'Edit Job Title', 82, 206, 512, 36, t.role, t.accent, {
                  fontSize: 20,
                  fontWeight: 500,
                  fontFamily: body,
                }),
                vText(lid, 'Edit Contact Details', 82, 386, 512, 148, t.contact, t.muted, {
                  fontSize: 18,
                  fontFamily: 'JetBrains Mono',
                  lineHeight: 1.7,
                }),
                ...vQrMotif(lid, 'Digital Profile QR', 728, 128, 200, '#0F172A', '#FFFFFF'),
                vText(lid, 'Edit Handle / Web', 682, 368, 292, 70, t.website, t.ink, {
                  fontSize: 18,
                  fontFamily: 'JetBrains Mono',
                  textAlign: 'center',
                }),
              ];

            case 'luxury-frame':
              return [
                vRect(lid, 'Outer Gold Border', 34, 34, w - 68, h - 68, 'transparent', {
                  fill: { type: 'none', color: t.accent },
                  stroke: createDefaultStroke({ color: t.accent, width: 3 }),
                }),
                vRect(lid, 'Inner Foil Border', 52, 52, w - 104, h - 104, 'transparent', {
                  fill: { type: 'none', color: t.accent },
                  stroke: createDefaultStroke({ color: t.accent, width: 1 }),
                }),
                createVectorObject('polygon', lid, {
                  name: 'Crest Diamond',
                  x: w / 2 - 42,
                  y: 78,
                  width: 84,
                  height: 84,
                  sides: 4,
                  fill: createDefaultFill({ color: t.panel }),
                  stroke: createDefaultStroke({ color: t.accent, width: 2.5 }),
                }),
                vText(lid, 'Edit Monogram', w / 2 - 42, 102, 84, 38, t.monogram, t.accent, {
                  fontSize: 26,
                  fontWeight: 700,
                  fontFamily: disp,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Person Name', 120, 198, w - 240, 68, t.person, t.ink, {
                  fontSize: 48,
                  fontWeight: 700,
                  fontFamily: disp,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Title & Company', 140, 272, w - 280, 36, `${t.role} · ${t.company}`, t.accent, {
                  fontSize: 17,
                  fontFamily: 'DM Sans',
                  letterSpacing: 3.5,
                  textAlign: 'center',
                }),
                vRule(lid, 'Gold Divider', w / 2 - 140, 336, 280, 2, t.accent),
                vText(lid, 'Edit Contact Details', 140, 370, w - 280, 150, t.contact, t.muted, {
                  fontSize: 18,
                  fontFamily: body,
                  lineHeight: 1.7,
                  textAlign: 'center',
                }),
              ];

            case 'split-qr':
              return [
                vRect(lid, 'Top Color Header', 0, 0, w, 196, t.panel),
                vText(lid, 'Edit Company', 72, 58, 560, 42, t.company, '#FFFFFF', {
                  fontSize: 28,
                  fontWeight: 700,
                  fontFamily: disp,
                  letterSpacing: 3,
                }),
                vText(lid, 'Edit Website', 72, 108, 560, 28, t.website, t.accent, {
                  fontSize: 16,
                  fontFamily: 'JetBrains Mono',
                }),
                vText(lid, 'Edit Person Name', 72, 244, 560, 56, t.person, t.ink, {
                  fontSize: 42,
                  fontWeight: 700,
                  fontFamily: disp,
                }),
                vText(lid, 'Edit Job Title', 72, 306, 560, 34, t.role, t.accent2, {
                  fontSize: 20,
                  fontWeight: 600,
                  fontFamily: body,
                }),
                vText(lid, 'Edit Contact Info', 72, 372, 560, 175, t.contact, t.muted, {
                  fontSize: 19,
                  fontFamily: body,
                  lineHeight: 1.7,
                }),
                ...vQrMotif(lid, 'Card QR Block', w - 290, 250, 210, t.ink, '#FFFFFF'),
                vRect(lid, 'Bottom Accent Strip', 0, h - 14, w, 14, t.accent),
              ];

            case 'ribbon-corner':
              return [
                createPathObjFromD(lid, 'Corner Ribbon', `M ${w - 360} 0 L ${w} 0 L ${w} 360 Z`, {
                  fill: createDefaultFill({ color: t.accent }),
                  stroke: NO_STROKE,
                }),
                vRect(lid, 'Accent Dot Grid Box', 72, 74, 88, 88, t.panel, { rx: 20, ry: 20 }),
                vText(lid, 'Edit Monogram', 72, 98, 88, 42, t.monogram, '#FFFFFF', {
                  fontSize: 30,
                  fontWeight: 700,
                  fontFamily: disp,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Person Name', 72, 206, 620, 62, t.person, t.ink, {
                  fontSize: 46,
                  fontWeight: 700,
                  fontFamily: disp,
                }),
                vText(lid, 'Edit Role & Studio', 72, 274, 620, 36, `${t.role} — ${t.company}`, t.accent2, {
                  fontSize: 20,
                  fontWeight: 600,
                  fontFamily: body,
                }),
                vText(lid, 'Edit Contact Info', 72, 354, 620, 170, t.contact, t.muted, {
                  fontSize: 19,
                  fontFamily: body,
                  lineHeight: 1.75,
                }),
              ];

            case 'swiss-grid':
              return [
                vRect(lid, 'Left Grid Block', 0, 0, 110, h, t.accent),
                vRule(lid, 'Horizontal Grid Rule', 110, 265, w - 110, 2, t.ink, 0.18),
                vRule(lid, 'Vertical Grid Rule', 620, 0, 2, h, t.ink, 0.18),
                vText(lid, 'Edit Index Stamp', 20, 56, 70, 34, '01', '#FFFFFF', {
                  fontSize: 24,
                  fontFamily: 'JetBrains Mono',
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Company', 156, 64, 420, 40, t.company, t.ink, {
                  fontSize: 22,
                  fontWeight: 700,
                  fontFamily: 'JetBrains Mono',
                  letterSpacing: 3,
                }),
                vText(lid, 'Edit Person Name', 156, 134, 430, 100, t.person, t.ink, {
                  fontSize: 42,
                  fontWeight: 700,
                  fontFamily: disp,
                  lineHeight: 1.15,
                }),
                vText(lid, 'Edit Role', 156, 308, 430, 68, t.role, t.accent2, {
                  fontSize: 21,
                  fontWeight: 600,
                  fontFamily: body,
                }),
                vText(lid, 'Edit Website', 156, 476, 430, 42, t.website, t.muted, {
                  fontSize: 18,
                  fontFamily: 'JetBrains Mono',
                }),
                vText(lid, 'Edit Contact Block', 664, 308, 340, 210, t.contact, t.ink, {
                  fontSize: 19,
                  fontFamily: body,
                  lineHeight: 1.75,
                }),
                ...vQrMotif(lid, 'Swiss QR', 664, 64, 150, t.ink, '#FFFFFF'),
              ];

            case 'arch-badge':
              return [
                vRect(lid, 'Left Arch Panel', 54, 48, 320, h - 48, t.panel, { rx: 160, ry: 160 }),
                vText(lid, 'Edit Monogram', 54, 165, 320, 74, t.monogram, t.accent, {
                  fontSize: 56,
                  fontWeight: 700,
                  fontFamily: disp,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Company', 78, 265, 272, 60, t.company, '#FFFFFF', {
                  fontSize: 20,
                  fontWeight: 600,
                  fontFamily: body,
                  textAlign: 'center',
                  letterSpacing: 2,
                }),
                vText(lid, 'Edit Person Name', 432, 118, 560, 62, t.person, t.ink, {
                  fontSize: 44,
                  fontWeight: 700,
                  fontFamily: disp,
                }),
                vText(lid, 'Edit Title', 432, 184, 560, 36, t.role, t.accent2, {
                  fontSize: 20,
                  fontWeight: 600,
                  fontFamily: body,
                }),
                vRule(lid, 'Arch Rule', 432, 248, 480, 3, t.accent),
                vText(lid, 'Edit Contact Details', 432, 294, 560, 210, t.contact, t.muted, {
                  fontSize: 20,
                  fontFamily: body,
                  lineHeight: 1.75,
                }),
              ];

            case 'wave-footer':
              return [
                createPathObjFromD(
                  lid,
                  'Curved Footer Wave',
                  `M 0 ${h - 165} C 280 ${h - 245}, 660 ${h - 90}, ${w} ${h - 175} L ${w} ${h} L 0 ${h} Z`,
                  { fill: createDefaultFill({ color: t.panel }), stroke: NO_STROKE }
                ),
                createPathObjFromD(
                  lid,
                  'Accent Wave Ribbon',
                  `M 0 ${h - 140} C 320 ${h - 210}, 700 ${h - 75}, ${w} ${h - 150} L ${w} ${h} L 0 ${h} Z`,
                  { fill: createDefaultFill({ color: t.accent }), opacity: 0.9, stroke: NO_STROKE }
                ),
                vCircle(lid, 'Brand Emblem', 76, 74, 96, t.panel),
                vText(lid, 'Edit Monogram', 76, 102, 96, 42, t.monogram, '#FFFFFF', {
                  fontSize: 30,
                  fontWeight: 700,
                  fontFamily: disp,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Person Name', 200, 74, 760, 56, t.person, t.ink, {
                  fontSize: 42,
                  fontWeight: 700,
                  fontFamily: disp,
                }),
                vText(lid, 'Edit Role & Brand', 200, 134, 760, 34, `${t.role} · ${t.company}`, t.accent2, {
                  fontSize: 20,
                  fontWeight: 600,
                  fontFamily: body,
                }),
                vText(lid, 'Edit Contact Details', 76, 224, 620, 180, t.contact, t.muted, {
                  fontSize: 19,
                  fontFamily: body,
                  lineHeight: 1.7,
                }),
                ...vQrMotif(lid, 'Wave Card QR', w - 230, 210, 150, t.ink, '#FFFFFF'),
                vText(lid, 'Edit Website', 76, h - 72, 600, 34, t.website, '#FFFFFF', {
                  fontSize: 18,
                  fontWeight: 700,
                  fontFamily: 'JetBrains Mono',
                }),
              ];

            default:
              return [
                vRect(lid, 'Sidebar Stripe', 0, 0, 310, h, t.panel),
                vCircle(lid, 'Monogram Circle', 90, 175, 130, t.accent),
                vText(lid, 'Edit Monogram', 90, 218, 130, 50, t.monogram, '#FFFFFF', {
                  fontSize: 40,
                  fontWeight: 700,
                  fontFamily: disp,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Company', 40, 342, 230, 36, t.company, '#E2E8F0', {
                  fontSize: 16,
                  fontFamily: 'JetBrains Mono',
                  letterSpacing: 2,
                  textAlign: 'center',
                }),
                vText(lid, 'Edit Person Name', 376, 136, 610, 62, t.person, t.ink, {
                  fontSize: 44,
                  fontWeight: 700,
                  fontFamily: disp,
                }),
                vText(lid, 'Edit Job Title', 376, 204, 610, 36, t.role, t.accent2, {
                  fontSize: 20,
                  fontWeight: 600,
                  fontFamily: body,
                }),
                vRule(lid, 'Divider Rule', 376, 266, 160, 4, t.panel),
                vText(lid, 'Edit Contact Details', 376, 310, 610, 190, t.contact, t.muted, {
                  fontSize: 20,
                  fontFamily: body,
                  lineHeight: 1.75,
                }),
              ];
          }
        },
        'CMYK'
      );
    },
  };
}

export const VISITING_CARDS_PACK: DesignTemplate[] = [
  // Preserve original ID for backwards compatibility
  {
    id: 'tpl_biz_card',
    name: 'Executive Business Card',
    category: 'Visiting Card',
    width: 1050,
    height: 600,
    accentColor: '#1E3A8A',
    description: 'Clean visiting & business card layout with bold sidebar stripe.',
    build: () =>
      buildDocFromObjects(
        'Business Card',
        1050,
        600,
        '#FFFFFF',
        (lid) => [
          vRect(lid, 'Dark Accent Panel', 0, 0, 320, 600, '#0F172A'),
          createVectorObject('ellipse', lid, {
            name: 'Monogram Circle',
            x: 95,
            y: 180,
            width: 130,
            height: 130,
            fill: { type: 'gradient', color: '#38BDF8', gradientId: 'grad_sky_ocean' },
            stroke: NO_STROKE,
          }),
          vText(lid, 'Edit Initials', 95, 222, 130, 50, 'VM', '#FFFFFF', { fontSize: 40, fontWeight: 700, textAlign: 'center' }),
          vText(lid, 'Edit Person Name', 390, 150, 580, 56, 'Mosaddaq Rahman', '#0F172A', { fontSize: 44, fontWeight: 700 }),
          vText(lid, 'Edit Job Title', 390, 215, 580, 36, 'Creative Director & Vector Architect', '#0284C7', {
            fontSize: 20,
            fontWeight: 500,
            fontFamily: 'DM Sans',
          }),
          vRule(lid, 'Divider Rule', 390, 278, 160, 4, '#0F172A'),
          vText(
            lid,
            'Edit Contact Info',
            390,
            325,
            560,
            150,
            'hello@vectormaster.studio\n+880 1700-000000\nDhaka · Creative District',
            '#475569',
            { fontSize: 20, fontWeight: 400, fontFamily: 'DM Sans', lineHeight: 1.7 }
          ),
        ],
        'CMYK'
      ),
  },
  buildThemedVisitingCard({
    id: 'tpl_vc_minimal_nordic',
    name: 'Minimalist Nordic Card',
    description: 'Ultra-clean centered visiting card with hairline framing and ample whitespace.',
    layout: 'minimal-center',
    bg: '#FAFAFA',
    panel: '#18181B',
    accent: '#18181B',
    accent2: '#52525B',
    ink: '#09090B',
    muted: '#52525B',
    monogram: 'NR',
    company: 'NORDIC STUDIO',
    person: 'Nadia Rahman',
    role: 'Principal Brand Architect',
    contact: 'nadia@nordicstudio.co  ·  +1 (415) 555-0194\n742 Market Street, Suite 400, San Francisco',
    website: 'nordicstudio.co',
  }),
  buildThemedVisitingCard({
    id: 'tpl_vc_obsidian_gold',
    name: 'Luxury Gold Foil Visiting Card',
    description: 'High-contrast obsidian black card with metallic amber foil borders and crest.',
    layout: 'luxury-frame',
    bg: '#09090B',
    panel: '#18181B',
    accent: '#F59E0B',
    accent2: '#FDE68A',
    ink: '#FAFAFA',
    muted: '#D4D4D8',
    monogram: 'AK',
    company: 'AURELIA CAPITAL',
    person: 'Arman Kabir',
    role: 'MANAGING PARTNER',
    contact: 'arman@aureliacapital.com  |  +44 20 7946 0821\nMayfair · London W1K',
    website: 'aureliacapital.com',
    fontDisplay: 'Playfair Display',
  }),
  buildThemedVisitingCard({
    id: 'tpl_vc_tech_bento',
    name: 'Dark Bento Tech Visiting Card',
    description: 'Modern modular dark-UI bento visiting card featuring instant vCard QR matrix.',
    layout: 'dark-bento',
    bg: '#020617',
    panel: '#0F172A',
    accent: '#38BDF8',
    accent2: '#818CF8',
    ink: '#F8FAFC',
    muted: '#94A3B8',
    monogram: 'NX',
    company: 'NEXUS CLOUD AI',
    person: 'Tariq Hassan',
    role: 'Staff Systems Engineer',
    contact: 'tariq@nexuscloud.dev\n+1 (206) 555-0148\nSeattle · Remote Worldwide',
    website: 'nexuscloud.dev/tariq',
  }),
  buildThemedVisitingCard({
    id: 'tpl_vc_diagonal_studio',
    name: 'Diagonal Kinetic Agency Card',
    description: 'Dynamic angled geometric split layout built for creative studios and agencies.',
    layout: 'diagonal-sash',
    bg: '#FFFFFF',
    panel: '#1E1B4B',
    accent: '#F43F5E',
    accent2: '#4F46E5',
    ink: '#0F172A',
    muted: '#475569',
    monogram: 'KV',
    company: 'KINETIC LABS',
    person: 'Sadia Chowdhury',
    role: 'Lead Motion & Vector Artist',
    contact: 'sadia@kineticlabs.io\n+880 1811-223344\nBanani Road 11, Dhaka',
    website: 'kineticlabs.io',
    fontDisplay: 'Outfit',
  }),
  buildThemedVisitingCard({
    id: 'tpl_vc_medical_clinic',
    name: 'Medical & Healthcare Visiting Card',
    description: 'Trustworthy clinical teal header card with scannable appointment QR code.',
    layout: 'split-qr',
    bg: '#FFFFFF',
    panel: '#0F766E',
    accent: '#2DD4BF',
    accent2: '#0D9488',
    ink: '#0F172A',
    muted: '#475569',
    monogram: 'MC',
    company: 'APEX HEART CLINIC',
    person: 'Dr. Farhana Karim',
    role: 'Consultant Cardiologist · MBBS, FCPS',
    contact: 'Appointments: +880 1711-009988\ndr.farhana@apexheart.org\nDhanmondi 27, Dhaka 1209',
    website: 'apexheart.org',
  }),
  buildThemedVisitingCard({
    id: 'tpl_vc_swiss_grid',
    name: 'Swiss Grid Architect Card',
    description: 'Precision editorial grid layout with numbered corner index and QR code.',
    layout: 'swiss-grid',
    bg: '#F8FAFC',
    panel: '#0F172A',
    accent: '#DC2626',
    accent2: '#B91C1C',
    ink: '#0F172A',
    muted: '#475569',
    monogram: 'SG',
    company: 'ATELIER MODULO',
    person: 'Rafiul\nIslam',
    role: 'Senior Spatial Architect',
    contact: 'rafiul@modulo.arch\n+880 1911-556677\nUttara Sector 7, Dhaka',
    website: 'modulo.arch',
  }),
  buildThemedVisitingCard({
    id: 'tpl_vc_real_estate',
    name: 'Real Estate Arch Visiting Card',
    description: 'Architectural rounded-arch monogram card tailored for property advisors.',
    layout: 'arch-badge',
    bg: '#FFFBEB',
    panel: '#1C1917',
    accent: '#D97706',
    accent2: '#B45309',
    ink: '#1C1917',
    muted: '#57534E',
    monogram: 'HA',
    company: 'HAVEN ESTATES',
    person: 'Mahmud Hasan',
    role: 'Luxury Property Advisor',
    contact: 'mahmud@havenestates.com\n+971 50 555 0172\nGulshan Avenue · Dubai Marina',
    website: 'havenestates.com',
    fontDisplay: 'Playfair Display',
  }),
  buildThemedVisitingCard({
    id: 'tpl_vc_double_sided',
    name: 'Double-Sided Corporate Card (2 Artboards)',
    description: 'Complete print-ready front & back two-artboard corporate visiting card.',
    layout: 'two-sided',
    bg: '#FFFFFF',
    panel: '#0F172A',
    accent: '#0EA5E9',
    accent2: '#0284C7',
    ink: '#0F172A',
    muted: '#475569',
    monogram: 'OR',
    company: 'ORBITAL TECH',
    person: 'Zayed Mahmud',
    role: 'VP OF PRODUCT DESIGN',
    contact: 'zayed@orbitaltech.co\n+1 (650) 555-0133\n240 Innovation Way, Austin TX',
    website: 'WWW.ORBITALTECH.CO',
  }),
  buildThemedVisitingCard({
    id: 'tpl_vc_corner_ribbon',
    name: 'Creative Freelancer Ribbon Card',
    description: 'Vibrant corner triangle sash with editable monogram badge and contact block.',
    layout: 'ribbon-corner',
    bg: '#FFFFFF',
    panel: '#7C3AED',
    accent: '#EC4899',
    accent2: '#7C3AED',
    ink: '#0F172A',
    muted: '#475569',
    monogram: 'SA',
    company: 'SHORON ART',
    person: 'Shoron Ahmed',
    role: 'UI/UX & Brand Illustrator',
    contact: 'hello@shoronart.design\n+880 1611-334455\nbehance.net/shoronart',
    website: 'shoronart.design',
    fontDisplay: 'Outfit',
  }),
  buildThemedVisitingCard({
    id: 'tpl_vc_emerald_wave',
    name: 'Eco & Wellness Wave Visiting Card',
    description: 'Organic double-wave footer card with editable contact & QR verification.',
    layout: 'wave-footer',
    bg: '#ECFDF5',
    panel: '#064E3B',
    accent: '#10B981',
    accent2: '#059669',
    ink: '#064E3B',
    muted: '#334155',
    monogram: 'VG',
    company: 'VERDANT BOTANICALS',
    person: 'Lamia Tasnim',
    role: 'Sustainability Consultant',
    contact: 'lamia@verdantbio.co\n+880 1755-889900\nMirpur DOHS, Dhaka',
    website: 'verdantbio.co',
  }),
  buildThemedVisitingCard({
    id: 'tpl_vc_bangla_bilingual',
    name: 'Bangla & English Visiting Card (ভিজিটিং কার্ড)',
    description: 'Modern bilingual Bangla + English business card ready for instant customization.',
    layout: 'sidebar',
    bg: '#FFFDF7',
    panel: '#006A4E',
    accent: '#F42A41',
    accent2: '#006A4E',
    ink: '#0F172A',
    muted: '#475569',
    monogram: 'সৃ',
    company: 'সৃজন ডিজাইন হাউস',
    person: 'তানভীর আহমেদ',
    role: 'সিনিয়র গ্রাফিক ও প্রিন্ট ডিজাইনার',
    contact: 'info@srijondesign.bd\n+৮৮০ ১৭১২-০০০০০০\nমতিঝিল বাণিজ্যিক এলাকা, ঢাকা-১০০০',
    website: 'srijondesign.bd',
    fontDisplay: 'Noto Sans Bengali',
    fontBody: 'Hind Siliguri',
  }),
];
