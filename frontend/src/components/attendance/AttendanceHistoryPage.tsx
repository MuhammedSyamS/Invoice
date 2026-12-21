import React, { useEffect, useState, useCallback } from 'react';
import { RefreshCw, AlertCircle, Moon, FileWarning, ShieldCheck } from 'lucide-react';
import { attendanceApi } from '../../services/attendanceApi';
import type { AttendanceHistoryResponse, AttendanceSessionRecord } from '../../types/attendance';
import { formatTimeInTz, getCurrentMonthStr, getStatusBadgeStyle } from './attendanceHelpers';

interface AttendanceHistoryPageProps {
  onRequestCorrection: (session: AttendanceSessionRecord) => void;
}

export const AttendanceHistoryPage: React.FC<AttendanceHistoryPageProps> = ({ onRequestCorrection }) => {
  const [month, setMonth] = useState(getCurrentMonthStr());
  const [status, setStatus] = useState('all');
  const [data, setData] = useState<AttendanceHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await attendanceApi.getMyHistory({ month, status });
    if (res.success && res.data) {
      setData(res.data);
    } else {
      setError(res.error || 'Failed to load attendance history.');
    }
    setLoading(false);
  }, [month, status]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const tz = data?.timezone || 'Asia/Kolkata';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Filters */}
      <div
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '0.85rem',
          padding: '0.9rem 1rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end' }}>
          <div className="form-group" style={{ minWidth: '155px' }}>
            <label className="form-label" htmlFor="att-hist-month">Month</label>
            <input
              id="att-hist-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="form-input"
            />
          </div>
          <div className="form-group" style={{ minWidth: '155px' }}>
            <label className="form-label" htmlFor="att-hist-status">Status</label>
            <select
              id="att-hist-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="form-select"
            >
              <option value="all">All Records</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="working">Currently Working</option>
              <option value="checked_out">Checked Out</option>
              <option value="overnight">Overnight Shifts</option>
              <option value="corrected">With Approved Correction</option>
            </select>
          </div>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadHistory} disabled={loading}>
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '0.85rem',
        }}
      >
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Days Recorded</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.25rem' }}>{data?.summary.totalDays ?? 0}</div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Total Hours</div>
          <div className="font-mono" style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.25rem' }}>
            {data?.summary.totalWorkedFormatted ?? '0h 00m'}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Late Days</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.25rem', color: 'var(--warning)' }}>
            {data?.summary.lateDays ?? 0}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Overnight Shifts</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.25rem', color: '#a78bfa' }}>
            {data?.summary.overnightDays ?? 0}
          </div>
        </div>
      </div>

      {error && (
        <div className="card" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <AlertCircle size={16} />
          <span style={{ fontSize: '0.85rem' }}>{error}</span>
        </div>
      )}

      {/* History Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.9rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 className="section-title">My Attendance History</h3>
            <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
              Original records are immutable ({tz}). Use &ldquo;Request Correction&rdquo; for adjustments.
            </p>
          </div>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.72rem', color: 'var(--success)', fontWeight: 600 }}>
            <ShieldCheck size={14} /> Append-Only Ledger
          </span>
        </div>

        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Check In</th>
                <th>Check Out</th>
                <th>Working Hours</th>
                <th>Status</th>
                <th>Notes / Flags</th>
                <th>Correction</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    Loading attendance history...
                  </td>
                </tr>
              ) : (data?.sessions.length || 0) === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    No attendance records found for {month}.
                  </td>
                </tr>
              ) : (
                data?.sessions.map((s) => {
                  const badge = getStatusBadgeStyle(s.status);
                  return (
                    <tr key={s.workSessionId || `${s.userId}-${s.sessionDate}`}>
                      <td className="font-mono" style={{ fontWeight: 600 }}>{s.sessionDate}</td>
                      <td className="font-mono">{formatTimeInTz(s.checkInTime, tz)}</td>
                      <td className="font-mono">
                        {s.checkOutTime ? (
                          <span>
                            {formatTimeInTz(s.checkOutTime, tz)}
                            {s.isOvernight && s.checkOutBusinessDate && (
                              <span style={{ display: 'block', fontSize: '0.68rem', color: '#a78bfa' }}>
                                ({s.checkOutBusinessDate})
                              </span>
                            )}
                          </span>
                        ) : s.isOpen ? (
                          <span style={{ color: 'var(--info)', fontSize: '0.75rem' }}>Active</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="font-mono" style={{ fontWeight: 600 }}>{s.workedFormatted}</td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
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
                          {s.isOvernight && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.2rem',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                padding: '0.15rem 0.45rem',
                                borderRadius: '999px',
                                background: 'rgba(139, 92, 246, 0.14)',
                                color: '#a78bfa',
                                border: '1px solid rgba(139, 92, 246, 0.35)',
                              }}
                            >
                              <Moon size={10} /> Overnight
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', maxWidth: '220px' }}>
                        {s.isLate && (
                          <div style={{ color: 'var(--warning)', fontWeight: 600 }}>Late +{s.lateByMinutes}m</div>
                        )}
                        {s.hasApprovedCorrection && (
                          <div style={{ color: '#a78bfa', fontWeight: 600 }}>Approved correction attached</div>
                        )}
                        {(s.checkInNote || s.checkOutNote) && (
                          <div>{[s.checkInNote, s.checkOutNote].filter(Boolean).join(' / ')}</div>
                        )}
                        {!s.isLate && !s.hasApprovedCorrection && !s.checkInNote && !s.checkOutNote && '—'}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => onRequestCorrection(s)}
                        >
                          <FileWarning size={13} />
                          <span>Request</span>
                        </button>
                      </td>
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
