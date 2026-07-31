/**
 * Year filter + portfolio report model.
 *
 * Run: npx tsx scripts/test-year-filter.ts
 */
import assert from 'node:assert';
import type { Project, ProjectData } from '../types';
import { availableYears, filterProjectsByYear, projectYears, yearLabel } from '../utils/yearFilter';
import { latestPlanned, latestProgress, projectHealth } from '../utils/dashboardMetrics';
import { assemblePortfolioModel, portfolioVerdict } from '../lib/report/portfolioReportModel';

const wk = (year: number, index: number, baseline: number, actual: number) => ({
  week: `${year}-M${index}`,
  weekIndex: year * 1000 + index,
  year,
  baseline,
  actual,
});

// Runs across 2025 and 2026; ends 2025 at 40% planned / 30% actual.
const twoYear: ProjectData = {
  id: 'a',
  name: 'Proyek Dua Tahun',
  pic: 'Fajri',
  activities: [],
  weeklyBaseline: [wk(2025, 1, 20, 0), wk(2025, 2, 40, 0), wk(2026, 1, 70, 0), wk(2026, 2, 100, 0)],
  weeklyActual: [wk(2025, 1, 0, 15), wk(2025, 2, 0, 30), wk(2026, 1, 0, 45), wk(2026, 2, 0, 55)],
};

// 2026 only.
const newProject: ProjectData = {
  id: 'b',
  name: 'Proyek Baru',
  pic: 'Bila',
  activities: [],
  weeklyBaseline: [wk(2026, 1, 50, 0)],
  weeklyActual: [wk(2026, 1, 0, 10)],
};

// Baseline but no realisation, 2025 only.
const notStarted: ProjectData = {
  id: 'c',
  name: 'Proyek Belum Mulai',
  pic: 'Danta',
  activities: [],
  weeklyBaseline: [wk(2025, 1, 30, 0)],
  weeklyActual: [],
};

const all = [twoYear, newProject, notStarted];

// ── year discovery ──────────────────────────────────────────────────
assert.deepStrictEqual(projectYears(twoYear), [2025, 2026]);
assert.deepStrictEqual(availableYears(all), [2026, 2025]); // newest first
assert.strictEqual(yearLabel(null), 'Semua Tahun');
assert.strictEqual(yearLabel(2025), 'Tahun 2025');

// A year=0 row (Supabase maps a missing year to 0) must never become an option.
assert.deepStrictEqual(
  availableYears([{ ...newProject, weeklyBaseline: [wk(0, 1, 10, 0)], weeklyActual: [] }]),
  [],
);

// ── filtering ───────────────────────────────────────────────────────
assert.strictEqual(filterProjectsByYear(all, null).length, 3, 'null keeps everything');

const y2025 = filterProjectsByYear(all, 2025);
assert.deepStrictEqual(y2025.map((p) => p.id), ['a', 'c'], 'projects without 2025 data drop out');

const y2026 = filterProjectsByYear(all, 2026);
assert.deepStrictEqual(y2026.map((p) => p.id), ['a', 'b']);

// Metrics report the END of the selected year, not today's position.
const twoYear2025 = y2025[0];
assert.strictEqual(latestPlanned(twoYear2025), 40);
assert.strictEqual(latestProgress(twoYear2025), 30);
assert.strictEqual(projectHealth(twoYear2025), 'behind'); // -10 is not below the threshold

// Unfiltered, the same project sits at its 2026 position.
assert.strictEqual(latestPlanned(twoYear), 100);
assert.strictEqual(latestProgress(twoYear), 55);
assert.strictEqual(projectHealth(twoYear), 'at-risk'); // -45

// Filtering must not mutate the source arrays.
assert.strictEqual(twoYear.weeklyBaseline.length, 4);
assert.strictEqual(twoYear.weeklyActual.length, 4);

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

const model = assemblePortfolioModel(y2025, 2025, 'Portfolio Lingkungan', meta, [], new Date('2026-01-15'));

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

// No server series supplied → falls back to the in-memory aggregate.
assert.strictEqual(model.curveSource, 'memory');
assert.ok(model.curve.length > 0);

// Only projects with realisation can rank; 'c' has none.
assert.deepStrictEqual(model.worst.map((r) => r.id), ['a']);
assert.ok(model.findings.length >= 2);
assert.ok(model.recommendations.length >= 1);
assert.ok(portfolioVerdict(model).includes('tertinggal'));

// A server-side series wins over the in-memory one.
const withServerCurve = assemblePortfolioModel(
  y2025, 2025, 'Portfolio Lingkungan', meta,
  [{ month: 'Jan 2025', plan: 20, actual: 15 }, { month: 'Des 2025', plan: 40, actual: 30 }],
);
assert.strictEqual(withServerCurve.curveSource, 'supabase');
assert.deepStrictEqual(withServerCurve.curve.map((p) => p.label), ['Jan 2025', 'Des 2025']);
assert.deepStrictEqual(withServerCurve.curveLast, {
  label: 'Des 2025', plan: 40, actual: 30, variance: -10,
});

// The baseline runs past the last realised month. `curveLast` must report the
// last period that HAS realisation, not the final (actual-less) point —
// otherwise the deck claims "belum ada realisasi" while showing a curve.
const trailingPlan = assemblePortfolioModel(
  y2025, 2025, 'Portfolio Lingkungan', meta,
  [
    { month: 'Jan 2025', plan: 20, actual: 15 },
    { month: 'Jul 2025', plan: 58, actual: 20 },
    { month: 'Des 2025', plan: 100, actual: null },
  ],
);
assert.deepStrictEqual(trailingPlan.curveLast, {
  label: 'Jul 2025', plan: 58, actual: 20, variance: -38,
});

// PIC roll-up: worst average variance first.
assert.deepStrictEqual(
  model.byPic.map((p) => [p.pic, p.count, p.atRisk, p.avgVariance]),
  [['Danta', 1, 0, -30], ['Fajri', 1, 0, -10]],
);

// ── empty scope ─────────────────────────────────────────────────────
const empty = assemblePortfolioModel([], 2024, 'Proyek Saya', [], []);
assert.strictEqual(empty.total, 0);
assert.strictEqual(empty.tone, 'neutral');
assert.strictEqual(empty.totalBudget, null);
assert.strictEqual(portfolioVerdict(empty), 'Tidak ada proyek pada filter ini');
assert.strictEqual(empty.findings.length, 1);

console.log('✅ year filter + portfolio report model OK');
