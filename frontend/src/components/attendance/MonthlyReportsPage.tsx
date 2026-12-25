import React, { useEffect, useState, useCallback } from 'react';
import { Download, RefreshCw, AlertCircle, Settings, X, CheckCircle2 } from 'lucide-react';
import { attendanceApi } from '../../services/attendanceApi';
import type { AttendanceSettings, MonthlyReportResponse } from '../../types/attendance';
import { COMMON_TIMEZONES, getCurrentMonthStr } from './attendanceHelpers';
import { ROLE_DEFINITIONS, getRoleDefinition } from '../../constants/roles';

interface MonthlyReportsPageProps {
  isAdmin: boolean;
  refreshKey?: number;
  onNotify?: (type: 'success' | 'error' | 'info', title: string, message: string) => void;
}

const WEEKDAY_LABELS = [
  { day: 0, label: 'Sun' },
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
];

export const MonthlyReportsPage: React.FC<MonthlyReportsPageProps> = ({ isAdmin, refreshKey = 0, onNotify }) => {
  const [month, setMonth] = useState(getCurrentMonthStr());
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [report, setReport] = useState<MonthlyReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Settings Modal
  const [showSettings, setShowSettings] = useState(false);
  const [settingsForm, setSettingsForm] = useState<Partial<AttendanceSettings> | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await attendanceApi.getMonthlyReport({ month, search: search.trim() || undefined });
    if (res.success && res.data) {
      setReport(res.data);
    } else {
      setError(res.error || 'Failed to load monthly report.');
    }
    setLoading(false);
  }, [month, search]);

  useEffect(() => {
    loadReport();
  }, [loadReport, refreshKey]);

  const handleExport = async () => {
    setExporting(true);
    const res = await attendanceApi.exportMonthlyReportCsv({ month, search: search.trim() || undefined });
    if (res.success) {
      onNotify?.('success', 'CSV Exported', `Downloaded ${res.filename}`);
    } else {
      onNotify?.('error', 'Export Failed', res.error || 'Could not export CSV report.');
    }
    setExporting(false);
  };

  const openSettings = async () => {
    setSettingsMsg(null);
    setShowSettings(true);
    const res = await attendanceApi.getSettings();
    if (res.success && res.data) {
      setSettingsForm(res.data);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    setSavingSettings(true);
    setSettingsMsg(null);
    const res = await attendanceApi.saveSettings({
      timezone: settingsForm.timezone,
      workdayStart: settingsForm.workdayStart,
      workdayEnd: settingsForm.workdayEnd,
      graceMinutes: Number(settingsForm.graceMinutes),
      standardShiftMinutes: Number(settingsForm.standardShiftMinutes),
      allowOvernightShifts: Boolean(settingsForm.allowOvernightShifts),
      maxShiftHours: Number(settingsForm.maxShiftHours),
      workingDays: settingsForm.workingDays,
    });
    if (res.success) {
      setSettingsMsg('Attendance settings saved.');
      onNotify?.('success', 'Settings Saved', 'Attendance rules updated successfully.');
      await loadReport();
    } else {
      setSettingsMsg(res.error || 'Failed to save settings.');
      onNotify?.('error', 'Save Failed', res.error || 'Could not update settings.');
    }
    setSavingSettings(false);
  };

  const toggleWorkingDay = (day: number) => {
    if (!settingsForm) return;
    const current = settingsForm.workingDays || [1, 2, 3, 4, 5, 6];
    const next = current.includes(day) ? current.filter((d) => d !== day) : [...current, day].sort((a, b) => a - b);
    if (next.length === 0) return;
    setSettingsForm({ ...settingsForm, workingDays: next });
  };

  const totals = report?.totals;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Toolbar */}
      <div
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '0.85rem',
          padding: '0.95rem 1rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end' }}>
          <div className="form-group" style={{ minWidth: '155px' }}>
            <label className="form-label" htmlFor="rep-month">Month</label>
            <input id="rep-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="form-input" />
          </div>
          {isAdmin && (
            <>
              <div className="form-group" style={{ minWidth: '200px' }}>
                <label className="form-label" htmlFor="rep-search">Search Employee</label>
                <input
                  id="rep-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by name or email..."
                  className="form-input"
                />
              </div>
              <div className="form-group" style={{ minWidth: '145px' }}>
                <label className="form-label" htmlFor="rep-role">Role</label>
                <select id="rep-role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="form-select">
                  <option value="all">All Roles</option>
                  {ROLE_DEFINITIONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.shortLabel}</option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {isAdmin && (
            <button type="button" className="btn btn-outline btn-sm" onClick={openSettings}>
              <Settings size={14} />
              <span>Shift Settings</span>
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadReport} disabled={loading}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
          {isAdmin && (
            <button type="button" className="btn btn-primary btn-sm" onClick={handleExport} disabled={exporting}>
              <Download size={14} />
              <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.85rem' }}>
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Working Days</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.25rem' }}>{totals?.totalWorkingDays ?? 0}</div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Total Present Days</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.25rem', color: 'var(--success)' }}>
            {totals?.totalPresentDays ?? 0}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Total Worked Hours</div>
          <div className="font-mono" style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.25rem' }}>
            {totals?.totalWorkedHours ?? 0}h
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Avg Attendance %</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.25rem', color: 'var(--primary-color)' }}>
            {totals?.averageAttendancePercentage ?? 0}%
          </div>
        </div>
      </div>

      {error && (
        <div className="card" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <AlertCircle size={16} />
          <span style={{ fontSize: '0.85rem' }}>{error}</span>
        </div>
      )}

      {/* Monthly Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.9rem 1.25rem', borderBottom: '1px solid var(--border-color)' }}>
          <h3 className="section-title">Monthly Attendance Report — {month}</h3>
          <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
            Timezone: {report?.timezone || 'Asia/Kolkata'} • Derived from immutable attendance events &amp; approved correction overlays
          </p>
        </div>

        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Present</th>
                <th>Full / Half</th>
                <th>Absent</th>
                <th>Late</th>
                <th>Overnight</th>
                <th>Total Hours</th>
                <th>OT Hours</th>
                <th>Payable Days</th>
                <th>Avg / Day</th>
                <th>Attendance %</th>
              </tr>
            </thead>
            <tbody>
              {loading && !report ? (
                <tr>
                  <td colSpan={12} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    Loading monthly report...
                  </td>
                </tr>
              ) : (report?.rows.length || 0) === 0 ? (
                <tr>
                  <td colSpan={12} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    No report rows available for {month}.
                  </td>
                </tr>
              ) : (
                (() => {
                  const visibleRows = (report?.rows || []).filter(
                    (r) => roleFilter === 'all' || String(r.employeeRole || '').toLowerCase() === roleFilter.toLowerCase()
                  );
                  if (visibleRows.length === 0) {
                    return (
                      <tr>
                        <td colSpan={12} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                          No report rows match the selected role filter.
                        </td>
                      </tr>
                    );
                  }
                  return visibleRows.map((r) => {
                    const roleDef = getRoleDefinition(r.employeeRole);
                    return (
                  <tr key={r.userId}>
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
                    <td className="font-mono" style={{ color: 'var(--success)', fontWeight: 700 }}>{r.presentDays}</td>
                    <td className="font-mono" style={{ fontSize: '0.78rem' }}>
                      <span style={{ color: 'var(--success)' }}>{r.fullDays ?? r.presentDays}F</span>
                      {' / '}
                      <span style={{ color: (r.halfDays ?? 0) > 0 ? 'var(--warning)' : 'var(--text-muted)' }}>{r.halfDays ?? 0}H</span>
                    </td>
                    <td className="font-mono" style={{ color: r.absentDays > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>{r.absentDays}</td>
                    <td className="font-mono" style={{ color: r.lateDays > 0 ? 'var(--warning)' : 'var(--text-muted)' }}>{r.lateDays}</td>
                    <td className="font-mono" style={{ color: r.overnightShifts > 0 ? '#a78bfa' : 'var(--text-muted)' }}>{r.overnightShifts}</td>
                    <td className="font-mono" style={{ fontWeight: 600 }}>{r.totalWorkedFormatted}</td>
                    <td className="font-mono" style={{ color: (r.overtimeHours ?? 0) > 0 ? 'var(--success)' : 'var(--text-muted)' }}>
                      +{(r.overtimeHours ?? 0)}h
                    </td>
                    <td className="font-mono" style={{ fontWeight: 700 }}>{r.payableDays ?? r.presentDays}</td>
                    <td className="font-mono">{r.averageFormattedPerDay}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <div style={{ flex: 1, minWidth: '52px', height: '6px', borderRadius: '999px', background: 'var(--bg-card-light)', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${Math.min(100, r.attendancePercentage)}%`,
                              height: '100%',
                              background: r.attendancePercentage >= 90 ? 'var(--success)' : r.attendancePercentage >= 75 ? 'var(--warning)' : 'var(--danger)',
                            }}
                          />
                        </div>
                        <span className="font-mono" style={{ fontSize: '0.78rem', fontWeight: 700 }}>{r.attendancePercentage}%</span>
                      </div>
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

      {/* Attendance Settings Modal */}
      {showSettings && settingsForm && (
        <div className="modal-overlay" onClick={() => setShowSettings(false)}>
          <div className="modal-content" style={{ maxWidth: '540px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 className="section-title">Attendance Settings</h3>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Stored separately in attendance_settings collection</p>
              </div>
              <button type="button" className="btn-icon" onClick={() => setShowSettings(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={saveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="att-tz">Business Timezone</label>
                <select
                  id="att-tz"
                  value={settingsForm.timezone || 'Asia/Kolkata'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, timezone: e.target.value })}
                  className="form-select"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>{tz}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="att-start">Workday Start</label>
                  <input
                    id="att-start"
                    type="time"
                    value={settingsForm.workdayStart || '09:30'}
                    onChange={(e) => setSettingsForm({ ...settingsForm, workdayStart: e.target.value })}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="att-end">Workday End</label>
                  <input
                    id="att-end"
                    type="time"
                    value={settingsForm.workdayEnd || '18:30'}
                    onChange={(e) => setSettingsForm({ ...settingsForm, workdayEnd: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="att-grace">Grace Period (mins)</label>
                  <input
                    id="att-grace"
                    type="number"
                    min={0}
                    max={180}
                    value={settingsForm.graceMinutes ?? 15}
                    onChange={(e) => setSettingsForm({ ...settingsForm, graceMinutes: Number(e.target.value) })}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="att-max">Max Shift Hours</label>
                  <input
                    id="att-max"
                    type="number"
                    min={1}
                    max={36}
                    value={settingsForm.maxShiftHours ?? 20}
                    onChange={(e) => setSettingsForm({ ...settingsForm, maxShiftHours: Number(e.target.value) })}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <span className="form-label">Working Days</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {WEEKDAY_LABELS.map((w) => {
                    const active = (settingsForm.workingDays || []).includes(w.day);
                    return (
                      <button
                        key={w.day}
                        type="button"
                        onClick={() => toggleWorkingDay(w.day)}
                        className={`btn btn-sm ${active ? 'btn-primary' : 'btn-outline'}`}
                      >
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(settingsForm.allowOvernightShifts)}
                  onChange={(e) => setSettingsForm({ ...settingsForm, allowOvernightShifts: e.target.checked })}
                />
                <span>Allow overnight shifts (check-out on next calendar day)</span>
              </label>

              {settingsMsg && (
                <div style={{ fontSize: '0.8rem', color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <CheckCircle2 size={14} /> {settingsMsg}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.35rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowSettings(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingSettings}>
                  {savingSettings ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
