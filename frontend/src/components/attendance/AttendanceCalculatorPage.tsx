import React, { useEffect, useState, useCallback, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  Calculator,
  Download,
  RefreshCw,
  UserPlus,
  Users,
  Timer,
  TrendingUp,
  IndianRupee,
  AlertCircle,
  Info,
} from 'lucide-react';
import { attendanceApi } from '../../services/attendanceApi';
import type { MonthlyReportResponse } from '../../types/attendance';
import { getCurrentMonthStr, getTodayDateStr } from './attendanceHelpers';
import { ROLE_DEFINITIONS, getRoleDefinition } from '../../constants/roles';

interface AttendanceCalculatorPageProps {
  isAdmin: boolean;
  refreshKey?: number;
  onOpenAddEmployee?: () => void;
  onNotify?: (type: 'success' | 'error' | 'info', title: string, message: string) => void;
}

const SALARY_STORAGE_KEY = 'highphaus_att_salary_calc_v1';

const loadSavedSalaries = (): Record<string, number> => {
  try {
    const raw = localStorage.getItem(SALARY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

export const AttendanceCalculatorPage: React.FC<AttendanceCalculatorPageProps> = ({
  isAdmin,
  refreshKey = 0,
  onOpenAddEmployee,
  onNotify,
}) => {
  const [periodMode, setPeriodMode] = useState<'month' | 'custom'>('month');
  const [month, setMonth] = useState(getCurrentMonthStr());
  const [startDate, setStartDate] = useState(() => `${getCurrentMonthStr()}-01`);
  const [endDate, setEndDate] = useState(getTodayDateStr());
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  // Calculation rules (read-only client calculator — never alters MongoDB data)
  const [lateRuleEveryN, setLateRuleEveryN] = useState<number>(0); // 0 = no deduction, e.g. 3 = 0.5 day per 3 lates
  const [overtimeMultiplier, setOvertimeMultiplier] = useState<number>(1.5);
  const [monthlySalaries, setMonthlySalaries] = useState<Record<string, number>>(() => loadSavedSalaries());

  const [report, setReport] = useState<MonthlyReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params =
      periodMode === 'custom'
        ? { startDate, endDate, search: search.trim() || undefined }
        : { month, search: search.trim() || undefined };
    const res = await attendanceApi.getMonthlyReport(params);
    if (res.success && res.data) {
      setReport(res.data);
    } else {
      setError(res.error || 'Failed to calculate attendance.');
    }
    setLoading(false);
  }, [periodMode, month, startDate, endDate, search]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const handleSalaryChange = (userId: string, val: string) => {
    const num = Math.max(0, Number(val) || 0);
    setMonthlySalaries((prev) => {
      const next = { ...prev, [userId]: num };
      try {
        localStorage.setItem(SALARY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const shiftHours = useMemo(
    () => Math.max(1, (report?.standardShiftMinutes || 480) / 60),
    [report?.standardShiftMinutes]
  );

  const calculatedRows = useMemo(() => {
    const rawRows = (report?.rows || []).filter(
      (r) => roleFilter === 'all' || String(r.employeeRole || '').toLowerCase() === roleFilter.toLowerCase()
    );

    return rawRows.map((r) => {
      const fullDays = r.fullDays ?? r.presentDays;
      const halfDays = r.halfDays ?? 0;
      const shortDays = r.shortDays ?? 0;
      const openDays = r.openDays ?? 0;
      const basePayableDays = r.payableDays ?? Number((fullDays + openDays + halfDays * 0.5).toFixed(1));
      const lateDeductionDays =
        lateRuleEveryN > 0 ? Math.floor((r.lateDays || 0) / lateRuleEveryN) * 0.5 : 0;
      const netPayableDays = Math.max(0, Number((basePayableDays - lateDeductionDays).toFixed(1)));

      const monthlySalary = monthlySalaries[r.userId] || 0;
      const workingDays = Math.max(1, r.totalWorkingDays || 1);
      const dailyRate = monthlySalary > 0 ? monthlySalary / workingDays : 0;
      const hourlyRate = dailyRate > 0 ? dailyRate / shiftHours : 0;
      const basePay = dailyRate * netPayableDays;
      const overtimeHours = r.overtimeHours ?? 0;
      const overtimePay = hourlyRate * overtimeHours * overtimeMultiplier;
      const estimatedNetPay = Math.round(basePay + overtimePay);

      return {
        ...r,
        fullDays,
        halfDays,
        shortDays,
        openDays,
        basePayableDays,
        lateDeductionDays,
        netPayableDays,
        monthlySalary,
        dailyRate: Math.round(dailyRate),
        overtimePay: Math.round(overtimePay),
        estimatedNetPay,
      };
    });
  }, [report?.rows, roleFilter, lateRuleEveryN, monthlySalaries, shiftHours, overtimeMultiplier]);

  const summary = useMemo(() => {
    const totalWorkedHours = Number(calculatedRows.reduce((s, r) => s + r.totalWorkedHours, 0).toFixed(1));
    const totalOvertimeHours = Number(calculatedRows.reduce((s, r) => s + (r.overtimeHours ?? 0), 0).toFixed(1));
    const avgAttendance =
      calculatedRows.length > 0
        ? Number((calculatedRows.reduce((s, r) => s + r.attendancePercentage, 0) / calculatedRows.length).toFixed(1))
        : 0;
    const totalPayableDays = Number(calculatedRows.reduce((s, r) => s + r.netPayableDays, 0).toFixed(1));
    const totalEstPayroll = calculatedRows.reduce((s, r) => s + r.estimatedNetPay, 0);
    return {
      count: calculatedRows.length,
      totalWorkedHours,
      totalOvertimeHours,
      avgAttendance,
      totalPayableDays,
      totalEstPayroll,
    };
  }, [calculatedRows]);

  const handleExportExcel = () => {
    const rows = calculatedRows.map((r) => ({
      Period: report?.month || month,
      Employee: r.employeeName,
      Email: r.employeeEmail,
      Role: r.employeeRole,
      'Working Days': r.totalWorkingDays,
      Present: r.presentDays,
      'Full Days': r.fullDays,
      'Half Days': r.halfDays,
      'Short Days': r.shortDays,
      Absent: r.absentDays,
      'Late Days': r.lateDays,
      'Late Deduction (Days)': r.lateDeductionDays,
      'Net Payable Days': r.netPayableDays,
      'Expected Hours': r.expectedHours ?? r.totalWorkingDays * shiftHours,
      'Worked Hours': r.totalWorkedHours,
      'Overtime Hours': r.overtimeHours ?? 0,
      'Shortfall Hours': r.shortfallHours ?? 0,
      'Attendance %': `${r.attendancePercentage}%`,
      ...(isAdmin
        ? {
            'Monthly Salary (INR)': r.monthlySalary,
            'Daily Rate (INR)': r.dailyRate,
            'Overtime Pay (INR)': r.overtimePay,
            'Est. Net Payable (INR)': r.estimatedNetPay,
          }
        : {}),
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Attendance Calculation');
    const safePeriod = (report?.month || month).replace(/[^a-zA-Z0-9_-]/g, '_');
    XLSX.writeFile(wb, `attendance-calculation-${safePeriod}.xlsx`);
    onNotify?.('success', 'Excel Exported', `Downloaded attendance-calculation-${safePeriod}.xlsx`);
  };

  const handleExportCsv = async () => {
    const params =
      periodMode === 'custom'
        ? { startDate, endDate, search: search.trim() || undefined }
        : { month, search: search.trim() || undefined };
    const res = await attendanceApi.exportMonthlyReportCsv(params);
    if (res.success) {
      onNotify?.('success', 'CSV Exported', `Downloaded ${res.filename}`);
    } else {
      onNotify?.('error', 'Export Failed', res.error || 'Could not export CSV.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Controls Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', padding: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Calculator size={18} color="var(--primary-color)" />
            <div>
              <h3 className="section-title">Attendance &amp; Pay Calculator</h3>
              <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Calculates Full/Half/Short days, Overtime, Shortfall, Payable Days &amp; estimated salary from immutable attendance records.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {isAdmin && onOpenAddEmployee && (
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAddEmployee}>
                <UserPlus size={14} />
                <span>Add Employee</span>
              </button>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadData} disabled={loading}>
              <RefreshCw size={14} />
              <span>Recalculate</span>
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleExportExcel} disabled={calculatedRows.length === 0}>
              <Download size={14} />
              <span>Export Excel</span>
            </button>
            {isAdmin && (
              <button type="button" className="btn btn-outline btn-sm" onClick={handleExportCsv} disabled={calculatedRows.length === 0}>
                <Download size={14} />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter & Rule Row */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.75rem',
            alignItems: 'end',
          }}
        >
          <div className="form-group">
            <label className="form-label" htmlFor="calc-period-mode">Period Mode</label>
            <select
              id="calc-period-mode"
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value as 'month' | 'custom')}
              className="form-select"
            >
              <option value="month">Monthly Cycle</option>
              <option value="custom">Custom Date Range</option>
            </select>
          </div>

          {periodMode === 'month' ? (
            <div className="form-group">
              <label className="form-label" htmlFor="calc-month">Month</label>
              <input id="calc-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="form-input" />
            </div>
          ) : (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="calc-start">Start Date</label>
                <input id="calc-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="form-input" />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="calc-end">End Date</label>
                <input id="calc-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="form-input" />
              </div>
            </>
          )}

          {isAdmin && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="calc-role">Role</label>
                <select id="calc-role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="form-select">
                  <option value="all">All Roles</option>
                  {ROLE_DEFINITIONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.shortLabel}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="calc-search">Search Employee</label>
                <input
                  id="calc-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name or email..."
                  className="form-input"
                />
              </div>
            </>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="calc-late-rule">Late Deduction Rule</label>
            <select
              id="calc-late-rule"
              value={lateRuleEveryN}
              onChange={(e) => setLateRuleEveryN(Number(e.target.value))}
              className="form-select"
            >
              <option value={0}>No Late Deduction</option>
              <option value={2}>Every 2 Lates = -0.5 Day</option>
              <option value={3}>Every 3 Lates = -0.5 Day</option>
              <option value={4}>Every 4 Lates = -0.5 Day</option>
              <option value={5}>Every 5 Lates = -0.5 Day</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="calc-ot-mult">Overtime Multiplier</label>
            <select
              id="calc-ot-mult"
              value={overtimeMultiplier}
              onChange={(e) => setOvertimeMultiplier(Number(e.target.value))}
              className="form-select"
            >
              <option value={0}>Ignore OT (0x)</option>
              <option value={1}>1.0x Normal Rate</option>
              <option value={1.5}>1.5x Standard OT</option>
              <option value={2}>2.0x Double OT</option>
            </select>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Employees Included</span>
            <Users size={16} color="var(--info)" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '0.3rem' }}>{summary.count}</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            {report?.totals.totalWorkingDays ?? 0} working days • {shiftHours}h/shift
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Worked / Overtime</span>
            <Timer size={16} color="#8b5cf6" />
          </div>
          <div className="font-mono" style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '0.3rem' }}>
            {summary.totalWorkedHours}h
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--success)' }}>
            +{summary.totalOvertimeHours}h overtime • {summary.totalPayableDays} payable days
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Avg Attendance %</span>
            <TrendingUp size={16} color="var(--primary-color)" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '0.3rem', color: 'var(--primary-color)' }}>
            {summary.avgAttendance}%
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            Period: {report?.month || month}
          </div>
        </div>

        {isAdmin && (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Est. Net Payroll</span>
              <IndianRupee size={16} color="var(--success)" />
            </div>
            <div className="font-mono" style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '0.3rem', color: 'var(--success)' }}>
              ₹{summary.totalEstPayroll.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              Based on entered salaries below
            </div>
          </div>
        )}
      </div>

      {/* Formula Info Banner */}
      <div
        className="card"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.55rem',
          padding: '0.7rem 1rem',
          background: 'var(--bg-card-light)',
          fontSize: '0.76rem',
          color: 'var(--text-secondary)',
        }}
      >
        <Info size={15} color="var(--info)" style={{ flexShrink: 0 }} />
        <span>
          <strong>Rules:</strong> Full Day ≥ 75% of shift ({(shiftHours * 0.75).toFixed(1)}h) • Half Day ≥ 40% ({(shiftHours * 0.4).toFixed(1)}h) • Short Day &lt; 40%.
          {isAdmin && ' Salary inputs are stored only in this browser for safe estimation — MongoDB records are never modified.'}
        </span>
      </div>

      {error && (
        <div className="card" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <AlertCircle size={16} />
          <span style={{ fontSize: '0.85rem' }}>{error}</span>
        </div>
      )}

      {/* Calculation Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Full</th>
                <th>Half</th>
                <th>Short</th>
                <th>Absent</th>
                <th>Late</th>
                <th>Worked / Exp</th>
                <th>OT / Shortfall</th>
                <th>Payable Days</th>
                <th>Att %</th>
                {isAdmin && <th>Monthly Salary (₹)</th>}
                {isAdmin && <th>OT Pay (₹)</th>}
                {isAdmin && <th>Est. Net Pay (₹)</th>}
              </tr>
            </thead>
            <tbody>
              {loading && !report ? (
                <tr>
                  <td colSpan={isAdmin ? 14 : 11} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    Calculating attendance...
                  </td>
                </tr>
              ) : calculatedRows.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 14 : 11} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    No employees found for the selected filters.
                    {isAdmin && onOpenAddEmployee && (
                      <div style={{ marginTop: '0.6rem' }}>
                        <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAddEmployee}>
                          <UserPlus size={14} /> Add Employee
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                calculatedRows.map((r) => {
                  const roleDef = getRoleDefinition(r.employeeRole);
                  return (
                    <tr key={r.userId}>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{r.employeeName}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{r.employeeEmail}</div>
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            padding: '0.14rem 0.45rem',
                            borderRadius: '999px',
                            background: roleDef.bg,
                            color: roleDef.color,
                            border: `1px solid ${roleDef.border}`,
                          }}
                        >
                          {roleDef.shortLabel}
                        </span>
                      </td>
                      <td className="font-mono" style={{ color: 'var(--success)', fontWeight: 700 }}>{r.fullDays}</td>
                      <td className="font-mono" style={{ color: r.halfDays > 0 ? 'var(--warning)' : 'var(--text-muted)' }}>{r.halfDays}</td>
                      <td className="font-mono" style={{ color: r.shortDays > 0 ? '#f97316' : 'var(--text-muted)' }}>{r.shortDays}</td>
                      <td className="font-mono" style={{ color: r.absentDays > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>{r.absentDays}</td>
                      <td className="font-mono">
                        <span style={{ color: r.lateDays > 0 ? 'var(--warning)' : 'var(--text-muted)' }}>{r.lateDays}</span>
                        {r.lateDeductionDays > 0 && (
                          <div style={{ fontSize: '0.66rem', color: 'var(--danger)' }}>-{r.lateDeductionDays}d</div>
                        )}
                      </td>
                      <td className="font-mono" style={{ fontSize: '0.78rem' }}>
                        <strong>{r.totalWorkedHours}h</strong>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                          / {r.expectedHours ?? r.totalWorkingDays * shiftHours}h
                        </div>
                      </td>
                      <td className="font-mono" style={{ fontSize: '0.76rem' }}>
                        <div style={{ color: (r.overtimeHours ?? 0) > 0 ? 'var(--success)' : 'var(--text-muted)' }}>
                          +{r.overtimeHours ?? 0}h
                        </div>
                        <div style={{ fontSize: '0.68rem', color: (r.shortfallHours ?? 0) > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>
                          -{r.shortfallHours ?? 0}h
                        </div>
                      </td>
                      <td className="font-mono" style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                        {r.netPayableDays} / {r.totalWorkingDays}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <div style={{ width: '44px', height: '6px', borderRadius: '999px', background: 'var(--bg-card-light)', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${Math.min(100, r.attendancePercentage)}%`,
                                height: '100%',
                                background: r.attendancePercentage >= 90 ? 'var(--success)' : r.attendancePercentage >= 75 ? 'var(--warning)' : 'var(--danger)',
                              }}
                            />
                          </div>
                          <span className="font-mono" style={{ fontSize: '0.75rem', fontWeight: 700 }}>{r.attendancePercentage}%</span>
                        </div>
                      </td>
                      {isAdmin && (
                        <td>
                          <input
                            type="number"
                            min={0}
                            step={500}
                            aria-label={`Monthly salary for ${r.employeeName}`}
                            value={r.monthlySalary || ''}
                            onChange={(e) => handleSalaryChange(r.userId, e.target.value)}
                            placeholder="e.g. 25000"
                            className="form-input font-mono"
                            style={{ width: '110px', height: '30px', padding: '0.2rem 0.45rem', fontSize: '0.78rem' }}
                          />
                        </td>
                      )}
                      {isAdmin && (
                        <td className="font-mono" style={{ color: r.overtimePay > 0 ? 'var(--success)' : 'var(--text-muted)' }}>
                          ₹{r.overtimePay.toLocaleString('en-IN')}
                        </td>
                      )}
                      {isAdmin && (
                        <td className="font-mono" style={{ fontWeight: 800, color: r.estimatedNetPay > 0 ? 'var(--success)' : 'var(--text-muted)' }}>
                          ₹{r.estimatedNetPay.toLocaleString('en-IN')}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
