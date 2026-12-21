import React, { useEffect, useState, useCallback } from 'react';
import { Search, RefreshCw, AlertCircle, Eye, X, Moon, ShieldCheck } from 'lucide-react';
import { attendanceApi } from '../../services/attendanceApi';
import type {
  AttendanceEmployeesResponse,
  AttendanceHistoryResponse,
  AttendanceSessionRecord,
} from '../../types/attendance';
import { formatTimeInTz, getCurrentMonthStr, getStatusBadgeStyle, getTodayDateStr } from './attendanceHelpers';
import { ROLE_DEFINITIONS, getRoleDefinition } from '../../constants/roles';

export const EmployeeAttendancePage: React.FC = () => {
  const [filterMode, setFilterMode] = useState<'date' | 'month'>('date');
  const [date, setDate] = useState(getTodayDateStr());
  const [month, setMonth] = useState(getCurrentMonthStr());
  const [userId, setUserId] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<AttendanceEmployeesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Drill-down modal state
  const [selectedEmp, setSelectedEmp] = useState<{ id: string; name: string; email: string } | null>(null);
  const [empHistory, setEmpHistory] = useState<AttendanceHistoryResponse | null>(null);
  const [empHistoryLoading, setEmpHistoryLoading] = useState(false);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = {
      userId,
      status,
      search: search.trim() || undefined,
      ...(filterMode === 'date' ? { date } : { month }),
    };
    const res = await attendanceApi.getEmployees(params);
    if (res.success && res.data) {
      setData(res.data);
    } else {
      setError(res.error || 'Failed to load employee attendance.');
    }
    setLoading(false);
  }, [filterMode, date, month, userId, status, search]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const openEmployeeHistory = async (record: AttendanceSessionRecord) => {
    setSelectedEmp({ id: record.userId, name: record.employeeName, email: record.employeeEmail });
    setEmpHistory(null);
    setEmpHistoryLoading(true);
    const res = await attendanceApi.getEmployeeHistory(record.userId, { month: filterMode === 'month' ? month : date.slice(0, 7) });
    if (res.success && res.data) {
      setEmpHistory(res.data);
    }
    setEmpHistoryLoading(false);
  };

  const tz = data?.timezone || 'Asia/Kolkata';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Filter Toolbar */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', padding: '1rem' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: '0.75rem',
            alignItems: 'end',
          }}
        >
          <div className="form-group">
            <label className="form-label" htmlFor="emp-search">Search Employee</label>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                id="emp-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name or email..."
                className="form-input"
                style={{ paddingLeft: '2rem' }}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="emp-select">Employee</label>
            <select id="emp-select" value={userId} onChange={(e) => setUserId(e.target.value)} className="form-select">
              <option value="all">All Employees</option>
              {(data?.employees || []).map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.role})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="emp-mode">View By</label>
            <select
              id="emp-mode"
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as 'date' | 'month')}
              className="form-select"
            >
              <option value="date">Specific Date (Roster)</option>
              <option value="month">Full Month (Logs)</option>
            </select>
          </div>

          {filterMode === 'date' ? (
            <div className="form-group">
              <label className="form-label" htmlFor="emp-date">Date</label>
              <input id="emp-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="form-input" />
            </div>
          ) : (
            <div className="form-group">
              <label className="form-label" htmlFor="emp-month">Month</label>
              <input id="emp-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="form-input" />
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="emp-role">Role</label>
            <select id="emp-role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="form-select">
              <option value="all">All Roles</option>
              {ROLE_DEFINITIONS.map((r) => (
                <option key={r.value} value={r.value}>{r.shortLabel}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="emp-status">Status</label>
            <select id="emp-status" value={status} onChange={(e) => setStatus(e.target.value)} className="form-select">
              <option value="all">All Statuses</option>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="working">Working Now</option>
              <option value="checked_out">Checked Out</option>
              <option value="late">Late</option>
              <option value="overnight">Overnight</option>
              <option value="corrected">Corrected</option>
            </select>
          </div>

          <div>
            <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={loadEmployees} disabled={loading}>
              <RefreshCw size={14} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="card" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <AlertCircle size={16} />
          <span style={{ fontSize: '0.85rem' }}>{error}</span>
        </div>
      )}

      {/* Employee Attendance Table (strictly NO edit/delete actions) */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.9rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 className="section-title">Employee Attendance</h3>
            <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
              {filterMode === 'date' ? `Showing roster for ${date}` : `Showing sessions in ${month}`} • {data?.records.length || 0} row(s) • Timezone: {tz}
            </p>
          </div>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.72rem', color: 'var(--success)', fontWeight: 600 }}>
            <ShieldCheck size={14} /> Immutable Records (No Edit/Delete)
          </span>
        </div>

        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Date</th>
                <th>Check In</th>
                <th>Check Out</th>
                <th>Hours</th>
                <th>Status</th>
                <th>History</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    Loading employee attendance...
                  </td>
                </tr>
              ) : (data?.records.length || 0) === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    No matching employee attendance records found.
                  </td>
                </tr>
              ) : (
                (() => {
                  const visibleRecords = (data?.records || []).filter(
                    (r) => roleFilter === 'all' || String(r.employeeRole || '').toLowerCase() === roleFilter.toLowerCase()
                  );
                  if (visibleRecords.length === 0) {
                    return (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                          No matching employee attendance records found for the selected filters.
                        </td>
                      </tr>
                    );
                  }
                  return visibleRecords.map((r) => {
                  const badge = getStatusBadgeStyle(r.status);
                  const roleDef = getRoleDefinition(r.employeeRole);
                  return (
                    <tr key={`${r.userId}-${r.sessionDate}-${r.workSessionId || 'abs'}`}>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{r.employeeName}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{r.employeeEmail}</div>
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '0.16rem 0.5rem',
                            borderRadius: '999px',
                            background: roleDef.bg,
                            color: roleDef.color,
                            border: `1px solid ${roleDef.border}`,
                          }}
                        >
                          {roleDef.shortLabel}
                        </span>
                      </td>
                      <td className="font-mono">{r.sessionDate}</td>
                      <td className="font-mono">{formatTimeInTz(r.checkInTime, tz)}</td>
                      <td className="font-mono">
                        {r.checkOutTime ? formatTimeInTz(r.checkOutTime, tz) : r.isOpen ? 'Active' : '—'}
                      </td>
                      <td className="font-mono" style={{ fontWeight: 600 }}>{r.workedFormatted}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', alignItems: 'center' }}>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              padding: '0.18rem 0.55rem',
                              borderRadius: '999px',
                              background: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                            }}
                          >
                            {badge.label}
                          </span>
                          {r.isOvernight && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.15rem', fontSize: '0.68rem', color: '#a78bfa', fontWeight: 700 }}>
                              <Moon size={11} /> Overnight
                            </span>
                          )}
                          {r.hasApprovedCorrection && (
                            <span style={{ fontSize: '0.68rem', color: '#a78bfa', fontWeight: 700 }}>Corrected</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEmployeeHistory(r)}>
                          <Eye size={13} />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  );
                });
                })()
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual History Modal */}
      {selectedEmp && (
        <div className="modal-overlay" onClick={() => setSelectedEmp(null)}>
          <div className="modal-content" style={{ maxWidth: '820px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 className="section-title">{selectedEmp.name} — Attendance History</h3>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {selectedEmp.email} • Read-only immutable log
                </p>
              </div>
              <button type="button" className="btn-icon" onClick={() => setSelectedEmp(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {empHistoryLoading ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading history...</div>
            ) : !empHistory || empHistory.sessions.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                No sessions recorded for this employee in this period.
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem', fontSize: '0.78rem' }}>
                  <span>Days: <strong>{empHistory.summary.totalDays}</strong></span>
                  <span>Total: <strong className="font-mono">{empHistory.summary.totalWorkedFormatted}</strong></span>
                  <span>Late: <strong style={{ color: 'var(--warning)' }}>{empHistory.summary.lateDays}</strong></span>
                  <span>Overnight: <strong style={{ color: '#a78bfa' }}>{empHistory.summary.overnightDays}</strong></span>
                </div>
                <div className="table-container" style={{ maxHeight: '420px', overflowY: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Check In</th>
                        <th>Check Out</th>
                        <th>Hours</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {empHistory.sessions.map((s) => {
                        const b = getStatusBadgeStyle(s.status);
                        return (
                          <tr key={s.workSessionId || s.sessionDate}>
                            <td className="font-mono">{s.sessionDate}</td>
                            <td className="font-mono">{formatTimeInTz(s.checkInTime, empHistory.timezone)}</td>
                            <td className="font-mono">{s.checkOutTime ? formatTimeInTz(s.checkOutTime, empHistory.timezone) : s.isOpen ? 'Active' : '—'}</td>
                            <td className="font-mono">{s.workedFormatted}</td>
                            <td>
                              <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: '999px', background: b.bg, color: b.color, border: `1px solid ${b.border}` }}>
                                {b.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
