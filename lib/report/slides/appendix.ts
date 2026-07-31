import type PptxGenJS from 'pptxgenjs';
import { C, FONT, L, MASTER, TINT, addSlideFrame } from '../reportTheme';
import type { EvidencePreview } from '../../evidencePreview';
import {
  ACTIVITY_BADGE, activityLabel, fmtPct, fmtDate, fmtDateLong, type ProjectReportModel,
} from '../projectReportModel';
import { addEmptyState, chunk } from './helpers';

export interface EvidenceEntry {
  preview: EvidencePreview;
  /** The activity the file is attached to, for the caption. */
  activity: string;
}

const COLS = 4;
const ROWS = 2;
const GAP = 0.2;

/** Appendix B — evidence thumbnails. */
export function addEvidenceSlides(pptx: PptxGenJS, m: ProjectReportModel, entries: EvidenceEntry[]): void {
  if (entries.length === 0) {
    const slide = pptx.addSlide({ masterName: MASTER.CONTENT });
    addSlideFrame(slide, {
      kicker: 'Lampiran B',
      title: 'Belum ada evidence terlampir pada aktivitas proyek ini',
      takeaway:
        m.statusCounts.completed > 0
          ? `${m.statusCounts.completed} aktivitas berstatus selesai namun belum memiliki dokumen bukti — klaim penyelesaian belum dapat diaudit.`
          : 'Evidence dilampirkan pada tiap aktivitas melalui menu Manage Data.',
      tone: m.statusCounts.completed > 0 ? 'warning' : 'neutral',
      source: 'Tabel activities (kolom evidence)',
    });
    addEmptyState(slide, 'Tidak ada dokumen evidence untuk ditampilkan.');
    return;
  }

  const cardW = (L.contentW - GAP * (COLS - 1)) / COLS;
  const cardH = (L.bodyH - GAP) / ROWS;
  const thumbH = cardH - 0.52;

  const pages = chunk(entries, COLS * ROWS);

  pages.forEach((pageEntries, pageIndex) => {
    const slide = pptx.addSlide({ masterName: MASTER.CONTENT });
    addSlideFrame(slide, {
      kicker: 'Lampiran B',
      title:
        pages.length > 1
          ? `Evidence pelaksanaan — ${entries.length} dokumen (${pageIndex + 1}/${pages.length})`
          : `Evidence pelaksanaan — ${entries.length} dokumen`,
      takeaway: pageIndex === 0 ? 'Dokumen bukti yang dilampirkan pada aktivitas sebagai dasar verifikasi progres.' : undefined,
      tone: 'neutral',
      source: 'Tabel activities (kolom evidence)',
    });

    pageEntries.forEach((entry, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = L.margin + col * (cardW + GAP);
      const y = L.bodyY + row * (cardH + GAP);

      slide.addShape('rect', {
        x, y, w: cardW, h: cardH,
        fill: { color: C.surface }, line: { color: C.hairline, width: 1 },
      });

      if (entry.preview.dataUrl) {
        slide.addImage({
          data: entry.preview.dataUrl,
          x: x + 0.06, y: y + 0.06, w: cardW - 0.12, h: thumbH,
          sizing: { type: 'contain', w: cardW - 0.12, h: thumbH },
        });
      } else {
        // No preview: say which kind of file it is rather than showing a void.
        const isPdf = entry.preview.kind === 'pdf';
        slide.addShape('rect', {
          x: x + 0.06, y: y + 0.06, w: cardW - 0.12, h: thumbH,
          fill: { color: isPdf ? TINT.danger : C.surfaceSunken },
          line: { color: C.hairline, width: 1 },
        });
        slide.addText(isPdf ? 'PDF' : entry.preview.kind === 'image' ? 'GAMBAR' : 'DOKUMEN', {
          x: x + 0.06, y: y + 0.06, w: cardW - 0.12, h: thumbH,
          fontFace: FONT, fontSize: 12, bold: true,
          color: isPdf ? C.danger : C.inkFaint,
          align: 'center', valign: 'middle',
        });
      }

      slide.addText(entry.activity, {
        x: x + 0.08, y: y + thumbH + 0.08, w: cardW - 0.16, h: 0.2,
        fontFace: FONT, fontSize: 7.5, bold: true, color: C.ink,
      });
      slide.addText(entry.preview.label, {
        x: x + 0.08, y: y + thumbH + 0.26, w: cardW - 0.16, h: 0.22,
        fontFace: FONT, fontSize: 7, color: C.inkMuted,
      });
    });
  });
}

/** Appendix C — methodology, definitions, provenance. */
export function addMethodologySlide(pptx: PptxGenJS, m: ProjectReportModel): void {
  const slide = pptx.addSlide({ masterName: MASTER.CONTENT });

  addSlideFrame(slide, {
    kicker: 'Lampiran C',
    title: 'Metodologi, definisi, dan sumber data',
    takeaway: `Seluruh angka pada laporan ini merupakan potret data per ${fmtDateLong(m.generatedAt)}.`,
    tone: 'neutral',
    source: 'ProTrack Analytics — Pertamina Foundation Fungsi Lingkungan',
  });

  const colW = (L.contentW - 0.3) / 2;

  const definitions: [string, string][] = [
    ['Rencana (Baseline)', 'Progres kumulatif yang direncanakan pada titik waktu terakhir yang tercatat pada Kurva-S.'],
    ['Aktual (Realisasi)', 'Progres kumulatif yang benar-benar tercapai pada titik waktu yang sama.'],
    ['Varians', 'Aktual − Rencana. Nilai negatif berarti realisasi tertinggal dari rencana.'],
    ['Bobot', 'Kontribusi satu aktivitas terhadap keseluruhan proyek, dalam persen. Total seluruh aktivitas seharusnya 100%.'],
    ['Status proyek', 'On-track bila varians ≥ 0; Tertinggal bila varians antara −10% dan 0; Berisiko bila varians < −10%; Belum mulai bila belum ada realisasi.'],
    ['Waktu terpakai', 'Proporsi hari kalender yang telah berjalan antara tanggal mulai dan tanggal akhir proyek.'],
  ];

  slide.addText('DEFINISI', {
    x: L.margin, y: L.bodyY, w: colW, h: 0.22,
    fontFace: FONT, fontSize: 8.5, bold: true, charSpacing: 0.8, color: C.inkMuted,
  });
  slide.addText(
    definitions.flatMap(([term, def]) => [
      { text: `${term}. `, options: { bold: true, color: C.ink, breakLine: false } },
      { text: def, options: { color: C.inkBody, breakLine: true } },
    ]),
    {
      x: L.margin, y: L.bodyY + 0.26, w: colW, h: L.bodyH - 0.26,
      fontFace: FONT, fontSize: 9, valign: 'top', lineSpacingMultiple: 1.3,
    },
  );

  const rx = L.margin + colW + 0.3;
  slide.addText('SUMBER DATA & CAKUPAN', {
    x: rx, y: L.bodyY, w: colW, h: 0.22,
    fontFace: FONT, fontSize: 8.5, bold: true, charSpacing: 0.8, color: C.inkMuted,
  });

  const provenance: [string, string][] = [
    ['Proyek', `${m.project.name} (${m.project.id})`],
    ['PIC', m.project.pic || '—'],
    ['Periode proyek', `${fmtDate(m.project.startDate)} – ${fmtDate(m.project.endDate)}`],
    ['Periode laporan', m.period.year === null
      ? 'Semua tahun'
      : `${m.periodLabel} — seluruh angka merupakan posisi kumulatif per akhir periode ini`],
    ['Tanggal laporan', fmtDateLong(m.generatedAt)],
    ['Aktivitas terdata', `${m.activities.length} aktivitas, total bobot ${fmtPct(m.totalWeight)}`],
    ['Titik Kurva-S', `${m.curve.length} periode mingguan, ${m.monthly.length} periode bulanan`],
    ['Evidence', `${m.evidenceCount} dokumen`],
    ['Tabel sumber', 'projects, activities, s_curve_baseline, s_curve_actual'],
  ];

  slide.addText(
    provenance.flatMap(([k, v]) => [
      { text: `${k}: `, options: { bold: true, color: C.inkMuted, breakLine: false } },
      { text: v, options: { color: C.inkBody, breakLine: true } },
    ]),
    {
      x: rx, y: L.bodyY + 0.26, w: colW, h: 2.6,
      fontFace: FONT, fontSize: 9, valign: 'top', lineSpacingMultiple: 1.35,
    },
  );

  const noteY = L.bodyY + 3.05;
  slide.addShape('rect', {
    x: rx, y: noteY, w: colW, h: 1.5,
    fill: { color: C.actionTint }, line: { color: C.actionTintBorder, width: 1 },
  });
  slide.addText(
    'Catatan keterbatasan. Status aktivitas bersifat kualitatif (diinput oleh PIC), sedangkan Kurva-S bersifat kuantitatif. ' +
      'Bila total bobot aktivitas tidak sama dengan 100%, persentase berbasis bobot pada laporan ini menjadi indikatif. ' +
      'Risiko dan rekomendasi diturunkan secara otomatis dari data dan tidak menggantikan penilaian profesional pengelola proyek.',
    {
      x: rx + 0.14, y: noteY + 0.08, w: colW - 0.28, h: 1.34,
      fontFace: FONT, fontSize: 8.5, color: C.inkBody, valign: 'top', lineSpacingMultiple: 1.2,
    },
  );

  // Status legend, so a reader of the appendix can decode every pill in the deck.
  slide.addText(
    (['completed', 'in-progress', 'delayed', 'not-started'] as const)
      .map((s) => `${ACTIVITY_BADGE[s].label}`)
      .join('  ·  '),
    {
      x: rx, y: noteY + 1.6, w: colW, h: 0.24,
      fontFace: FONT, fontSize: 8, italic: true, color: C.inkFaint,
    },
  );
}
