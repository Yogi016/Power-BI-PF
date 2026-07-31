import React from 'react';
import { CalendarRange } from 'lucide-react';
import type { ProjectData } from '../../types';
import { yearLabel } from '../../utils/yearFilter';
import { DownloadPortfolioReportButton } from './DownloadPortfolioReportButton';

interface DashboardToolbarProps {
  years: number[];
  year: number | null;
  onYearChange: (year: number | null) => void;
  /** Already scoped to `year` — this is exactly what the report covers. */
  projects: ProjectData[];
  /** Names the scope in the deck, e.g. "Proyek Saya" or "Portfolio Lingkungan". */
  scopeLabel: string;
}

/**
 * Year scope + report download, shared by all four role dashboards.
 *
 * The picker and the button sit together on purpose: the deck always covers the
 * exact set on screen, so the filter and its export must never read as two
 * unrelated controls.
 *
 * The row is top-aligned (not bottom-aligned) so the button keeps its position
 * when the generator prints a progress line underneath it.
 */
export const DashboardToolbar: React.FC<DashboardToolbarProps> = ({
  years, year, onYearChange, projects, scopeLabel,
}) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex flex-wrap items-start gap-3">
      <div className="flex flex-col">
        <label htmlFor="dashboard-year" className="mb-1.5 text-sm font-medium text-slate-700">
          Tahun
        </label>
        <div className="relative">
          <CalendarRange
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <select
            id="dashboard-year"
            value={year ?? ''}
            onChange={(e) => onYearChange(e.target.value ? Number(e.target.value) : null)}
            disabled={years.length === 0}
            className="w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 transition focus:border-[#0066cc] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/30 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 sm:w-[160px]"
          >
            <option value="">Semua Tahun</option>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </div>

      {/* Matches the select's label + margin so the button lines up with it. */}
      <div className="pt-[1.625rem]">
        <DownloadPortfolioReportButton projects={projects} year={year} scopeLabel={scopeLabel} />
      </div>
    </div>

    <p className="text-xs text-slate-500">
      Menampilkan {projects.length} proyek · {yearLabel(year)}
    </p>
  </div>
);
