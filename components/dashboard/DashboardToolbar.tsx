import React from 'react';
import { CalendarRange } from 'lucide-react';
import type { ProjectData } from '../../types';
import { monthLabel, periodLabel, type PeriodFilter } from '../../utils/periodFilter';
import { DownloadPortfolioReportButton } from './DownloadPortfolioReportButton';

interface DashboardToolbarProps {
  years: number[];
  /** Months carrying data in the selected year. Empty disables the range. */
  months: number[];
  period: PeriodFilter;
  onYearChange: (year: number | null) => void;
  onMonthRangeChange: (fromMonth: number | null, toMonth: number | null) => void;
  /** Already scoped to the period — this is exactly what the report covers. */
  projects: ProjectData[];
  /** Names the scope in the deck, e.g. "Proyek Saya" or "Portfolio Lingkungan". */
  scopeLabel: string;
}

const FIELD_CLASS =
  'w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-8 text-sm text-slate-900 transition focus:border-[#0066cc] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/30 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400';

const Chevron: React.FC = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
    fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
  >
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

const Field: React.FC<{ id: string; label: string; children: React.ReactNode }> = ({
  id, label, children,
}) => (
  <div className="flex flex-col">
    <label htmlFor={id} className="mb-1.5 text-sm font-medium text-slate-700">{label}</label>
    <div className="relative">{children}<Chevron /></div>
  </div>
);

/**
 * Period scope + report download, shared by all four role dashboards.
 *
 * The pickers and the button sit together on purpose: the deck always covers
 * the exact set on screen, so the filter and its export must never read as two
 * unrelated controls.
 *
 * The month range only appears once a year is chosen — "Jan–Jul across every
 * year" is not a period anyone reports on, and offering it would produce a deck
 * whose title cannot be written honestly.
 *
 * The row is top-aligned (not bottom-aligned) so the button keeps its position
 * when the generator prints a progress line underneath it.
 */
export const DashboardToolbar: React.FC<DashboardToolbarProps> = ({
  years, months, period, onYearChange, onMonthRangeChange, projects, scopeLabel,
}) => {
  const rangeEnabled = period.year !== null && months.length > 1;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-start gap-3">
        <Field id="dashboard-year" label="Tahun">
          <CalendarRange
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <select
            id="dashboard-year"
            value={period.year ?? ''}
            onChange={(e) => onYearChange(e.target.value ? Number(e.target.value) : null)}
            disabled={years.length === 0}
            className={`${FIELD_CLASS} pl-9 sm:w-[150px]`}
          >
            <option value="">Semua Tahun</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </Field>

        <Field id="dashboard-month-from" label="Dari bulan">
          <select
            id="dashboard-month-from"
            value={period.fromMonth ?? ''}
            onChange={(e) =>
              onMonthRangeChange(e.target.value ? Number(e.target.value) : null, period.toMonth)
            }
            disabled={!rangeEnabled}
            className={`${FIELD_CLASS} sm:w-[120px]`}
          >
            <option value="">Awal</option>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </Field>

        <Field id="dashboard-month-to" label="Sampai bulan">
          <select
            id="dashboard-month-to"
            value={period.toMonth ?? ''}
            onChange={(e) =>
              onMonthRangeChange(period.fromMonth, e.target.value ? Number(e.target.value) : null)
            }
            disabled={!rangeEnabled}
            className={`${FIELD_CLASS} sm:w-[120px]`}
          >
            <option value="">Akhir</option>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </Field>

        {/* Matches the label + margin above each select so the button lines up. */}
        <div className="pt-[1.625rem]">
          <DownloadPortfolioReportButton projects={projects} period={period} scopeLabel={scopeLabel} />
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Menampilkan {projects.length} proyek · {periodLabel(period)}
        {period.year !== null && !rangeEnabled && months.length <= 1
          ? ' · rentang bulan tidak tersedia untuk tahun ini'
          : ''}
      </p>
    </div>
  );
};
