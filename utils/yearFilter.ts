/**
 * Year scoping for the role dashboards.
 *
 * A project belongs to a year when its S-curve carries at least one baseline or
 * actual point stamped with that year (`WeeklyData.year`, populated by both the
 * Supabase loader and the CSV parser).
 *
 * Selecting a year does not merely hide rows: it also clips each project's
 * weekly series to that year, so every derived metric — `latestPlanned`,
 * `latestProgress`, `projectVariance`, `projectHealth` — reports the position at
 * the END of the selected year instead of today's. Because the series are
 * cumulative, the last 2024 point still means "progres kumulatif per akhir
 * 2024", which is exactly what a yearly report should state. A deck labelled
 * 2024 that quietly carries 2026 numbers is worse than no deck at all.
 */
import type { ProjectData, WeeklyData } from '../types';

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

/** Same project, series trimmed to a single year. */
export const clipProjectToYear = (p: ProjectData, year: number): ProjectData => ({
  ...p,
  weeklyBaseline: p.weeklyBaseline.filter((w) => w.year === year),
  weeklyActual: p.weeklyActual.filter((w) => w.year === year),
});

/**
 * Projects with data in `year`, clipped to it. `null` means "all years" and
 * returns the input untouched, so the default dashboard behaviour is unchanged.
 */
export const filterProjectsByYear = (
  projects: ProjectData[],
  year: number | null,
): ProjectData[] => {
  if (year === null) return projects;
  return projects
    .map((p) => clipProjectToYear(p, year))
    .filter((p) => p.weeklyBaseline.length > 0 || p.weeklyActual.length > 0);
};

export const yearLabel = (year: number | null): string =>
  year === null ? 'Semua Tahun' : `Tahun ${year}`;
