export const formatTimeInTz = (iso?: string | null, timeZone = 'Asia/Kolkata'): string => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }
};

export const formatDateTimeInTz = (iso?: string | null, timeZone = 'Asia/Kolkata'): string => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return new Date(iso).toLocaleString('en-IN');
  }
};

export const formatClockInTz = (date: Date, timeZone = 'Asia/Kolkata'): string => {
  try {
    return date.toLocaleTimeString('en-IN', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  } catch {
    return date.toLocaleTimeString('en-IN');
  }
};

export const getCurrentMonthStr = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export const getTodayDateStr = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export const formatElapsedDuration = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const getStatusBadgeStyle = (
  status: string
): { label: string; bg: string; color: string; border: string } => {
  switch (status) {
    case 'working':
      return { label: 'Working', bg: 'var(--info-bg)', color: 'var(--info)', border: 'var(--info-border)' };
    case 'working_late':
      return { label: 'Working (Late)', bg: 'var(--warning-bg)', color: 'var(--warning)', border: 'var(--warning-border)' };
    case 'present':
      return { label: 'Present', bg: 'var(--success-bg)', color: 'var(--success)', border: 'var(--success-border)' };
    case 'late':
      return { label: 'Late', bg: 'var(--warning-bg)', color: 'var(--warning)', border: 'var(--warning-border)' };
    case 'absent':
      return { label: 'Absent', bg: 'var(--danger-bg)', color: 'var(--danger)', border: 'var(--danger-border)' };
    case 'corrected':
      return { label: 'Corrected', bg: 'rgba(139, 92, 246, 0.14)', color: '#a78bfa', border: 'rgba(139, 92, 246, 0.35)' };
    case 'pending':
      return { label: 'Pending', bg: 'var(--warning-bg)', color: 'var(--warning)', border: 'var(--warning-border)' };
    case 'approved':
      return { label: 'Approved', bg: 'var(--success-bg)', color: 'var(--success)', border: 'var(--success-border)' };
    case 'rejected':
      return { label: 'Rejected', bg: 'var(--danger-bg)', color: 'var(--danger)', border: 'var(--danger-border)' };
    default:
      return { label: status || 'Unknown', bg: 'var(--bg-card-light)', color: 'var(--text-secondary)', border: 'var(--border-color)' };
  }
};

export const CORRECTION_TYPE_LABELS: Record<string, string> = {
  MISSED_CHECK_IN: 'Missed Check-In',
  MISSED_CHECK_OUT: 'Missed Check-Out',
  WRONG_TIME: 'Wrong Timestamp',
  MARK_PRESENT: 'Mark Present',
  OTHER: 'Other',
};

export const isMobileViewport = (): boolean => {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 768;
};

export const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
  'UTC',
];
