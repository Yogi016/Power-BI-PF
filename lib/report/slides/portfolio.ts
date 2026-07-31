/**
 * Slides for the portfolio deck — the report behind the dashboard's year
 * filter. Same chrome, grid, and palette as the single-project deck; only the
 * unit of analysis changes, from one project to the filtered set.
 *
 * Density is deliberate. Every content slide fills its body band: the deck is
 * read in a meeting, and a page carrying six rows in a space built for eighteen
 * reads as unfinished.
 */
import type PptxGenJS from 'pptxgenjs';
import {
  C, CHART_BASE, CONFIDENTIALITY, FONT, L, MASTER, addKpiTile, addSlideFrame, toneColor,
} from '../reportTheme';
import { formatBudgetJuta } from '../../../utils/formatters';
import { AT_RISK_THRESHOLD } from '../../../utils/dashboardMetrics';
import { HEALTH_BADGE } from '../../../components/dashboard/projectHealth';
// Straight from `format`, not the re-export on `projectReportModel`: that
// module reaches the Supabase client, which the portfolio deck never needs.
import { fmtDateLong, fmtPct, fmtSignedPct } from '../format';
import {
  ALL_HEALTH, portfolioVerdict,
  type PortfolioProjectRow, type PortfolioReportModel,
} from '../portfolioReportModel';
import { addLightCoverSlide } from './coverLight';
import {
  addBlockLabel, addComboChart, addEmptyState, addFindings, addPaginatedTable,
  baseTableProps, headerRow, CELL,
} from './helpers';

/** Thins category labels so a long month axis does not turn into a grey smear. */
function thinLabels(labels: string[], maxLabels = 14): string[] {
  if (labels.length <= maxLabels) return labels;
  const step = Math.ceil(labels.length / maxLabels);
  return labels.map((l, i) => (i % step === 0 || i === labels.length - 1 ? l : ''));
}

/** Category axis labels have a fixed gutter; long project names must fit it. */
const truncate = (s: string, max: number): string =>
  s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;

// =====================================================
// 1. COVER
// =====================================================

export function addPortfolioCoverSlide(pptx: PptxGenJS, m: PortfolioReportModel): void {
  addLightCoverSlide(pptx, {
    kicker: `Laporan Portfolio Proyek  ·  ${m.periodLabel}`,
    title: m.scopeLabel,
    subtitle: portfolioVerdict(m),
    stats: [
      { label: 'Proyek', value: String(m.total), caption: m.periodLabel },
      { label: 'Rata² Rencana', value: fmtPct(m.avgPlanned), caption: 'Baseline kumulatif' },
      { label: 'Rata² Realisasi', value: fmtPct(m.avgActual), caption: 'Aktual kumulatif' },
      {
        label: 'Varians',
        value: fmtSignedPct(m.avgVariance),
        caption: 'Realisasi − Rencana',
        tone: m.avgVariance >= 0 ? 'positive' : m.tone,
      },
    ],
    meta: ALL_HEALTH.map((h) => ({
      label: HEALTH_BADGE[h].label,
      value: `${m.healthCounts[h]} proyek`,
    })),
    footer:
      `Disusun ${fmtDateLong(m.generatedAt)}  ·  Pertamina Foundation — Fungsi Lingkungan` +
      (m.totalBudget !== null ? `  ·  Anggaran ${formatBudgetJuta(m.totalBudget)}` : '') +
      `  ·  ${CONFIDENTIALITY}`,
  });
}

// =====================================================
// 2. EXECUTIVE SUMMARY
// =====================================================

/** Three columns under the KPI row: findings, status mix, and the top three. */
export function addPortfolioSummarySlide(pptx: PptxGenJS, m: PortfolioReportModel): void {
  const slide = pptx.addSlide({ masterName: MASTER.CONTENT });

  addSlideFrame(slide, {
    kicker: 'Ringkasan Eksekutif',
    title: portfolioVerdict(m),
    takeaway:
      m.total === 0
        ? 'Tidak ada proyek dengan data Kurva-S pada filter yang dipilih.'
        : `Lingkup: ${m.scopeLabel}, ${m.periodLabel.toLowerCase()}, ${m.total} proyek.` +
          (m.budgetAtRisk ? ` Anggaran pada proyek berisiko ${formatBudgetJuta(m.budgetAtRisk)}.` : ''),
    tone: m.tone,
    source: `Rata-rata sederhana lintas proyek; agregasi berbobot anggaran ada pada slide Kurva-S`,
  });

  if (m.total === 0) {
    addEmptyState(
      slide,
      'Tidak ada proyek pada filter ini.',
      'Pilih tahun lain pada dashboard, atau lengkapi baseline Kurva-S di menu Manage Data.',
    );
    return;
  }

  // --- KPI row -------------------------------------------------------------
  const gap = 0.18;
  const kpiW = (L.contentW - gap * 3) / 4;
  const kpis: [string, string, string, 'positive' | 'warning' | 'danger' | 'neutral' | undefined][] = [
    ['Proyek', String(m.total), m.periodLabel, undefined],
    ['Rata² Rencana', fmtPct(m.avgPlanned), 'Baseline kumulatif', undefined],
    ['Rata² Realisasi', fmtPct(m.avgActual), 'Aktual kumulatif', undefined],
    ['Varians', fmtSignedPct(m.avgVariance), 'Realisasi − Rencana', m.avgVariance >= 0 ? 'positive' : m.tone],
  ];
  kpis.forEach(([label, value, caption, tone], i) => {
    addKpiTile(slide, {
      x: L.margin + i * (kpiW + gap), y: L.bodyY, w: kpiW, h: 1.06,
      label, value, caption, tone,
    });
  });

  // --- three columns -------------------------------------------------------
  const blockY = L.bodyY + 1.26;
  const blockH = L.bodyBottom - blockY;
  const colGap = 0.2;
  const findW = 5.5;
  const donutW = 3.1;
  const riskW = L.contentW - findW - donutW - colGap * 2;

  addBlockLabel(slide, 'Temuan utama', L.margin, blockY, findW);
  addFindings(slide, m.findings, { x: L.margin, y: blockY + 0.26, w: findW - 0.2, h: blockH - 0.26 });

  const donutX = L.margin + findW + colGap;
  addBlockLabel(slide, 'Distribusi status', donutX, blockY, donutW);
  const present = ALL_HEALTH.filter((h) => m.healthCounts[h] > 0);
  slide.addChart(
    pptx.ChartType.doughnut,
    [{
      name: 'Status',
      labels: present.map((h) => HEALTH_BADGE[h].label),
      values: present.map((h) => m.healthCounts[h]),
    }],
    {
      ...CHART_BASE,
      x: donutX, y: blockY + 0.22, w: donutW, h: blockH - 0.22,
      chartColors: present.map((h) => toneColor(HEALTH_BADGE[h].status)),
      holeSize: 52,
      showPercent: true,
      dataLabelColor: 'FFFFFF',
      dataLabelFontFace: FONT,
      dataLabelFontSize: 9,
      legendPos: 'b',
      legendFontSize: 8,
    },
  );

  // Top three by deviation — the names a reader repeats after the meeting.
  const riskX = donutX + donutW + colGap;
  const top3 = m.worst.slice(0, 3);
  addBlockLabel(slide, 'Perlu perhatian segera', riskX, blockY, riskW);
  if (top3.length === 0) {
    slide.addText('Tidak ada proyek yang tertinggal dari baseline.', {
      x: riskX, y: blockY + 0.28, w: riskW, h: 0.5,
      fontFace: FONT, fontSize: 10, color: C.inkMuted, valign: 'top',
    });
  } else {
    const cardGap = 0.14;
    const cardH = (blockH - 0.26 - cardGap * (top3.length - 1)) / top3.length;
    top3.forEach((r, i) => {
      const y = blockY + 0.26 + i * (cardH + cardGap);
      slide.addShape('rect', {
        x: riskX, y, w: riskW, h: cardH,
        fill: { color: C.surface }, line: { color: C.hairline, width: 1 },
      });
      slide.addShape('rect', {
        x: riskX, y, w: 0.05, h: cardH,
        fill: { color: toneColor(r.tone) }, line: { type: 'none' },
      });
      slide.addText(truncate(r.name, 46), {
        x: riskX + 0.16, y: y + 0.1, w: riskW - 0.32, h: cardH * 0.46,
        fontFace: FONT, fontSize: 10, bold: true, color: C.ink, valign: 'top',
      });
      slide.addText(fmtSignedPct(r.variance), {
        x: riskX + 0.16, y: y + cardH - 0.5, w: riskW * 0.45, h: 0.36,
        fontFace: FONT, fontSize: 17, bold: true, color: toneColor(r.tone), valign: 'middle',
      });
      // Kept to one line: "22% dari 100%" wrapped and broke the card's baseline.
      slide.addText(`${truncate(r.pic || '—', 16)}  ·  ${fmtPct(r.actual)}`, {
        x: riskX + riskW * 0.45, y: y + cardH - 0.48, w: riskW * 0.55 - 0.16, h: 0.32,
        fontFace: FONT, fontSize: 8.5, color: C.inkMuted, valign: 'middle', align: 'right',
      });
    });
  }
}

// =====================================================
// 3. AGGREGATE S-CURVE
// =====================================================

export function addPortfolioCurveSlide(pptx: PptxGenJS, m: PortfolioReportModel): void {
  const slide = pptx.addSlide({ masterName: MASTER.CONTENT });

  // The last point that carries realisation, not the last point of the series:
  // the baseline runs to year end while realisation stops at the last reported
  // month, so `curve[curve.length - 1].actual` is normally null.
  const last = m.curveLast;
  const lastGap = last?.variance ?? null;

  addSlideFrame(slide, {
    kicker: 'Kurva-S Portfolio',
    title:
      last === null
        ? 'Belum ada titik realisasi agregat pada periode ini'
        : lastGap === null
          ? `Realisasi agregat ${fmtPct(last.actual)} per ${last.label}`
          : `Realisasi agregat menyimpang ${fmtSignedPct(lastGap)} dari baseline`,
    takeaway:
      last === null
        ? 'Baseline portfolio terpasang, namun belum ada realisasi yang tercatat pada periode terpilih.'
        : `Pada ${last.label} — periode terakhir dengan realisasi tercatat — rencana ${last.plan !== null ? fmtPct(last.plan) : '—'} vs realisasi ${fmtPct(last.actual)}. ` +
          'Angka ini berbobot anggaran, sehingga berbeda dari rata-rata sederhana pada ringkasan eksekutif.',
    tone: m.tone,
    source:
      m.curveSource === 'supabase'
        ? `s_curve_baseline & s_curve_actual (bulanan, ${m.periodLabel.toLowerCase()}) — sama dengan grafik dashboard`
        : 'Rata-rata Kurva-S proyek dalam lingkup (data lokal)',
  });

  if (m.curve.length === 0) {
    addEmptyState(slide, 'Belum ada data Kurva-S untuk lingkup dan periode ini.');
    return;
  }

  const labels = thinLabels(m.curve.map((p) => p.label));
  const chartW = L.contentW - 3.05;
  addComboChart(
    slide,
    [
      {
        type: pptx.ChartType.line,
        data: [{ name: 'Rencana (baseline)', labels, values: m.curve.map((p) => p.plan) as number[] }],
        options: { chartColors: [C.series[1]], lineSize: 2, lineDash: 'dash', lineDataSymbol: 'none' },
      },
      {
        type: pptx.ChartType.line,
        data: [{ name: 'Realisasi', labels, values: m.curve.map((p) => p.actual) as number[] }],
        options: { chartColors: [C.action], lineSize: 2.75, lineDataSymbol: 'circle', lineDataSymbolSize: 5 },
      },
    ],
    {
      ...CHART_BASE,
      valAxisMinVal: 0,
      valAxisMaxVal: 100,
      valAxisMajorUnit: 20,
      valAxisLabelFormatCode: '0"%"',
      displayBlanksAs: 'gap',
      x: L.margin, y: L.bodyY, w: chartW, h: L.bodyH,
    },
  );

  // Read-out panel: the three numbers a reviewer asks for next.
  const px = L.margin + chartW + 0.25;
  const pw = L.contentW - chartW - 0.25;
  addBlockLabel(
    slide,
    last ? `Agregat berbobot · ${last.label}` : 'Agregat berbobot anggaran',
    px, L.bodyY, pw,
  );

  const readout: [string, string, string][] = [
    ['Rencana', last?.plan != null ? fmtPct(last.plan) : '—', C.inkBody],
    ['Realisasi', last ? fmtPct(last.actual) : '—', C.action],
    ['Varians', lastGap !== null ? fmtSignedPct(lastGap) : '—', (lastGap ?? 0) >= 0 ? C.positive : C.danger],
  ];
  const readoutTop = L.bodyY + 0.3;
  const slot = 0.95;
  readout.forEach(([label, value, color], i) => {
    const y = readoutTop + i * slot;
    slide.addText(label.toUpperCase(), {
      x: px, y, w: pw, h: 0.2,
      fontFace: FONT, fontSize: 8.5, bold: true, charSpacing: 0.8, color: C.inkMuted,
    });
    slide.addText(value, {
      x: px, y: y + 0.18, w: pw, h: 0.5,
      fontFace: FONT, fontSize: 22, bold: true, color,
    });
  });

  const noteY = readoutTop + slot * 3 + 0.06;
  slide.addShape('rect', {
    x: px, y: noteY, w: pw, h: 0.01,
    fill: { color: C.hairline }, line: { type: 'none' },
  });
  const notes = [
    `${m.total} proyek diagregasi pada ${m.curve.length} titik pengukuran.`,
    `${m.healthCounts['at-risk']} berisiko, ${m.healthCounts.behind} tertinggal, ${m.healthCounts['not-started']} belum mulai.`,
    `Rata-rata sederhana per proyek: rencana ${fmtPct(m.avgPlanned)}, realisasi ${fmtPct(m.avgActual)}.`,
  ];
  if (m.totalBudget !== null) notes.push(`Total anggaran ${formatBudgetJuta(m.totalBudget)}.`);
  slide.addText(
    notes.map((t) => ({ text: t, options: { bullet: { characterCode: '2022' }, breakLine: true } })),
    {
      x: px, y: noteY + 0.14, w: pw, h: L.bodyBottom - noteY - 0.14,
      fontFace: FONT, fontSize: 9, color: C.inkMuted, valign: 'top', lineSpacingMultiple: 1.2,
    },
  );
}

// =====================================================
// 4. DEVIATION RANKING
// =====================================================

/**
 * The exceptions, as a chart rather than a table.
 *
 * An earlier draft repeated the ten worst rows here and then again as rows 1–10
 * of the full project list two slides later. A bar chart ranks them at a glance
 * and earns its page; the PIC roll-up beside it answers the question the chart
 * provokes — is the slippage concentrated on one person's portfolio?
 */
export function addPortfolioRankingSlide(pptx: PptxGenJS, m: PortfolioReportModel): void {
  const slide = pptx.addSlide({ masterName: MASTER.CONTENT });

  const worstPic = m.byPic.find((p) => p.count > 1);

  addSlideFrame(slide, {
    kicker: 'Prioritas Perhatian',
    title:
      m.worst.length === 0
        ? 'Tidak ada proyek dengan deviasi negatif terhadap baseline'
        : `${m.worst.length} proyek dengan deviasi terbesar terhadap baseline`,
    takeaway:
      m.worst.length === 0
        ? 'Seluruh proyek yang telah mencatat realisasi berada pada atau di atas baseline.'
        : `Deviasi terbesar ${fmtSignedPct(m.worst[0].variance)} pada ${m.worst[0].name}. ` +
          (worstPic
            ? `Portfolio ${worstPic.pic} rata-rata ${fmtSignedPct(worstPic.avgVariance)} atas ${worstPic.count} proyek.`
            : `Ambang berisiko: varians di bawah ${fmtSignedPct(AT_RISK_THRESHOLD)}.`),
    tone: m.worst.length === 0 ? 'positive' : m.tone,
    source: 'Varians = realisasi kumulatif − baseline kumulatif pada titik pengukuran terakhir',
  });

  if (m.worst.length === 0) {
    addEmptyState(
      slide,
      'Tidak ada proyek yang tertinggal dari baseline.',
      'Setiap proyek dengan realisasi tercatat berada pada atau di atas rencana untuk periode ini.',
    );
    return;
  }

  // --- left: horizontal ranking bars ---------------------------------------
  // Reversed so the worst sits at the top: pptxgenjs plots the first category
  // at the bottom of a horizontal bar chart.
  const ranked = [...m.worst].reverse();
  const chartW = L.contentW - 4.5;
  addBlockLabel(slide, 'Varians terhadap baseline', L.margin, L.bodyY, chartW);
  slide.addChart(
    pptx.ChartType.bar,
    [{
      name: 'Varians',
      labels: ranked.map((r) => truncate(r.name, 34)),
      values: ranked.map((r) => r.variance),
    }],
    {
      ...CHART_BASE,
      x: L.margin, y: L.bodyY + 0.22, w: chartW, h: L.bodyH - 0.22,
      barDir: 'bar',
      barGapWidthPct: 40,
      chartColors: ranked.map((r) => toneColor(r.tone)),
      showLegend: false,
      showValue: true,
      dataLabelFormatCode: '0.0"%"',
      dataLabelFontFace: FONT,
      dataLabelFontSize: 8,
      dataLabelColor: C.inkBody,
      dataLabelPosition: 'outEnd',
      catAxisLabelPos: 'low',
      catAxisLabelFontSize: 8,
      valAxisLabelFormatCode: '0"%"',
    },
  );

  // --- right: PIC roll-up ---------------------------------------------------
  const tx = L.margin + chartW + 0.3;
  const tw = L.contentW - chartW - 0.3;
  addBlockLabel(slide, 'Ringkasan per PIC', tx, L.bodyY, tw);

  // Row height stretches toward the band, then a read-out fills whatever is
  // left: five PICs in a column sized for eleven would otherwise sit in the top
  // third of the slide.
  const picRows = m.byPic.slice(0, 11);
  const tableTop = L.bodyY + 0.22;
  const rowH = Math.min(0.46, Math.max(0.26, (L.bodyH - 0.22) / (picRows.length + 1)));
  const tableH = (picRows.length + 1) * rowH;
  slide.addTable(
    [
      headerRow(['PIC', 'Proyek', 'Berisiko', 'Rata² varians'], ['left', 'right', 'right', 'right']),
      ...picRows.map((p) => [
        { text: truncate(p.pic, 18), options: { ...CELL, bold: true, color: C.ink } },
        { text: String(p.count), options: { ...CELL, align: 'right' as const } },
        {
          text: String(p.atRisk),
          options: { ...CELL, align: 'right' as const, color: p.atRisk > 0 ? C.danger : C.inkMuted },
        },
        {
          text: fmtSignedPct(p.avgVariance, 1),
          options: {
            ...CELL, align: 'right' as const, bold: true,
            color: p.avgVariance >= 0 ? C.positive : C.danger,
          },
        },
      ]),
    ],
    {
      ...baseTableProps(tableTop, tableH),
      x: tx,
      w: tw,
      colW: [tw * 0.36, tw * 0.19, tw * 0.2, tw * 0.25],
      rowH,
    },
  );

  const noteY = tableTop + tableH + 0.22;
  const noteH = L.bodyBottom - noteY;
  if (noteH < 0.6) return;

  const heaviest = [...m.byPic].sort((a, b) => b.count - a.count)[0];
  const picsWithRisk = m.byPic.filter((p) => p.atRisk > 0).length;
  const spread = m.byPic.length > 1
    ? Math.round((m.byPic[m.byPic.length - 1].avgVariance - m.byPic[0].avgVariance) * 10) / 10
    : null;

  const notes: string[] = [];
  if (heaviest) {
    notes.push(
      `${heaviest.pic} memegang ${heaviest.count} dari ${m.total} proyek (${fmtPct((heaviest.count / m.total) * 100, 0)} lingkup).`,
    );
  }
  notes.push(
    picsWithRisk > 0
      ? `${picsWithRisk} dari ${m.byPic.length} PIC memiliki minimal satu proyek berisiko.`
      : 'Tidak ada PIC dengan proyek berisiko pada periode ini.',
  );
  if (spread !== null) {
    notes.push(`Rentang rata-rata varians antar PIC ${fmtPct(spread, 1)}.`);
  }

  addBlockLabel(slide, 'Konsentrasi risiko', tx, noteY, tw);
  slide.addText(
    notes.map((t) => ({ text: t, options: { bullet: { characterCode: '2022' }, breakLine: true } })),
    {
      x: tx, y: noteY + 0.24, w: tw, h: noteH - 0.24,
      fontFace: FONT, fontSize: 9, color: C.inkMuted, valign: 'top', lineSpacingMultiple: 1.2,
    },
  );
}

// =====================================================
// 5. FULL PROJECT TABLE
// =====================================================

/** Zebra banding — the standard aid for reading a wide 17-row table. */
const bandFill = (i: number) => (i % 2 === 1 ? { fill: { color: C.canvas } } : {});

const projectRow = (r: PortfolioProjectRow, rank: number, i: number): PptxGenJS.TableRow => {
  const band = bandFill(i);
  return [
    { text: String(rank), options: { ...CELL, ...band, align: 'center' as const, color: C.inkFaint } },
    { text: r.name, options: { ...CELL, ...band, bold: true, color: C.ink } },
    { text: r.pic || '—', options: { ...CELL, ...band } },
    { text: fmtPct(r.planned), options: { ...CELL, ...band, align: 'right' as const } },
    { text: fmtPct(r.actual), options: { ...CELL, ...band, align: 'right' as const } },
    {
      text: fmtSignedPct(r.variance),
      options: {
        ...CELL, ...band, align: 'right' as const, bold: true,
        color: r.variance >= 0 ? C.positive : C.danger,
      },
    },
    { text: r.healthLabel, options: { ...CELL, ...band, bold: true, color: toneColor(r.tone) } },
  ];
};

/** The full list, paginated. 18 rows per slide fills the band. */
export function addPortfolioTableSlides(pptx: PptxGenJS, m: PortfolioReportModel): void {
  addPaginatedTable(pptx, {
    frame: {
      kicker: 'Daftar Proyek',
      title: `${m.total} proyek dalam lingkup ${m.periodLabel.toLowerCase()}`,
      takeaway: `Diurutkan dari status paling kritis (berisiko → tertinggal → belum mulai → on-track). Rata-rata portfolio: rencana ${fmtPct(m.avgPlanned)}, realisasi ${fmtPct(m.avgActual)}.`,
      tone: m.tone,
      source: 'Tabel projects + s_curve_baseline & s_curve_actual',
    },
    header: headerRow(['#', 'Proyek', 'PIC', 'Rencana', 'Realisasi', 'Varians', 'Status'], [
      'center', 'left', 'left', 'right', 'right', 'right', 'left',
    ]),
    rows: m.rows.map((r, i) => projectRow(r, i + 1, i)),
    colW: [0.5, 4.68, 1.7, 1.25, 1.35, 1.25, 1.5],
    rowsPerSlide: 18,
    minRowH: 0.26,
    // Tuned so a balanced 12–18 row page fills its band exactly rather than
    // stopping short of the footer — including continuation pages, whose band
    // is taller because they carry no takeaway strip.
    maxRowH: 0.44,
  });
}

// =====================================================
// 6. ACTION PLAN
// =====================================================

/**
 * Recommendations as a table, not cards.
 *
 * Cards work for the two or three actions a single project yields; a portfolio
 * routinely yields six or more, and `balancedPages` was splitting six across
 * two slides of three — half a page of white on each. One table holds eight.
 */
export function addPortfolioRecommendationSlides(pptx: PptxGenJS, m: PortfolioReportModel): void {
  if (m.recommendations.length === 0) return;

  addPaginatedTable(pptx, {
    frame: {
      kicker: 'Rencana Aksi',
      title: `${m.recommendations.length} tindakan direkomendasikan untuk periode berikutnya`,
      takeaway: 'Setiap tindakan memiliki pemilik dan target waktu agar dapat diverifikasi pada rapat berikutnya.',
      tone: m.tone,
      source: 'Turunan dari status dan varians proyek dalam lingkup',
    },
    header: headerRow(['#', 'Tindakan', 'Pemilik', 'Target', 'Dampak yang diharapkan'], [
      'center', 'left', 'left', 'left', 'left',
    ]),
    rows: m.recommendations.map((r, i) => {
      const band = bandFill(i);
      return [
        { text: String(i + 1), options: { ...CELL, ...band, align: 'center' as const, color: C.inkFaint } },
        { text: r.action, options: { ...CELL, ...band, bold: true, color: C.ink } },
        { text: r.owner, options: { ...CELL, ...band } },
        { text: r.due, options: { ...CELL, ...band } },
        { text: r.impact, options: { ...CELL, ...band, color: C.inkMuted } },
      ];
    }),
    colW: [0.5, 4.9, 1.6, 2.2, 3.03],
    rowsPerSlide: 8,
    minRowH: 0.4,
    maxRowH: 0.72,
  });
}

// =====================================================
// 7. METHODOLOGY
// =====================================================

export function addPortfolioMethodologySlide(pptx: PptxGenJS, m: PortfolioReportModel): void {
  const slide = pptx.addSlide({ masterName: MASTER.CONTENT });

  addSlideFrame(slide, {
    kicker: 'Metodologi',
    title: 'Cara angka pada laporan ini dihitung',
    takeaway: 'Setiap angka pada deck ini dapat ditelusuri ke data yang sama dengan yang tampil di dashboard.',
    tone: 'neutral',
    source: `Dibuat otomatis pada ${fmtDateLong(m.generatedAt)}`,
  });

  const definitions: [string, string][] = [
    ['Rencana & Realisasi', 'Nilai kumulatif terakhir dari s_curve_baseline dan s_curve_actual pada periode terpilih.'],
    ['Varians', 'Realisasi kumulatif − rencana kumulatif. Negatif berarti tertinggal dari baseline.'],
    ['Status', `On-track: varians ≥ 0. Tertinggal: ${fmtSignedPct(AT_RISK_THRESHOLD)} ≤ varians < 0. Berisiko: varians < ${fmtSignedPct(AT_RISK_THRESHOLD)}. Belum mulai: belum ada realisasi tercatat.`],
    ['Dua angka agregat', `Ringkasan eksekutif memakai rata-rata sederhana lintas proyek (${fmtPct(m.avgActual)}); slide Kurva-S memakai agregasi berbobot anggaran, seperti grafik dashboard. Keduanya benar untuk pertanyaan yang berbeda.`],
    ['Ringkasan per PIC', 'Rata-rata varians seluruh proyek yang dipegang satu PIC dalam lingkup ini.'],
  ];

  const provenance: [string, string][] = [
    ['Lingkup', `${m.scopeLabel} — ${m.total} proyek. Sama persis dengan daftar yang tampil di dashboard saat laporan diunduh.`],
    ['Filter tahun', m.year === null
      ? 'Tidak ada filter: seluruh titik Kurva-S proyek diperhitungkan.'
      : `Seri dipotong pada tahun ${m.year}. Karena nilai bersifat kumulatif, titik terakhir berarti "progres kumulatif per akhir ${m.year}".`],
    ['Sumber Kurva-S', m.curveSource === 'supabase'
      ? 'Agregasi berbobot anggaran per periode dari s_curve_baseline & s_curve_actual.'
      : 'Rata-rata sederhana lintas proyek karena data agregat server tidak tersedia.'],
    ['Anggaran', m.totalBudget !== null
      ? `Total ${formatBudgetJuta(m.totalBudget)}${m.budgetAtRisk ? `, di antaranya ${formatBudgetJuta(m.budgetAtRisk)} pada proyek berisiko` : ''}.`
      : 'Tidak tersedia untuk proyek dalam lingkup ini.'],
    ['Tabel sumber', 'projects, s_curve_baseline, s_curve_actual'],
  ];

  // Two columns over the upper band, then a limitations well fills the rest.
  // The definitions alone left the bottom third of the slide blank.
  const colW = (L.contentW - 0.3) / 2;
  const wellH = 1.25;
  const colH = L.bodyH - wellH - 0.3;

  const column = (heading: string, entries: [string, string][], x: number): void => {
    addBlockLabel(slide, heading, x, L.bodyY, colW);
    slide.addText(
      entries.flatMap(([k, v]) => [
        { text: `${k}. `, options: { bold: true, color: C.ink, breakLine: false } },
        { text: v, options: { color: C.inkBody, breakLine: true } },
      ]),
      {
        x, y: L.bodyY + 0.26, w: colW, h: colH - 0.26,
        fontFace: FONT, fontSize: 10.5, valign: 'top', lineSpacingMultiple: 1.35, paraSpaceAfter: 8,
      },
    );
  };

  column('Definisi', definitions, L.margin);
  column('Sumber data & cakupan', provenance, L.margin + colW + 0.3);

  const wellY = L.bodyBottom - wellH;
  slide.addShape('rect', {
    x: L.margin, y: wellY, w: L.contentW, h: wellH,
    fill: { color: C.actionTint }, line: { color: C.actionTintBorder, width: 1 },
  });
  slide.addText(
    [
      { text: 'Catatan keterbatasan. ', options: { bold: true, color: C.ink, breakLine: false } },
      {
        text:
          'Kurva-S mencerminkan progres yang diinput PIC pada menu Manage Data, bukan hasil verifikasi lapangan independen. ' +
          'Proyek tanpa baseline pada periode terpilih tidak muncul dalam laporan ini, sehingga jumlah proyek dapat berbeda dari total portfolio. ' +
          'Rekomendasi diturunkan secara otomatis dari status dan varians, dan tidak menggantikan penilaian profesional pengelola proyek.',
        options: { color: C.inkBody },
      },
    ],
    {
      x: L.margin + 0.2, y: wellY + 0.12, w: L.contentW - 0.4, h: wellH - 0.24,
      fontFace: FONT, fontSize: 10, valign: 'top', lineSpacingMultiple: 1.3,
    },
  );
}
