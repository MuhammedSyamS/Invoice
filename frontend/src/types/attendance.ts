export type AttendanceSubPage =
  | 'dashboard'
  | 'mark'
  | 'history'
  | 'employees'
  | 'calculator'
  | 'reports'
  | 'corrections';

export type AttendanceStatusValue =
  | 'not_checked_in'
  | 'checked_in'
  | 'checked_out';

export type CorrectionRequestType =
  | 'MISSED_CHECK_IN'
  | 'MISSED_CHECK_OUT'
  | 'WRONG_TIME'
  | 'MARK_PRESENT'
  | 'OTHER';

export interface AttendanceSettings {
  organizationId: string;
  timezone: string;
  workdayStart: string;
  workdayEnd: string;
  graceMinutes: number;
  standardShiftMinutes: number;
  allowOvernightShifts: boolean;
  maxShiftHours: number;
  workingDays: number[];
  isDefault?: boolean;
  updatedAt?: string | null;
}

export interface AttendanceActiveSession {
  workSessionId: string;
  sessionDate: string;
  checkInEventId: string | null;
  checkOutEventId?: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  isLate: boolean;
  lateByMinutes: number;
  isOvernightOpen?: boolean;
  isOvernight?: boolean;
  workedMinutes?: number;
  elapsedMinutes: number;
  elapsedFormatted: string;
  timezone: string;
}

export interface AttendanceStatusResponse {
  serverTime: string;
  timezone: string;
  todayDate: string;
  status: AttendanceStatusValue;
  canCheckIn: boolean;
  canCheckOut: boolean;
  activeSession: AttendanceActiveSession | null;
  settings: AttendanceSettings;
}

export interface AttendanceCorrectionSummary {
  id: string;
  requestType: CorrectionRequestType;
  requestedCheckInTime?: string | null;
  requestedCheckOutTime?: string | null;
  effectiveWorkedMinutes?: number | null;
  reason: string;
  reviewedBy?: {
    userId?: string | null;
    name?: string | null;
    email?: string | null;
    role?: string | null;
  };
  reviewedAt?: string | null;
  reviewNote?: string;
}

export interface AttendanceSessionRecord {
  workSessionId: string | null;
  userId: string;
  employeeName: string;
  employeeEmail: string;
  employeeRole: string;
  departmentName?: string;
  sessionDate: string;
  timezone?: string;
  checkInEventId?: string | null;
  checkOutEventId?: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  checkOutBusinessDate?: string | null;
  checkInNote?: string;
  checkOutNote?: string;
  workedMinutes: number;
  workedFormatted: string;
  isOpen: boolean;
  isLate: boolean;
  lateByMinutes: number;
  isOvernight: boolean;
  status: string;
  hasApprovedCorrection: boolean;
  approvedCorrections?: AttendanceCorrectionSummary[];
}

export interface AttendanceHistoryResponse {
  timezone: string;
  sessions: AttendanceSessionRecord[];
  summary: {
    totalDays: number;
    totalWorkedMinutes: number;
    totalWorkedFormatted: string;
    lateDays: number;
    overnightDays: number;
    currentlyWorking: boolean;
  };
}

export interface AttendanceDashboardData {
  serverTime: string;
  timezone: string;
  todayDate: string;
  month: string;
  isAdminView: boolean;
  kpis: {
    totalEmployees: number;
    presentToday: number;
    absentToday: number;
    currentlyWorking: number;
    checkedOutToday: number;
    lateArrivals: number;
    lateArrivalsMonth: number;
    totalWorkingMinutes: number;
    totalWorkingHours: number;
    totalWorkingFormatted: string;
    monthlyAttendancePercentage: number;
    pendingCorrections: number;
  };
  dailyTrend: Array<{
    date: string;
    label: string;
    present: number;
    late: number;
    absent: number;
    hours: number;
  }>;
  statusBreakdown: Array<{
    name: string;
    value: number;
    color: string;
  }>;
  recentActivity: Array<{
    id: string;
    userId: string;
    employeeName: string;
    employeeEmail: string;
    eventType: 'CHECK_IN' | 'CHECK_OUT';
    eventTime: string;
    sessionDate: string;
    businessDate: string;
    isLate: boolean;
    lateByMinutes: number;
    isOvernight: boolean;
    workedMinutes: number | null;
    workedFormatted: string | null;
    note: string;
  }>;
}

export interface AttendanceEmployeeOption {
  id: string;
  name: string;
  email: string;
  role: string;
  departmentName?: string;
}

export interface AttendanceEmployeesResponse {
  timezone: string;
  date: string | null;
  month: string | null;
  employees: AttendanceEmployeeOption[];
  records: AttendanceSessionRecord[];
}

export interface MonthlyReportRow {
  userId: string;
  employeeName: string;
  employeeEmail: string;
  employeeRole: string;
  departmentName?: string;
  presentDays: number;
  absentDays: number;
  fullDays?: number;
  halfDays?: number;
  shortDays?: number;
  openDays?: number;
  payableDays?: number;
  lateDays: number;
  totalLateMinutes?: number;
  totalLateFormatted?: string;
  overnightShifts: number;
  correctedDays: number;
  totalWorkingDays: number;
  expectedMinutes?: number;
  expectedHours?: number;
  totalWorkedMinutes: number;
  totalWorkedHours: number;
  totalWorkedFormatted: string;
  overtimeMinutes?: number;
  overtimeHours?: number;
  overtimeFormatted?: string;
  shortfallMinutes?: number;
  shortfallHours?: number;
  shortfallFormatted?: string;
  averageMinutesPerDay: number;
  averageFormattedPerDay: string;
  attendancePercentage: number;
}

export interface MonthlyReportResponse {
  month: string;
  startDate?: string;
  endDate?: string;
  standardShiftMinutes?: number;
  timezone: string;
  totals: {
    totalEmployees: number;
    totalWorkingDays: number;
    standardShiftMinutes?: number;
    totalPresentDays: number;
    totalAbsentDays: number;
    totalFullDays?: number;
    totalHalfDays?: number;
    totalLateDays: number;
    totalWorkedHours: number;
    totalOvertimeHours?: number;
    totalOvertimeFormatted?: string;
    totalPayableDays?: number;
    averageAttendancePercentage: number;
  };
  rows: MonthlyReportRow[];
}

export interface AttendanceCorrectionRequestItem {
  id: string;
  userId: string;
  employeeName: string;
  employeeEmail: string;
  originalEventId?: string | null;
  workSessionId?: string | null;
  sessionDate: string;
  requestType: CorrectionRequestType;
  requestedCheckInTime?: string | null;
  requestedCheckOutTime?: string | null;
  effectiveWorkedMinutes?: number | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: {
    userId?: string | null;
    name?: string | null;
    email?: string | null;
    role?: string | null;
  };
  reviewedAt?: string | null;
  reviewNote?: string;
  createdAt: string;
}

export interface AttendanceAuditItem {
  id: string;
  action: string;
  actor: {
    userId: string;
    name: string;
    email: string;
    role: string;
  };
  targetUserId?: string | null;
  targetEventId?: string | null;
  targetRequestId?: string | null;
  sessionDate?: string | null;
  status: string;
  details?: Record<string, any>;
  createdAt: string;
}
