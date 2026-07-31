/**
 * Builds the data model for a portfolio report — the deck behind the dashboard's
 * "Unduh Laporan" button, covering exactly the projects the period filter
 * leaves on screen.
 *
 * This module is pure: no pptxgenjs, and no I/O either — the fetching lives in
 * `buildPortfolioReport.ts`, so the analytics can be exercised against fixtures
 * in a plain Node process (see scripts/test-period-filter.ts).
 */
import type { PortfolioSeriesPoint, Project, ProjectData } from '../../types';
import {
  latestPlanned,
  latestProgress,
  projectVariance,
  projectHealth,
  hasActualData,
  portfolioSeries,
  AT_RISK_THRESHOLD,
  type ProjectHealth,
} from '../../utils/dashboardMetrics';
import { HEALTH_BADGE } from '../../components/dashboard/projectHealth';
import { periodLabel, periodPhrase, periodSlug, type PeriodFilter } from '../../utils/periodFilter';
import { fmtPct, fmtSignedPct } from './format';
import type { SemanticTone } from './reportTheme';
import type { CurvePoint, Recommendation } from './projectReportModel';

// =====================================================
// MODEL
// =====================================================

export interface PortfolioProjectRow {
  id: string;
  name: string;
  pic: string;
  planned: number;
  actual: number;
  variance: number;
  hasActual: boolean;
  health: ProjectHealth;
  healthLabel: string;
  tone: SemanticTone;
  budget: number | null;
  startDate: string | null;
  endDate: string | null;
  location: string | null;
  category: string | null;
}

/** Where the aggregate S-curve came from, for the slide's source note. */
export type CurveSource = 'supabase' | 'memory';

/** Per-PIC roll-up: who carries the load, and where it is slipping. */
export interface PicSummary {
  pic: string;
  count: number;
  atRisk: number;
  avgVariance: number;
}

export interface PortfolioReportModel {
  generatedAt: Date;

  /** Names the scope, e.g. "Proyek Saya" or "Portfolio Lingkungan". */
  scopeLabel: string;
  period: PeriodFilter;
  /** "Semua Tahun" / "Tahun 2026" / "Jan – Jul 2026". */
  periodLabel: string;
  /** The same, as it reads mid-sentence: "tahun 2026" / "Jan – Jul 2026". */
  periodPhrase: string;
  /** Filename-safe: "2026" / "Jan-Jul-2026" / "Semua-Tahun". */
  periodSlug: string;

  /** Every project in scope, sorted worst variance first. */
  rows: PortfolioProjectRow[];
  total: number;
  healthCounts: Record<ProjectHealth, number>;

  /** Equal-weighted means across the scope. */
  avgPlanned: number;
  avgActual: number;
  avgVariance: number;
  /** Portfolio tone, driven by the share of at-risk projects. */
  tone: SemanticTone;

  totalBudget: number | null;
  /** Budget carried by at-risk projects — the exposure a VP asks about. */
  budgetAtRisk: number | null;

  curve: CurvePoint[];
  curveSource: CurveSource;
  /**
   * The last period that actually carries a realisation reading, with the plan
   * at that same period. `null` when nothing has been realised.
   *
   * NOT the last element of `curve`: the baseline runs to the end of the
   * period while realisation stops at the last reported month, so the final point
   * normally has `actual: null` and would read as "no realisation at all".
   */
  curveLast: { label: string; plan: number | null; actual: number; variance: number | null } | null;

  /** Worst and best performers among projects that have actual data. */
  worst: PortfolioProjectRow[];
  best: PortfolioProjectRow[];
  /** PIC roll-up, worst average variance first. */
  byPic: PicSummary[];

  findings: string[];
  recommendations: Recommendation[];
}

const HEALTH_TONE: Record<ProjectHealth, SemanticTone> = {
  'on-track': 'positive',
  behind: 'warning',
  'at-risk': 'danger',
  'not-started': 'neutral',
};

export const ALL_HEALTH: ProjectHealth[] = ['on-track', 'behind', 'at-risk', 'not-started'];

/** Reading order for the project tables: most urgent first. */
const HEALTH_RANK: Record<ProjectHealth, number> = {
  'at-risk': 0,
  behind: 1,
  'not-started': 2,
  'on-track': 3,
};

const round1 = (n: number): number => Math.round(n * 10) / 10;

const mean = (xs: number[]): number => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

// =====================================================
// BUILDER
// =====================================================

export interface PortfolioReportInput {
  /** Already filtered and clipped by `filterProjectsByPeriod`. */
  projects: ProjectData[];
  period: PeriodFilter;
  scopeLabel: string;
}

/** Fetched rows in, finished model out. */
export function assemblePortfolioModel(
  projects: ProjectData[],
  period: PeriodFilter,
  scopeLabel: string,
  meta: Project[],
  curveRows: PortfolioSeriesPoint[],
  now: Date = new Date(),
): PortfolioReportModel {
  const metaById = new Map(meta.map((m) => [m.id, m]));

  const rows: PortfolioProjectRow[] = projects.map((p) => {
    const m = metaById.get(p.id);
    const health = projectHealth(p);
    return {
      id: p.id,
      name: m?.name || p.name,
      pic: m?.pic || p.pic,
      planned: latestPlanned(p),
      actual: latestProgress(p),
      variance: projectVariance(p),
      hasActual: hasActualData(p),
      health,
      healthLabel: HEALTH_BADGE[health].label,
      tone: HEALTH_TONE[health],
      budget: m?.budget ?? null,
      startDate: m?.startDate ?? null,
      endDate: m?.endDate ?? null,
      location: m?.location ?? null,
      category: m?.category ?? null,
    };
  });

  // Triage order: a portfolio deck exists to surface the exceptions, so the
  // reader should not have to hunt for them alphabetically. Health leads
  // because raw variance alone would float every not-started project (planned
  // minus zero) above genuinely at-risk ones.
  rows.sort(
    (a, b) =>
      HEALTH_RANK[a.health] - HEALTH_RANK[b.health] ||
      a.variance - b.variance ||
      a.name.localeCompare(b.name, 'id-ID'),
  );

  const healthCounts = ALL_HEALTH.reduce((acc, h) => {
    acc[h] = rows.filter((r) => r.health === h).length;
    return acc;
  }, {} as Record<ProjectHealth, number>);

  const avgPlanned = mean(rows.map((r) => r.planned));
  const avgActual = mean(rows.map((r) => r.actual));
  const avgVariance = round1(avgActual - avgPlanned);

  const budgets = rows.map((r) => r.budget).filter((b): b is number => typeof b === 'number' && b > 0);
  const totalBudget = budgets.length ? budgets.reduce((a, b) => a + b, 0) : null;
  const atRiskBudgets = rows
    .filter((r) => r.health === 'at-risk')
    .map((r) => r.budget)
    .filter((b): b is number => typeof b === 'number' && b > 0);
  const budgetAtRisk = totalBudget !== null ? atRiskBudgets.reduce((a, b) => a + b, 0) : null;

  // Prefer the budget-weighted series the dashboard chart shows; fall back to
  // the equal-weighted mean of the in-memory series (CSV mode / offline).
  const fetched = curveRows.filter((p) => p.plan !== null || p.actual !== null);
  const curveSource: CurveSource = fetched.length > 0 ? 'supabase' : 'memory';
  const toCurve = (points: PortfolioSeriesPoint[]): CurvePoint[] =>
    points.map((p) => ({ label: p.month, plan: p.plan, actual: p.actual }));
  const curve = fetched.length > 0 ? toCurve(fetched) : toCurve(portfolioSeries(projects));

  const measuredPoint = [...curve].reverse().find((p) => p.actual !== null);
  const curveLast = measuredPoint
    ? {
        label: measuredPoint.label,
        plan: measuredPoint.plan,
        actual: measuredPoint.actual as number,
        variance:
          measuredPoint.plan !== null
            ? round1((measuredPoint.actual as number) - measuredPoint.plan)
            : null,
      }
    : null;

  const measured = rows.filter((r) => r.hasActual);
  const worst = [...measured]
    .filter((r) => r.variance < 0)
    .sort((a, b) => a.variance - b.variance)
    .slice(0, 12);
  const best = [...measured].sort((a, b) => b.variance - a.variance).slice(0, 5);

  const picBuckets = new Map<string, PortfolioProjectRow[]>();
  for (const r of rows) {
    const key = r.pic?.trim() || 'Tanpa PIC';
    picBuckets.set(key, [...(picBuckets.get(key) ?? []), r]);
  }
  const byPic: PicSummary[] = [...picBuckets.entries()]
    .map(([pic, group]) => ({
      pic,
      count: group.length,
      atRisk: group.filter((r) => r.health === 'at-risk').length,
      avgVariance: mean(group.map((r) => r.variance)),
    }))
    .sort((a, b) => a.avgVariance - b.avgVariance || b.count - a.count);

  const atRiskShare = rows.length ? healthCounts['at-risk'] / rows.length : 0;
  const tone: SemanticTone =
    rows.length === 0
      ? 'neutral'
      : atRiskShare >= 0.3 || avgVariance < AT_RISK_THRESHOLD
        ? 'danger'
        : healthCounts['at-risk'] > 0 || avgVariance < 0
          ? 'warning'
          : 'positive';

  const model: PortfolioReportModel = {
    generatedAt: now,
    scopeLabel,
    period,
    periodLabel: periodLabel(period),
    periodPhrase: periodPhrase(period),
    periodSlug: periodSlug(period),
    rows,
    total: rows.length,
    healthCounts,
    avgPlanned,
    avgActual,
    avgVariance,
    tone,
    totalBudget,
    budgetAtRisk,
    curve,
    curveSource,
    curveLast,
    worst,
    best,
    byPic,
    findings: [],
    recommendations: [],
  };

  model.findings = derivePortfolioFindings(model);
  model.recommendations = derivePortfolioRecommendations(model);

  return model;
}

// =====================================================
// DERIVED NARRATIVE
// =====================================================

/** The headline verdict, used as the executive-summary action title. */
export function portfolioVerdict(m: PortfolioReportModel): string {
  if (m.total === 0) return 'Tidak ada proyek pada filter ini';
  const risky = m.healthCounts['at-risk'];
  if (risky > 0) {
    return `${risky} dari ${m.total} proyek berisiko — realisasi portfolio ${fmtPct(m.avgActual)} terhadap rencana ${fmtPct(m.avgPlanned)}`;
  }
  if (m.avgVariance >= 0) {
    return `Portfolio on-track — realisasi ${fmtPct(m.avgActual)} melampaui rencana ${fmtPct(m.avgPlanned)}`;
  }
  return `Portfolio tertinggal ${fmtPct(Math.abs(m.avgVariance))} dari rencana — belum ada proyek yang masuk kategori berisiko`;
}

function derivePortfolioFindings(m: PortfolioReportModel): string[] {
  if (m.total === 0) {
    return ['Tidak ada proyek yang memiliki data Kurva-S pada periode yang dipilih.'];
  }

  const out: string[] = [];

  out.push(
    `${m.total} proyek dalam lingkup ${m.periodPhrase}: rata-rata realisasi ${fmtPct(m.avgActual)} terhadap rencana ${fmtPct(m.avgPlanned)}, varians ${fmtSignedPct(m.avgVariance)}.`,
  );

  out.push(
    `Distribusi status: ${m.healthCounts['on-track']} on-track, ${m.healthCounts.behind} tertinggal, ` +
      `${m.healthCounts['at-risk']} berisiko, ${m.healthCounts['not-started']} belum mencatat realisasi.`,
  );

  const worst = m.worst[0];
  if (worst) {
    out.push(
      `Deviasi terbesar pada ${worst.name} (PIC ${worst.pic || '—'}): realisasi ${fmtPct(worst.actual)} terhadap rencana ${fmtPct(worst.planned)}, varians ${fmtSignedPct(worst.variance)}.`,
    );
  }

  if (m.healthCounts['not-started'] > 0) {
    out.push(
      `${m.healthCounts['not-started']} proyek memiliki baseline namun belum mencatat satu pun realisasi pada periode ini.`,
    );
  }

  return out.slice(0, 4);
}

function derivePortfolioRecommendations(m: PortfolioReportModel): Recommendation[] {
  const recs: Recommendation[] = [];

  for (const r of m.rows.filter((x) => x.health === 'at-risk').slice(0, 4)) {
    recs.push({
      action: `Tinjau ulang jadwal dan sumber daya ${r.name}`,
      owner: r.pic || '—',
      due: 'Rapat bulanan berikutnya',
      impact: `Menutup gap ${fmtSignedPct(r.variance)} terhadap baseline`,
    });
  }

  if (m.healthCounts['not-started'] > 0) {
    recs.push({
      action: `Verifikasi blocker pada ${m.healthCounts['not-started']} proyek yang belum mencatat realisasi`,
      owner: 'Project Manager',
      due: 'Minggu ini',
      impact: 'Memastikan baseline yang terpasang benar-benar dieksekusi',
    });
  }

  if (m.healthCounts.behind > 0) {
    recs.push({
      action: `Pantau mingguan ${m.healthCounts.behind} proyek yang tertinggal sebelum masuk kategori berisiko`,
      owner: 'Project Head',
      due: 'Berjalan',
      impact: `Mencegah deviasi melewati ambang ${AT_RISK_THRESHOLD}%`,
    });
  }

  if (recs.length === 0) {
    recs.push({
      action: 'Pertahankan laju eksekusi dan lanjutkan pemantauan mingguan',
      owner: 'Project Manager',
      due: 'Berjalan',
      impact: 'Menjaga status portfolio on-track',
    });
  }

  return recs;
}
