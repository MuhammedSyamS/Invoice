import type {
  AttendanceAuditItem,
  AttendanceCorrectionRequestItem,
  AttendanceDashboardData,
  AttendanceEmployeesResponse,
  AttendanceHistoryResponse,
  AttendanceSettings,
  AttendanceStatusResponse,
  CorrectionRequestType,
  MonthlyReportResponse,
} from '../types/attendance';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const buildUrl = (endpoint: string) => {
  const clean = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return API_BASE ? `${API_BASE}${clean}` : clean;
};

const getAuthHeaders = (): Record<string, string> => {
  try {
    // storageService.ts stores auth user under 'highphaus_auth_user_v11'
    const raw =
      localStorage.getItem('highphaus_auth_user_v11') ||
      localStorage.getItem('highphaus_auth_user');
    if (raw) {
      const user = JSON.parse(raw);
      if (user?.email) {
        return {
          'x-user-email': user.email,
          Authorization: `Bearer ${user.email}`,
        };
      }
    }
  } catch {
    // Ignore storage read failure
  }
  return {};
};

interface ApiResult<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  code?: string;
  status?: number;
}

const request = async <T>(endpoint: string, options?: RequestInit): Promise<ApiResult<T>> => {
  try {
    const res = await fetch(buildUrl(endpoint), {
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
        ...options?.headers,
      },
      ...options,
    });

    let body: any = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }

    if (!res.ok) {
      let defaultErr = `Request failed (${res.status}).`;
      if (res.status === 404 && !body?.error && !body?.message) {
        const target = API_BASE || window.location.origin;
        defaultErr = `Attendance API endpoint not found on ${target} (404). Make sure the updated backend server with /api/attendance is running and deployed.`;
      }
      return {
        success: false,
        error: body?.error || body?.message || defaultErr,
        code: body?.code,
        status: res.status,
      };
    }

    return {
      success: true,
      data: body?.data as T,
      message: body?.message,
      status: res.status,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Unable to reach the attendance server. Please check your connection.',
    };
  }
};

const buildQuery = (params: Record<string, string | number | undefined | null>) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      qs.set(k, String(v));
    }
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
};

export const attendanceApi = {
  getStatus: () => request<AttendanceStatusResponse>('/api/attendance/status'),

  checkIn: (payload: { note?: string; source?: 'web' | 'mobile'; idempotencyKey?: string }) =>
    request<{ event: any; duplicate: boolean; status: AttendanceStatusResponse }>('/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkOut: (payload: { note?: string; source?: 'web' | 'mobile'; idempotencyKey?: string }) =>
    request<{ event: any; duplicate: boolean; exceededMaxShift?: boolean; status: AttendanceStatusResponse }>(
      '/api/attendance/check-out',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getMyHistory: (params?: { month?: string; startDate?: string; endDate?: string; status?: string }) =>
    request<AttendanceHistoryResponse>(`/api/attendance/history${buildQuery(params || {})}`),

  getDashboard: (params?: { month?: string }) =>
    request<AttendanceDashboardData>(`/api/attendance/dashboard${buildQuery(params || {})}`),

  getEmployees: (params?: { userId?: string; date?: string; month?: string; status?: string; search?: string }) =>
    request<AttendanceEmployeesResponse>(`/api/attendance/employees${buildQuery(params || {})}`),

  createEmployee: (payload: {
    name: string;
    email: string;
    password: string;
    role: string;
    departmentName?: string;
  }) =>
    request<{ id: string; name: string; email: string; role: string; departmentName: string; status: string }>(
      '/api/attendance/employees',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  updateEmployee: (
    userId: string,
    payload: { name?: string; role?: string; departmentName?: string }
  ) =>
    request<{ id: string; name: string; email: string; role: string; departmentName: string; status: string }>(
      `/api/attendance/employees/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  markEmployeeAttendance: (
    userId: string,
    payload: {
      mode: 'CHECK_IN' | 'CHECK_OUT' | 'MARK_PRESENT';
      sessionDate?: string;
      checkInTime?: string;
      checkOutTime?: string;
      note?: string;
    }
  ) =>
    request<any>(`/api/attendance/employees/${encodeURIComponent(userId)}/mark`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getEmployeeHistory: (userId: string, params?: { month?: string; status?: string }) =>
    request<AttendanceHistoryResponse>(
      `/api/attendance/employees/${encodeURIComponent(userId)}/history${buildQuery(params || {})}`
    ),

  getMonthlyReport: (params?: { month?: string; startDate?: string; endDate?: string; userId?: string; search?: string }) =>
    request<MonthlyReportResponse>(`/api/attendance/reports/monthly${buildQuery(params || {})}`),

  exportMonthlyReportCsv: async (params?: { month?: string; startDate?: string; endDate?: string; userId?: string; search?: string }) => {
    try {
      const res = await fetch(buildUrl(`/api/attendance/reports/monthly/export${buildQuery(params || {})}`), {
        headers: { ...getAuthHeaders() },
      });
      if (!res.ok) {
        let msg = `Export failed (${res.status})`;
        try {
          const j = await res.json();
          if (j?.error) msg = j.error;
        } catch {
          // Ignore non-json body
        }
        return { success: false, error: msg };
      }
      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const match = cd.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] || `attendance-report-${params?.month || 'monthly'}.csv`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return { success: true, filename };
    } catch (err: any) {
      return { success: false, error: err?.message || 'CSV download failed.' };
    }
  },

  listCorrections: (params?: { status?: string; userId?: string }) =>
    request<AttendanceCorrectionRequestItem[]>(`/api/attendance/corrections${buildQuery(params || {})}`),

  createCorrection: (payload: {
    sessionDate: string;
    requestType: CorrectionRequestType;
    originalEventId?: string;
    requestedCheckInTime?: string;
    requestedCheckOutTime?: string;
    reason: string;
  }) =>
    request<AttendanceCorrectionRequestItem>('/api/attendance/corrections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  decideCorrection: (id: string, payload: { decision: 'approved' | 'rejected'; reviewNote?: string }) =>
    request<AttendanceCorrectionRequestItem>(`/api/attendance/corrections/${encodeURIComponent(id)}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listAuditEvents: (params?: { action?: string; limit?: number }) =>
    request<AttendanceAuditItem[]>(`/api/attendance/audit-events${buildQuery(params || {})}`),

  getSettings: () => request<AttendanceSettings>('/api/attendance/settings'),

  saveSettings: (payload: Partial<AttendanceSettings>) =>
    request<AttendanceSettings>('/api/attendance/settings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
