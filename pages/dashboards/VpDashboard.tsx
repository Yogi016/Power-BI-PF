import React from 'react';
import { Briefcase, Stamp, AlertTriangle, Clock } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { StatTile } from '../../components/ui';
import { ActionInbox } from '../../components/dashboard/ActionInbox';
import { SCurvePanel } from '../../components/dashboard/SCurvePanel';
import { StatusDonut } from '../../components/dashboard/StatusDonut';
import { DashboardToolbar } from '../../components/dashboard/DashboardToolbar';
import { usePeriodFilter } from '../../hooks/usePeriodFilter';
import { atRiskProjects, projectHealth } from '../../utils/dashboardMetrics';
import { ProjectPortfolio } from '../../components/dashboard/ProjectPortfolio';
import { useCooperationDocuments } from '../../hooks/useCooperationDocuments';
import { buildRoleDocumentInbox } from '../../lib/cooperationWorkflow';

export const VpDashboard: React.FC = () => {
  const { projects: allProjects } = useData();
  const { years, months, period, setYear, setMonthRange, projects } = usePeriodFilter(allProjects);
  const { documents } = useCooperationDocuments();
  const awaitingApproval = buildRoleDocumentInbox(documents, 'vp_lingkungan').length;
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard VP Lingkungan</h1>
          <p className="text-sm text-slate-500">Executive approval dan pemantauan risiko lintas portfolio.</p>
        </div>
        <DashboardToolbar
          years={years}
          months={months}
          period={period}
          onYearChange={setYear}
          onMonthRangeChange={setMonthRange}
          projects={projects}
          scopeLabel="Portfolio Lingkungan"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Total proyek" value={projects.length} icon={<Briefcase size={20} />} />
        <StatTile label="Menunggu approval" value={awaitingApproval} icon={<Stamp size={20} />} />
        <StatTile label="Portfolio berisiko" value={atRiskProjects(projects).length} icon={<AlertTriangle size={20} />} />
        <StatTile
          label="Belum mulai"
          value={projects.filter((p) => projectHealth(p) === 'not-started').length}
          icon={<Clock size={20} />}
        />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ActionInbox role="vp_lingkungan" />
        <StatusDonut projects={projects} />
      </div>
      {/* Scoped to the filtered set so the chart matches the table below it —
          previously this aggregated every project regardless of the view. */}
      <SCurvePanel projectIds={projects.map((p) => p.id)} period={period} title="Kurva-S portfolio" />
      <ProjectPortfolio projects={projects} period={period} />
    </div>
  );
};
