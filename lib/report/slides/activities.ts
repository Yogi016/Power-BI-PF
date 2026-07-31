import type PptxGenJS from 'pptxgenjs';
import type { ReportActivityRow } from '../../../types';
import { C, CHART_BASE, FONT, L, MASTER, addSlideFrame, toneColor } from '../reportTheme';
import {
  ACTIVITY_BADGE, activityLabel, fmtPct, fmtDate, type ProjectReportModel,
} from '../projectReportModel';
import {
  addBlockLabel, addEmptyState, addPaginatedTable, balancedPages, baseTableProps, headerRow, CELL,
} from './helpers';

const statusTone = (a: ReportActivityRow) => ACTIVITY_BADGE[a.status].status;

/** Truncates a label to keep bar-chart categories legible. */
const clip = (s: string, max: number): string => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);

/** Slide 6 — where the weight sits and what is holding it back. */
export function addContributionSlide(pptx: PptxGenJS, m: ProjectReportModel): void {
  const slide = pptx.addSlide({ masterName: MASTER.CONTENT });

  const heaviest = [...m.activities].sort((a, b) => b.weight - a.weight).slice(0, 10);
  const blockedWeight = m.weightByStatus.delayed + m.weightByStatus['not-started'];

  addSlideFrame(slide, {
    kicker: 'Kontribusi & Hambatan',
    title:
      m.activities.length === 0
        ? 'Belum ada aktivitas untuk dianalisis'
        : `${fmtPct(blockedWeight)} bobot proyek masih tertahan pada aktivitas belum selesai`,
    takeaway:
      m.activities.length === 0
        ? 'Rincian aktivitas belum diinput.'
        : `Bobot terselesaikan ${fmtPct(m.weightByStatus.completed)}. Prioritas pemulihan ada pada aktivitas berbobot terbesar yang belum selesai.`,
    tone: blockedWeight > 50 ? 'danger' : blockedWeight > 20 ? 'warning' : 'positive',
    source: 'Tabel activities (bobot & status)',
  });

  if (m.activities.length === 0) {
    addEmptyState(slide, 'Belum ada aktivitas terdata untuk proyek ini.');
    return;
  }

  // Horizontal bars: activity names are long, so the category axis has to be
  // the vertical one. Reversed because pptxgenjs plots bar categories bottom-up
  // and the heaviest item should sit at the top.
  const forChart = [...heaviest].reverse();
  const chartW = L.contentW * 0.56;
  addBlockLabel(slide, '10 aktivitas dengan bobot terbesar', L.margin, L.bodyY, chartW);
  slide.addChart(
    pptx.ChartType.bar,
    [
      {
        name: 'Bobot',
        labels: forChart.map((a) => clip(activityLabel(a), 38)),
        values: forChart.map((a) => a.weight),
      },
    ],
    {
      ...CHART_BASE,
      x: L.margin, y: L.bodyY + 0.24, w: chartW, h: L.bodyH - 0.24,
      barDir: 'bar',
      barGapWidthPct: 40,
      // Single series: chartColors cycles per data point, so each bar carries
      // its own activity's status color.
      chartColors: forChart.map((a) => toneColor(statusTone(a))),
      showLegend: false,
      showValue: true,
      dataLabelPosition: 'outEnd',
      dataLabelFormatCode: '0.0"%"',
      dataLabelFontFace: FONT,
      dataLabelFontSize: 8,
      dataLabelColor: C.inkBody,
      catAxisLabelFontSize: 8,
      valAxisLabelFormatCode: '0"%"',
    },
  );

  // Two ranked lists to the right — the chart shows magnitude, these name owners.
  const rx = L.margin + chartW + 0.3;
  const rw = L.contentW - chartW - 0.3;
  const listH = (L.bodyH - 0.6) / 2;

  const miniTable = (
    label: string,
    rows: ReportActivityRow[],
    y: number,
    emptyText: string,
  ) => {
    addBlockLabel(slide, label, rx, y, rw);
    if (rows.length === 0) {
      slide.addText(emptyText, {
        x: rx, y: y + 0.26, w: rw, h: 0.4,
        fontFace: FONT, fontSize: 9.5, color: C.inkMuted, italic: true,
      });
      return;
    }
    // Stretch rows to fill the slot: two or three laggards should not leave
    // half the panel blank.
    const rowH = Math.min(0.44, Math.max(0.27, (listH - 0.26) / (rows.length + 1)));
    slide.addTable(
      [
        headerRow(['Aktivitas', 'PIC', 'Bobot'], ['left', 'left', 'right']),
        ...rows.map((a) => [
          { text: clip(activityLabel(a), 40), options: CELL },
          { text: a.pic || '—', options: { ...CELL, color: C.inkMuted } },
          { text: fmtPct(a.weight), options: { ...CELL, align: 'right' as const, bold: true } },
        ]),
      ],
      {
        ...baseTableProps(y + 0.26, rowH * (rows.length + 1)),
        x: rx,
        w: rw,
        colW: [rw * 0.56, rw * 0.24, rw * 0.2],
        rowH,
        fontSize: 8.5,
      },
    );
  };

  miniTable('Kontributor terbesar (selesai)', m.topContributors, L.bodyY, 'Belum ada aktivitas yang selesai.');
  miniTable(
    'Penghambat terbesar (terlambat / belum mulai)',
    m.laggards,
    L.bodyY + listH + 0.3,
    'Tidak ada aktivitas yang tertahan.',
  );
}

// =====================================================
// GANTT
// =====================================================

const GANTT_ROWS_PER_SLIDE = 15;
const GANTT_MIN_ROW_H = 0.28;
const GANTT_MAX_ROW_H = 0.46;

/**
 * Slide 7 — timeline.
 *
 * Drawn with shapes rather than a stacked bar chart. A stacked bar can fake the
 * bars, but there is no way to place a "today" marker against a chart's plot
 * area — the insets are not knowable from outside. Shapes give exact geometry,
 * and PowerPoint users can still drag and resize individual bars, which is what
 * they actually do with a Gantt.
 */
export function addGanttSlides(pptx: PptxGenJS, m: ProjectReportModel): void {
  const dated = m.activities.filter((a) => a.startDate && a.endDate);

  if (dated.length === 0) {
    const slide = pptx.addSlide({ masterName: MASTER.CONTENT });
    addSlideFrame(slide, {
      kicker: 'Timeline & Milestone',
      title: 'Timeline tidak dapat digambarkan — tanggal aktivitas belum lengkap',
      takeaway: 'Isi kolom tanggal mulai dan tanggal selesai pada setiap aktivitas di menu Manage Data agar timeline dapat dihasilkan.',
      tone: 'warning',
      source: 'Tabel activities (start_date, end_date)',
    });
    addEmptyState(slide, 'Tidak ada aktivitas dengan tanggal mulai dan selesai yang lengkap.');
    return;
  }

  const times = dated.flatMap((a) => [new Date(a.startDate!).getTime(), new Date(a.endDate!).getTime()]);
  const domainStart = Math.min(...times);
  const domainEnd = Math.max(...times);
  const span = Math.max(1, domainEnd - domainStart);

  const labelW = 3.5;
  const trackX = L.margin + labelW + 0.15;
  const trackW = L.contentW - labelW - 0.15;
  const toX = (t: number) => trackX + ((t - domainStart) / span) * trackW;

  const todayMs = m.generatedAt.getTime();
  const todayInRange = todayMs >= domainStart && todayMs <= domainEnd;

  const overdue = dated.filter(
    (a) => a.status !== 'completed' && new Date(a.endDate!).getTime() < todayMs,
  ).length;

  const pages = balancedPages(dated, GANTT_ROWS_PER_SLIDE);

  pages.forEach((rows, pageIndex) => {
    // Rows grow to fill the band, so a five-activity project gets a readable
    // timeline instead of a thin strip under the header.
    const ROW_H = Math.min(
      GANTT_MAX_ROW_H,
      Math.max(GANTT_MIN_ROW_H, (L.bodyH - 0.75) / rows.length),
    );
    const slide = pptx.addSlide({ masterName: MASTER.CONTENT });
    addSlideFrame(slide, {
      kicker: 'Timeline & Milestone',
      title:
        pages.length > 1
          ? `Timeline aktivitas terhadap tanggal hari ini (${pageIndex + 1}/${pages.length})`
          : 'Timeline aktivitas terhadap tanggal hari ini',
      takeaway:
        pageIndex === 0
          ? overdue > 0
            ? `${overdue} aktivitas telah melewati target selesai namun belum berstatus selesai.`
            : 'Tidak ada aktivitas yang melewati target selesai.'
          : undefined,
      tone: overdue > 0 ? 'danger' : 'positive',
      source: 'Tabel activities (start_date, end_date, status)',
    });

    const gridTop = L.bodyY + 0.34;

    // Time axis: evenly spaced date ticks across the domain.
    const TICKS = 6;
    for (let i = 0; i <= TICKS; i++) {
      const t = domainStart + (span * i) / TICKS;
      const x = toX(t);
      slide.addShape('rect', {
        x, y: gridTop, w: 0.008, h: rows.length * ROW_H,
        fill: { color: C.hairline }, line: { type: 'none' },
      });
      slide.addText(fmtDate(new Date(t).toISOString()), {
        x: x - 0.5, y: L.bodyY + 0.06, w: 1, h: 0.24,
        fontFace: FONT, fontSize: 7.5, color: C.inkMuted, align: 'center',
      });
    }

    rows.forEach((a, i) => {
      const y = gridTop + i * ROW_H;
      const tone = statusTone(a);

      // Zebra banding keeps the eye on one row across a 12-inch slide.
      if (i % 2 === 1) {
        slide.addShape('rect', {
          x: L.margin, y, w: L.contentW, h: ROW_H,
          fill: { color: C.canvas }, line: { type: 'none' },
        });
      }

      slide.addText(clip(activityLabel(a), 46), {
        x: L.margin, y, w: labelW, h: ROW_H,
        fontFace: FONT, fontSize: 8, color: C.inkBody, valign: 'middle',
      });

      const x1 = toX(new Date(a.startDate!).getTime());
      const x2 = toX(new Date(a.endDate!).getTime());
      slide.addShape('roundRect', {
        x: x1, y: y + 0.06, w: Math.max(0.05, x2 - x1), h: ROW_H - 0.12,
        fill: { color: toneColor(tone) }, line: { type: 'none' }, rectRadius: 0.03,
      });
    });

    if (todayInRange) {
      const x = toX(todayMs);
      slide.addShape('rect', {
        x, y: gridTop - 0.14, w: 0.018, h: rows.length * ROW_H + 0.14,
        fill: { color: C.danger }, line: { type: 'none' },
      });
      slide.addText('HARI INI', {
        x: x - 0.45, y: gridTop - 0.36, w: 0.9, h: 0.2,
        fontFace: FONT, fontSize: 7, bold: true, color: C.danger, align: 'center',
      });
    }

    // Manual legend: the bars are shapes, so there is no chart legend to inherit.
    const legendY = gridTop + rows.length * ROW_H + 0.16;
    if (legendY < L.bodyBottom) {
      let lx = L.margin;
      for (const status of ['completed', 'in-progress', 'delayed', 'not-started'] as const) {
        const badge = ACTIVITY_BADGE[status];
        slide.addShape('rect', {
          x: lx, y: legendY + 0.05, w: 0.16, h: 0.11,
          fill: { color: toneColor(badge.status) }, line: { type: 'none' },
        });
        slide.addText(badge.label, {
          x: lx + 0.22, y: legendY, w: 1.3, h: 0.2,
          fontFace: FONT, fontSize: 8, color: C.inkMuted, valign: 'middle',
        });
        lx += 1.6;
      }
    }
  });
}

// =====================================================
// FULL ACTIVITY TABLE
// =====================================================

/** Appendix A — the complete activity register. */
export function addActivityTableSlides(pptx: PptxGenJS, m: ProjectReportModel): void {
  const colW = [0.85, 4.85, 1.55, 1.15, 1.5, 1.5, 0.83];

  const rows: PptxGenJS.TableRow[] = m.activities.map((a) => [
    { text: a.code || '—', options: { ...CELL, fontSize: 8.5 } },
    { text: a.activityName, options: { ...CELL, fontSize: 8.5 } },
    { text: a.pic || '—', options: { ...CELL, fontSize: 8.5, color: C.inkMuted } },
    { text: fmtPct(a.weight), options: { ...CELL, fontSize: 8.5, align: 'right' as const } },
    { text: fmtDate(a.startDate), options: { ...CELL, fontSize: 8.5, color: C.inkMuted } },
    { text: fmtDate(a.endDate), options: { ...CELL, fontSize: 8.5, color: C.inkMuted } },
    {
      text: ACTIVITY_BADGE[a.status].label,
      options: { ...CELL, fontSize: 8.5, bold: true, color: toneColor(statusTone(a)) },
    },
  ]);

  addPaginatedTable(pptx, {
    frame: {
      kicker: 'Lampiran A',
      title: `Daftar lengkap ${m.activities.length} aktivitas`,
      takeaway: `Total bobot ${fmtPct(m.totalWeight)}. Status mengikuti data terakhir pada tabel activities.`,
      tone: 'neutral',
      source: 'Tabel activities',
    },
    header: headerRow(
      ['Kode', 'Aktivitas', 'PIC', 'Bobot', 'Mulai', 'Selesai', 'Status'],
      ['left', 'left', 'left', 'right', 'left', 'left', 'left'],
    ),
    rows,
    colW,
    rowsPerSlide: 12,
    maxRowH: 0.5,
  });
}
