import { createDefaultStroke } from '../../engine/documentFactory';
import {
  buildDocFromObjects,
  buildMultiArtboardDoc,
  DesignTemplate,
  vCircle,
  vQrMotif,
  vRect,
  vRule,
  vText,
} from '../templateHelpers';

export const BILINGUAL_PACK: DesignTemplate[] = [
  {
    id: 'tpl_bn_visiting_card_exec',
    name: 'Bilingual Visiting Card (EN / BN)',
    category: 'Visiting Card',
    width: 1050,
    height: 600,
    accentColor: '#0F766E',
    tags: ['Bilingual (EN/BN)', 'Bangla', 'English', 'Double-Sided', 'Corporate'],
    artboards: 2,
    description:
      'Double-sided executive visiting card combining crisp English and Bangla typography with QR contact block.',
    build: () =>
      buildMultiArtboardDoc(
        'Bilingual Visiting Card (EN/BN)',
        1050,
        600,
        [
          {
            artboardName: 'Front (EN / BN)',
            background: '#FFFFFF',
            buildObjects: (lid, ox, oy) => [
              vRect(lid, 'Header Accent Bar', ox, oy, 1050, 18, '#0F766E'),
              vRect(lid, 'Side Strip', ox, oy + 18, 22, 582, '#134E4A'),
              vRect(lid, 'Logo Mark', ox + 72, oy + 72, 68, 68, '#0F766E', { rx: 14, ry: 14 }),
              vText(lid, 'Logo Initial', ox + 72, oy + 86, 68, 42, 'VS', '#FFFFFF', {
                fontSize: 24,
                fontWeight: 700,
                textAlign: 'center',
                fontFamily: 'Plus Jakarta Sans',
              }),
              vText(lid, 'Edit Company Name', ox + 162, oy + 74, 520, 34, 'VECTOR STUDIO DHAKA', '#0F172A', {
                fontSize: 22,
                fontWeight: 700,
                fontFamily: 'Plus Jakarta Sans',
              }),
              vText(
                lid,
                'Edit Company Bangla',
                ox + 162,
                oy + 108,
                560,
                32,
                'ভেক্টর স্টুডিও ঢাকা — ডিজাইন ও প্রিন্ট',
                '#0F766E',
                {
                  fontSize: 18,
                  fontWeight: 700,
                  fontFamily: 'Noto Sans Bengali',
                }
              ),
              vRule(lid, 'Divider', ox + 72, oy + 205, 906, 2, '#CBD5E1'),
              vText(lid, 'Edit Name English', ox + 72, oy + 240, 620, 44, 'MOSADDAQUR RAHMAN', '#0F172A', {
                fontSize: 34,
                fontWeight: 700,
                fontFamily: 'Plus Jakarta Sans',
              }),
              vText(
                lid,
                'Edit Name Bangla',
                ox + 72,
                oy + 288,
                620,
                38,
                'মোসাদ্দাকুর রহমান · সিনিয়র ডিজাইনার',
                '#334155',
                {
                  fontSize: 22,
                  fontWeight: 700,
                  fontFamily: 'Noto Sans Bengali',
                }
              ),
              vText(
                lid,
                'Edit Phone',
                ox + 72,
                oy + 382,
                580,
                28,
                '+880 1700-000000 · ফোন: ০১৭০০-০০০০০০',
                '#1E293B',
                {
                  fontSize: 17,
                  fontWeight: 600,
                  fontFamily: 'Noto Sans Bengali',
                }
              ),
              vText(lid, 'Edit Email', ox + 72, oy + 422, 560, 28, 'info@vectorstudio.bd', '#0F766E', {
                fontSize: 18,
                fontWeight: 600,
                fontFamily: 'DM Sans',
              }),
              vText(lid, 'Edit Website', ox + 72, oy + 462, 560, 28, 'www.vectorstudio.bd', '#334155', {
                fontSize: 17,
                fontWeight: 500,
                fontFamily: 'DM Sans',
              }),
              vText(
                lid,
                'Edit Address',
                ox + 72,
                oy + 506,
                680,
                30,
                'House 12, Road 4, Dhanmondi, Dhaka · ধানমন্ডি, ঢাকা',
                '#64748B',
                {
                  fontSize: 15,
                  fontWeight: 500,
                  fontFamily: 'Noto Sans Bengali',
                }
              ),
              ...vQrMotif(lid, 'QR', ox + 812, oy + 332, 168, '#0F172A', '#F0FDFA'),
            ],
          },
          {
            artboardName: 'Back (Brand Face)',
            background: '#0F766E',
            buildObjects: (lid, ox, oy) => [
              vCircle(lid, 'Decor Ring', ox + 760, oy - 120, 420, '#115E59'),
              vRect(lid, 'Brand Badge', ox + 465, oy + 150, 120, 120, '#FFFFFF', { rx: 24, ry: 24 }),
              vText(lid, 'Brand Letter', ox + 465, oy + 180, 120, 62, 'VS', '#0F766E', {
                fontSize: 42,
                fontWeight: 700,
                textAlign: 'center',
                fontFamily: 'Plus Jakarta Sans',
              }),
              vText(
                lid,
                'Edit Back Title',
                ox + 120,
                oy + 305,
                810,
                50,
                'সৃজনশীল ডিজাইন ও প্রফেশনাল প্রিন্টিং',
                '#FFFFFF',
                {
                  fontSize: 30,
                  fontWeight: 700,
                  textAlign: 'center',
                  fontFamily: 'Noto Sans Bengali',
                }
              ),
              vText(
                lid,
                'Edit Back Tagline',
                ox + 150,
                oy + 365,
                750,
                32,
                'IDENTITY · PACKAGING · PRINT · DIGITAL',
                '#CCFBF1',
                {
                  fontSize: 16,
                  fontWeight: 600,
                  textAlign: 'center',
                  fontFamily: 'Plus Jakarta Sans',
                }
              ),
              vRule(lid, 'Back Accent Rule', ox + 425, oy + 425, 200, 3, '#5EEAD4'),
              vText(lid, 'Edit Back Website', ox + 200, oy + 455, 650, 30, 'www.vectorstudio.bd', '#F0FDFA', {
                fontSize: 18,
                fontWeight: 600,
                textAlign: 'center',
                fontFamily: 'JetBrains Mono',
              }),
            ],
          },
        ],
        'CMYK'
      ),
  },
  {
    id: 'tpl_bn_id_card_staff',
    name: 'Bilingual Staff ID Card (EN / BN)',
    category: 'ID Card',
    width: 638,
    height: 1012,
    accentColor: '#1D4ED8',
    tags: ['Bilingual (EN/BN)', 'Bangla', 'English', 'Portrait', 'Corporate'],
    description: 'Portrait employee identity badge with English and Bangla details, blood group, and photo slot.',
    build: () =>
      buildDocFromObjects(
        'Bilingual Staff ID Card (EN/BN)',
        638,
        1012,
        '#FFFFFF',
        (lid) => [
          vRect(lid, 'Top Header Panel', 0, 0, 638, 250, '#1E3A8A'),
          vRect(lid, 'Lanyard Slot', 259, 26, 120, 22, '#0F172A', { rx: 11, ry: 11 }),
          vRect(lid, 'Accent Ribbon', 0, 240, 638, 16, '#38BDF8'),
          vText(lid, 'Edit Company EN', 48, 86, 542, 40, 'DHAKA TECH INSTITUTE', '#FFFFFF', {
            fontSize: 26,
            fontWeight: 700,
            textAlign: 'center',
            fontFamily: 'Plus Jakarta Sans',
          }),
          vText(
            lid,
            'Edit Company BN',
            48,
            130,
            542,
            36,
            'ঢাকা টেক ইনস্টিটিউট · পরিচয়পত্র',
            '#BAE6FD',
            {
              fontSize: 20,
              fontWeight: 700,
              textAlign: 'center',
              fontFamily: 'Noto Sans Bengali',
            }
          ),
          vRect(lid, 'Photo Slot', 194, 300, 250, 290, '#E2E8F0', { rx: 18, ry: 18 }),
          vText(lid, 'Photo Hint', 194, 430, 250, 30, 'PHOTO / ছবি', '#64748B', {
            fontSize: 18,
            fontWeight: 700,
            textAlign: 'center',
            fontFamily: 'Noto Sans Bengali',
          }),
          vText(lid, 'Edit Name', 48, 632, 542, 44, 'TARIQUL ISLAM', '#0F172A', {
            fontSize: 30,
            fontWeight: 700,
            textAlign: 'center',
            fontFamily: 'Plus Jakarta Sans',
          }),
          vText(lid, 'Edit Name BN', 48, 676, 542, 34, 'তারিকুল ইসলাম', '#1E3A8A', {
            fontSize: 22,
            fontWeight: 700,
            textAlign: 'center',
            fontFamily: 'Noto Sans Bengali',
          }),
          vText(lid, 'Edit Role', 48, 724, 542, 28, 'SENIOR ENGINEER · প্রকৌশলী', '#475569', {
            fontSize: 16,
            fontWeight: 600,
            textAlign: 'center',
            fontFamily: 'Noto Sans Bengali',
          }),
          vRule(lid, 'ID Rule', 96, 774, 446, 2, '#CBD5E1'),
          vText(
            lid,
            'Edit ID Number',
            64,
            796,
            510,
            28,
            'ID: DTI-2026-042 · রক্তের গ্রুপ: O+',
            '#0F172A',
            {
              fontSize: 17,
              fontWeight: 700,
              textAlign: 'center',
              fontFamily: 'Noto Sans Bengali',
            }
          ),
          vText(lid, 'Edit Phone', 64, 832, 510, 26, 'Emergency: +880 1811-000000', '#475569', {
            fontSize: 15,
            fontWeight: 500,
            textAlign: 'center',
            fontFamily: 'JetBrains Mono',
          }),
          vRect(lid, 'Bottom Bar', 0, 932, 638, 80, '#1E3A8A'),
          vText(lid, 'Edit Footer Valid', 48, 956, 542, 30, 'VALID THRU 2028 · মেয়াদ: ২০২৮', '#FFFFFF', {
            fontSize: 17,
            fontWeight: 600,
            textAlign: 'center',
            fontFamily: 'Noto Sans Bengali',
          }),
        ],
        'CMYK'
      ),
  },
  {
    id: 'tpl_bn_certificate_merit',
    name: 'Bilingual Merit Certificate (EN / BN)',
    category: 'Certificate',
    width: 1123,
    height: 794,
    accentColor: '#B45309',
    tags: ['Bilingual (EN/BN)', 'Bangla', 'English', 'Landscape', 'Event'],
    description: 'Formal landscape award certificate pairing classic serif English with Noto Sans Bengali.',
    build: () =>
      buildDocFromObjects(
        'Bilingual Merit Certificate (EN/BN)',
        1123,
        794,
        '#FFFBEB',
        (lid) => [
          vRect(lid, 'Outer Frame', 28, 28, 1067, 738, '#FFFBEB', {
            stroke: createDefaultStroke({ color: '#D97706', width: 3 }),
          }),
          vRect(lid, 'Top Banner', 48, 48, 1027, 14, '#B45309'),
          vRect(lid, 'Bottom Banner', 48, 732, 1027, 14, '#B45309'),
          vCircle(lid, 'Gold Seal', 922, 520, 128, '#D97706'),
          vCircle(lid, 'Gold Seal Inner', 938, 536, 96, '#FEF3C7'),
          vText(lid, 'Seal Label', 938, 568, 96, 36, 'সেরা', '#92400E', {
            fontSize: 22,
            fontWeight: 700,
            textAlign: 'center',
            fontFamily: 'Noto Sans Bengali',
          }),
          vText(
            lid,
            'Edit Organization',
            120,
            98,
            883,
            34,
            'BENGAL DESIGN ACADEMY · বেঙ্গল ডিজাইন একাডেমি',
            '#92400E',
            {
              fontSize: 20,
              fontWeight: 700,
              textAlign: 'center',
              fontFamily: 'Noto Sans Bengali',
            }
          ),
          vText(lid, 'Edit Cert Title', 120, 152, 883, 62, 'CERTIFICATE OF EXCELLENCE', '#0F172A', {
            fontSize: 44,
            fontWeight: 700,
            textAlign: 'center',
            fontFamily: 'Playfair Display',
          }),
          vText(
            lid,
            'Edit Cert Title BN',
            120,
            218,
            883,
            44,
            'উৎকর্ষতা ও কৃতিত্ব সনদপত্র',
            '#B45309',
            {
              fontSize: 28,
              fontWeight: 700,
              textAlign: 'center',
              fontFamily: 'Noto Sans Bengali',
            }
          ),
          vRule(lid, 'Title Rule', 420, 280, 283, 3, '#D97706'),
          vText(
            lid,
            'Edit Recipient Name',
            100,
            326,
            923,
            68,
            'NUSRAT JAHAN · নুসরাত জাহান',
            '#0F172A',
            {
              fontSize: 40,
              fontWeight: 700,
              textAlign: 'center',
              fontFamily: 'Noto Sans Bengali',
            }
          ),
          vText(
            lid,
            'Edit Award Body',
            150,
            420,
            823,
            64,
            'For outstanding achievement in Vector Graphics & Print Design.\nভেক্টর গ্রাফিক্স ও প্রিন্ট ডিজাইনে অসামান্য কৃতিত্বের স্বীকৃতিস্বরূপ প্রদত্ত।',
            '#334155',
            {
              fontSize: 19,
              fontWeight: 500,
              textAlign: 'center',
              fontFamily: 'Noto Sans Bengali',
            }
          ),
          vRule(lid, 'Sign Line 1', 120, 620, 260, 2, '#475569'),
          vText(lid, 'Edit Signatory 1', 120, 632, 260, 30, 'Director · পরিচালক', '#0F172A', {
            fontSize: 16,
            fontWeight: 600,
            textAlign: 'center',
            fontFamily: 'Noto Sans Bengali',
          }),
          vRule(lid, 'Sign Line 2', 432, 620, 260, 2, '#475569'),
          vText(lid, 'Edit Date', 432, 632, 260, 30, '19 Dec 2026 · তারিখ', '#0F172A', {
            fontSize: 16,
            fontWeight: 600,
            textAlign: 'center',
            fontFamily: 'Noto Sans Bengali',
          }),
        ],
        'CMYK'
      ),
  },
  {
    id: 'tpl_bn_leaflet_promo',
    name: 'Bilingual Business Leaflet (EN / BN)',
    category: 'Leaflet & Flyer',
    width: 794,
    height: 1123,
    accentColor: '#BE123C',
    tags: ['Bilingual (EN/BN)', 'Bangla', 'English', 'Portrait', 'Event'],
    description: 'High-impact A4 promotional flyer featuring bilingual service cards, offer callout, and QR code.',
    build: () =>
      buildDocFromObjects(
        'Bilingual Business Leaflet (EN/BN)',
        794,
        1123,
        '#FFFFFF',
        (lid) => [
          vRect(lid, 'Hero Panel', 0, 0, 794, 420, '#881337'),
          vCircle(lid, 'Hero Accent', 590, -80, 340, '#BE123C'),
          vText(
            lid,
            'Edit Brand',
            60,
            64,
            674,
            30,
            'CRESCENT PRINT & DESIGN · ক্রিসেন্ট প্রিন্ট',
            '#FECDD3',
            {
              fontSize: 18,
              fontWeight: 700,
              fontFamily: 'Noto Sans Bengali',
            }
          ),
          vText(
            lid,
            'Edit Headline BN',
            60,
            130,
            674,
            116,
            'প্রফেশনাল প্রিন্টিং ও\nআধুনিক গ্রাফিক ডিজাইন',
            '#FFFFFF',
            {
              fontSize: 44,
              fontWeight: 700,
              fontFamily: 'Noto Sans Bengali',
              lineHeight: 1.25,
            }
          ),
          vText(
            lid,
            'Edit Headline EN',
            60,
            274,
            674,
            42,
            'Cards · ID Badges · Brochures · Banners',
            '#FFE4E6',
            {
              fontSize: 24,
              fontWeight: 600,
              fontFamily: 'Plus Jakarta Sans',
            }
          ),
          vRect(lid, 'Offer CTA', 60, 336, 260, 48, '#FFFFFF', { rx: 24, ry: 24 }),
          vText(lid, 'Offer Text', 60, 346, 260, 30, '২০% ছাড় · 20% OFF', '#881337', {
            fontSize: 18,
            fontWeight: 700,
            textAlign: 'center',
            fontFamily: 'Noto Sans Bengali',
          }),
          vText(
            lid,
            'Edit Services Title',
            60,
            476,
            674,
            38,
            'আমাদের সেবাসমূহ · Our Services',
            '#0F172A',
            {
              fontSize: 26,
              fontWeight: 700,
              fontFamily: 'Noto Sans Bengali',
            }
          ),
          vRect(lid, 'Service Card 1', 60, 540, 322, 160, '#FFF1F2', { rx: 12, ry: 12 }),
          vText(lid, 'Svc 1 Title', 84, 572, 274, 32, 'ভিজিটিং ও আইডি কার্ড', '#9F1239', {
            fontSize: 20,
            fontWeight: 700,
            fontFamily: 'Noto Sans Bengali',
          }),
          vText(lid, 'Svc 1 Body', 84, 616, 274, 60, 'Double-sided matte, foil & PVC badge printing.', '#475569', {
            fontSize: 15,
            fontWeight: 500,
            fontFamily: 'DM Sans',
          }),
          vRect(lid, 'Service Card 2', 412, 540, 322, 160, '#F0F9FF', { rx: 12, ry: 12 }),
          vText(lid, 'Svc 2 Title', 436, 572, 274, 32, 'ব্রোশিওর ও বুকলেট', '#0369A1', {
            fontSize: 20,
            fontWeight: 700,
            fontFamily: 'Noto Sans Bengali',
          }),
          vText(lid, 'Svc 2 Body', 436, 616, 274, 60, 'Tri-fold brochures, catalogs & sharp color press.', '#475569', {
            fontSize: 15,
            fontWeight: 500,
            fontFamily: 'DM Sans',
          }),
          vRect(lid, 'Service Card 3', 60, 728, 322, 160, '#F0FDF4', { rx: 12, ry: 12 }),
          vText(lid, 'Svc 3 Title', 84, 760, 274, 32, 'ব্যানার ও পোস্টার', '#166534', {
            fontSize: 20,
            fontWeight: 700,
            fontFamily: 'Noto Sans Bengali',
          }),
          vText(lid, 'Svc 3 Body', 84, 804, 274, 60, 'Roll-up standees, event backdrops & outdoor vinyl.', '#475569', {
            fontSize: 15,
            fontWeight: 500,
            fontFamily: 'DM Sans',
          }),
          vRect(lid, 'Service Card 4', 412, 728, 322, 160, '#FEFCE8', { rx: 12, ry: 12 }),
          vText(lid, 'Svc 4 Title', 436, 760, 274, 32, 'ইনভয়েস ও প্যাকেজিং', '#854D0E', {
            fontSize: 20,
            fontWeight: 700,
            fontFamily: 'Noto Sans Bengali',
          }),
          vText(lid, 'Svc 4 Body', 436, 804, 274, 60, 'Letterheads, bill books, custom box dielines.', '#475569', {
            fontSize: 15,
            fontWeight: 500,
            fontFamily: 'DM Sans',
          }),
          vRect(lid, 'Footer Panel', 0, 960, 794, 163, '#0F172A'),
          vText(lid, 'Edit Contact Phone', 60, 1002, 480, 34, 'Hotline: +880 1700-000000', '#FFFFFF', {
            fontSize: 22,
            fontWeight: 700,
            fontFamily: 'JetBrains Mono',
          }),
          vText(
            lid,
            'Edit Contact Address',
            60,
            1048,
            480,
            30,
            'Motijheel C/A, Dhaka · hello@crescentprint.bd',
            '#94A3B8',
            {
              fontSize: 16,
              fontWeight: 500,
              fontFamily: 'Noto Sans Bengali',
            }
          ),
          ...vQrMotif(lid, 'QR', 616, 982, 118, '#FFFFFF', '#0F172A'),
        ],
        'CMYK'
      ),
  },
];
