/**
 * Shared slide-building primitives: table styling, manual pagination, and
 * empty-state wells.
 *
 * Pagination is done by hand rather than with pptxgenjs `autoPage` because
 * autoPage emits bare continuation slides — no master, no action title, no
 * footer. A deck where page 2 of a table loses its heading is not presentable,
 * so we chunk the rows ourselves and give every slide a real frame.
 */
import type PptxGenJS from 'pptxgenjs';
import { C, FONT, L, MASTER, addSlideFrame, type SlideFrame } from '../reportTheme';

export const chunk = <T,>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

export const TABLE_BORDER: PptxGenJS.BorderProps = { type: 'solid', color: C.hairline, pt: 1 };

/** Header row for every table in the deck. */
export function headerRow(labels: string[], align: (PptxGenJS.HAlign | undefined)[] = []): PptxGenJS.TableRow {
  return labels.map((label, i) => ({
    text: label.toUpperCase(),
    options: {
      fill: { color: C.surfaceSunken },
      color: C.inkMuted,
      bold: true,
      fontSize: 8.5,
      fontFace: FONT,
      align: align[i] ?? 'left',
      valign: 'middle' as const,
    },
  }));
}

export const CELL: PptxGenJS.TableCellProps = {
  fontFace: FONT,
  fontSize: 9,
  color: C.inkBody,
  valign: 'middle',
};

export const baseTableProps = (y: number, h: number): PptxGenJS.TableProps => ({
  x: L.margin,
  y,
  w: L.contentW,
  h,
  border: TABLE_BORDER,
  fontFace: FONT,
  fontSize: 9,
  color: C.inkBody,
  margin: 0.06,
  valign: 'middle',
});

/**
 * Splits `items` into the fewest pages that respect `maxPerPage`, then balances
 * them. 16 rows at a 15-row limit becomes 8+8, not 15+1 — a continuation slide
 * carrying a single row looks like a mistake.
 */
export function balancedPages<T>(items: T[], maxPerPage: number): T[][] {
  if (items.length === 0) return [];
  const pageCount = Math.ceil(items.length / maxPerPage);
  return chunk(items, Math.ceil(items.length / pageCount));
}

/**
 * Emits one or more slides holding a table, chunked so each slide stays inside
 * the body band. `frame.title` gains a "(n/total)" suffix when it spans slides.
 *
 * Row height is derived from the space actually available rather than fixed, so
 * a short table fills its slide instead of floating in the top third. `maxRowH`
 * stops that stretch from turning three rows into three banners.
 */
export function addPaginatedTable(
  pptx: PptxGenJS,
  opts: {
    frame: SlideFrame;
    header: PptxGenJS.TableRow;
    rows: PptxGenJS.TableRow[];
    colW: number[];
    rowsPerSlide: number;
    minRowH?: number;
    maxRowH?: number;
  },
): void {
  const { frame, header, rows, colW, rowsPerSlide, minRowH = 0.3, maxRowH = 0.62 } = opts;
  const pages = balancedPages(rows, rowsPerSlide);
  if (pages.length === 0) pages.push([]);

  pages.forEach((pageRows, i) => {
    const slide = pptx.addSlide({ masterName: MASTER.CONTENT });
    addSlideFrame(slide, {
      ...frame,
      title: pages.length > 1 ? `${frame.title} (${i + 1}/${pages.length})` : frame.title,
      // The takeaway belongs on the first page only; repeating it on every
      // continuation slide reads as a stutter.
      takeaway: i === 0 ? frame.takeaway : undefined,
    });

    if (pageRows.length === 0) {
      addEmptyState(slide, 'Tidak ada data untuk ditampilkan.');
      return;
    }

    // Continuation slides carry no takeaway strip, so their table starts where
    // that strip would have been. Leaving it at `bodyY` stranded two thirds of
    // an inch of white under the title on every page after the first.
    const hasTakeaway = i === 0 && !!frame.takeaway;
    const top = hasTakeaway ? L.bodyY : L.takeawayY;
    const band = L.bodyBottom - top;

    const rowH = Math.min(maxRowH, Math.max(minRowH, band / (pageRows.length + 1)));
    slide.addTable([header, ...pageRows], {
      ...baseTableProps(top, (pageRows.length + 1) * rowH),
      colW,
      rowH,
    });
  });
}

/**
 * Adds a multi-type (combo) chart.
 *
 * pptxgenjs takes the options as the SECOND argument when the first is an array
 * of chart specs (`tmpOpt = data || opt` in addChartDefinition), but its .d.ts
 * only declares the three-argument `addChart(type, data, options)` form. The
 * cast is the whole reason this wrapper exists — keep it in one place rather
 * than sprinkling `as any` across the slide modules.
 */
export function addComboChart(
  slide: PptxGenJS.Slide,
  spec: PptxGenJS.IChartMulti[],
  opts: PptxGenJS.IChartOpts,
): void {
  (slide.addChart as unknown as (s: PptxGenJS.IChartMulti[], o: PptxGenJS.IChartOpts) => void)(spec, opts);
}

/**
 * A muted well explaining why a slide has no chart, instead of a blank slide.
 * Fills the body band: a small box stranded at the top of an otherwise empty
 * slide reads as broken, whereas a full-height well reads as deliberate.
 */
export function addEmptyState(slide: PptxGenJS.Slide, message: string, detail?: string): void {
  slide.addShape('rect', {
    x: L.margin, y: L.bodyY, w: L.contentW, h: L.bodyH,
    fill: { color: C.surfaceSunken }, line: { color: C.hairline, width: 1 },
  });
  slide.addText(message, {
    x: L.margin + 1, y: L.bodyY + L.bodyH / 2 - 0.55, w: L.contentW - 2, h: 0.5,
    fontFace: FONT, fontSize: 13, bold: true, color: C.inkBody, valign: 'middle', align: 'center',
  });
  if (detail) {
    slide.addText(detail, {
      x: L.margin + 1.5, y: L.bodyY + L.bodyH / 2 - 0.02, w: L.contentW - 3, h: 0.7,
      fontFace: FONT, fontSize: 10, color: C.inkMuted, valign: 'top', align: 'center',
    });
  }
}

/** Section label above a chart or block inside the body area. */
export function addBlockLabel(slide: PptxGenJS.Slide, text: string, x: number, y: number, w: number): void {
  slide.addText(text.toUpperCase(), {
    x, y, w, h: 0.22,
    fontFace: FONT, fontSize: 8.5, bold: true, charSpacing: 0.8, color: C.inkMuted,
  });
}

/** Bulleted so-what list. */
export function addFindings(
  slide: PptxGenJS.Slide,
  findings: string[],
  pos: { x: number; y: number; w: number; h: number },
): void {
  slide.addText(
    findings.map((f) => ({ text: f, options: { bullet: { characterCode: '2022' }, breakLine: true } })),
    {
      ...pos,
      fontFace: FONT, fontSize: 11.5, color: C.inkBody, lineSpacingMultiple: 1.5, valign: 'top',
      paraSpaceAfter: 6,
    },
  );
}
