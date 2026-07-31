import React from 'react';
import { FolderKanban, FileEdit, CalendarClock, Upload } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { StatTile } from '../../components/ui';
import { ActionInbox } from '../../components/dashboard/ActionInbox';
import { SCurvePanel } from '../../components/dashboard/SCurvePanel';
import { ProjectPortfolio } from '../../components/dashboard/ProjectPortfolio';
import { DashboardToolbar } from '../../components/dashboard/DashboardToolbar';
import { usePeriodFilter } from '../../hooks/usePeriodFilter';
import { atRiskProjects, projectHealth, latestProgress } from '../../utils/dashboardMetrics';

export const StaffDashboard: React.FC = () => {
  const { projects: allProjects } = useData();
  const { years, months, period, setYear, setMonthRange, projects } = usePeriodFilter(allProjects);
  const avgProgress = projects.length
    ? Math.round(projects.reduce((sum, p) => sum + latestProgress(p), 0) / projects.length)
    : 0;
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard Staff Officer</h1>
          <p className="text-sm text-slate-500">Draft, upload versi, dan kelengkapan metadata.</p>
        </div>
        <DashboardToolbar
          years={years}
          months={months}
          period={period}
          onYearChange={setYear}
          onMonthRangeChange={setMonthRange}
          projects={projects}
          scopeLabel="Proyek Saya"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Proyek saya" value={projects.length} icon={<FolderKanban size={20} />} />
        <StatTile label="Progress rata²" value={`${avgProgress}%`} icon={<FileEdit size={20} />} />
        <StatTile label="Berisiko" value={atRiskProjects(projects).length} icon={<Upload size={20} />} />
        <StatTile label="Belum mulai" value={projects.filter((p) => projectHealth(p) === 'not-started').length} icon={<CalendarClock size={20} />} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ActionInbox role="staff_officer" />
        <SCurvePanel projectIds={projects.map((p) => p.id)} period={period} title="Progres proyek saya" />
      </div>
      <ProjectPortfolio projects={projects} period={period} />
    </div>
  );
};
