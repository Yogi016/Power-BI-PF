/**
 * Builds the complete data model for one project's report deck.
 *
 * This module is deliberately free of any pptxgenjs import: it is pure data and
 * derived analytics, so it can be inspected from the console or reused by a
 * future renderer. The slide modules never fetch; this is the only place that
 * talks to the database.
 */
import type { ProjectData, ReportActivityRow, ActivityStatus, Project, SCurveDataPoint } from '../../types';
import { fetchProjectById, fetchProjectActivitiesForReport, fetchSCurveData } from '../supabase';
import {
  latestPlanned,
  latestProgress,
  projectVariance,
  projectHealth,
  hasActualData,
  AT_RISK_THRESHOLD,
  portfolioSeries,
  type ProjectHealth,
} from '../../utils/dashboardMetrics';
import { HEALTH_BADGE, ACTIVITY_BADGE } from '../../components/dashboard/projectHealth';
import { inPeriod, periodLabel, ALL_PERIODS, type PeriodFilter } from '../../utils/periodFilter';
import { fmtPct, fmtSignedPct, fmtDate, fmtDateLong } from './format';
import type { SemanticTone } from './reportTheme';

// Re-exported so the slide modules keep importing their formatters from the
// model they render, as they always have.
export { fmtPct, fmtSignedPct, fmtDate, fmtDateLong };

// =====================================================
// MODEL
// =====================================================

export interface CurvePoint {
  label: string;
  plan: number | null;
  actual: number | null;
}

export interface VariancePoint {
  label: string;
  plan: number;
  actual: number;
  /** Cumulative variance at this period: actual − plan. */
  variance: number;
  /** Variance of this period's own increment, not the cumulative total. */
  periodVariance: number;
}

export type RiskLevel = 'Tinggi' | 'Sedang' | 'Rendah';

export interface RiskItem {
  title: string;
  cause: string;
  likelihood: RiskLevel;
  impact: RiskLevel;
  mitigation: string;
  tone: SemanticTone;
}

export interface Recommendation {
  action: string;
  owner: string;
  due: string;
  impact: string;
}

export interface ProjectReportModel {
  generatedAt: Date;

  /** Dashboard period filter in force. */
  period: PeriodFilter;
  /** "Semua Tahun" / "Tahun 2026" / "Jan – Jul 2026". */
  periodLabel: string;

  project: {
    id: string;
    name: string;
    pic: string;
    description: string | null;
    category: string | null;
    location: string | null;
    startDate: string | null;
    endDate: string | null;
    status: string | null;
    budget: number | null;
  };

  // Headline metrics — identical to what the drawer shows on screen.
  health: ProjectHealth;
  healthLabel: string;
  tone: SemanticTone;
  planned: number;
  actual: number;
  variance: number;
  hasActual: boolean;

  // Schedule
  daysTotal: number | null;
  daysElapsed: number | null;
  daysRemaining: number | null;
  timeElapsedPct: number | null;

  // Series
  curve: CurvePoint[];
  monthly: VariancePoint[];

  // Activities
  activities: ReportActivityRow[];
  statusCounts: Record<ActivityStatus, number>;
  weightByStatus: Record<ActivityStatus, number>;
  totalWeight: number;
  earnedWeight: number;
  topContributors: ReportActivityRow[];
  laggards: ReportActivityRow[];
  hasDates: boolean;
  evidenceCount: number;

  // Derived narrative
  findings: string[];
  risks: RiskItem[];
  recommendations: Recommendation[];
}

const HEALTH_TONE: Record<ProjectHealth, SemanticTone> = {
  'on-track': 'positive',
  behind: 'warning',
  'at-risk': 'danger',
  'not-started': 'neutral',
};

const ALL_STATUSES: ActivityStatus[] = ['completed', 'in-progress', 'delayed', 'not-started'];

/** Fraction of an activity's weight considered earned, for weight-based progress. */
const STATUS_EARN_RATE: Record<ActivityStatus, number> = {
  completed: 1,
  'in-progress': 0.5,
  delayed: 0.25,
  'not-started': 0,
};

const daysBetween = (a: Date, b: Date): number =>
  Math.round((b.getTime() - a.getTime()) / 86_400_000);

const parseDate = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

const activityLabel = (a: ReportActivityRow): string =>
  a.code ? `${a.code}. ${a.activityName}` : a.activityName;

// =====================================================
// BUILDER
// =====================================================

export type ProgressCallback = (message: string) => void;

/**
 * Assembles the report model.
 *
 * `project` is the in-memory ProjectData the drawer already holds. Its weekly
 * series is the source of truth for the S-curve so the deck and the screen can
 * never disagree; the monthly s_curve rows are fetched separately because the
 * variance slide needs calendar months, not week indices.
 *
 * `period` mirrors the dashboard's filter. The passed `project` is already
 * clipped to it by `filterProjectsByPeriod`, so the monthly rows must be clipped
 * too — otherwise the variance slide would span months the curve slide does not.
 */
export async function buildProjectReportModel(
  project: ProjectData,
  onProgress?: ProgressCallback,
  period: PeriodFilter = ALL_PERIODS,
): Promise<ProjectReportModel> {
  onProgress?.('Mengambil data proyek…');

  const [meta, activities, monthlyRaw] = await Promise.all([
    fetchProjectById(project.id).catch(() => null),
    fetchProjectActivitiesForReport(project.id).catch((e) => {
      console.warn('Report: activity fetch failed, continuing without activities', e);
      return [] as ReportActivityRow[];
    }),
    fetchSCurveData(project.id, 'monthly').catch(() => []),
  ]);

  onProgress?.('Menghitung analitik…');

  return assembleReportModel(project, meta, activities, monthlyRaw, new Date(), period);
}

/**
 * The pure half of the builder: everything from fetched rows to a finished
 * model, with no I/O. Split out from `buildProjectReportModel` so the analytics
 * and the whole slide pipeline can be exercised against fixtures.
 */
export function assembleReportModel(
  project: ProjectData,
  meta: Project | null,
  activities: ReportActivityRow[],
  monthlyRaw: SCurveDataPoint[],
  now: Date = new Date(),
  period: PeriodFilter = ALL_PERIODS,
): ProjectReportModel {
  const health = projectHealth(project);
  const planned = latestPlanned(project);
  const actual = latestProgress(project);
  const variance = projectVariance(project);

  // --- schedule ------------------------------------------------------------
  const start = parseDate(meta?.startDate);
  const end = parseDate(meta?.endDate);
  const today = now;
  const daysTotal = start && end ? Math.max(1, daysBetween(start, end)) : null;
  const daysElapsed = start ? Math.max(0, daysBetween(start, today)) : null;
  const daysRemaining = end ? daysBetween(today, end) : null;
  const timeElapsedPct =
    daysTotal !== null && daysElapsed !== null
      ? Math.min(100, Math.round((daysElapsed / daysTotal) * 1000) / 10)
      : null;

  // --- series --------------------------------------------------------------
  const curve: CurvePoint[] = portfolioSeries([project]).map((p) => ({
    label: p.month,
    plan: p.plan,
    actual: p.actual,
  }));

  const monthly: VariancePoint[] = [];
  let prevPlan = 0;
  let prevActual = 0;
  // `SCurveDataPoint` carries year + periodIndex; for monthly rows periodIndex
  // IS the calendar month, which is exactly what `inPeriod` expects.
  const monthlyInScope = monthlyRaw.filter((p) =>
    inPeriod({ week: p.periodLabel, weekIndex: p.periodIndex, year: p.year, month: p.periodIndex, baseline: p.baseline, actual: p.actual }, period),
  );
  for (const p of monthlyInScope) {
    const plan = Number(p.baseline) || 0;
    const act = Number(p.actual) || 0;
    monthly.push({
      label: p.periodLabel,
      plan,
      actual: act,
      variance: round1(act - plan),
      periodVariance: round1((act - prevActual) - (plan - prevPlan)),
    });
    prevPlan = plan;
    prevActual = act;
  }

  // --- activities ----------------------------------------------------------
  const statusCounts = emptyStatusRecord();
  const weightByStatus = emptyStatusRecord();
  let earnedWeight = 0;
  let totalWeight = 0;

  for (const a of activities) {
    statusCounts[a.status] += 1;
    weightByStatus[a.status] += a.weight;
    totalWeight += a.weight;
    earnedWeight += a.weight * STATUS_EARN_RATE[a.status];
  }

  const laggards = activities
    .filter((a) => a.status === 'delayed' || a.status === 'not-started')
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5);

  const topContributors = activities
    .filter((a) => a.status === 'completed')
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5);

  const hasDates = activities.some((a) => a.startDate && a.endDate);
  const evidenceCount = activities.reduce((sum, a) => sum + a.evidence.length, 0);

  const model: ProjectReportModel = {
    generatedAt: today,
    period,
    periodLabel: periodLabel(period),
    project: {
      id: project.id,
      name: meta?.name || project.name,
      pic: meta?.pic || project.pic,
      description: meta?.description ?? null,
      category: meta?.category ?? null,
      location: meta?.location ?? null,
      startDate: meta?.startDate ?? null,
      endDate: meta?.endDate ?? null,
      status: meta?.status ?? null,
      budget: meta?.budget ?? null,
    },
    health,
    healthLabel: HEALTH_BADGE[health].label,
    tone: HEALTH_TONE[health],
    planned,
    actual,
    variance,
    hasActual: hasActualData(project),
    daysTotal,
    daysElapsed,
    daysRemaining,
    timeElapsedPct,
    curve,
    monthly,
    activities,
    statusCounts,
    weightByStatus,
    totalWeight: round1(totalWeight),
    earnedWeight: round1(earnedWeight),
    topContributors,
    laggards,
    hasDates,
    evidenceCount,
    findings: [],
    risks: [],
    recommendations: [],
  };

  model.findings = deriveFindings(model);
  model.risks = deriveRisks(model);
  model.recommendations = deriveRecommendations(model);

  return model;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

const emptyStatusRecord = (): Record<ActivityStatus, number> =>
  ALL_STATUSES.reduce((acc, s) => { acc[s] = 0; return acc; }, {} as Record<ActivityStatus, number>);

// =====================================================
// DERIVED NARRATIVE
// =====================================================

/** The headline verdict, used as the executive-summary action title. */
export function headlineVerdict(m: ProjectReportModel): string {
  if (!m.hasActual) return 'Proyek belum mencatat realisasi — baseline sudah terpasang, eksekusi belum dimulai';
  if (m.variance >= 0) return `Realisasi ${fmtPct(m.actual)} melampaui rencana ${fmtPct(m.planned)} — proyek on-track`;
  const gap = Math.abs(m.variance);
  if (m.variance < AT_RISK_THRESHOLD) {
    return `Realisasi ${fmtPct(m.actual)} tertinggal ${fmtPct(gap)} dari rencana — proyek berisiko`;
  }
  return `Realisasi ${fmtPct(m.actual)} tertinggal ${fmtPct(gap)} dari rencana — masih dapat dipulihkan`;
}

function deriveFindings(m: ProjectReportModel): string[] {
  const out: string[] = [];

  if (m.hasActual) {
    out.push(
      `Progres kumulatif ${fmtPct(m.actual)} terhadap rencana ${fmtPct(m.planned)}, varians ${fmtSignedPct(m.variance)}.`,
    );
  } else {
    out.push('Belum ada realisasi tercatat pada Kurva-S; seluruh bobot aktivitas masih terbuka.');
  }

  const late = m.statusCounts.delayed;
  const done = m.statusCounts.completed;
  const total = m.activities.length;
  if (total > 0) {
    out.push(
      `${done} dari ${total} aktivitas selesai (bobot ${fmtPct(m.weightByStatus.completed)})` +
        (late > 0 ? `, sementara ${late} aktivitas berstatus terlambat dengan bobot ${fmtPct(m.weightByStatus.delayed)}.` : '.'),
    );
  }

  // Time-versus-progress is the finding that most often changes a decision:
  // burning 80% of the calendar for 36% of the scope is the real story.
  if (m.timeElapsedPct !== null && m.hasActual) {
    const drift = round1(m.timeElapsedPct - m.actual);
    if (drift > 5) {
      out.push(
        `Waktu terpakai ${fmtPct(m.timeElapsedPct)} sementara realisasi baru ${fmtPct(m.actual)} — konsumsi jadwal ${fmtPct(drift)} lebih cepat dari perolehan progres.`,
      );
    } else {
      out.push(`Waktu terpakai ${fmtPct(m.timeElapsedPct)} sejalan dengan realisasi ${fmtPct(m.actual)}.`);
    }
  }

  if (m.daysRemaining !== null) {
    out.push(
      m.daysRemaining < 0
        ? `Tanggal akhir proyek telah terlewat ${Math.abs(m.daysRemaining)} hari (${fmtDate(m.project.endDate)}).`
        : `Sisa waktu ${m.daysRemaining} hari menuju ${fmtDate(m.project.endDate)}.`,
    );
  }

  return out.slice(0, 4);
}

function deriveRisks(m: ProjectReportModel): RiskItem[] {
  const risks: RiskItem[] = [];

  // 1. Schedule deviation, graded by the same threshold the dashboard uses.
  if (m.hasActual && m.variance < 0) {
    const severe = m.variance < AT_RISK_THRESHOLD;
    risks.push({
      title: 'Deviasi jadwal terhadap baseline',
      cause: `Varians kumulatif ${fmtSignedPct(m.variance)} (realisasi ${fmtPct(m.actual)} vs rencana ${fmtPct(m.planned)}).`,
      likelihood: severe ? 'Tinggi' : 'Sedang',
      impact: severe ? 'Tinggi' : 'Sedang',
      mitigation: 'Re-baseline jadwal dan fokuskan sumber daya pada aktivitas berbobot terbesar yang belum selesai.',
      tone: severe ? 'danger' : 'warning',
    });
  }

  // 2. One row per delayed activity, heaviest first — these are actionable.
  const delayed = m.activities
    .filter((a) => a.status === 'delayed')
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4);
  for (const a of delayed) {
    risks.push({
      title: `Aktivitas terlambat: ${activityLabel(a)}`,
      cause: `Bobot ${fmtPct(a.weight)} belum tercapai; target selesai ${fmtDate(a.endDate)}.`,
      likelihood: 'Tinggi',
      impact: a.weight >= 10 ? 'Tinggi' : a.weight >= 5 ? 'Sedang' : 'Rendah',
      mitigation: `Tetapkan PIC penanggung jawab (${a.pic || 'belum ditentukan'}) dan target penyelesaian mingguan.`,
      tone: a.weight >= 10 ? 'danger' : 'warning',
    });
  }

  // 3. Runway: is the remaining calendar enough for the remaining scope, at the
  //    pace actually observed so far?
  if (m.daysRemaining !== null && m.daysElapsed !== null && m.daysElapsed > 0 && m.hasActual && m.actual > 0) {
    const pacePerDay = m.actual / m.daysElapsed;
    const daysNeeded = Math.ceil((100 - m.actual) / pacePerDay);
    if (daysNeeded > m.daysRemaining) {
      risks.push({
        title: 'Sisa waktu tidak cukup pada laju saat ini',
        cause: `Laju ${fmtPct(pacePerDay * 7, 2)}/minggu membutuhkan ±${daysNeeded} hari lagi, sementara sisa waktu ${Math.max(0, m.daysRemaining)} hari.`,
        likelihood: 'Tinggi',
        impact: 'Tinggi',
        mitigation: 'Tambah kapasitas pelaksana atau ajukan perpanjangan waktu resmi dengan justifikasi varians.',
        tone: 'danger',
      });
    }
  }

  // 4. Activities that should already have started but have not.
  const overdueStart = m.activities.filter((a) => {
    if (a.status !== 'not-started') return false;
    const s = parseDate(a.startDate);
    return s !== null && s < m.generatedAt;
  });
  if (overdueStart.length > 0) {
    risks.push({
      title: `${overdueStart.length} aktivitas belum dimulai melewati jadwal`,
      cause: `Total bobot tertahan ${fmtPct(overdueStart.reduce((s, a) => s + a.weight, 0))}.`,
      likelihood: 'Sedang',
      impact: 'Sedang',
      mitigation: 'Verifikasi blocker administrasi/kontrak dan terbitkan instruksi mulai kerja.',
      tone: 'warning',
    });
  }

  // 5. Governance: evidence is what makes progress auditable.
  if (m.statusCounts.completed > 0 && m.evidenceCount === 0) {
    risks.push({
      title: 'Aktivitas selesai tanpa evidence terlampir',
      cause: `${m.statusCounts.completed} aktivitas berstatus selesai namun belum ada dokumen bukti yang diunggah.`,
      likelihood: 'Sedang',
      impact: 'Sedang',
      mitigation: 'Lengkapi evidence sebelum verifikasi progres agar klaim penyelesaian dapat diaudit.',
      tone: 'warning',
    });
  }

  // 6. Weights that do not sum to 100 make every percentage above meaningless.
  if (m.activities.length > 0 && Math.abs(m.totalWeight - 100) > 0.5) {
    risks.push({
      title: 'Total bobot aktivitas tidak sama dengan 100%',
      cause: `Jumlah bobot terdata ${fmtPct(m.totalWeight)}; perhitungan progres berbasis bobot menjadi tidak akurat.`,
      likelihood: 'Tinggi',
      impact: 'Sedang',
      mitigation: 'Normalisasi bobot aktivitas pada menu Manage Data sebelum laporan berikutnya.',
      tone: 'warning',
    });
  }

  return risks;
}

function deriveRecommendations(m: ProjectReportModel): Recommendation[] {
  const recs: Recommendation[] = [];

  const delayed = m.activities
    .filter((a) => a.status === 'delayed')
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4);

  for (const a of delayed) {
    recs.push({
      action: `Percepat penyelesaian ${activityLabel(a)}`,
      owner: a.pic || m.project.pic,
      due: fmtDate(a.endDate) === '—' ? 'Segera' : fmtDate(a.endDate),
      impact: `Memulihkan ${fmtPct(a.weight)} bobot proyek`,
    });
  }

  if (m.hasActual && m.variance < AT_RISK_THRESHOLD) {
    recs.push({
      action: 'Ajukan re-baseline jadwal dengan justifikasi varians',
      owner: m.project.pic,
      due: 'Rapat bulanan berikutnya',
      impact: `Menyelaraskan baseline dengan gap ${fmtSignedPct(m.variance)}`,
    });
  }

  const overdueStart = m.activities.filter((a) => {
    if (a.status !== 'not-started') return false;
    const s = parseDate(a.startDate);
    return s !== null && s < m.generatedAt;
  });
  if (overdueStart.length > 0) {
    recs.push({
      action: `Terbitkan instruksi mulai kerja untuk ${overdueStart.length} aktivitas tertunda`,
      owner: m.project.pic,
      due: 'Minggu ini',
      impact: `Membuka ${fmtPct(overdueStart.reduce((s, a) => s + a.weight, 0))} bobot yang tertahan`,
    });
  }

  if (m.statusCounts.completed > 0 && m.evidenceCount === 0) {
    recs.push({
      action: 'Lengkapi evidence untuk seluruh aktivitas berstatus selesai',
      owner: m.project.pic,
      due: 'Sebelum verifikasi progres',
      impact: 'Klaim penyelesaian dapat diaudit',
    });
  }

  if (Math.abs(m.totalWeight - 100) > 0.5 && m.activities.length > 0) {
    recs.push({
      action: 'Normalisasi bobot aktivitas menjadi total 100%',
      owner: m.project.pic,
      due: 'Sebelum laporan berikutnya',
      impact: 'Perhitungan progres menjadi akurat',
    });
  }

  if (recs.length === 0) {
    recs.push({
      action: 'Pertahankan laju eksekusi dan lanjutkan pemantauan mingguan',
      owner: m.project.pic,
      due: 'Berjalan',
      impact: 'Menjaga status on-track',
    });
  }

  return recs;
}

export { activityLabel, ACTIVITY_BADGE, ALL_STATUSES };
