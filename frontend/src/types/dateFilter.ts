// ============================================================================
// CANONICAL TYPES FOR UNIVERSAL DATE FILTERING SYSTEM
// ============================================================================

export type DateFilterOption =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'custom'
  | 'all';

export type YearlyReportingType = 'calendar' | 'financial'; // 'financial' = Indian FY: April 1 - March 31

export interface DateRangeFilterState {
  option: DateFilterOption;
  startDate: string; // YYYY-MM-DD (inclusive)
  endDate: string;   // YYYY-MM-DD (inclusive)
  selectedDate?: string; // YYYY-MM-DD for daily picker
  selectedMonth?: number; // 0-11 for monthly
  selectedYear?: number;  // Full year, e.g. 2026
  yearlyType?: YearlyReportingType;
  label: string; // Human readable formatted period (e.g. "03 Nov 2026", "W45 (03 Nov - 09 Nov)", "FY 2026-27")
}

export interface PeriodComparisonResult {
  currentValue: number;
  previousValue: number;
  difference: number;
  percentageChange: number;
  trend: 'up' | 'down' | 'neutral';
}

