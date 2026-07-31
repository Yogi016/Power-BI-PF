/**
 * Renders a PortfolioReportModel into a downloadable .pptx deck.
 *
 * pptxgenjs is imported dynamically: it is ~1 MB and only ever needed when
 * someone actually clicks Unduh Laporan, so it must not sit on the initial
 * critical path (see scripts/check-performance-budget.mjs).
 */
import type { PortfolioReportModel } from './portfolioReportModel';
import { defineMasters, L } from './reportTheme';
import { isoDay, safeFileName } from './fileName';
import { fetchAsDataUrl } from '../evidencePreview';
import {
  addPortfolioCoverSlide,
  addPortfolioSummarySlide,
  addPortfolioCurveSlide,
  addPortfolioRankingSlide,
  addPortfolioTableSlides,
  addPortfolioRecommendationSlides,
  addPortfolioMethodologySlide,
} from './slides/portfolio';

export type ProgressCallback = (message: string) => void;

/**
 * Builds and downloads the deck. Returns the filename written.
 *
 * Slide order follows the same convention as the single-project deck: the
 * answer first (cover, executive summary), then the evidence for it (curve,
 * ranking, full list), then the forward look and the audit trail.
 */
export async function generatePortfolioPPTX(
  m: PortfolioReportModel,
  onProgress?: ProgressCallback,
): Promise<string> {
  onProgress?.('Menyiapkan template…');

  const [{ default: PptxGenJS }, logoDark, logoLight] = await Promise.all([
    import('pptxgenjs'),
    fetchAsDataUrl('/pf-logo.png'),
    fetchAsDataUrl('/logo_putih.png'),
  ]);

  onProgress?.('Menyusun slide…');

  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'PF_16x9', width: L.slideW, height: L.slideH });
  pptx.layout = 'PF_16x9';
  pptx.author = 'Pertamina Foundation — Fungsi Lingkungan';
  pptx.company = 'Pertamina Foundation';
  pptx.title = `Laporan Portfolio — ${m.scopeLabel} (${m.periodLabel})`;
  pptx.subject = `Laporan portfolio ${m.total} proyek, ${m.periodLabel}`;

  defineMasters(pptx, { dark: logoDark, light: logoLight });

  // 1. The answer
  addPortfolioCoverSlide(pptx, m);
  addPortfolioSummarySlide(pptx, m);

  // 2. The analysis — skipped entirely when the filter matched nothing, so the
  //    deck is a two-slide "no data" statement rather than five empty pages.
  if (m.total > 0) {
    addPortfolioCurveSlide(pptx, m);
    addPortfolioRankingSlide(pptx, m);
    addPortfolioTableSlides(pptx, m);
    addPortfolioRecommendationSlides(pptx, m);
  }

  // 3. The audit trail
  addPortfolioMethodologySlide(pptx, m);

  const period = m.year === null ? 'Semua-Tahun' : String(m.year);
  const fileName = `Laporan_Portfolio_${safeFileName(m.scopeLabel, 'Portfolio')}_${period}_${isoDay(m.generatedAt)}.pptx`;
  onProgress?.('Menulis file…');
  await pptx.writeFile({ fileName, compression: true });
  return fileName;
}
