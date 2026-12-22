import React from 'react';
import { FolderKanban, AlertTriangle, ListTodo } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { StatTile } from '../../components/ui';
import { SCurvePanel } from '../../components/dashboard/SCurvePanel';
import { AtRiskList } from '../../components/dashboard/AtRiskList';
import { ProjectPortfolio } from '../../components/dashboard/ProjectPortfolio';
import { DashboardToolbar } from '../../components/dashboard/DashboardToolbar';
import { usePeriodFilter } from '../../hooks/usePeriodFilter';
import { atRiskProjects, projectHealth } from '../../utils/dashboardMetrics';

export const PhDashboard: React.FC = () => {
  const { projects: allProjects } = useData();
  const { years, months, period, setYear, setMonthRange, projects } = usePeriodFilter(allProjects);
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard Project Head</h1>
          <p className="text-sm text-slate-500">Review substansi program dan evidence.</p>
        </div>
        <DashboardToolbar
          years={years}
          months={months}
          period={period}
          onYearChange={setYear}
          onMonthRangeChange={setMonthRange}
          projects={projects}
          scopeLabel="Proyek Ditugaskan"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatTile label="Proyek ditugaskan" value={projects.length} icon={<FolderKanban size={20} />} />
        <StatTile label="Berisiko" value={atRiskProjects(projects).length} icon={<AlertTriangle size={20} />} />
        <StatTile label="Belum mulai" value={projects.filter((p) => projectHealth(p) === 'not-started').length} icon={<ListTodo size={20} />} />
      </div>
      <SCurvePanel projectIds={projects.map((p) => p.id)} period={period} title="Progres proyek ditugaskan" />
      <AtRiskList projects={projects} />
      <ProjectPortfolio projects={projects} period={period} />
    </div>
  );
};
