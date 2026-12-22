import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarRange, FileDown, FileSpreadsheet, Loader2 } from 'lucide-react';
import { SegmentedTabs } from '../components/ui';
import { fetchActivities, fetchProjects } from '../lib/supabase';
import type { CalendarEvent, Project } from '../types';

// Loaded per tab so the Gantt and calendar vendor bundles are only fetched when shown.
const GanttChart = lazy(() => import('../components/GanttChart').then((module) => ({ default: module.GanttChart })));
const CalendarView = lazy(() => import('../components/CalendarView').then((module) => ({ default: module.CalendarView })));

type ScheduleView = 'gantt' | 'calendar';

// Row shape fetchActivities actually returns; its declared ActivityData type is the legacy CSV one.
interface ScheduleActivity {
  id: string;
  code: string;
  activityName: string;
  startDate: string;
  endDate: string;
  status: string;
  pic: string;
  weight: number;
  progress?: number;
}

// Same breakpoint GanttChart uses to swap the timeline for its per-date view.
const MOBILE_QUERY = '(max-width: 639px)';

const STATUS_OPTIONS = [
  { value: 'not-started', label: 'Belum Dimulai', dot: 'bg-slate-400' },
  { value: 'in-progress', label: 'Sedang Berjalan', dot: 'bg-blue-500' },
  { value: 'completed', label: 'Selesai', dot: 'bg-emerald-500' },
  { value: 'delayed', label: 'Terlambat', dot: 'bg-red-500' },
  { value: 'on-hold', label: 'Ditunda', dot: 'bg-amber-500' },
];

const SELECT_CLASS =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 transition-colors hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3] disabled:cursor-not-allowed disabled:opacity-50';

const EXPORT_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3] disabled:cursor-not-allowed disabled:opacity-50';

const LoadingBlock: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex min-h-[500px] flex-col items-center justify-center gap-3">
    <Loader2 className="h-8 w-8 animate-spin text-[#0066cc]" />
    <p className="text-sm font-medium text-slate-500">{label}</p>
  </div>
);

export const SchedulePage: React.FC = () => {
  const [view, setView] = useState<ScheduleView>('gantt');
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [activities, setActivities] = useState<ScheduleActivity[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [exporting, setExporting] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);
  const ganttRef = useRef<HTMLDivElement>(null);
  // Latest selection, so a slow response for a previous project is ignored.
  const selectedProjectRef = useRef<string | null>(null);

  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY);
    const onChange = () => setIsMobile(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchProjects().then((data) => {
      if (cancelled) return;
      setProjects(data);
      setSelectedProjectId(data[0]?.id ?? null);
      setLoadingProjects(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadActivities = useCallback(async (projectId: string) => {
    const data = (await fetchActivities(projectId)) as unknown as ScheduleActivity[];
    if (selectedProjectRef.current === projectId) setActivities(data);
  }, []);

  useEffect(() => {
    selectedProjectRef.current = selectedProjectId;
    if (!selectedProjectId) return;
    setLoadingActivities(true);
    loadActivities(selectedProjectId).finally(() => {
      if (selectedProjectRef.current === selectedProjectId) setLoadingActivities(false);
    });
    return () => {
      selectedProjectRef.current = null;
    };
  }, [selectedProjectId, loadActivities]);

  const selectedProject = projects.find((project) => project.id === selectedProjectId);

  const events = useMemo<CalendarEvent[]>(
    () =>
      activities
        .filter((activity) => activity.startDate && activity.endDate)
        .filter((activity) => statusFilter === 'all' || activity.status === statusFilter)
        .map((activity) => ({
          id: activity.id,
          title: `${activity.code} - ${activity.activityName}`,
          start: new Date(activity.startDate),
          end: new Date(activity.endDate),
          resource: {
            activityId: activity.id,
            projectId: selectedProjectId ?? '',
            projectName: selectedProject?.name ?? '',
            status: activity.status,
            pic: activity.pic,
            code: activity.code,
            weight: activity.weight,
          },
        })),
    [activities, statusFilter, selectedProjectId, selectedProject],
  );

  const handleEventClick = (event: CalendarEvent) => {
    const status = STATUS_OPTIONS.find((option) => option.value === event.resource.status)?.label ?? event.resource.status;
    alert(`Kegiatan: ${event.title}\nStatus: ${status}\nPIC: ${event.resource.pic || '-'}`);
  };

  const handleExport = async (format: 'pdf' | 'excel') => {
    if (!selectedProject || activities.length === 0) return;
    setExporting(true);
    try {
      const exportData = {
        projectName: selectedProject.name,
        pic: selectedProject.pic || '-',
        activities: activities.map((activity) => ({
          code: activity.code || '-',
          activityName: activity.activityName || '-',
          startDate: activity.startDate || '-',
          endDate: activity.endDate || '-',
          status: activity.status || 'not-started',
          weight: activity.weight || 0,
          progress: activity.progress,
        })),
        metrics: {
          totalProgress: activities.reduce((sum, activity) => sum + (activity.progress || 0), 0) / activities.length,
          completedActivities: activities.filter((activity) => activity.status === 'completed').length,
          totalActivities: activities.length,
        },
      };
      const { exportToPDF, exportToExcel } = await import('../lib/exportUtils');
      if (format === 'pdf') await exportToPDF(exportData, ganttRef.current || undefined);
      else exportToExcel(exportData);
    } catch (error) {
      console.error(`Export ${format} error:`, error);
      alert(`Gagal export ${format === 'pdf' ? 'PDF' : 'Excel'}. Silakan coba lagi.`);
    } finally {
      setExporting(false);
    }
  };

  if (loadingProjects) return <LoadingBlock label="Memuat jadwal..." />;

  const exportDisabled = exporting || loadingActivities || !selectedProject || activities.length === 0;

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
            <span className="rounded-lg bg-blue-50 p-2 text-[#0066cc]">
              <CalendarRange size={24} />
            </span>
            Jadwal
          </h1>
          <p className="mt-1 text-sm text-slate-500 sm:text-base">Lihat jadwal kegiatan project dalam Gantt Chart atau kalender</p>
        </div>
        <SegmentedTabs
          tabs={[
            // On phones GanttChart renders a tap-a-date view instead of a timeline.
            { id: 'gantt', label: isMobile ? 'Per Tanggal' : 'Gantt Chart' },
            { id: 'calendar', label: 'Kalender' },
          ]}
          value={view}
          onChange={(id) => setView(id as ScheduleView)}
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-4 sm:p-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2 lg:max-w-2xl">
            <div className="space-y-1.5">
              <label htmlFor="schedule-project" className="text-sm font-medium text-slate-700">Project</label>
              <select
                id="schedule-project"
                value={selectedProjectId ?? ''}
                onChange={(event) => setSelectedProjectId(event.target.value)}
                disabled={projects.length === 0}
                className={SELECT_CLASS}
              >
                {projects.length === 0 && <option value="">Belum ada project</option>}
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}{project.pic ? ` (${project.pic})` : ''}
                  </option>
                ))}
              </select>
            </div>
            {view === 'calendar' && (
              <div className="space-y-1.5">
                <label htmlFor="schedule-status" className="text-sm font-medium text-slate-700">Status</label>
                <select
                  id="schedule-status"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className={SELECT_CLASS}
                >
                  <option value="all">Semua Status</option>
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {view === 'gantt' && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => handleExport('pdf')} disabled={exportDisabled} className={EXPORT_BUTTON_CLASS}>
                {exporting ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} className="text-slate-500" />}
                Export PDF
              </button>
              <button type="button" onClick={() => handleExport('excel')} disabled={exportDisabled} className={EXPORT_BUTTON_CLASS}>
                {exporting ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} className="text-slate-500" />}
                Export Excel
              </button>
            </div>
          )}
        </div>

        {!selectedProject ? (
          <div className="flex flex-col items-center px-4 py-16 text-center">
            <span className="mb-4 rounded-full bg-slate-100 p-3 text-slate-400">
              <CalendarRange size={24} />
            </span>
            <h2 className="text-sm font-semibold text-slate-900">Belum ada project</h2>
            <p className="mt-1 text-sm text-slate-500">Tambahkan project di Manage Data untuk melihat jadwalnya.</p>
          </div>
        ) : loadingActivities ? (
          <LoadingBlock label="Memuat kegiatan..." />
        ) : (
          <Suspense fallback={<LoadingBlock label="Memuat tampilan..." />}>
            {view === 'gantt' ? (
              <div ref={ganttRef} className="overflow-x-auto p-3 sm:p-6">
                <GanttChart
                  projectId={selectedProject.id}
                  activities={activities}
                  onActivityUpdate={() => loadActivities(selectedProject.id)}
                />
              </div>
            ) : (
              <div className="p-3 sm:p-6">
                <CalendarView events={events} onEventClick={handleEventClick} />
                <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2" aria-label="Keterangan status">
                  {STATUS_OPTIONS.map((option) => (
                    <span key={option.value} className="flex items-center gap-2 text-sm text-slate-600">
                      <span className={`h-3 w-3 rounded-full ${option.dot}`} />
                      {option.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </Suspense>
        )}
      </div>
    </div>
  );
};
