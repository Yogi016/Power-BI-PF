import type PptxGenJS from 'pptxgenjs';
import { C, CHART_BASE, FONT, L, MASTER, addSlideFrame } from '../reportTheme';
import {
  fmtPct, fmtSignedPct, type ProjectReportModel, type VariancePoint,
} from '../projectReportModel';
import { addComboChart, addEmptyState, addBlockLabel, baseTableProps, headerRow, CELL } from './helpers';

/**
 * Thins category labels so a 40-week series does not turn its axis into a grey
 * smear. Every point keeps its position; only the printed label is dropped.
 */
function thinLabels(labels: string[], maxLabels = 14): string[] {
  if (labels.length <= maxLabels) return labels;
  const step = Math.ceil(labels.length / maxLabels);
  return labels.map((l, i) => (i % step === 0 || i === labels.length - 1 ? l : ''));
}

/**
 * The S-curve as a two-series combo chart. It has to be a combo rather than one
 * two-series line chart because pptxgenjs applies `lineDash` per chart, not per
 * series, and the baseline must read as the quiet dashed reference while
 * realisation reads as the solid focus line (DESIGN.md §2.4).
 */
export function curveChartSpec(pptx: PptxGenJS, m: ProjectReportModel): PptxGenJS.IChartMulti[] {
  const labels = thinLabels(m.curve.map((p) => p.label));
  const plan = m.curve.map((p) => p.plan) as number[];
  const actual = m.curve.map((p) => p.actual) as number[];

  return [
    {
      type: pptx.ChartType.line,
      data: [{ name: 'Rencana (baseline)', labels, values: plan }],
      options: {
        chartColors: [C.series[1]],
        lineSize: 2,
        lineDash: 'dash',
        lineDataSymbol: 'none',
      },
    },
    {
      type: pptx.ChartType.line,
      data: [{ name: 'Realisasi', labels, values: actual }],
      options: {
        chartColors: [C.action],
        lineSize: 2.75,
        lineDataSymbol: 'circle',
        lineDataSymbolSize: 5,
      },
    },
  ];
}

export const CURVE_AXIS_OPTS = {
  valAxisMinVal: 0,
  valAxisMaxVal: 100,
  valAxisMajorUnit: 20,
  valAxisLabelFormatCode: '0"%"',
  displayBlanksAs: 'gap',
} as const;

/** Slide 4 — Kurva-S. */
export function addCurveSlide(pptx: PptxGenJS, m: ProjectReportModel): void {
  const slide = pptx.addSlide({ masterName: MASTER.CONTENT });

  const gapText = m.hasActual
    ? `Gap terhadap baseline ${fmtSignedPct(m.variance)} pada titik pengukuran terakhir (rencana ${fmtPct(m.planned)}, realisasi ${fmtPct(m.actual)}).`
    : 'Baseline sudah terpasang, namun belum ada titik realisasi yang tercatat.';

  addSlideFrame(slide, {
    kicker: 'Kurva-S',
    title: m.hasActual
      ? `Realisasi menyimpang ${fmtSignedPct(m.variance)} dari baseline`
      : 'Baseline terpasang, realisasi belum tercatat',
    takeaway: gapText,
    tone: m.tone,
    source: 's_curve_baseline & s_curve_actual (mingguan), sama dengan grafik pada dashboard',
  });

  if (m.curve.length === 0) {
    addEmptyState(slide, 'Belum ada data Kurva-S untuk proyek ini.');
    return;
  }

  const chartW = L.contentW - 3.05;
  addComboChart(slide, curveChartSpec(pptx, m), {
    ...CHART_BASE,
    ...CURVE_AXIS_OPTS,
    x: L.margin, y: L.bodyY, w: chartW, h: L.bodyH,
  });

  // Read-out panel on the right: the three numbers a reviewer asks for next.
  const px = L.margin + chartW + 0.25;
  const pw = L.contentW - chartW - 0.25;
  addBlockLabel(slide, 'Titik pengukuran terakhir', px, L.bodyY, pw);

  const readout: [string, string, string][] = [
    ['Rencana', fmtPct(m.planned), C.inkBody],
    ['Realisasi', fmtPct(m.actual), C.action],
    ['Varians', fmtSignedPct(m.variance), m.variance >= 0 ? C.positive : C.danger],
  ];
  // The three read-outs are spread across the band rather than stacked tightly
  // at the top, so the panel reads as a designed column, not a leftover strip.
  const readoutTop = L.bodyY + 0.3;
  const slot = 1.08;
  readout.forEach(([label, value, color], i) => {
    const y = readoutTop + i * slot;
    slide.addText(label.toUpperCase(), {
      x: px, y, w: pw, h: 0.2,
      fontFace: FONT, fontSize: 8.5, bold: true, charSpacing: 0.8, color: C.inkMuted,
    });
    slide.addText(value, {
      x: px, y: y + 0.18, w: pw, h: 0.5,
      fontFace: FONT, fontSize: 23, bold: true, color,
    });
  });

  const noteY = readoutTop + slot * 3 + 0.1;
  slide.addShape('rect', {
    x: px, y: noteY, w: pw, h: 0.01,
    fill: { color: C.hairline }, line: { type: 'none' },
  });

  const notes: string[] = [];
  if (m.timeElapsedPct !== null) {
    notes.push(
      `Waktu terpakai ${fmtPct(m.timeElapsedPct)}${
        m.daysRemaining !== null
          ? m.daysRemaining >= 0
            ? `, sisa ${m.daysRemaining} hari.`
            : `, terlewat ${Math.abs(m.daysRemaining)} hari.`
          : '.'
      }`,
    );
  }
  if (m.hasActual && m.timeElapsedPct !== null) {
    const drift = Math.round((m.timeElapsedPct - m.actual) * 10) / 10;
    notes.push(
      drift > 5
        ? `Jadwal terkonsumsi ${fmtPct(drift)} lebih cepat daripada perolehan progres.`
        : 'Konsumsi jadwal sejalan dengan perolehan progres.',
    );
  }
  notes.push(`Baseline ditarik dari ${m.curve.length} titik pengukuran mingguan.`);

  slide.addText(
    notes.map((t) => ({ text: t, options: { bullet: { characterCode: '2022' }, breakLine: true } })),
    {
      x: px, y: noteY + 0.16, w: pw, h: L.bodyBottom - noteY - 0.16,
      fontFace: FONT, fontSize: 9.5, color: C.inkMuted, valign: 'top', lineSpacingMultiple: 1.25,
    },
  );
}

/** Slide 5 — variance analysis. */
export function addVarianceSlide(pptx: PptxGenJS, m: ProjectReportModel): void {
  const slide = pptx.addSlide({ masterName: MASTER.CONTENT });

  const worst = [...m.monthly].sort((a, b) => a.periodVariance - b.periodVariance).slice(0, 3);
  const worstLabel = worst[0]
    ? `Defisit terbesar terjadi pada ${worst[0].label} (${fmtSignedPct(worst[0].periodVariance)} pada periode tersebut).`
    : 'Belum ada data bulanan untuk dianalisis.';

  addSlideFrame(slide, {
    kicker: 'Analisis Varians',
    title: m.monthly.length
      ? 'Defisit terbentuk dari beberapa periode, bukan satu kejadian tunggal'
      : 'Data varians bulanan belum tersedia',
    takeaway: worstLabel,
    tone: m.tone,
    source: 's_curve_baseline & s_curve_actual (bulanan)',
  });

  if (m.monthly.length === 0) {
    addEmptyState(slide, 'Belum ada data Kurva-S bulanan untuk proyek ini.');
    return;
  }

  const labels = m.monthly.map((p) => p.label);
  // Single-series bar: pptxgenjs cycles `chartColors` across data points, which
  // lets each month carry the sign of its own variance.
  const barColors = m.monthly.map((p) => (p.periodVariance >= 0 ? C.positive : C.danger));

  const chartH = L.bodyH - 1.75;
  addComboChart(
    slide,
    [
      {
        type: pptx.ChartType.bar,
        data: [{ name: 'Varians periode', labels, values: m.monthly.map((p) => p.periodVariance) }],
        options: { chartColors: barColors, barDir: 'col', barGapWidthPct: 55 },
      },
      {
        type: pptx.ChartType.line,
        data: [{ name: 'Varians kumulatif', labels, values: m.monthly.map((p) => p.variance) }],
        options: { chartColors: [C.ink], lineSize: 2.25, lineDataSymbol: 'circle', lineDataSymbolSize: 5 },
      },
    ],
    {
      ...CHART_BASE,
      x: L.margin, y: L.bodyY, w: L.contentW, h: chartH,
      valAxisLabelFormatCode: '0"%"',
    },
  );

  const tableY = L.bodyY + chartH + 0.25;
  addBlockLabel(slide, 'Periode dengan defisit terbesar', L.margin, tableY, L.contentW);
  slide.addTable(
    [
      headerRow(['Periode', 'Rencana', 'Realisasi', 'Varians periode', 'Varians kumulatif'], [
        'left', 'right', 'right', 'right', 'right',
      ]),
      ...worst.map((p: VariancePoint) => [
        { text: p.label, options: CELL },
        { text: fmtPct(p.plan), options: { ...CELL, align: 'right' as const } },
        { text: fmtPct(p.actual), options: { ...CELL, align: 'right' as const } },
        {
          text: fmtSignedPct(p.periodVariance),
          options: { ...CELL, align: 'right' as const, bold: true, color: p.periodVariance >= 0 ? C.positive : C.danger },
        },
        {
          text: fmtSignedPct(p.variance),
          options: { ...CELL, align: 'right' as const, color: p.variance >= 0 ? C.positive : C.danger },
        },
      ]),
    ],
    {
      ...baseTableProps(tableY + 0.24, 0.28 * (worst.length + 1)),
      colW: [4.13, 1.8, 1.8, 2.25, 2.25],
      rowH: 0.28,
    },
  );
}
