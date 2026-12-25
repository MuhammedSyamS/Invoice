/**
 * Timezone-safe date/time utilities for Attendance using native Intl APIs.
 * No external timezone library required.
 */

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

const WEEKDAY_MAP = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export const isValidTimeZone = (tz) => {
  if (!tz || typeof tz !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const normalizeTimeZone = (tz) => {
  return isValidTimeZone(tz) ? tz : DEFAULT_TIMEZONE;
};

/**
 * Extracts local calendar date/time parts for a UTC Date in the configured timezone.
 */
export const getZonedParts = (date, timeZone = DEFAULT_TIMEZONE) => {
  const tz = normalizeTimeZone(timeZone);
  const d = date instanceof Date ? date : new Date(date);
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hour12: false,
  });

  const parts = fmt.formatToParts(d);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  // Intl may emit '24' for midnight in some environments
  const hour = Number(map.hour) === 24 ? 0 : Number(map.hour);
  const minute = Number(map.minute);
  const second = Number(map.second);
  const weekday = WEEKDAY_MAP[map.weekday] ?? d.getUTCDay();
  const dateStr = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const minutesOfDay = hour * 60 + minute;

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday,
    dateStr,
    minutesOfDay,
    timezone: tz,
  };
};

export const formatDateInTz = (date, timeZone = DEFAULT_TIMEZONE) => {
  return getZonedParts(date, timeZone).dateStr;
};

export const formatMonthInTz = (date, timeZone = DEFAULT_TIMEZONE) => {
  return getZonedParts(date, timeZone).dateStr.slice(0, 7);
};

export const parseTimeToMinutes = (hhmm, fallback = 570) => {
  if (typeof hhmm !== 'string') return fallback;
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return fallback;
  return h * 60 + min;
};

export const isValidDateStr = (value) => {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
};

export const isValidMonthStr = (value) => {
  if (typeof value !== 'string') return false;
  const m = value.trim().match(/^(\d{4})-(\d{2})$/);
  if (!m) return false;
  const month = Number(m[2]);
  return month >= 1 && month <= 12;
};

/**
 * Generates all YYYY-MM-DD dates in a YYYY-MM month.
 */
export const getDatesInMonth = (monthStr) => {
  const [yStr, mStr] = monthStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr); // 1-12
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dates = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dt = new Date(Date.UTC(year, month - 1, day));
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    dates.push({
      dateStr,
      weekday: dt.getUTCDay(), // calendar day weekday matches local weekday for that date
    });
  }
  return dates;
};

/**
 * Computes lateness against configured workday start and grace period.
 */
export const evaluateLateness = (checkInDate, settings) => {
  const parts = getZonedParts(checkInDate, settings.timezone);
  const startMinutes = parseTimeToMinutes(settings.workdayStart, 9 * 60 + 30);
  const grace = Math.max(0, Number(settings.graceMinutes) || 0);
  const cutoff = startMinutes + grace;
  const diffFromStart = parts.minutesOfDay - startMinutes;

  if (parts.minutesOfDay > cutoff) {
    return {
      isLate: true,
      lateByMinutes: Math.max(1, diffFromStart),
    };
  }
  return {
    isLate: false,
    lateByMinutes: 0,
  };
};

/**
 * Counts working days in a date list, optionally capped at todayStr for current month.
 */
export const countWorkingDays = (monthStr, workingDays = [1, 2, 3, 4, 5, 6], upToDateStr = null) => {
  const wdSet = new Set(Array.isArray(workingDays) && workingDays.length > 0 ? workingDays : [1, 2, 3, 4, 5, 6]);
  return getDatesInMonth(monthStr).filter((d) => {
    if (upToDateStr && d.dateStr > upToDateStr) return false;
    return wdSet.has(d.weekday);
  }).length;
};

/**
 * Counts working days inclusively between two YYYY-MM-DD dates (capped at optional upToDateStr).
 */
export const countWorkingDaysInRange = (startDateStr, endDateStr, workingDays = [1, 2, 3, 4, 5, 6], upToDateStr = null) => {
  if (!isValidDateStr(startDateStr) || !isValidDateStr(endDateStr) || startDateStr > endDateStr) {
    return 0;
  }
  const wdSet = new Set(Array.isArray(workingDays) && workingDays.length > 0 ? workingDays : [1, 2, 3, 4, 5, 6]);
  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = endDateStr.split('-').map(Number);
  const effectiveEndStr = upToDateStr && upToDateStr < endDateStr ? upToDateStr : endDateStr;
  const cursor = new Date(Date.UTC(sy, sm - 1, sd));
  const endDt = new Date(Date.UTC(ey, em - 1, ed));

  let count = 0;
  while (cursor <= endDt) {
    const y = cursor.getUTCFullYear();
    const m = String(cursor.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cursor.getUTCDate()).padStart(2, '0');
    const str = `${y}-${m}-${d}`;
    if (str > effectiveEndStr) break;
    if (wdSet.has(cursor.getUTCDay())) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (count > 400) break; // safety cap
  }
  return count;
};

/**
 * Escapes CSV cell values and guards against spreadsheet formula injection.
 */
export const csvCell = (val) => {
  if (val === null || val === undefined) return '';
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export const formatMinutesHuman = (minutes) => {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
};
