/**
 * Period filter (year + month range) and the portfolio report model.
 *
 * Run: npx tsx scripts/test-period-filter.ts
 */
import assert from 'node:assert';
import type { Project, ProjectData } from '../types';
import {
  ALL_PERIODS, availableMonths, availableYears, filterProjectsByPeriod,
  hasMonthRange, periodLabel, periodPhrase, periodSlug, projectYears, type PeriodFilter,
} from '../utils/periodFilter';
import { latestPlanned, latestProgress, projectHealth } from '../utils/dashboardMetrics';
import { assemblePortfolioModel, portfolioVerdict } from '../lib/report/portfolioReportModel';

const pt = (year: number, month: number, baseline: number, actual: number) => ({
  week: `${year}-M${month}`,
  weekIndex: year * 1000 + month,
  year,
  month,
  baseline,
  actual,
});

const period = (year: number | null, fromMonth: number | null = null, toMonth: number | null = null): PeriodFilter =>
  ({ year, fromMonth, toMonth });

// Runs across 2025 and 2026; ends 2025 at 40% planned / 30% actual.
const twoYear: ProjectData = {
  id: 'a',
  name: 'Proyek Dua Tahun',
  pic: 'Fajri',
  activities: [],
  weeklyBaseline: [pt(2025, 3, 20, 0), pt(2025, 12, 40, 0), pt(2026, 6, 70, 0), pt(2026, 12, 100, 0)],
  weeklyActual: [pt(2025, 3, 0, 15), pt(2025, 12, 0, 30), pt(2026, 6, 0, 45), pt(2026, 12, 0, 55)],
};

// 2026 only, second half.
const newProject: ProjectData = {
  id: 'b',
  name: 'Proyek Baru',
  pic: 'Bila',
  activities: [],
  weeklyBaseline: [pt(2026, 9, 50, 0)],
  weeklyActual: [pt(2026, 9, 0, 10)],
};

// Baseline but no realisation, 2025 only.
const notStarted: ProjectData = {
  id: 'c',
  name: 'Proyek Belum Mulai',
  pic: 'Danta',
  activities: [],
  weeklyBaseline: [pt(2025, 3, 30, 0)],
  weeklyActual: [],
};

const all = [twoYear, newProject, notStarted];

// ── labels ──────────────────────────────────────────────────────────
assert.strictEqual(periodLabel(ALL_PERIODS), 'Semua Tahun');
assert.strictEqual(periodLabel(period(2026)), 'Tahun 2026');
assert.strictEqual(periodLabel(period(2026, 1, 12)), 'Tahun 2026', 'a full year is not a range');
assert.strictEqual(periodLabel(period(2026, 7, 7)), 'Jul 2026');
assert.strictEqual(periodLabel(period(2026, 1, 7)), 'Jan – Jul 2026');
assert.strictEqual(periodLabel(period(2026, null, 7)), 'Jan – Jul 2026');
assert.strictEqual(periodLabel(period(2026, 7, null)), 'Jul – Des 2026');

// Mid-sentence form lowers only the generic word — a blanket toLowerCase()
// turned "Jan – Jul 2026" into "jan – jul 2026" on the cover and in findings.
assert.strictEqual(periodPhrase(period(2026)), 'tahun 2026');
assert.strictEqual(periodPhrase(period(2026, 1, 7)), 'Jan – Jul 2026');
assert.strictEqual(periodPhrase(ALL_PERIODS), 'semua tahun');

// Filename slugs carry no en-dash or spaces.
assert.strictEqual(periodSlug(ALL_PERIODS), 'Semua-Tahun');
assert.strictEqual(periodSlug(period(2026)), '2026');
assert.strictEqual(periodSlug(period(2026, 1, 7)), 'Jan-Jul-2026');
assert.strictEqual(periodSlug(period(2026, 7, 7)), 'Jul-2026');
assert.ok(!/[–\s]/.test(periodSlug(period(2026, 1, 7))));

assert.strictEqual(hasMonthRange(period(2026)), false);
assert.strictEqual(hasMonthRange(period(2026, 1, 12)), false);
assert.strictEqual(hasMonthRange(period(2026, 3, 8)), true);
// A month range without a year is meaningless and must not engage.
assert.strictEqual(hasMonthRange(period(null, 3, 8)), false);

// ── discovery ───────────────────────────────────────────────────────
assert.deepStrictEqual(projectYears(twoYear), [2025, 2026]);
assert.deepStrictEqual(availableYears(all), [2026, 2025]);
assert.deepStrictEqual(availableMonths(all, 2026), [6, 9, 12]);
assert.deepStrictEqual(availableMonths(all, 2025), [3, 12]);
assert.deepStrictEqual(availableMonths(all, null), [], 'no year means no month options');

// ── filtering ───────────────────────────────────────────────────────
assert.strictEqual(filterProjectsByPeriod(all, ALL_PERIODS).length, 3);
assert.deepStrictEqual(filterProjectsByPeriod(all, period(2025)).map((p) => p.id), ['a', 'c']);
assert.deepStrictEqual(filterProjectsByPeriod(all, period(2026)).map((p) => p.id), ['a', 'b']);

// Jan–Jun 2026 excludes the project whose only point is September.
assert.deepStrictEqual(filterProjectsByPeriod(all, period(2026, 1, 6)).map((p) => p.id), ['a']);
// Jul–Des 2026 keeps both: 'a' has December, 'b' has September.
assert.deepStrictEqual(filterProjectsByPeriod(all, period(2026, 7, 12)).map((p) => p.id), ['a', 'b']);
// A range covering nothing yields nothing rather than falling back to the year.
assert.deepStrictEqual(filterProjectsByPeriod(all, period(2026, 1, 5)), []);

// Metrics report the END of the period, not today's position.
const janJun2026 = filterProjectsByPeriod(all, period(2026, 1, 6))[0];
assert.strictEqual(latestPlanned(janJun2026), 70);
assert.strictEqual(latestProgress(janJun2026), 45);
assert.strictEqual(projectHealth(janJun2026), 'at-risk'); // -25

// The same project, unfiltered, sits at its December position.
assert.strictEqual(latestPlanned(twoYear), 100);
assert.strictEqual(latestProgress(twoYear), 55);

// Filtering must not mutate the source arrays.
assert.strictEqual(twoYear.weeklyBaseline.length, 4);
assert.strictEqual(twoYear.weeklyActual.length, 4);

// A point with no recorded month cannot be placed in a narrowed range, so it
// drops out — but a whole-year filter still keeps it.
const monthless: ProjectData = {
  id: 'd', name: 'Tanpa Bulan', pic: 'IZH', activities: [],
  weeklyBaseline: [{ week: 'W1', weekIndex: 2026001, year: 2026, baseline: 50, actual: 0 }],
  weeklyActual: [],
};
assert.strictEqual(filterProjectsByPeriod([monthless], period(2026)).length, 1);
assert.strictEqual(filterProjectsByPeriod([monthless], period(2026, 1, 6)).length, 0);

// ── portfolio model ─────────────────────────────────────────────────
const meta: Project[] = [
  {
    id: 'a', name: 'Proyek Dua Tahun', pic: 'Fajri',
    startDate: '2025-01-01', endDate: '2026-12-31', status: 'active', budget: 500_000_000,
  },
  {
    id: 'c', name: 'Proyek Belum Mulai', pic: 'Danta',
    startDate: '2025-06-01', endDate: '2025-12-31', status: 'active', budget: 100_000_000,
  },
];

const y2025 = filterProjectsByPeriod(all, period(2025));
const model = assemblePortfolioModel(y2025, period(2025), 'Portfolio Lingkungan', meta, [], new Date('2026-01-15'));

assert.strictEqual(model.total, 2);
assert.strictEqual(model.periodLabel, 'Tahun 2025');
assert.strictEqual(model.avgPlanned, 35);          // (40 + 30) / 2
assert.strictEqual(model.avgActual, 15);           // (30 + 0) / 2
assert.strictEqual(model.avgVariance, -20);
assert.deepStrictEqual(model.healthCounts, {
  'on-track': 0, behind: 1, 'at-risk': 0, 'not-started': 1,
});
assert.strictEqual(model.totalBudget, 600_000_000);
assert.strictEqual(model.budgetAtRisk, 0);

// Triage order: 'behind' outranks 'not-started' even though 'c' has the more
// negative raw variance (0 − 30), because it has never recorded realisation.
assert.deepStrictEqual(model.rows.map((r) => r.id), ['a', 'c']);
assert.strictEqual(model.rows[0].variance, -10);

assert.strictEqual(model.curveSource, 'memory');
assert.ok(model.curve.length > 0);
assert.deepStrictEqual(model.worst.map((r) => r.id), ['a']);
assert.ok(model.findings.length >= 2);
assert.ok(model.recommendations.length >= 1);
assert.ok(portfolioVerdict(model).includes('tertinggal'));

assert.deepStrictEqual(
  model.byPic.map((p) => [p.pic, p.count, p.atRisk, p.avgVariance]),
  [['Danta', 1, 0, -30], ['Fajri', 1, 0, -10]],
);

// A month-range model labels itself accordingly.
const ranged = assemblePortfolioModel(
  filterProjectsByPeriod(all, period(2026, 1, 6)), period(2026, 1, 6),
  'Proyek Saya', meta, [], new Date('2026-07-31'),
);
assert.strictEqual(ranged.periodLabel, 'Jan – Jun 2026');
assert.strictEqual(ranged.total, 1);

// A server-side series wins over the in-memory one.
const withServerCurve = assemblePortfolioModel(
  y2025, period(2025), 'Portfolio Lingkungan', meta,
  [{ month: 'Jan 2025', plan: 20, actual: 15 }, { month: 'Des 2025', plan: 40, actual: 30 }],
);
assert.strictEqual(withServerCurve.curveSource, 'supabase');
assert.deepStrictEqual(withServerCurve.curveLast, {
  label: 'Des 2025', plan: 40, actual: 30, variance: -10,
});

// The baseline runs past the last realised month. `curveLast` must report the
// last period that HAS realisation, not the final (actual-less) point —
// otherwise the deck claims "belum ada realisasi" while showing a curve.
const trailingPlan = assemblePortfolioModel(
  y2025, period(2025), 'Portfolio Lingkungan', meta,
  [
    { month: 'Jan 2025', plan: 20, actual: 15 },
    { month: 'Jul 2025', plan: 58, actual: 20 },
    { month: 'Des 2025', plan: 100, actual: null },
  ],
);
assert.deepStrictEqual(trailingPlan.curveLast, {
  label: 'Jul 2025', plan: 58, actual: 20, variance: -38,
});

// ── empty scope ─────────────────────────────────────────────────────
const empty = assemblePortfolioModel([], period(2024), 'Proyek Saya', [], []);
assert.strictEqual(empty.total, 0);
assert.strictEqual(empty.tone, 'neutral');
assert.strictEqual(empty.totalBudget, null);
assert.strictEqual(portfolioVerdict(empty), 'Tidak ada proyek pada filter ini');
assert.strictEqual(empty.findings.length, 1);

console.log('✅ period filter + portfolio report model OK');
