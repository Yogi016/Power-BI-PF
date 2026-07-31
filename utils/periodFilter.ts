/**
 * Period scoping for the role dashboards: a year, optionally narrowed to a
 * range of months inside it.
 *
 * Selecting a period does not merely hide rows: it also clips each project's
 * series to that period, so every derived metric — `latestPlanned`,
 * `latestProgress`, `projectVariance`, `projectHealth` — reports the position at
 * the END of the period instead of today's. Because the series are cumulative,
 * the last point of Jan–Jul 2026 still means "progres kumulatif per akhir Juli
 * 2026", which is exactly what a period report should state. A deck labelled
 * Jan–Jul that quietly carries December numbers is worse than no deck at all.
 */
import type { ProjectData, WeeklyData } from '../types';

export interface PeriodFilter {
  /** `null` = semua tahun. A month range requires a year. */
  year: number | null;
  /** Calendar month 1–12, inclusive. `null` = from the start of the year. */
  fromMonth: number | null;
  /** Calendar month 1–12, inclusive. `null` = to the end of the year. */
  toMonth: number | null;
}

export const ALL_PERIODS: PeriodFilter = { year: null, fromMonth: null, toMonth: null };

export const MONTH_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
] as const;

export const monthLabel = (month: number): string => MONTH_LABELS[month - 1] ?? String(month);

/** True when the filter narrows to fewer than the full twelve months. */
export const hasMonthRange = (p: PeriodFilter): boolean =>
  p.year !== null && (p.fromMonth !== null || p.toMonth !== null) &&
  !((p.fromMonth ?? 1) === 1 && (p.toMonth ?? 12) === 12);

/** "Semua Tahun" · "Tahun 2026" · "Jul 2026" · "Jan – Jul 2026". */
export const periodLabel = (p: PeriodFilter): string => {
  if (p.year === null) return 'Semua Tahun';
  if (!hasMonthRange(p)) return `Tahun ${p.year}`;
  const from = p.fromMonth ?? 1;
  const to = p.toMonth ?? 12;
  return from === to
    ? `${monthLabel(from)} ${p.year}`
    : `${monthLabel(from)} – ${monthLabel(to)} ${p.year}`;
};

/**
 * The label as it reads mid-sentence: "dalam lingkup tahun 2026", "dalam
 * lingkup Jan – Jul 2026". Only the generic words are lowered — blanket
 * `.toLowerCase()` turned month abbreviations into "jan – jul".
 */
export const periodPhrase = (p: PeriodFilter): string => {
  const label = periodLabel(p);
  return hasMonthRange(p) ? label : label.toLowerCase();
};

/** Filename-safe period slug: "2026", "Jan-Jul-2026", "Semua-Tahun". */
export const periodSlug = (p: PeriodFilter): string => {
  if (p.year === null) return 'Semua-Tahun';
  if (!hasMonthRange(p)) return String(p.year);
  const from = p.fromMonth ?? 1;
  const to = p.toMonth ?? 12;
  return from === to
    ? `${monthLabel(from)}-${p.year}`
    : `${monthLabel(from)}-${monthLabel(to)}-${p.year}`;
};

/** A point's calendar month, or `null` when the source never recorded one. */
const pointMonth = (w: WeeklyData): number | null =>
  typeof w.month === 'number' && w.month >= 1 && w.month <= 12 ? w.month : null;

/**
 * A narrowed month range cannot include a point whose month is unknown — there
 * is no honest way to place it — so such points drop out. With no month range
 * they are kept, which is why an unfiltered dashboard is unaffected.
 */
export const inPeriod = (w: WeeklyData, p: PeriodFilter): boolean => {
  if (p.year !== null && w.year !== p.year) return false;
  if (!hasMonthRange(p)) return true;
  const month = pointMonth(w);
  if (month === null) return false;
  return month >= (p.fromMonth ?? 1) && month <= (p.toMonth ?? 12);
};

/** DataContext maps a missing year to 0; such rows cannot be attributed. */
const collectYears = (series: WeeklyData[], into: Set<number>): void => {
  for (const w of series) {
    if (Number.isFinite(w.year) && w.year > 0) into.add(w.year);
  }
};

/** Years present in one project's series, oldest first. */
export const projectYears = (p: ProjectData): number[] => {
  const years = new Set<number>();
  collectYears(p.weeklyBaseline, years);
  collectYears(p.weeklyActual, years);
  return [...years].sort((a, b) => a - b);
};

/** Every year across the set, newest first — the order a picker wants. */
export const availableYears = (projects: ProjectData[]): number[] => {
  const years = new Set<number>();
  for (const p of projects) {
    collectYears(p.weeklyBaseline, years);
    collectYears(p.weeklyActual, years);
  }
  return [...years].sort((a, b) => b - a);
};

/**
 * Months that actually carry data in `year`, ascending. Offering months the
 * data has never seen invites a filter that returns an empty dashboard.
 */
export const availableMonths = (projects: ProjectData[], year: number | null): number[] => {
  if (year === null) return [];
  const months = new Set<number>();
  for (const p of projects) {
    for (const w of [...p.weeklyBaseline, ...p.weeklyActual]) {
      if (w.year !== year) continue;
      const month = pointMonth(w);
      if (month !== null) months.add(month);
    }
  }
  return [...months].sort((a, b) => a - b);
};

/** Same project, series trimmed to the period. */
export const clipProjectToPeriod = (p: ProjectData, period: PeriodFilter): ProjectData => ({
  ...p,
  weeklyBaseline: p.weeklyBaseline.filter((w) => inPeriod(w, period)),
  weeklyActual: p.weeklyActual.filter((w) => inPeriod(w, period)),
});

/**
 * Projects with data in the period, clipped to it. An all-years period returns
 * the input untouched, so the default dashboard behaviour is unchanged.
 */
export const filterProjectsByPeriod = (
  projects: ProjectData[],
  period: PeriodFilter,
): ProjectData[] => {
  if (period.year === null && !hasMonthRange(period)) return projects;
  return projects
    .map((p) => clipProjectToPeriod(p, period))
    .filter((p) => p.weeklyBaseline.length > 0 || p.weeklyActual.length > 0);
};
