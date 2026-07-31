import type PptxGenJS from 'pptxgenjs';
import { C, FONT, L, MASTER, TINT, addSlideFrame, toneColor } from '../reportTheme';
import type { ProjectReportModel, RiskItem, RiskLevel } from '../projectReportModel';
import { addBlockLabel, addEmptyState, addPaginatedTable, balancedPages, headerRow, CELL } from './helpers';

const LEVELS: RiskLevel[] = ['Rendah', 'Sedang', 'Tinggi'];

/** Severity heat for a matrix cell: likelihood index + impact index, 0-4. */
const CELL_FILL = [
  TINT.positive, TINT.positive, TINT.warning,
  TINT.positive, TINT.warning, TINT.danger,
  TINT.warning, TINT.danger, TINT.danger,
];

const riskId = (i: number) => `R${i + 1}`;

/** Slide 8 — risk map. */
export function addRiskMatrixSlide(pptx: PptxGenJS, m: ProjectReportModel): void {
  const slide = pptx.addSlide({ masterName: MASTER.CONTENT });

  const high = m.risks.filter((r) => r.likelihood === 'Tinggi' && r.impact === 'Tinggi').length;

  addSlideFrame(slide, {
    kicker: 'Peta Risiko',
    title:
      m.risks.length === 0
        ? 'Tidak ada risiko material yang teridentifikasi'
        : `${m.risks.length} risiko teridentifikasi, ${high} di antaranya berprobabilitas dan berdampak tinggi`,
    takeaway:
      m.risks.length === 0
        ? 'Varians, status aktivitas, dan kelengkapan evidence berada dalam batas wajar.'
        : 'Risiko diturunkan otomatis dari varians jadwal, status aktivitas, laju realisasi, dan kelengkapan data — bukan penilaian manual.',
    tone: high > 0 ? 'danger' : m.risks.length > 0 ? 'warning' : 'positive',
    source: 'Turunan dari varians Kurva-S, status & tanggal aktivitas, dan kelengkapan evidence',
  });

  if (m.risks.length === 0) {
    addEmptyState(slide, 'Tidak ada risiko material yang teridentifikasi pada periode ini.');
    return;
  }

  // --- 3x3 matrix ----------------------------------------------------------
  const cell = 1.32;
  const gridX = L.margin + 0.95;
  const gridY = L.bodyY + 0.32;

  slide.addText('DAMPAK', {
    x: L.margin - 0.35, y: gridY + cell * 1.5 - 0.15, w: 1.2, h: 0.3,
    fontFace: FONT, fontSize: 8, bold: true, charSpacing: 1, color: C.inkMuted,
    align: 'center', rotate: 270,
  });
  slide.addText('PROBABILITAS', {
    x: gridX, y: gridY + cell * 3 + 0.28, w: cell * 3, h: 0.24,
    fontFace: FONT, fontSize: 8, bold: true, charSpacing: 1, color: C.inkMuted, align: 'center',
  });

  for (let row = 0; row < 3; row++) {
    // Row 0 is the top of the grid, which is the HIGH impact band.
    const impactIdx = 2 - row;
    slide.addText(LEVELS[impactIdx], {
      x: gridX - 0.92, y: gridY + row * cell, w: 0.85, h: cell,
      fontFace: FONT, fontSize: 8.5, color: C.inkMuted, align: 'right', valign: 'middle',
    });

    for (let col = 0; col < 3; col++) {
      const x = gridX + col * cell;
      const y = gridY + row * cell;
      slide.addShape('rect', {
        x, y, w: cell, h: cell,
        fill: { color: CELL_FILL[impactIdx * 3 + col] },
        line: { color: C.surface, width: 2 },
      });

      const inCell = m.risks
        .map((r, i) => ({ r, i }))
        .filter(({ r }) => LEVELS.indexOf(r.likelihood) === col && LEVELS.indexOf(r.impact) === impactIdx);

      if (inCell.length > 0) {
        slide.addText(inCell.map(({ i }) => riskId(i)).join('  '), {
          x, y, w: cell, h: cell,
          fontFace: FONT, fontSize: 10, bold: true, color: C.ink,
          align: 'center', valign: 'middle',
        });
      }
    }
  }

  for (let col = 0; col < 3; col++) {
    slide.addText(LEVELS[col], {
      x: gridX + col * cell, y: gridY + cell * 3 + 0.04, w: cell, h: 0.22,
      fontFace: FONT, fontSize: 8.5, color: C.inkMuted, align: 'center',
    });
  }

  // --- top risks, spelled out ----------------------------------------------
  const rx = gridX + cell * 3 + 0.5;
  const rw = L.slideW - L.margin - rx;
  addBlockLabel(slide, 'Risiko prioritas', rx, L.bodyY, rw);

  const ranked = m.risks
    .map((r, i) => ({ r, i }))
    .sort((a, b) => severity(b.r) - severity(a.r))
    .slice(0, 4);

  // Cards divide the band between them, so three risks fill the column just as
  // evenly as four instead of leaving a gap under the last one.
  const listTop = L.bodyY + 0.3;
  const listH = L.bodyBottom - listTop;
  const slot = Math.min(1.5, listH / Math.max(1, ranked.length));

  ranked.forEach(({ r, i }, k) => {
    const y = listTop + k * slot;
    const cardH = slot - 0.14;
    slide.addShape('rect', {
      x: rx, y, w: 0.04, h: cardH,
      fill: { color: toneColor(r.tone) }, line: { type: 'none' },
    });
    slide.addText(`${riskId(i)} · ${r.title}`, {
      x: rx + 0.14, y, w: rw - 0.14, h: 0.36,
      fontFace: FONT, fontSize: 9.5, bold: true, color: C.ink, valign: 'top',
    });
    slide.addText(r.cause, {
      x: rx + 0.14, y: y + 0.34, w: rw - 0.14, h: cardH - 0.56,
      fontFace: FONT, fontSize: 8.5, color: C.inkBody, valign: 'top',
    });
    slide.addText(`Probabilitas ${r.likelihood} · Dampak ${r.impact}`, {
      x: rx + 0.14, y: y + cardH - 0.22, w: rw - 0.14, h: 0.22,
      fontFace: FONT, fontSize: 8, italic: true, color: C.inkMuted,
    });
  });
}

const severity = (r: RiskItem): number => LEVELS.indexOf(r.likelihood) + LEVELS.indexOf(r.impact);

/** Slide 8b — the full risk register. */
export function addRiskRegisterSlides(pptx: PptxGenJS, m: ProjectReportModel): void {
  if (m.risks.length === 0) return;

  const colW = [3.15, 3.6, 0.95, 0.95, 3.58];

  const rows: PptxGenJS.TableRow[] = m.risks.map((r, i) => [
    {
      text: `${riskId(i)} · ${r.title}`,
      options: { ...CELL, fontSize: 8.5, bold: true, color: toneColor(r.tone) },
    },
    { text: r.cause, options: { ...CELL, fontSize: 8.5 } },
    { text: r.likelihood, options: { ...CELL, fontSize: 8.5, align: 'center' as const } },
    { text: r.impact, options: { ...CELL, fontSize: 8.5, align: 'center' as const } },
    { text: r.mitigation, options: { ...CELL, fontSize: 8.5 } },
  ]);

  addPaginatedTable(pptx, {
    frame: {
      kicker: 'Register Risiko',
      title: 'Rincian risiko, penyebab, dan rencana mitigasi',
      takeaway: 'Setiap risiko memiliki mitigasi yang dapat ditindaklanjuti pada periode pelaporan berikutnya.',
      tone: 'warning',
      source: 'Turunan otomatis dari data proyek per tanggal laporan',
    },
    header: headerRow(['Risiko', 'Penyebab', 'Prob.', 'Dampak', 'Mitigasi'], [
      'left', 'left', 'center', 'center', 'left',
    ]),
    rows,
    colW,
    rowsPerSlide: 6,
    minRowH: 0.5,
    maxRowH: 0.95,
  });
}

/**
 * Slide 9 — recommendations, as a stack of action cards.
 *
 * A four-column table is the obvious choice, but most projects yield two or
 * three recommendations, and three table rows stranded under a header left two
 * thirds of the slide empty. Cards size themselves to the band and centre, so
 * the slide is full whether there are two actions or six.
 */
export function addRecommendationSlides(pptx: PptxGenJS, m: ProjectReportModel): void {
  const PER_SLIDE = 5;
  const GAP = 0.16;
  const pages = balancedPages(m.recommendations, PER_SLIDE);
  if (pages.length === 0) return;

  pages.forEach((recs, pageIndex) => {
    const slide = pptx.addSlide({ masterName: MASTER.CONTENT });
    addSlideFrame(slide, {
      kicker: 'Rencana Aksi',
      title:
        pages.length > 1
          ? `${m.recommendations.length} tindakan direkomendasikan (${pageIndex + 1}/${pages.length})`
          : `${m.recommendations.length} tindakan direkomendasikan untuk periode berikutnya`,
      takeaway:
        pageIndex === 0
          ? 'Setiap tindakan memiliki pemilik dan target waktu agar dapat diverifikasi pada rapat berikutnya.'
          : undefined,
      tone: m.tone,
      source: 'Turunan dari register risiko dan status aktivitas',
    });

    const cardH = Math.min(1.55, Math.max(0.8, (L.bodyH - GAP * (recs.length - 1)) / recs.length));
    const stackH = cardH * recs.length + GAP * (recs.length - 1);
    const startY = L.bodyY + (L.bodyH - stackH) / 2;

    recs.forEach((r, i) => {
      const y = startY + i * (cardH + GAP);
      const n = pageIndex * PER_SLIDE + i + 1;

      slide.addShape('rect', {
        x: L.margin, y, w: L.contentW, h: cardH,
        fill: { color: C.surface }, line: { color: C.hairline, width: 1 },
      });
      slide.addShape('rect', {
        x: L.margin, y, w: 0.05, h: cardH,
        fill: { color: C.action }, line: { type: 'none' },
      });

      slide.addText(String(n), {
        x: L.margin + 0.18, y: y + 0.14, w: 0.42, h: 0.42,
        fontFace: FONT, fontSize: 17, bold: true, color: C.actionTintBorder, valign: 'top',
      });

      slide.addText(r.action, {
        x: L.margin + 0.68, y: y + 0.13, w: L.contentW - 0.9, h: cardH * 0.42,
        fontFace: FONT, fontSize: 12, bold: true, color: C.ink, valign: 'top',
      });

      const fieldY = y + cardH - 0.5;
      const fields: [string, string][] = [
        ['Pemilik', r.owner],
        ['Target', r.due],
        ['Dampak yang diharapkan', r.impact],
      ];
      fields.forEach(([label, value], fi) => {
        const fw = (L.contentW - 0.9) / 3;
        const fx = L.margin + 0.68 + fi * fw;
        slide.addText(label.toUpperCase(), {
          x: fx, y: fieldY, w: fw - 0.2, h: 0.18,
          fontFace: FONT, fontSize: 7.5, bold: true, charSpacing: 0.8, color: C.inkFaint,
        });
        slide.addText(value, {
          x: fx, y: fieldY + 0.17, w: fw - 0.2, h: 0.26,
          fontFace: FONT, fontSize: 10, color: C.inkBody, valign: 'top',
        });
      });
    });
  });
}
