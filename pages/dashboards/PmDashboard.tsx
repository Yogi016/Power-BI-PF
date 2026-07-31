import React from 'react';
import { FolderKanban, ShieldCheck, GitPullRequestArrow, FileCheck } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { StatTile } from '../../components/ui';
import { ActionInbox } from '../../components/dashboard/ActionInbox';
import { AtRiskList } from '../../components/dashboard/AtRiskList';
import { ProjectPortfolio } from '../../components/dashboard/ProjectPortfolio';
import { DashboardToolbar } from '../../components/dashboard/DashboardToolbar';
import { usePeriodFilter } from '../../hooks/usePeriodFilter';
import { atRiskProjects, projectHealth } from '../../utils/dashboardMetrics';
import { useCooperationDocuments } from '../../hooks/useCooperationDocuments';
import { buildRoleDocumentInbox } from '../../lib/cooperationWorkflow';

export const PmDashboard: React.FC = () => {
  const { projects: allProjects } = useData();
  const { years, months, period, setYear, setMonthRange, projects } = usePeriodFilter(allProjects);
  const { documents } = useCooperationDocuments();
  const needsValidation = buildRoleDocumentInbox(documents, 'project_manager').length;
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard Project Manager</h1>
          <p className="text-sm text-slate-500">Validasi portfolio dan bottleneck dokumen.</p>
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Total proyek" value={projects.length} icon={<FolderKanban size={20} />} />
        <StatTile label="Perlu validasi" value={needsValidation} icon={<ShieldCheck size={20} />} />
        <StatTile label="Bottleneck" value={atRiskProjects(projects).length} icon={<GitPullRequestArrow size={20} />} />
        <StatTile label="On-track" value={projects.filter((p) => projectHealth(p) === 'on-track').length} icon={<FileCheck size={20} />} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ActionInbox role="project_manager" />
        <AtRiskList projects={projects} />
      </div>
      <ProjectPortfolio projects={projects} period={period} />
    </div>
  );
};
