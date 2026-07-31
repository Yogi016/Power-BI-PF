/**
 * The I/O half of the portfolio report: fetch, then hand off to the pure
 * `assemblePortfolioModel`. Split from the model so the analytics stay testable
 * without a Supabase client.
 */
import type { Project } from '../../types';
import { fetchProjects, fetchPortfolioSCurve } from '../supabase';
import type { ProgressCallback } from './projectReportModel';
import {
  assemblePortfolioModel,
  type PortfolioReportInput,
  type PortfolioReportModel,
} from './portfolioReportModel';

/**
 * Project metadata (budget, dates, location) is fetched in one round-trip and
 * merged by id; the aggregate S-curve comes from the same call the dashboard's
 * SCurvePanel uses, so the deck and the screen cannot disagree. Both fetches
 * degrade to the in-memory data on failure — a report without budgets still
 * beats no report.
 */
export async function buildPortfolioReportModel(
  input: PortfolioReportInput,
  onProgress?: ProgressCallback,
): Promise<PortfolioReportModel> {
  const { projects, period, scopeLabel } = input;
  onProgress?.('Mengambil data portfolio…');

  const ids = projects.map((p) => p.id);
  const [meta, curveRows] = await Promise.all([
    fetchProjects().catch((e) => {
      console.warn('Portfolio report: project metadata fetch failed, continuing without it', e);
      return [] as Project[];
    }),
    ids.length > 0 ? fetchPortfolioSCurve('monthly', ids, period).catch(() => []) : Promise.resolve([]),
  ]);

  onProgress?.('Menghitung analitik…');

  return assemblePortfolioModel(projects, period, scopeLabel, meta, curveRows);
}
