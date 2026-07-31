/**
 * The house cover slide, shared by the project and portfolio decks.
 *
 * Light rather than dark: the reader should not be dropped into a black slide
 * and back out again at slide 2, and a light cover survives printing and a
 * washed-out projector. The grid runs title → rule → subtitle → KPI strip →
 * meta strip → footer with no dead band, so the page is full without crowding.
 */
import type PptxGenJS from 'pptxgenjs';
import { C, COVER, FONT, L, MASTER, addKpiTile, type SemanticTone } from '../reportTheme';

export interface CoverStat {
  label: string;
  value: string;
  caption?: string;
  tone?: SemanticTone;
}

export interface CoverMeta {
  label: string;
  value: string;
}

export interface LightCoverOptions {
  /** Small uppercase eyebrow, e.g. "LAPORAN PORTFOLIO PROYEK · TAHUN 2026". */
  kicker: string;
  title: string;
  /** The headline verdict — the reader should get the answer on slide 1. */
  subtitle?: string;
  /** Up to four KPI tiles. */
  stats: CoverStat[];
  /** Up to four label/value pairs along the bottom. */
  meta: CoverMeta[];
  footer: string;
}

/** Long names are the norm here, so the title scales down instead of overflowing. */
const titleSize = (title: string): number =>
  title.length > 52 ? 28 : title.length > 38 ? 32 : title.length > 26 ? 36 : 40;

export function addLightCoverSlide(pptx: PptxGenJS, o: LightCoverOptions): void {
  const slide = pptx.addSlide({ masterName: MASTER.COVER_LIGHT });

  slide.addText(o.kicker.toUpperCase(), {
    x: COVER.x, y: COVER.kickerY, w: COVER.w, h: 0.22,
    fontFace: FONT, fontSize: 10, bold: true, charSpacing: 2, color: C.action,
  });

  slide.addText(o.title, {
    x: COVER.x, y: COVER.titleY, w: COVER.w - 0.6, h: 1.2,
    fontFace: FONT, fontSize: titleSize(o.title), bold: true, color: C.ink, valign: 'top',
  });

  slide.addShape('rect', {
    x: COVER.x, y: COVER.ruleY, w: 2.2, h: 0.045,
    fill: { color: C.action }, line: { type: 'none' },
  });

  if (o.subtitle) {
    slide.addText(o.subtitle, {
      x: COVER.x, y: COVER.subtitleY, w: COVER.w - 0.8, h: 0.74,
      fontFace: FONT, fontSize: 13.5, color: C.inkBody, valign: 'top', lineSpacingMultiple: 1.25,
    });
  }

  const stats = o.stats.slice(0, 4);
  if (stats.length > 0) {
    const gap = 0.18;
    const w = (COVER.w - gap * (stats.length - 1)) / stats.length;
    stats.forEach((s, i) => {
      addKpiTile(slide, {
        x: COVER.x + i * (w + gap), y: COVER.statsY, w, h: COVER.statsH,
        label: s.label, value: s.value, caption: s.caption, tone: s.tone,
      });
    });
  }

  const meta = o.meta.slice(0, 4);
  if (meta.length > 0) {
    const w = COVER.w / meta.length;
    meta.forEach((m, i) => {
      const x = COVER.x + i * w;
      slide.addText(m.label.toUpperCase(), {
        x, y: COVER.metaY, w: w - 0.2, h: 0.2,
        fontFace: FONT, fontSize: 8.5, bold: true, charSpacing: 1, color: C.inkFaint,
      });
      slide.addText(m.value, {
        x, y: COVER.metaY + 0.21, w: w - 0.2, h: 0.6,
        fontFace: FONT, fontSize: 11.5, color: C.inkBody, valign: 'top',
      });
    });
  }

  slide.addShape('rect', {
    x: COVER.x, y: COVER.dividerY, w: L.slideW - COVER.x - 0.55, h: 0.01,
    fill: { color: C.hairline }, line: { type: 'none' },
  });
  slide.addText(o.footer, {
    x: COVER.x, y: COVER.footerY, w: COVER.w, h: 0.3,
    fontFace: FONT, fontSize: 9.5, color: C.inkMuted,
  });
}
