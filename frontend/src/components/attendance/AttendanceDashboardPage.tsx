import React, { useEffect, useState, useCallback } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  Clock,
  LogOut,
  AlertTriangle,
  TrendingUp,
  Timer,
  RefreshCw,
  LogIn,
  Moon,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { attendanceApi } from '../../services/attendanceApi';
import type { AttendanceDashboardData, AttendanceSubPage } from '../../types/attendance';
import { formatDateTimeInTz, getCurrentMonthStr } from './attendanceHelpers';

interface AttendanceDashboardPageProps {
  onNavigate: (page: AttendanceSubPage) => void;
  refreshKey?: number;
}

export const AttendanceDashboardPage: React.FC<AttendanceDashboardPageProps> = ({ onNavigate, refreshKey = 0 }) => {
  const [month, setMonth] = useState(getCurrentMonthStr());
  const [data, setData] = useState<AttendanceDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await attendanceApi.getDashboard({ month });
    if (res.success && res.data) {
      setData(res.data);
    } else {
      setError(res.error || 'Failed to load attendance dashboard.');
    }
    setLoading(false);
  }, [month]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshKey]);

  const kpis = data?.kpis;
  const kpiCards = [
    {
      label: data?.isAdminView ? 'Total Employees' : 'Tracked Scope',
      value: data?.isAdminView ? String(kpis?.totalEmployees ?? 0) : 'You',
      sub: data?.isAdminView ? 'Approved workspace users' : 'Personal summary',
      icon: Users,
      color: 'var(--info)',
      bg: 'var(--info-bg)',
    },
    {
      label: 'Present Today',
      value: String(kpis?.presentToday ?? 0),
      sub: data?.todayDate || '',
      icon: UserCheck,
      color: 'var(--success)',
      bg: 'var(--success-bg)',
    },
    {
      label: 'Absent Today',
      value: String(kpis?.absentToday ?? 0),
      sub: 'No check-in today',
      icon: UserX,
      color: 'var(--danger)',
      bg: 'var(--danger-bg)',
    },
    {
      label: 'Currently Working',
      value: String(kpis?.currentlyWorking ?? 0),
      sub: 'Active open sessions',
      icon: Clock,
      color: '#3b82f6',
      bg: 'rgba(59, 130, 246, 0.12)',
    },
    {
      label: 'Checked Out Today',
      value: String(kpis?.checkedOutToday ?? 0),
      sub: 'Completed shifts',
      icon: LogOut,
      color: 'var(--success)',
      bg: 'var(--success-bg)',
    },
    {
      label: 'Late Arrivals',
      value: String(kpis?.lateArrivals ?? 0),
      sub: `${kpis?.lateArrivalsMonth ?? 0} this month`,
      icon: AlertTriangle,
      color: 'var(--warning)',
      bg: 'var(--warning-bg)',
    },
    {
      label: 'Total Working Hours',
      value: kpis?.totalWorkingFormatted ?? '0h 00m',
      sub: `${kpis?.totalWorkingHours ?? 0} hrs (${month})`,
      icon: Timer,
      color: '#8b5cf6',
      bg: 'rgba(139, 92, 246, 0.12)',
    },
    {
      label: 'Monthly Attendance %',
      value: `${kpis?.monthlyAttendancePercentage ?? 0}%`,
      sub: `For ${month}`,
      icon: TrendingUp,
      color: 'var(--primary-color)',
      bg: 'rgba(99, 102, 241, 0.12)',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Filter & Action Toolbar */}
      <div
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          padding: '0.85rem 1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <label className="form-label" style={{ margin: 0 }} htmlFor="att-dash-month">
            Reporting Month
          </label>
          <input
            id="att-dash-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="form-input"
            style={{ width: 'auto', minWidth: '155px' }}
          />
          {data?.timezone && (
            <span
              style={{
                fontSize: '0.72rem',
                padding: '0.2rem 0.55rem',
                borderRadius: '999px',
                background: 'var(--bg-card-light)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
              }}
            >
              TZ: {data.timezone}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {(kpis?.pendingCorrections ?? 0) > 0 && (
            <button type="button" className="btn btn-warning btn-sm" onClick={() => onNavigate('corrections')}>
              <AlertTriangle size={14} />
              <span>{kpis?.pendingCorrections} Pending Corrections</span>
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard} disabled={loading}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('mark')}>
            <LogIn size={14} />
            <span>Mark Attendance</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          className="card"
          style={{
            borderColor: 'var(--danger-border)',
            background: 'var(--danger-bg)',
            color: 'var(--danger)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
          }}
        >
          <AlertCircle size={18} />
          <span style={{ fontSize: '0.85rem' }}>{error}</span>
        </div>
      )}

      {/* KPI Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.9rem',
        }}
      >
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  {card.label}
                </span>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: 'var(--radius-sm)',
                    background: card.bg,
                    color: card.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon size={16} />
                </div>
              </div>
              <div style={{ fontSize: '1.55rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                {loading && !data ? '—' : card.value}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{card.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Charts Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '1rem',
        }}
      >
        {/* Daily Trend Bar Chart */}
        <div className="card" style={{ minHeight: '320px', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div>
            <h3 className="section-title">Daily Attendance Trend</h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
              Present vs Late check-ins across {month}
            </p>
          </div>
          {loading && !data ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Loading chart...
            </div>
          ) : (data?.dailyTrend?.length || 0) === 0 ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              No attendance data for this month yet.
            </div>
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.dailyTrend || []} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '8px',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '0.75rem' }} />
                  <Bar dataKey="present" name="Present" fill="#10b981" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="late" name="Late" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Today's Status Donut */}
        <div className="card" style={{ minHeight: '320px', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div>
            <h3 className="section-title">Today&apos;s Status Breakdown</h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
              Live distribution as of {data?.todayDate || 'today'}
            </p>
          </div>
          {loading && !data ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Loading chart...
            </div>
          ) : (data?.statusBreakdown?.length || 0) === 0 ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              No status activity recorded today yet.
            </div>
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data?.statusBreakdown || []}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {(data?.statusBreakdown || []).map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '8px',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '0.75rem' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Attendance Activity */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: '1rem 1.25rem',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div>
            <h3 className="section-title">Recent Attendance Activity</h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
              Append-only, server-timestamped events (immutable audit log)
            </p>
          </div>
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 600,
              padding: '0.2rem 0.55rem',
              borderRadius: '999px',
              background: 'var(--success-bg)',
              color: 'var(--success)',
              border: '1px solid var(--success-border)',
            }}
          >
            Read-Only Events
          </span>
        </div>
        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Event</th>
                <th>Server Timestamp</th>
                <th>Shift Date</th>
                <th>Duration / Flags</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    Loading recent events...
                  </td>
                </tr>
              ) : (data?.recentActivity?.length || 0) === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    No attendance events recorded yet. Use &ldquo;Mark Attendance&rdquo; to check in.
                  </td>
                </tr>
              ) : (
                data?.recentActivity.map((ev) => (
                  <tr key={ev.id}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{ev.employeeName}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{ev.employeeEmail}</div>
                    </td>
                    <td>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.2rem 0.55rem',
                          borderRadius: '999px',
                          background: ev.eventType === 'CHECK_IN' ? 'var(--info-bg)' : 'var(--success-bg)',
                          color: ev.eventType === 'CHECK_IN' ? 'var(--info)' : 'var(--success)',
                          border: `1px solid ${ev.eventType === 'CHECK_IN' ? 'var(--info-border)' : 'var(--success-border)'}`,
                        }}
                      >
                        {ev.eventType === 'CHECK_IN' ? <LogIn size={12} /> : <LogOut size={12} />}
                        {ev.eventType === 'CHECK_IN' ? 'Check In' : 'Check Out'}
                      </span>
                    </td>
                    <td className="font-mono" style={{ fontSize: '0.78rem' }}>
                      {formatDateTimeInTz(ev.eventTime, data.timezone)}
                    </td>
                    <td className="font-mono" style={{ fontSize: '0.78rem' }}>
                      {ev.sessionDate}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {ev.workedFormatted && (
                          <span className="font-mono" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                            {ev.workedFormatted}
                          </span>
                        )}
                        {ev.isLate && (
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              padding: '0.12rem 0.45rem',
                              borderRadius: '999px',
                              background: 'var(--warning-bg)',
                              color: 'var(--warning)',
                              border: '1px solid var(--warning-border)',
                            }}
                          >
                            Late +{ev.lateByMinutes}m
                          </span>
                        )}
                        {ev.isOvernight && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.2rem',
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              padding: '0.12rem 0.45rem',
                              borderRadius: '999px',
                              background: 'rgba(139, 92, 246, 0.14)',
                              color: '#a78bfa',
                              border: '1px solid rgba(139, 92, 246, 0.35)',
                            }}
                          >
                            <Moon size={10} /> Overnight
                          </span>
                        )}
                        {!ev.workedFormatted && !ev.isLate && !ev.isOvernight && (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>On time</span>
                        )}
                      </div>
                    </td>
                    <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', maxWidth: '200px' }}>
                      {ev.note || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
