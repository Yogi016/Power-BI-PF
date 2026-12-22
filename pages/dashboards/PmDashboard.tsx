import React from 'react';
import { FolderKanban, GitPullRequestArrow, FileCheck } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { StatTile } from '../../components/ui';
import { AtRiskList } from '../../components/dashboard/AtRiskList';
import { ProjectPortfolio } from '../../components/dashboard/ProjectPortfolio';
import { DashboardToolbar } from '../../components/dashboard/DashboardToolbar';
import { usePeriodFilter } from '../../hooks/usePeriodFilter';
import { atRiskProjects, projectHealth } from '../../utils/dashboardMetrics';

export const PmDashboard: React.FC = () => {
  const { projects: allProjects } = useData();
  const { years, months, period, setYear, setMonthRange, projects } = usePeriodFilter(allProjects);
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard Project Manager</h1>
          <p className="text-sm text-slate-500">Validasi portfolio dan bottleneck proyek.</p>
        </div>
        <DashboardToolbar
          years={years}
          months={months}
          period={period}
          onYearChange={setYear}
          onMonthRangeChange={setMonthRange}
          projects={projects}
          scopeLabel="Portfolio Project Manager"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatTile label="Total proyek" value={projects.length} icon={<FolderKanban size={20} />} />
        <StatTile label="Bottleneck" value={atRiskProjects(projects).length} icon={<GitPullRequestArrow size={20} />} />
        <StatTile label="On-track" value={projects.filter((p) => projectHealth(p) === 'on-track').length} icon={<FileCheck size={20} />} />
      </div>
      <AtRiskList projects={projects} />
      <ProjectPortfolio projects={projects} period={period} />
    </div>
  );
};
