// =====================================================
// CORE INTERFACES
// =====================================================

// Project interface - Main project information
export interface Project {
  id: string;
  name: string;
  pic: string; // Person In Charge
  description?: string; // Uraian Kegiatan/Program
  category?: string;
  location?: string;
  startDate: string; // ISO date string
  endDate: string; // ISO date string
  status: 'active' | 'completed' | 'on-hold' | 'cancelled';
  budget?: number;
  createdAt?: string;
  updatedAt?: string;
}

// Legacy interface untuk backward compatibility
export interface MonthlyData {
  month: string;
  plan: number;
  actual: number;
}

// Aggregated S-curve point where a series may be absent at a given period.
// `null` means "no data for this series here" (vs. 0 = real zero progress),
// so the chart can span the full plan while stopping actual at the last real week.
export interface PortfolioSeriesPoint {
  month: string;
  plan: number | null;
  actual: number | null;
}

// Data mingguan untuk S-Curve
export interface WeeklyData {
  week: string; // Format: "Juni-1", "Juni-2", etc.
  weekIndex: number; // 0-39 untuk 40 minggu
  year: number; // Tahun dari minggu tersebut
  // Bulan kalender 1-12, untuk filter rentang bulan pada dashboard.
  // Ditulis eksplisit karena sumbernya berbeda: baris Supabase bulanan
  // menyimpannya di `period_index`, sedangkan CSV menyembunyikannya di
  // `weekIndex`. Opsional agar baris lama tanpa bulan tetap terbaca.
  month?: number;
  baseline: number; // Baseline Scurve (%)
  actual: number; // Kumulatif Realisasi (%)
  weeklyBaseline?: number; // Beban Tiap Minggu Baseline
  weeklyActual?: number; // Realisasi Tiap Minggu
}

// Data aktivitas dari CSV
export interface ActivityData {
  pic: string;
  project: string;
  category?: string;
  subCategory?: string;
  activity: string;
  weeklyProgress: Record<string, number>; // Key: "Juni-1", Value: percentage
  startWeek?: number;
  endWeek?: number;
}

// Data proyek
export interface ProjectData {
  id: string;
  name: string;
  pic: string;
  activities: ActivityData[];
  weeklyBaseline: WeeklyData[];
  weeklyActual: WeeklyData[];
}

export interface TaskItem {
  id: string;
  code: string;
  activity: string;
  pic: string;
  weight: number; // Percentage weight in project
  progress: number; // Current progress percentage
  status: 'Completed' | 'In Progress' | 'Delayed' | 'Not Started';
  startDate: string;
  endDate: string;
  projectId?: string; // Link ke project jika ada
  startYear?: number;
  startMonth?: string;
  startWeek?: number; // 1-4
}

export interface KPIMetric {
  label: string;
  value: string | number;
  change: number; // + or - percentage
  type: 'neutral' | 'positive' | 'negative';
}

export enum PageView {
  DASHBOARD = 'dashboard',
  MANAGE_DATA = 'manage_data',
  CLOSE_PROJECT = 'close_project',
  GANTT = 'gantt',
  CALENDAR = 'calendar',
  WORK = 'work',
  LING_SIGN = 'ling_sign',
  DOKUMEN = 'dokumen',
  COOPERATION_DOCUMENTS = 'cooperation_documents',
  ASSET = 'asset',
}

export type UserRole = 'vp_lingkungan' | 'project_manager' | 'project_head' | 'staff_officer';

export interface RoleProfile {
  role: UserRole;
  label: string;
  shortLabel: string;
  description: string;
}

export interface UserProfile {
  userId: string;
  fullName: string;
  roleCode: UserRole;
  assignedProjectIds: string[];
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AssetItem {
  id: string;
  fileName: string;
  fileUrl: string;
  storageKey: string;
  mimeType?: string | null;
  fileSize: number;
  category?: string | null;
  description?: string | null;
  uploadedBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

// =====================================================
// LING-SIGN INTERFACES
// =====================================================

export interface LingSignature {
  id: string;
  signerName: string;
  signerRole: string;
  verificationCode: string;
  sandi: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SignedDocument {
  id: string;
  originalFilename: string;
  storageUrl?: string;
  signedAt?: string;
  createdAt?: string;
  signatures?: SignedDocumentSignature[];
}

export interface SignedDocumentSignature {
  id: string;
  documentId: string;
  signatureId?: string;
  signerName: string;
  signerRole: string;
  verificationCode: string;
  positionX: number;
  positionY: number;
  pageNumber: number;
  signedAt?: string;
}

export interface ProjectFilterState {
  options: string[];
  selected: string | null;
}

// S-Curve data point untuk chart
export interface SCurveDataPoint {
  periodLabel: string; // "Jan 2025" atau "Juni-1"
  periodIndex: number;
  year: number;
  baseline: number; // Cumulative baseline %
  actual: number; // Cumulative actual %
  periodBaseline?: number; // Baseline untuk periode ini saja
  periodActual?: number; // Actual untuk periode ini saja
  variance?: number; // actual - baseline
}

// Project metrics untuk dashboard
export interface ProjectMetrics {
  totalActivities: number;
  completedActivities: number;
  inProgressActivities: number;
  delayedActivities: number;
  overallProgress: number; // %
  plannedProgress: number; // %
  variance: number; // actual - planned
  daysRemaining: number;
  completionRate: number; // %
}

// Activity status type
export type ActivityStatus = 'not-started' | 'in-progress' | 'completed' | 'delayed';

// Period type for timeline
export type PeriodType = 'weekly' | 'monthly' | 'yearly';

// Calendar Types
export interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  resource: {
    activityId: string;
    projectId: string;
    projectName: string;
    status: string;
    pic: string;
    code: string;
    weight: number;
  };
}

export enum CalendarViewMode {
  MONTH = 'month',
  WEEK = 'week',
  DAY = 'day',
}

// =====================================================
// WORK PAGE INTERFACES
// =====================================================

// Work project (fase) for planting tracking
export interface WorkProject {
  id: string;
  projectName: string; // e.g., "Mahakam"
  faseName: string; // e.g., "Fase 1", "Fase 3"
  target: number; // Target pohon
  startDate: string;
  endDate: string;
  manpowerEksisting: number;
  productivityTarget: number; // bibit/orang/day
  obstacle?: string;
  actionPlan?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Daily planting data for S-curve
export interface WorkDailyData {
  id: string;
  workProjectId: string;
  date: string; // ISO date string
  dayIndex: number; // Day number in the month (1-31)
  planCumulative: number; // Rencana penanaman (cumulative)
  actualCumulative: number; // Realisasi penanaman (cumulative)
  planDaily?: number; // Plan for this day only
  actualDaily?: number; // Actual for this day only
}

// Work metrics calculated from data
export interface WorkMetrics {
  planPercentage: number;
  realisasiPercentage: number;
  dayOfWork: number;
  sisaHariKerja: number;
  realTotalToday: number;
  averagePenanamanPerDay: number;
  prognosaPenanamanPerDay: number;
  averageProductivity: number; // bibit/orang/day
  prognosManpower: number;
  tambahanManpower: number;
}

// Daily plan schedule for defining target per day
export interface WorkPlanSchedule {
  id?: string;
  workProjectId: string;
  dayIndex: number;
  date: string;
  dailyTarget: number;
  weight: number; // Percentage (0-100)
  planCumulative: number;
}

// =====================================================
// DOKUMEN KERJA SAMA INTERFACES
// =====================================================

export type CooperationDocumentType =
  | 'PKS'
  | 'MOU'
  | 'MoA'
  | 'Addendum'
  | 'BAST'
  | 'NDA'
  | 'SK'
  | 'Surat Dukungan'
  | 'Lainnya';

export type CooperationDocumentStatus =
  | 'usulan'
  | 'draft-internal'
  | 'review-project-head'
  | 'review-legal-internal'
  | 'review-mitra'
  | 'revisi-final'
  | 'validasi-project-manager'
  | 'menunggu-approval-vp'
  | 'disetujui-vp'
  | 'siap-ttd'
  | 'proses-ttd'
  | 'aktif'
  | 'monitoring-implementasi'
  | 'selesai'
  | 'expired'
  | 'diperpanjang'
  | 'diarsipkan';

export type CooperationTaskStatus = 'completed' | 'in-progress' | 'not-started' | 'delayed' | 'locked';

export type CooperationRevisionSource = 'internal' | 'project-head' | 'project-manager' | 'vp' | 'mitra';

export interface CooperationDocumentVersion {
  id: string;
  documentId: string;
  versionLabel: string;
  fileName: string;
  fileUrl: string;
  storageKey?: string | null;
  uploadedBy?: string | null;
  uploadedAt: string;
  statusAtUpload: CooperationDocumentStatus;
  revisionNotes?: string | null;
  revisionSource?: CooperationRevisionSource | null;
}

export interface CooperationDocumentApproval {
  id: string;
  documentId: string;
  approverRole: UserRole;
  approverUserId?: string | null;
  action: 'approved' | 'rejected' | 'requested_revision';
  comment?: string | null;
  fromStatus: CooperationDocumentStatus;
  toStatus: CooperationDocumentStatus;
  createdAt: string;
}

export interface CooperationProjectLink {
  id: string;
  documentId: string;
  projectId: string;
  projectName: string;
  documentWeight: number;
  linkedAt: string;
}

export interface CooperationDocument {
  id: string;
  title: string;
  documentType: CooperationDocumentType;
  partnerName: string;
  documentNumber?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  status: CooperationDocumentStatus;
  internalPic: string;
  projectHead?: string | null;
  projectManager?: string | null;
  scopeSummary?: string | null;
  legalInternalNotes?: string | null;
  partnerNotes?: string | null;
  currentVersionId?: string | null;
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
  versions: CooperationDocumentVersion[];
  approvals: CooperationDocumentApproval[];
  projectLinks: CooperationProjectLink[];
}

export interface CreateCooperationDocumentInput {
  title: string;
  documentType: CooperationDocumentType;
  partnerName: string;
  documentNumber?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  internalPic: string;
  projectHead?: string | null;
  projectManager?: string | null;
  scopeSummary?: string | null;
  createdBy?: string | null;
  version: {
    versionLabel: string;
    fileName: string;
    fileUrl: string;
    storageKey?: string | null;
    uploadedBy?: string | null;
    statusAtUpload: CooperationDocumentStatus;
    revisionNotes?: string | null;
    revisionSource?: CooperationRevisionSource | null;
  };
  projectLink?: {
    projectId: string;
    projectName: string;
    documentWeight?: number;
  } | null;
}

export interface CooperationGeneratedTask {
  id: string;
  label: string;
  status: CooperationTaskStatus;
  weight: number;
  evidence: CooperationDocumentVersion[];
}

export interface WeightedActivityInput {
  id: string;
  weight: number;
}

export interface WeightedActivityOutput extends WeightedActivityInput {
  adjustedWeight: number;
}

// =====================================================
// DOKUMEN PAGE INTERFACES
// =====================================================

export interface DocumentCategory {
  id: string;
  name: string;
  displayOrder: number;
  createdAt?: string;
}

export interface DocumentItem {
  id: string;
  categoryId: string;
  noSurat?: string;
  tanggal?: string;
  deskripsi?: string;
  jenisDokumen?: string;
  link?: string;
  pengisi?: string;
  penerbi?: string;
  hasSoftfile: boolean;
  hasHardfile: boolean;
  keterangan?: string;
  displayOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

// Slim, typed activity row for dashboard drill-down (distinct from the legacy
// ActivityData shape used by ProjectData.activities).
export interface ProjectActivityRow {
  id: string;
  code: string | null;
  activityName: string;
  pic: string | null;
  weight: number; // percentage 0-100
  status: ActivityStatus;
}

// Wider activity row used only by the PPTX report generator: adds the dates the
// Gantt slide needs and the evidence URLs the appendix renders.
export interface ReportActivityRow {
  id: string;
  code: string | null;
  activityName: string;
  pic: string | null;
  weight: number; // percentage 0-100
  status: ActivityStatus;
  startDate: string | null;
  endDate: string | null;
  evidence: string[];
}

export type HelpRequestStatus = 'open' | 'in_progress' | 'done';

export interface HelpRequestSummary {
  id: string;
  fromUser: string;
  toUser: string;
  subject: string;
  status: HelpRequestStatus;
  createdAt: string;
  updatedAt: string;
  direction: 'incoming' | 'outgoing';
  counterpartName: string;
  unread: boolean;
}

export interface HelpRequestMessage {
  id: string;
  requestId: string;
  senderUser: string;
  body: string;
  createdAt: string;
}

export interface RecipientOption {
  userId: string;
  fullName: string;
  roleCode: string;
}

export type AttachmentSource = 'upload' | 'document';

export interface HelpRequestAttachment {
  id: string;
  requestId: string;
  messageId: string | null;
  name: string;
  url: string;
  source: AttachmentSource;
  documentId: string | null;
  createdAt: string;
}

// Staged (pre-send) attachment in the composer/reply box.
export interface AttachmentDraft {
  key: string;                // local id for list keys/removal
  name: string;
  source: AttachmentSource;
  file?: File;                // upload: the file to send
  previewUrl?: string;        // upload: object URL for image preview (revoke on removal/unmount)
  url?: string;               // document: the existing file URL
  documentId?: string;        // document: source record id
}
