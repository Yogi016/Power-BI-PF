/**
 * Renders a ProjectReportModel into a downloadable .pptx deck.
 *
 * pptxgenjs is imported dynamically: it is ~1 MB and only ever needed when
 * someone actually clicks Unduh Laporan, so it must not sit on the initial
 * critical path (see scripts/check-performance-budget.mjs).
 */
import type { ProjectReportModel } from './projectReportModel';
import { activityLabel } from './projectReportModel';
import { defineMasters, L } from './reportTheme';
import { isoDay, safeFileName } from './fileName';
import { fetchAsDataUrl, loadEvidencePreviews } from '../evidencePreview';
import { addCoverSlide } from './slides/cover';
import { addExecutiveSummarySlide, addStatusSlide } from './slides/summary';
import { addCurveSlide, addVarianceSlide } from './slides/curve';
import { addContributionSlide, addGanttSlides, addActivityTableSlides } from './slides/activities';
import { addRiskMatrixSlide, addRiskRegisterSlides, addRecommendationSlides } from './slides/risk';
import { addEvidenceSlides, addMethodologySlide, type EvidenceEntry } from './slides/appendix';

export type ProgressCallback = (message: string) => void;

/** Cap on evidence thumbnails, to keep the deck openable on a laptop. */
const MAX_EVIDENCE = 24;

async function loadEvidence(
  m: ProjectReportModel,
  onProgress?: ProgressCallback,
): Promise<{ entries: EvidenceEntry[]; skipped: number }> {
  const flat = m.activities.flatMap((a) =>
    a.evidence.map((url) => ({ url, activity: activityLabel(a) })),
  );
  if (flat.length === 0) return { entries: [], skipped: 0 };

  const capped = flat.slice(0, MAX_EVIDENCE);
  onProgress?.(`Memuat evidence (0/${capped.length})…`);

  const previews = await loadEvidencePreviews(
    capped.map((e) => e.url),
    { onProgress: (done, total) => onProgress?.(`Memuat evidence (${done}/${total})…`) },
  );

  return {
    entries: previews.map((preview, i) => ({ preview, activity: capped[i].activity })),
    skipped: flat.length - capped.length,
  };
}

/**
 * Builds and downloads the deck. Returns the filename written.
 *
 * Slide order follows the consulting convention: the answer first (cover,
 * executive summary), then the evidence for it (analysis), then the detail
 * anyone can audit (appendices).
 */
export async function generateProjectPPTX(
  m: ProjectReportModel,
  onProgress?: ProgressCallback,
): Promise<string> {
  onProgress?.('Menyiapkan template…');

  const [{ default: PptxGenJS }, logoDark, logoLight] = await Promise.all([
    import('pptxgenjs'),
    fetchAsDataUrl('/pf-logo.png'),
    fetchAsDataUrl('/logo_putih.png'),
  ]);

  const { entries: evidence, skipped } = await loadEvidence(m, onProgress);
  if (skipped > 0) {
    console.info(`Report: ${skipped} evidence file(s) omitted beyond the ${MAX_EVIDENCE}-thumbnail cap.`);
  }

  onProgress?.('Menyusun slide…');

  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'PF_16x9', width: L.slideW, height: L.slideH });
  pptx.layout = 'PF_16x9';
  pptx.author = 'Pertamina Foundation — Fungsi Lingkungan';
  pptx.company = 'Pertamina Foundation';
  pptx.title = `Laporan Progres — ${m.project.name}`;
  pptx.subject = `Laporan progres proyek ${m.project.name}`;

  defineMasters(pptx, { dark: logoDark, light: logoLight });

  // Slide order follows the consulting convention, but without section-divider
  // slides: each one carried two lines of text on an otherwise blank page, and
  // a 13-slide deck does not need signposting that costs a page per section.

  // 1. The answer
  addCoverSlide(pptx, m);
  addExecutiveSummarySlide(pptx, m);

  // 2. The analysis
  addStatusSlide(pptx, m);
  addCurveSlide(pptx, m);
  addVarianceSlide(pptx, m);
  addContributionSlide(pptx, m);
  addGanttSlides(pptx, m);

  // 3. The forward look
  addRiskMatrixSlide(pptx, m);
  addRiskRegisterSlides(pptx, m);
  addRecommendationSlides(pptx, m);

  // 4. The audit trail
  addActivityTableSlides(pptx, m);
  // Only worth a slide when there is something to show; the "no evidence"
  // finding already appears in the risk register and the methodology note.
  if (evidence.length > 0) addEvidenceSlides(pptx, m, evidence);
  addMethodologySlide(pptx, m);

  const fileName = `Laporan_${safeFileName(m.project.name)}_${isoDay(m.generatedAt)}.pptx`;
  onProgress?.('Menulis file…');
  await pptx.writeFile({ fileName, compression: true });
  return fileName;
}
