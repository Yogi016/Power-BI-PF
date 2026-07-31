import { useCallback, useMemo, useState } from 'react';
import type { ProjectData } from '../types';
import {
  ALL_PERIODS, availableMonths, availableYears, filterProjectsByPeriod,
  type PeriodFilter,
} from '../utils/periodFilter';

export interface PeriodFilterState {
  /** Selectable years, newest first. */
  years: number[];
  /** Months carrying data in the selected year, ascending. Empty when no year. */
  months: number[];
  period: PeriodFilter;
  setYear: (year: number | null) => void;
  setMonthRange: (fromMonth: number | null, toMonth: number | null) => void;
  /** The scoped set: filtered to the period and clipped to it. */
  projects: ProjectData[];
}

/**
 * Dashboard-wide period scope. Kept in the role dashboard rather than in
 * DataContext because only one role dashboard is mounted at a time and the
 * legacy `Dashboard.tsx`/`ManageData.tsx` pages own `DataContext.selectedYear`
 * for their own, unrelated purpose.
 */
export function usePeriodFilter(projects: ProjectData[]): PeriodFilterState {
  const [period, setPeriod] = useState<PeriodFilter>(ALL_PERIODS);

  const years = useMemo(() => availableYears(projects), [projects]);

  // A selected year can vanish when the data reloads or the role scope changes.
  // Falling back to "semua tahun" beats stranding the user on an empty
  // portfolio whose filter no longer appears in the picker.
  const year = period.year !== null && years.includes(period.year) ? period.year : null;

  const months = useMemo(() => availableMonths(projects, year), [projects, year]);

  // Likewise for months: clamp to what the data actually has, and drop the
  // range entirely when the year fell away.
  const clamp = (m: number | null): number | null =>
    m !== null && months.includes(m) ? m : null;
  const fromMonth = year === null ? null : clamp(period.fromMonth);
  const toMonth = year === null ? null : clamp(period.toMonth);

  const effective: PeriodFilter = useMemo(
    () => ({ year, fromMonth, toMonth }),
    [year, fromMonth, toMonth],
  );

  const setYear = useCallback((next: number | null) => {
    // Changing the year invalidates any month range picked under the old one.
    setPeriod({ year: next, fromMonth: null, toMonth: null });
  }, []);

  const setMonthRange = useCallback((from: number | null, to: number | null) => {
    setPeriod((prev) => {
      // Keep the range ordered however the user drags the two selects: picking
      // a "from" past the current "to" should widen forward, not return empty.
      if (from !== null && to !== null && from > to) return { ...prev, fromMonth: to, toMonth: from };
      return { ...prev, fromMonth: from, toMonth: to };
    });
  }, []);

  const scoped = useMemo(
    () => filterProjectsByPeriod(projects, effective),
    [projects, effective],
  );

  return { years, months, period: effective, setYear, setMonthRange, projects: scoped };
}
