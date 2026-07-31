/**
 * Shared design tokens and slide chrome for the project report deck.
 *
 * Colors are the DESIGN.md palette verbatim (§2.1–2.4), minus the leading `#`
 * because that is the form pptxgenjs expects. Do not introduce new hexes here —
 * if the deck needs a color, it belongs in DESIGN.md first.
 */
import type PptxGenJS from 'pptxgenjs';

// =====================================================
// PALETTE — DESIGN.md §2.1–2.4
// =====================================================

export const C = {
  // §2.1 accent
  action: '0066CC',
  actionOnDark: '2997FF',
  actionTint: 'EFF6FF',
  actionTintBorder: 'BFDBFE',
  // §2.2 neutrals
  canvas: 'F8FAFC',
  surface: 'FFFFFF',
  surfaceSunken: 'F1F5F9',
  hairline: 'E2E8F0',
  hairlineStrong: 'CBD5E1',
  ink: '0F172A',
  inkBody: '334155',
  inkMuted: '64748B',
  inkFaint: '94A3B8',
  // §2.3 semantic status
  positive: '059669',
  warning: 'D97706',
  danger: 'DC2626',
  neutral: '475569',
  // §2.4 chart series
  series: ['0066CC', '94A3B8', '059669', 'D97706', '7C3AED', '0891B2'],
  gridLine: 'E2E8F0',
  axisLabel: '64748B',
} as const;

/** Semantic status tint fills, for badge/well backgrounds. */
export const TINT = {
  positive: 'ECFDF5',
  warning: 'FFFBEB',
  danger: 'FEF2F2',
  neutral: 'F1F5F9',
} as const;

export type SemanticTone = 'positive' | 'warning' | 'danger' | 'neutral';

// Arial only. It is the one face that renders identically in PowerPoint,
// Keynote, and Google Slides — a report that reflows on the VP's laptop is a
// broken report.
export const FONT = 'Arial';

// =====================================================
// LAYOUT — 13.33 x 7.5 in (LAYOUT_WIDE, 16:9)
// =====================================================

export const L = {
  slideW: 13.33,
  slideH: 7.5,
  margin: 0.55,
  /** Full content width between margins. */
  get contentW() {
    return this.slideW - this.margin * 2;
  },
  // Vertical bands. Every content slide follows the same rhythm so the deck
  // reads as one document rather than twelve one-off layouts.
  kickerY: 0.3,
  titleY: 0.5,
  takeawayY: 1.14,
  takeawayH: 0.46,
  /** Top of the free body area (below the takeaway strip). */
  bodyY: 1.78,
  /** Bottom of the free body area (above the footer). */
  bodyBottom: 6.86,
  footerY: 6.98,
  get bodyH() {
    return this.bodyBottom - this.bodyY;
  },
} as const;

/**
 * Cover grid. Indented past the accent stripe, and tighter vertically than the
 * old dark cover: the title block, the KPI strip, and the meta strip run from
 * 1.6" to 6.4" with no dead band between them.
 */
export const COVER = {
  x: 0.75,
  get w() {
    return L.slideW - this.x - 0.55;
  },
  kickerY: 1.6,
  titleY: 1.9,
  ruleY: 3.18,
  subtitleY: 3.4,
  statsY: 4.26,
  statsH: 1.12,
  metaY: 5.6,
  dividerY: 6.5,
  footerY: 6.64,
} as const;

export const MASTER = {
  COVER: 'PF_COVER',
  /** Light cover — the house standard. See `addLightCoverSlide`. */
  COVER_LIGHT: 'PF_COVER_LIGHT',
  CONTENT: 'PF_CONTENT',
  SECTION: 'PF_SECTION',
} as const;

/**
 * Footer classification, printed on every content slide.
 * Consulting decks carry it so a page that escapes the deck still says what it
 * is; ours is the Indonesian equivalent of the usual "private and confidential".
 */
export const CONFIDENTIALITY = 'Rahasia dan terbatas';

// =====================================================
// MASTERS
// =====================================================

export interface ReportLogos {
  /** Full-color mark, for light slide backgrounds. */
  dark: string | null;
  /** White knockout mark, for the dark cover. */
  light: string | null;
}

/**
 * Registers the deck masters. Masters carry only the invariant chrome (logo,
 * footer rule, slide number). The action title, takeaway strip, and source
 * note are per-slide content and are added by `addSlideFrame` — they change on
 * every slide, so a placeholder buys nothing.
 */
export function defineMasters(pptx: PptxGenJS, logos: ReportLogos): void {
  const footerLogo: PptxGenJS.SlideMasterProps['objects'] = logos.dark
    ? [{ image: { x: L.slideW - L.margin - 1.25, y: L.footerY - 0.06, w: 1.25, h: 0.3, data: logos.dark, sizing: { type: 'contain', w: 1.25, h: 0.3 } } }]
    : [];

  const coverLogo: PptxGenJS.SlideMasterProps['objects'] = logos.light
    ? [{ image: { x: L.margin, y: L.margin, w: 1.9, h: 0.5, data: logos.light, sizing: { type: 'contain', w: 1.9, h: 0.5 } } }]
    : [];

  pptx.defineSlideMaster({
    title: MASTER.COVER,
    background: { color: C.ink },
    objects: [
      // Action Blue keyline: the one spot of brand color on an otherwise dark cover.
      { rect: { x: 0, y: 0, w: L.slideW, h: 0.09, fill: { color: C.action } } },
      ...coverLogo,
    ],
  });

  // The house cover: light, so it prints and projects like the rest of the deck
  // instead of dropping the reader into a dark slide and back out again.
  pptx.defineSlideMaster({
    title: MASTER.COVER_LIGHT,
    background: { color: C.surface },
    objects: [
      { rect: { x: 0, y: 0, w: 0.16, h: L.slideH, fill: { color: C.action } } },
      ...(logos.dark
        ? [{ image: { x: COVER.x, y: 0.5, w: 1.9, h: 0.5, data: logos.dark, sizing: { type: 'contain' as const, w: 1.9, h: 0.5 } } }]
        : []),
    ],
  });

  pptx.defineSlideMaster({
    title: MASTER.SECTION,
    background: { color: C.surfaceSunken },
    objects: [{ rect: { x: 0, y: 0, w: 0.16, h: L.slideH, fill: { color: C.action } } }],
  });

  pptx.defineSlideMaster({
    title: MASTER.CONTENT,
    background: { color: C.surface },
    objects: [
      // Hairline under the title block.
      { rect: { x: L.margin, y: L.takeawayY - 0.1, w: L.contentW, h: 0.01, fill: { color: C.hairline } } },
      // Footer rule.
      { rect: { x: L.margin, y: L.footerY - 0.1, w: L.contentW, h: 0.01, fill: { color: C.hairline } } },
      {
        text: {
          text: CONFIDENTIALITY,
          options: {
            x: L.slideW - L.margin - 4.3, y: L.footerY, w: 2.2, h: 0.24,
            fontFace: FONT, fontSize: 8, color: C.inkFaint, align: 'right', valign: 'middle',
          },
        },
      },
      ...footerLogo,
    ],
    slideNumber: {
      x: L.slideW - L.margin - 1.45,
      y: L.footerY,
      w: 0.15,
      h: 0.24,
      fontFace: FONT,
      fontSize: 9,
      color: C.inkFaint,
      align: 'right',
    },
  });
}

// =====================================================
// SLIDE FRAME
// =====================================================

export interface SlideFrame {
  /** Small uppercase eyebrow, e.g. "KURVA-S". Names the section. */
  kicker?: string;
  /**
   * The action title. This must be the conclusion, not the label —
   * "Realisasi tertinggal 63,7% dari rencana" beats "Analisis Varians".
   */
  title: string;
  /** One-line so-what under the title. Optional but strongly preferred. */
  takeaway?: string;
  /** Data provenance, rendered in the footer. */
  source?: string;
  /** Tints the takeaway strip to carry status meaning. */
  tone?: SemanticTone;
}

const TONE_FILL: Record<SemanticTone, string> = {
  positive: TINT.positive,
  warning: TINT.warning,
  danger: TINT.danger,
  neutral: C.actionTint,
};

const TONE_BAR: Record<SemanticTone, string> = {
  positive: C.positive,
  warning: C.warning,
  danger: C.danger,
  neutral: C.action,
};

/** Draws the standard title / takeaway / source chrome onto a content slide. */
export function addSlideFrame(slide: PptxGenJS.Slide, frame: SlideFrame): void {
  if (frame.kicker) {
    slide.addText(frame.kicker.toUpperCase(), {
      x: L.margin, y: L.kickerY, w: L.contentW, h: 0.2,
      fontFace: FONT, fontSize: 9, bold: true, charSpacing: 1.2, color: C.inkMuted,
    });
  }

  slide.addText(frame.title, {
    x: L.margin, y: L.titleY, w: L.contentW, h: 0.56,
    fontFace: FONT, fontSize: 19, bold: true, color: C.ink, valign: 'top',
  });

  if (frame.takeaway) {
    const tone = frame.tone ?? 'neutral';
    slide.addShape('rect', {
      x: L.margin, y: L.takeawayY, w: L.contentW, h: L.takeawayH,
      fill: { color: TONE_FILL[tone] }, line: { color: TONE_FILL[tone], width: 0 },
    });
    slide.addShape('rect', {
      x: L.margin, y: L.takeawayY, w: 0.045, h: L.takeawayH,
      fill: { color: TONE_BAR[tone] }, line: { type: 'none' },
    });
    slide.addText(frame.takeaway, {
      x: L.margin + 0.16, y: L.takeawayY, w: L.contentW - 0.32, h: L.takeawayH,
      fontFace: FONT, fontSize: 11, color: C.inkBody, valign: 'middle',
    });
  }

  if (frame.source) {
    // Width stops short of the classification text the master prints at 8.48".
    slide.addText(`Sumber: ${frame.source}`, {
      x: L.margin, y: L.footerY, w: L.contentW - 4.6, h: 0.24,
      fontFace: FONT, fontSize: 8, italic: true, color: C.inkFaint, valign: 'middle',
    });
  }
}

// =====================================================
// SMALL BUILDING BLOCKS
// =====================================================

/**
 * A KPI tile: label above, big number below, optional sub-caption.
 * `tone` colors the number only — the label always stays muted so a row of
 * tiles reads as one unit.
 */
export function addKpiTile(
  slide: PptxGenJS.Slide,
  opts: { x: number; y: number; w: number; h: number; label: string; value: string; caption?: string; tone?: SemanticTone },
): void {
  const { x, y, w, h, label, value, caption, tone } = opts;
  slide.addShape('rect', {
    x, y, w, h,
    fill: { color: C.surface },
    line: { color: C.hairline, width: 1 },
  });
  slide.addText(label.toUpperCase(), {
    x: x + 0.16, y: y + 0.12, w: w - 0.32, h: 0.2,
    fontFace: FONT, fontSize: 8.5, bold: true, charSpacing: 0.8, color: C.inkMuted,
  });
  slide.addText(value, {
    x: x + 0.16, y: y + 0.32, w: w - 0.32, h: 0.44,
    fontFace: FONT, fontSize: 24, bold: true,
    color: tone ? TONE_BAR[tone] : C.ink,
  });
  if (caption) {
    slide.addText(caption, {
      x: x + 0.16, y: y + 0.76, w: w - 0.32, h: 0.24,
      fontFace: FONT, fontSize: 8.5, color: C.inkMuted,
    });
  }
}

/**
 * A status pill. Always renders the label text alongside the color —
 * DESIGN.md §2.3 forbids encoding status by color alone so the deck survives
 * grayscale printing and color-blind readers.
 */
export function statusPillText(label: string, tone: SemanticTone): PptxGenJS.TextProps[] {
  return [{ text: label, options: { color: TONE_BAR[tone], bold: true } }];
}

export const toneColor = (tone: SemanticTone): string => TONE_BAR[tone];
export const toneFill = (tone: SemanticTone): string => TONE_FILL[tone];

/** Shared axis/grid styling so every chart in the deck sits on the same grid. */
export const CHART_BASE = {
  chartArea: { fill: { color: C.surface } },
  catAxisLabelFontFace: FONT,
  catAxisLabelFontSize: 9,
  catAxisLabelColor: C.axisLabel,
  catAxisLineShow: false,
  valAxisLabelFontFace: FONT,
  valAxisLabelFontSize: 9,
  valAxisLabelColor: C.axisLabel,
  valAxisLineShow: false,
  valGridLine: { color: C.gridLine, size: 1, style: 'solid' as const },
  catGridLine: { style: 'none' as const },
  showTitle: false,
  showLegend: true,
  legendPos: 'b' as const,
  legendFontFace: FONT,
  legendFontSize: 9,
  legendColor: C.inkBody,
  border: { pt: 0, color: C.surface },
} as const;
