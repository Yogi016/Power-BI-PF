import type PptxGenJS from 'pptxgenjs';
import { C, CHART_BASE, FONT, L, MASTER, addKpiTile, addSlideFrame, toneColor } from '../reportTheme';
import { formatBudgetJuta } from '../../../utils/formatters';
import {
  ACTIVITY_BADGE, ALL_STATUSES, fmtPct, fmtSignedPct, fmtDate, headlineVerdict,
  type ProjectReportModel,
} from '../projectReportModel';
import { addBlockLabel, addComboChart, addEmptyState, addFindings, baseTableProps, headerRow, CELL } from './helpers';
import { curveChartSpec, CURVE_AXIS_OPTS } from './curve';

/** Row height for the status breakdown table, tuned to fill the left column. */
const STATUS_ROW_H = 0.4;

/** Four tiles across the content width. */
function kpiRow(slide: PptxGenJS.Slide, m: ProjectReportModel, y: number): void {
  const gap = 0.2;
  const w = (L.contentW - gap * 3) / 4;

  addKpiTile(slide, {
    x: L.margin, y, w, h: 1.08,
    label: 'Rencana', value: fmtPct(m.planned), caption: 'Baseline kumulatif',
  });
  addKpiTile(slide, {
    x: L.margin + (w + gap), y, w, h: 1.08,
    label: 'Aktual', value: fmtPct(m.actual), caption: 'Realisasi kumulatif',
  });
  addKpiTile(slide, {
    x: L.margin + (w + gap) * 2, y, w, h: 1.08,
    label: 'Varians', value: fmtSignedPct(m.variance),
    caption: 'Aktual − Rencana', tone: m.variance >= 0 ? 'positive' : m.tone,
  });
  addKpiTile(slide, {
    x: L.margin + (w + gap) * 3, y, w, h: 1.08,
    label: 'Sisa Waktu',
    value:
      m.daysRemaining === null
        ? '—'
        : m.daysRemaining >= 0
          ? `${m.daysRemaining} hari`
          : `−${Math.abs(m.daysRemaining)} hari`,
    caption: m.daysRemaining !== null && m.daysRemaining < 0 ? 'Melewati tanggal akhir' : `Hingga ${fmtDate(m.project.endDate)}`,
    tone: m.daysRemaining !== null && m.daysRemaining < 0 ? 'danger' : undefined,
  });
}

/** Slide 2 — executive summary. */
export function addExecutiveSummarySlide(pptx: PptxGenJS, m: ProjectReportModel): void {
  const slide = pptx.addSlide({ masterName: MASTER.CONTENT });

  addSlideFrame(slide, {
    kicker: 'Ringkasan Eksekutif',
    title: headlineVerdict(m),
    takeaway: `Status proyek: ${m.healthLabel}. ${
      m.risks.length > 0
        ? `${m.risks.length} risiko teridentifikasi dan ${m.recommendations.length} tindakan direkomendasikan.`
        : 'Tidak ada risiko material yang teridentifikasi.'
    }`,
    tone: m.tone,
    source: 'Agregasi data proyek, aktivitas, dan Kurva-S per tanggal laporan',
  });

  kpiRow(slide, m, L.bodyY);

  const blockY = L.bodyY + 1.32;
  const blockH = L.bodyBottom - blockY;
  const leftW = L.contentW * 0.55;

  addBlockLabel(slide, 'Temuan utama', L.margin, blockY, leftW);
  addFindings(slide, m.findings, { x: L.margin, y: blockY + 0.26, w: leftW - 0.3, h: blockH - 0.26 });

  const rx = L.margin + leftW + 0.2;
  const rw = L.contentW - leftW - 0.2;
  addBlockLabel(slide, 'Kurva-S rencana vs realisasi', rx, blockY, rw);
  if (m.curve.length > 0) {
    addComboChart(slide, curveChartSpec(pptx, m), {
      ...CHART_BASE,
      ...CURVE_AXIS_OPTS,
      x: rx, y: blockY + 0.24, w: rw, h: blockH - 0.24,
      legendFontSize: 8,
    });
  } else {
    slide.addText('Belum ada data Kurva-S.', {
      x: rx, y: blockY + 0.24, w: rw, h: 0.5,
      fontFace: FONT, fontSize: 10, color: C.inkMuted,
    });
  }
}

/** Slide 3 — KPI dashboard and activity status breakdown. */
export function addStatusSlide(pptx: PptxGenJS, m: ProjectReportModel): void {
  const slide = pptx.addSlide({ masterName: MASTER.CONTENT });

  const total = m.activities.length;
  addSlideFrame(slide, {
    kicker: 'Status Aktivitas',
    title:
      total === 0
        ? 'Belum ada aktivitas terdata untuk proyek ini'
        : `${m.statusCounts.completed} dari ${total} aktivitas selesai, ${m.statusCounts.delayed} terlambat`,
    takeaway:
      total === 0
        ? 'Rincian aktivitas belum diinput, sehingga progres belum dapat diurai per aktivitas.'
        : `Bobot terselesaikan ${fmtPct(m.weightByStatus.completed)} dari total bobot ${fmtPct(m.totalWeight)}; bobot pada aktivitas terlambat ${fmtPct(m.weightByStatus.delayed)}.`,
    tone: m.statusCounts.delayed > 0 ? 'danger' : m.tone,
    source: 'Tabel activities (status & bobot)',
  });

  if (total === 0) {
    addEmptyState(slide, 'Belum ada aktivitas terdata untuk proyek ini.');
    return;
  }

  // --- left: doughnut of status distribution -------------------------------
  const present = ALL_STATUSES.filter((s) => m.statusCounts[s] > 0);
  const donutW = 4.6;
  addBlockLabel(slide, 'Distribusi status aktivitas', L.margin, L.bodyY, donutW);
  slide.addChart(
    pptx.ChartType.doughnut,
    [
      {
        name: 'Status',
        labels: present.map((s) => ACTIVITY_BADGE[s].label),
        values: present.map((s) => m.statusCounts[s]),
      },
    ],
    {
      ...CHART_BASE,
      x: L.margin, y: L.bodyY + 0.24, w: donutW, h: L.bodyH - 0.24,
      chartColors: present.map((s) => toneColor(ACTIVITY_BADGE[s].status)),
      holeSize: 55,
      showPercent: true,
      dataLabelColor: 'FFFFFF',
      dataLabelFontFace: FONT,
      dataLabelFontSize: 9,
      legendPos: 'b',
    },
  );

  // --- right: the same data as numbers, plus project meta ------------------
  const tx = L.margin + donutW + 0.3;
  const tw = L.contentW - donutW - 0.3;

  addBlockLabel(slide, 'Rincian per status', tx, L.bodyY, tw);
  slide.addTable(
    [
      headerRow(['Status', 'Jumlah', 'Bobot', '% dari total'], ['left', 'right', 'right', 'right']),
      ...ALL_STATUSES.map((s) => [
        {
          text: ACTIVITY_BADGE[s].label,
          options: { ...CELL, bold: true, color: toneColor(ACTIVITY_BADGE[s].status) },
        },
        { text: String(m.statusCounts[s]), options: { ...CELL, align: 'right' as const } },
        { text: fmtPct(m.weightByStatus[s]), options: { ...CELL, align: 'right' as const } },
        {
          text: m.totalWeight > 0 ? fmtPct((m.weightByStatus[s] / m.totalWeight) * 100) : '—',
          options: { ...CELL, align: 'right' as const },
        },
      ]),
      [
        { text: 'Total', options: { ...CELL, bold: true, fill: { color: C.surfaceSunken } } },
        { text: String(total), options: { ...CELL, align: 'right' as const, bold: true, fill: { color: C.surfaceSunken } } },
        { text: fmtPct(m.totalWeight), options: { ...CELL, align: 'right' as const, bold: true, fill: { color: C.surfaceSunken } } },
        { text: '100,0%', options: { ...CELL, align: 'right' as const, bold: true, fill: { color: C.surfaceSunken } } },
      ],
    ],
    {
      ...baseTableProps(L.bodyY + 0.24, STATUS_ROW_H * (ALL_STATUSES.length + 2)),
      x: tx,
      w: tw,
      colW: [tw * 0.34, tw * 0.16, tw * 0.22, tw * 0.28],
      rowH: STATUS_ROW_H,
    },
  );

  // Project fundamentals — the context a reader needs to judge the numbers,
  // sized to run all the way to the footer rule rather than stopping halfway.
  const metaY = L.bodyY + 0.24 + STATUS_ROW_H * (ALL_STATUSES.length + 2) + 0.28;
  addBlockLabel(slide, 'Informasi proyek', tx, metaY, tw);
  const meta: [string, string][] = [
    ['Lokasi', m.project.location || '—'],
    ['Kategori', m.project.category || '—'],
    ['Durasi', m.daysTotal !== null ? `${m.daysTotal} hari (${fmtDate(m.project.startDate)} – ${fmtDate(m.project.endDate)})` : '—'],
    ['Waktu terpakai', m.timeElapsedPct !== null ? fmtPct(m.timeElapsedPct) : '—'],
    ['Anggaran', m.project.budget != null ? formatBudgetJuta(m.project.budget) : '—'],
    ['Evidence terlampir', `${m.evidenceCount} dokumen`],
  ];
  if (m.project.description) meta.push(['Uraian', m.project.description]);

  slide.addText(
    meta.flatMap(([k, v]) => [
      { text: `${k}: `, options: { bold: true, color: C.inkMuted, breakLine: false } },
      { text: v, options: { color: C.inkBody, breakLine: true } },
    ]),
    {
      x: tx, y: metaY + 0.24, w: tw, h: L.bodyBottom - metaY - 0.24,
      fontFace: FONT, fontSize: 9.5, valign: 'top', lineSpacingMultiple: 1.25,
    },
  );
}
