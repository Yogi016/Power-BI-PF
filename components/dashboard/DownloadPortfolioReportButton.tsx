import React, { useCallback, useRef, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import type { ProjectData } from '../../types';
import { periodLabel, type PeriodFilter } from '../../utils/periodFilter';

type Phase = { kind: 'idle' } | { kind: 'busy'; message: string } | { kind: 'error'; message: string };

interface Props {
  /** The scoped set currently on screen; the deck covers exactly these. */
  projects: ProjectData[];
  period: PeriodFilter;
  scopeLabel: string;
}

/**
 * Generates and downloads the portfolio deck for the current dashboard filter.
 *
 * Mirrors DownloadReportButton (single project) — the report modules are pulled
 * in dynamically so pptxgenjs (~1 MB) stays off the dashboard's critical path.
 */
export const DownloadPortfolioReportButton: React.FC<Props> = ({ projects, period, scopeLabel }) => {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  // State alone lags a rapid double-click, so a ref guards the second one.
  const running = useRef(false);

  const handleClick = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setPhase({ kind: 'busy', message: 'Menyiapkan…' });

    try {
      const [{ buildPortfolioReportModel }, { generatePortfolioPPTX }] = await Promise.all([
        import('../../lib/report/buildPortfolioReport'),
        import('../../lib/report/generatePortfolioPPTX'),
      ]);

      const onProgress = (message: string) => setPhase({ kind: 'busy', message });
      const model = await buildPortfolioReportModel({ projects, period, scopeLabel }, onProgress);
      await generatePortfolioPPTX(model, onProgress);
      setPhase({ kind: 'idle' });
    } catch (error) {
      console.error('Gagal membuat laporan portfolio:', error);
      setPhase({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Gagal membuat laporan',
      });
    } finally {
      running.current = false;
    }
  }, [projects, period, scopeLabel]);

  const busy = phase.kind === 'busy';
  const empty = projects.length === 0;

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        onClick={handleClick}
        disabled={busy || empty}
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0066cc] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0055b3] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
        title={
          empty
            ? 'Tidak ada proyek pada filter ini'
            : `Unduh laporan PowerPoint untuk ${projects.length} proyek (${periodLabel(period)})`
        }
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
        {busy ? 'Menyusun…' : 'Unduh Laporan'}
      </button>

      {busy && (
        <p className="text-[11px] text-slate-500" aria-live="polite">{phase.message}</p>
      )}
      {phase.kind === 'error' && (
        <p className="max-w-[16rem] text-[11px] text-red-600" role="alert">{phase.message}</p>
      )}
    </div>
  );
};
