import React, { useState } from 'react';
import type { DateRangeFilterState, DateFilterOption, YearlyReportingType } from '../../types/dateFilter';
import {
  MONTH_NAMES,
  buildDateFilterState,
  getPreviousPeriod,
  getNextPeriod,
  getCurrentIndianFYStartYear,
  formatDateYYYYMMDD,
} from '../../utils/dateFilterUtils';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';

interface UniversalDateFilterProps {
  filterState: DateRangeFilterState;
  onChange: (newState: DateRangeFilterState) => void;
  className?: string;
}

export const UniversalDateFilter: React.FC<UniversalDateFilterProps> = ({
  filterState,
  onChange,
  className = '',
}) => {
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customStart, setCustomStart] = useState(filterState.startDate);
  const [customEnd, setCustomEnd] = useState(filterState.endDate);

  const handleOptionChange = (opt: DateFilterOption) => {
    if (opt === 'custom') {
      const now = new Date();
      if (filterState.option === 'all' || filterState.startDate === '1970-01-01') {
        setCustomStart(formatDateYYYYMMDD(new Date(now.getFullYear(), now.getMonth(), 1)));
        setCustomEnd(formatDateYYYYMMDD(now));
      } else {
        setCustomStart(filterState.startDate);
        setCustomEnd(filterState.endDate);
      }
      setShowCustomModal(true);
      return;
    }
    const newState = buildDateFilterState(opt, {
      yearlyType: filterState.yearlyType || 'calendar',
    });
    onChange(newState);
  };

  const handlePrevious = () => {
    onChange(getPreviousPeriod(filterState));
  };

  const handleNext = () => {
    onChange(getNextPeriod(filterState));
  };

  const handleResetCurrent = () => {
    const newState = buildDateFilterState(filterState.option === 'all' ? 'monthly' : filterState.option, {
      yearlyType: filterState.yearlyType || 'calendar',
    });
    onChange(newState);
  };

  const handleClearAll = () => {
    onChange(buildDateFilterState('all'));
  };

  const handleYearlyTypeToggle = (type: YearlyReportingType) => {
    const refYear = filterState.selectedYear || new Date().getFullYear();
    const targetYear = type === 'financial' ? getCurrentIndianFYStartYear() : refYear;
    onChange(
      buildDateFilterState('yearly', {
        selectedYear: targetYear,
        yearlyType: type,
      })
    );
  };

  const handleMonthSelect = (monthIdx: number) => {
    const yr = filterState.selectedYear || new Date().getFullYear();
    onChange(
      buildDateFilterState('monthly', {
        selectedMonth: monthIdx,
        selectedYear: yr,
      })
    );
  };

  const handleYearChange = (year: number) => {
    if (filterState.option === 'monthly') {
      onChange(
        buildDateFilterState('monthly', {
          selectedMonth: filterState.selectedMonth !== undefined ? filterState.selectedMonth : new Date().getMonth(),
          selectedYear: year,
        })
      );
    } else if (filterState.option === 'yearly') {
      onChange(
        buildDateFilterState('yearly', {
          selectedYear: year,
          yearlyType: filterState.yearlyType || 'calendar',
        })
      );
    }
  };

  const applyCustomRange = () => {
    let s = customStart;
    let e = customEnd;
    if (!s) s = formatDateYYYYMMDD(new Date());
    if (!e) e = formatDateYYYYMMDD(new Date());
    if (s > e) {
      const temp = s;
      s = e;
      e = temp;
    }
    onChange(
      buildDateFilterState('custom', {
        customStart: s,
        customEnd: e,
      })
    );
    setShowCustomModal(false);
  };

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 7 }, (_, i) => currentYear - 4 + i);

  return (
    <div
      className={`universal-date-filter ${className}`}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.45rem 0.65rem',
        borderRadius: 'var(--radius-md)',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        minHeight: '44px',
      }}
    >
      {/* Filter Option Buttons / Pills */}
      <div className="udf-pill-group">
        {(['daily', 'weekly', 'monthly', 'yearly', 'custom', 'all'] as DateFilterOption[]).map((opt) => {
          const isActive = filterState.option === opt;
          const labels: Record<DateFilterOption, string> = {
            daily: 'Daily',
            weekly: 'Weekly',
            monthly: 'Monthly',
            yearly: 'Yearly',
            custom: 'Custom',
            all: 'All Time',
          };

          return (
            <button
              key={opt}
              type="button"
              onClick={() => handleOptionChange(opt)}
              className={`udf-pill-btn ${isActive ? 'active' : ''}`}
            >
              {labels[opt]}
            </button>
          );
        })}
      </div>

      {/* Period Navigation Controls (Prev, Label, Next) */}
      {filterState.option !== 'all' && (
        <div className="udf-nav-group">
          <button
            type="button"
            onClick={handlePrevious}
            title="Previous Period"
            disabled={filterState.option === 'custom'}
            className="udf-nav-btn"
          >
            <ChevronLeft size={16} />
          </button>

          <span className="udf-nav-label">
            <Calendar size={13} style={{ color: 'var(--primary-color, #6366f1)' }} />
            {filterState.label}
          </span>

          <button
            type="button"
            onClick={handleNext}
            title="Next Period"
            disabled={filterState.option === 'custom'}
            className="udf-nav-btn"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      {/* Yearly Specific Controls: Calendar Year vs Indian FY */}
      {filterState.option === 'yearly' && (
        <div className="udf-fy-toggle">
          <button
            type="button"
            onClick={() => handleYearlyTypeToggle('calendar')}
            className={`udf-fy-btn ${filterState.yearlyType !== 'financial' ? 'active' : ''}`}
          >
            CY (Jan-Dec)
          </button>
          <button
            type="button"
            onClick={() => handleYearlyTypeToggle('financial')}
            title="Indian Financial Year: 01 April to 31 March"
            className={`udf-fy-btn ${filterState.yearlyType === 'financial' ? 'active-fy' : ''}`}
          >
            Indian FY (Apr-Mar)
          </button>
        </div>
      )}

      {/* Monthly Specific Dropdowns */}
      {filterState.option === 'monthly' && (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <select
            value={filterState.selectedMonth !== undefined ? filterState.selectedMonth : new Date().getMonth()}
            onChange={(e) => handleMonthSelect(parseInt(e.target.value, 10))}
            className="udf-control-select"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx}>
                {name}
              </option>
            ))}
          </select>
          <select
            value={filterState.selectedYear || currentYear}
            onChange={(e) => handleYearChange(parseInt(e.target.value, 10))}
            className="udf-control-select"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Daily Date Selector */}
      {filterState.option === 'daily' && (
        <div style={{ display: 'inline-flex', alignItems: 'center' }}>
          <input
            type="date"
            value={filterState.selectedDate || filterState.startDate}
            onChange={(e) => {
              if (e.target.value) {
                const parts = e.target.value.split('-');
                if (parts.length === 3) {
                  const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
                  onChange(buildDateFilterState('daily', { referenceDate: d }));
                }
              }
            }}
            className="udf-control-input"
          />
        </div>
      )}

      {/* Quick Actions */}
      <div className="udf-actions" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
        {filterState.option !== 'all' && (
          <button
            type="button"
            onClick={handleResetCurrent}
            title="Reset to Current Date / Period"
            className="btn btn-secondary btn-sm"
            style={{ width: '28px', height: '28px', padding: 0 }}
          >
            <RotateCcw size={12} />
          </button>
        )}

        {filterState.option !== 'all' && (
          <button
            type="button"
            onClick={handleClearAll}
            className="btn btn-warning btn-sm"
            style={{ height: '28px', padding: '0 0.6rem', fontSize: '0.725rem' }}
          >
            Show All
          </button>
        )}
      </div>

      {/* Custom Date Range Modal / Drawer */}
      {showCustomModal && (
        <div className="modal-overlay" style={{ zIndex: 100 }}>
          <div className="modal-content" style={{ maxWidth: '440px', padding: '1.5rem', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
                <SlidersHorizontal size={18} style={{ color: 'var(--primary-color, #6366f1)' }} />
                Select Custom Date Range
              </div>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="btn btn-secondary btn-sm"
                style={{ width: '28px', height: '28px', padding: 0 }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">
                  Start Date (From)
                </label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  End Date (To)
                </label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="form-input"
                />
              </div>

              {customStart && customEnd && customStart > customEnd && (
                <div style={{ fontSize: '0.75rem', color: '#f59e0b', background: 'rgba(245, 158, 11, 0.1)', padding: '0.5rem 0.75rem', borderRadius: 'var(--radius-xs)', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
                  Note: Start date is after End date. Dates will be auto-ordered correctly upon application.
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.65rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="btn btn-secondary btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyCustomRange}
                className="btn btn-primary btn-sm"
              >
                Apply Range
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
