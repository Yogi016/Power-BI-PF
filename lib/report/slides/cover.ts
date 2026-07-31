import type PptxGenJS from 'pptxgenjs';
import { C, FONT, L, MASTER, CONFIDENTIALITY } from '../reportTheme';
import {
  fmtDateLong, fmtDate, fmtPct, fmtSignedPct, headlineVerdict, type ProjectReportModel,
} from '../projectReportModel';
import { addLightCoverSlide } from './coverLight';

/** Slide 1 — cover. */
export function addCoverSlide(pptx: PptxGenJS, m: ProjectReportModel): void {
  addLightCoverSlide(pptx, {
    // The period rides on the kicker: a deck built under a year filter must say
    // so on slide 1, or its numbers read as "today's" when they are not.
    kicker:
      m.period.year === null
        ? 'Laporan Progres Proyek'
        : `Laporan Progres Proyek  ·  ${m.periodLabel}`,
    title: m.project.name,
    subtitle: headlineVerdict(m),
    stats: [
      { label: 'Status', value: m.healthLabel, caption: 'Terhadap baseline', tone: m.tone },
      { label: 'Rencana', value: fmtPct(m.planned), caption: 'Baseline kumulatif' },
      { label: 'Realisasi', value: fmtPct(m.actual), caption: 'Aktual kumulatif' },
      {
        label: 'Varians',
        value: fmtSignedPct(m.variance),
        caption: 'Realisasi − Rencana',
        tone: m.variance >= 0 ? 'positive' : m.tone,
      },
    ],
    meta: [
      { label: 'PIC', value: m.project.pic || '—' },
      { label: 'Periode', value: `${fmtDate(m.project.startDate)} – ${fmtDate(m.project.endDate)}` },
      { label: 'Lokasi', value: m.project.location || '—' },
      { label: 'Kategori', value: m.project.category || '—' },
    ],
    footer: `Disusun ${fmtDateLong(m.generatedAt)}  ·  Pertamina Foundation — Fungsi Lingkungan  ·  ${CONFIDENTIALITY}`,
  });
}

/** A section divider, used to break the deck into readable acts. */
export function addSectionSlide(pptx: PptxGenJS, kicker: string, title: string): void {
  const slide = pptx.addSlide({ masterName: MASTER.SECTION });
  slide.addText(kicker.toUpperCase(), {
    x: L.margin + 0.2, y: 3.05, w: L.contentW, h: 0.26,
    fontFace: FONT, fontSize: 10, bold: true, charSpacing: 2, color: C.action,
  });
  slide.addText(title, {
    x: L.margin + 0.2, y: 3.35, w: L.contentW - 1, h: 0.9,
    fontFace: FONT, fontSize: 28, bold: true, color: C.ink, valign: 'top',
  });
}
