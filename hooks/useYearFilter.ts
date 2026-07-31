import { useMemo, useState } from 'react';
import type { ProjectData } from '../types';
import { availableYears, filterProjectsByYear } from '../utils/yearFilter';

export interface YearFilterState {
  /** Selectable years, newest first. */
  years: number[];
  /** `null` = semua tahun. */
  year: number | null;
  setYear: (year: number | null) => void;
  /** The scoped set: filtered to `year` and clipped to it. */
  projects: ProjectData[];
}

/**
 * Dashboard-wide year scope. Kept in the role dashboard rather than in
 * DataContext because only one role dashboard is mounted at a time and the
 * legacy `Dashboard.tsx`/`ManageData.tsx` pages own `DataContext.selectedYear`
 * for their own, unrelated purpose.
 */
export function useYearFilter(projects: ProjectData[]): YearFilterState {
  const [year, setYear] = useState<number | null>(null);
  const years = useMemo(() => availableYears(projects), [projects]);

  // A selected year can vanish when the data reloads or the role scope changes.
  // Falling back to "semua tahun" beats stranding the user on an empty
  // portfolio whose filter no longer appears in the picker.
  const effectiveYear = year !== null && years.includes(year) ? year : null;

  const scoped = useMemo(
    () => filterProjectsByYear(projects, effectiveYear),
    [projects, effectiveYear],
  );

  return { years, year: effectiveYear, setYear, projects: scoped };
}
