// ============================================================================
// CENTRALIZED DATE FILTERING UTILITIES & FINANCIAL BOUNDARIES
// Supports Daily, Weekly (Mon-Sun), Monthly, Calendar Year, Indian FY, Custom Range
// ============================================================================

import type { DateFilterOption, DateRangeFilterState, YearlyReportingType, PeriodComparisonResult } from '../types/dateFilter';

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const MONTH_SHORT_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const formatDateYYYYMMDD = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const parseDateSafe = (dateStr?: string): Date | null => {
  if (!dateStr) return null;
  const clean = dateStr.trim().slice(0, 10);
  const parts = clean.split('-');
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
      return new Date(y, m, d);
    }
  }
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? null : parsed;
};

export const formatDisplayDate = (dateStr?: string): string => {
  const d = parseDateSafe(dateStr);
  if (!d) return dateStr || 'N/A';
  return `${String(d.getDate()).padStart(2, '0')} ${MONTH_SHORT_NAMES[d.getMonth()]} ${d.getFullYear()}`;
};

/**
 * Calculates start, end, and label for Indian Financial Year (Apr 1 - Mar 31)
 * E.g., for start year 2026: 2026-04-01 to 2027-03-31 -> "FY 2026-27"
 */
export const getIndianFYBounds = (startYear: number): { startDate: string; endDate: string; label: string } => {
  const nextYearShort = String(startYear + 1).slice(-2);
  return {
    startDate: `${startYear}-04-01`,
    endDate: `${startYear + 1}-03-31`,
    label: `FY ${startYear}-${nextYearShort} (01 Apr ${startYear} – 31 Mar ${startYear + 1})`,
  };
};

/**
 * Derives current Indian Financial Year start year.
 * If current month is Jan/Feb/Mar (0, 1, 2), FY started in previous year.
 */
export const getCurrentIndianFYStartYear = (referenceDate = new Date()): number => {
  const currentMonth = referenceDate.getMonth();
  const currentYear = referenceDate.getFullYear();
  return currentMonth >= 3 ? currentYear : currentYear - 1;
};

/**
 * Generates canonical filter state based on option and reference parameters
 */
export const buildDateFilterState = (
  option: DateFilterOption,
  params: {
    referenceDate?: Date;
    customStart?: string;
    customEnd?: string;
    yearlyType?: YearlyReportingType;
    selectedMonth?: number;
    selectedYear?: number;
  } = {}
): DateRangeFilterState => {
  const now = params.referenceDate || new Date();
  const yearlyType = params.yearlyType || 'calendar';

  if (option === 'all') {
    return {
      option: 'all',
      startDate: '1970-01-01',
      endDate: '2099-12-31',
      label: 'All Time',
    };
  }

  if (option === 'daily') {
    const targetDate = now;
    const dateStr = formatDateYYYYMMDD(targetDate);
    return {
      option: 'daily',
      startDate: dateStr,
      endDate: dateStr,
      selectedDate: dateStr,
      label: `Day: ${formatDisplayDate(dateStr)}`,
    };
  }

  if (option === 'weekly') {
    const day = now.getDay(); // 0 is Sunday, 1 is Monday
    const distanceToMonday = (day + 6) % 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - distanceToMonday);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    const startStr = formatDateYYYYMMDD(monday);
    const endStr = formatDateYYYYMMDD(sunday);
    return {
      option: 'weekly',
      startDate: startStr,
      endDate: endStr,
      selectedDate: startStr,
      label: `Week: ${formatDisplayDate(startStr)} – ${formatDisplayDate(endStr)}`,
    };
  }

  if (option === 'monthly') {
    const yr = params.selectedYear !== undefined ? params.selectedYear : now.getFullYear();
    const mo = params.selectedMonth !== undefined ? params.selectedMonth : now.getMonth();
    const firstDay = new Date(yr, mo, 1);
    const lastDay = new Date(yr, mo + 1, 0);
    const startStr = formatDateYYYYMMDD(firstDay);
    const endStr = formatDateYYYYMMDD(lastDay);
    return {
      option: 'monthly',
      startDate: startStr,
      endDate: endStr,
      selectedMonth: mo,
      selectedYear: yr,
      label: `${MONTH_NAMES[mo]} ${yr}`,
    };
  }

  if (option === 'yearly') {
    if (yearlyType === 'financial') {
      const fyStartYear = params.selectedYear !== undefined ? params.selectedYear : getCurrentIndianFYStartYear(now);
      const bounds = getIndianFYBounds(fyStartYear);
      return {
        option: 'yearly',
        startDate: bounds.startDate,
        endDate: bounds.endDate,
        selectedYear: fyStartYear,
        yearlyType: 'financial',
        label: bounds.label,
      };
    } else {
      const yr = params.selectedYear !== undefined ? params.selectedYear : now.getFullYear();
      const startStr = `${yr}-01-01`;
      const endStr = `${yr}-12-31`;
      return {
        option: 'yearly',
        startDate: startStr,
        endDate: endStr,
        selectedYear: yr,
        yearlyType: 'calendar',
        label: `CY ${yr} (01 Jan – 31 Dec ${yr})`,
      };
    }
  }

  if (option === 'custom') {
    let start = params.customStart || formatDateYYYYMMDD(new Date(now.getFullYear(), now.getMonth(), 1));
    let end = params.customEnd || formatDateYYYYMMDD(now);
    // Sanity validation: start cannot be after end
    if (start > end) {
      const tmp = start;
      start = end;
      end = tmp;
    }
    return {
      option: 'custom',
      startDate: start,
      endDate: end,
      label: `Custom: ${formatDisplayDate(start)} – ${formatDisplayDate(end)}`,
    };
  }

  return {
    option: 'all',
    startDate: '1970-01-01',
    endDate: '2099-12-31',
    label: 'All Time',
  };
};

/**
 * Navigates to previous period (Day - 1, Week - 1, Month - 1, Year - 1)
 */
export const getPreviousPeriod = (current: DateRangeFilterState): DateRangeFilterState => {
  if (current.option === 'all' || current.option === 'custom') return current;

  const ref = parseDateSafe(current.startDate) || new Date();

  if (current.option === 'daily') {
    const prevDay = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 1);
    return buildDateFilterState('daily', { referenceDate: prevDay });
  }

  if (current.option === 'weekly') {
    const prevWeek = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 7);
    return buildDateFilterState('weekly', { referenceDate: prevWeek });
  }

  if (current.option === 'monthly') {
    const yr = current.selectedYear !== undefined ? current.selectedYear : ref.getFullYear();
    const mo = current.selectedMonth !== undefined ? current.selectedMonth : ref.getMonth();
    const prevMonthDate = new Date(yr, mo - 1, 1);
    return buildDateFilterState('monthly', {
      selectedYear: prevMonthDate.getFullYear(),
      selectedMonth: prevMonthDate.getMonth(),
    });
  }

  if (current.option === 'yearly') {
    const prevYear = (current.selectedYear || ref.getFullYear()) - 1;
    return buildDateFilterState('yearly', {
      selectedYear: prevYear,
      yearlyType: current.yearlyType || 'calendar',
    });
  }

  return current;
};

/**
 * Navigates to next period (Day + 1, Week + 1, Month + 1, Year + 1)
 */
export const getNextPeriod = (current: DateRangeFilterState): DateRangeFilterState => {
  if (current.option === 'all' || current.option === 'custom') return current;

  const ref = parseDateSafe(current.startDate) || new Date();

  if (current.option === 'daily') {
    const nextDay = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + 1);
    return buildDateFilterState('daily', { referenceDate: nextDay });
  }

  if (current.option === 'weekly') {
    const nextWeek = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + 7);
    return buildDateFilterState('weekly', { referenceDate: nextWeek });
  }

  if (current.option === 'monthly') {
    const yr = current.selectedYear !== undefined ? current.selectedYear : ref.getFullYear();
    const mo = current.selectedMonth !== undefined ? current.selectedMonth : ref.getMonth();
    const nextMonthDate = new Date(yr, mo + 1, 1);
    return buildDateFilterState('monthly', {
      selectedYear: nextMonthDate.getFullYear(),
      selectedMonth: nextMonthDate.getMonth(),
    });
  }

  if (current.option === 'yearly') {
    const nextYear = (current.selectedYear || ref.getFullYear()) + 1;
    return buildDateFilterState('yearly', {
      selectedYear: nextYear,
      yearlyType: current.yearlyType || 'calendar',
    });
  }

  return current;
};

/**
 * Normalizes diverse date string formats to local YYYY-MM-DD:
 * - YYYY-MM-DD or YYYY/MM/DD or YYYY-M-D
 * - DD-MM-YYYY or DD/MM/YYYY (common Indian format)
 * - Full ISO timestamps (converted to local calendar day to stay safe near midnight)
 */
export const normalizeDateToYYYYMMDD = (dateStr?: string): string | null => {
  if (!dateStr) return null;
  const raw = String(dateStr).trim();
  if (!raw) return null;

  // Full ISO timestamp with time component (e.g. 2026-12-20T19:00:00.000Z)
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) {
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      return formatDateYYYYMMDD(parsed);
    }
    return raw.slice(0, 10);
  }

  // YYYY-MM-DD / YYYY/MM/DD / YYYY-M-D
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\b|\s|$)/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // DD-MM-YYYY / DD/MM/YYYY
  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\b|\s|$)/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    return formatDateYYYYMMDD(parsed);
  }

  return null;
};

/**
 * Timezone-resilient business date inclusion check
 * Normalizes input date to YYYY-MM-DD string and tests inclusive range: startDate <= clean <= endDate
 */
export const isDateInRange = (dateStr?: string, startDate?: string, endDate?: string): boolean => {
  if (!startDate || !endDate) return true;
  // If filter is 'All Time'
  if (startDate === '1970-01-01' && endDate === '2099-12-31') return true;
  if (!dateStr) return false;

  const clean = normalizeDateToYYYYMMDD(dateStr);
  if (!clean) return false;

  return clean >= startDate && clean <= endDate;
};

/**
 * Safe period comparison calculation (prevents division by zero or NaN)
 */
export const calculatePeriodComparison = (current: number, previous: number): PeriodComparisonResult => {
  const cur = isNaN(current) ? 0 : current;
  const prev = isNaN(previous) ? 0 : previous;
  const difference = cur - prev;

  let percentageChange = 0;
  if (prev > 0) {
    percentageChange = ((cur - prev) / prev) * 100;
  } else if (prev === 0 && cur > 0) {
    percentageChange = 100;
  } else if (prev === 0 && cur === 0) {
    percentageChange = 0;
  } else {
    percentageChange = ((cur - prev) / Math.abs(prev)) * 100;
  }

  const roundedPercent = Math.round(percentageChange * 10) / 10;
  const trend: 'up' | 'down' | 'neutral' =
    difference > 0 ? 'up' : difference < 0 ? 'down' : 'neutral';

  return {
    currentValue: cur,
    previousValue: prev,
    difference,
    percentageChange: roundedPercent,
    trend,
  };
};

