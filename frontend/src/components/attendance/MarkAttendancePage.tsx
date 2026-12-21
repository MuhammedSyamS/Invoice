import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  LogIn,
  LogOut,
  Clock,
  CheckCircle2,
  AlertCircle,
  Moon,
  ShieldCheck,
  RefreshCw,
  Calendar,
} from 'lucide-react';
import { attendanceApi } from '../../services/attendanceApi';
import type { AttendanceStatusResponse, AttendanceSubPage } from '../../types/attendance';
import {
  formatClockInTz,
  formatDateTimeInTz,
  formatElapsedDuration,
  formatTimeInTz,
  isMobileViewport,
} from './attendanceHelpers';

interface MarkAttendancePageProps {
  onNavigate: (page: AttendanceSubPage) => void;
  onNotify?: (type: 'success' | 'error' | 'info', title: string, message: string) => void;
}

export const MarkAttendancePage: React.FC<MarkAttendancePageProps> = ({ onNavigate, onNotify }) => {
  const [statusData, setStatusData] = useState<AttendanceStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const serverOffsetRef = useRef<number>(0);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await attendanceApi.getStatus();
    if (res.success && res.data) {
      setStatusData(res.data);
      const serverMs = new Date(res.data.serverTime).getTime();
      serverOffsetRef.current = serverMs - Date.now();
      setNowMs(serverMs);
    } else {
      setError(res.error || 'Unable to load current attendance status.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Live server-synced clock ticking every second
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + serverOffsetRef.current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleAction = async (type: 'check-in' | 'check-out') => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setConfirmation(null);

    const idempotencyKey = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const payload = {
      note: note.trim() || undefined,
      source: (isMobileViewport() ? 'mobile' : 'web') as 'web' | 'mobile',
      idempotencyKey,
    };

    const res =
      type === 'check-in'
        ? await attendanceApi.checkIn(payload)
        : await attendanceApi.checkOut(payload);

    if (res.success && res.data) {
      setStatusData(res.data.status);
      const tz = res.data.status.timezone;
      const eventTime = res.data.event?.eventTime;
      const serverMs = new Date(res.data.status.serverTime).getTime();
      serverOffsetRef.current = serverMs - Date.now();
      setNowMs(serverMs);
      setNote('');

      const msg =
        type === 'check-in'
          ? `Checked in at ${formatTimeInTz(eventTime, tz)} (Server Time). Attendance record locked & immutable.`
          : `Checked out at ${formatTimeInTz(eventTime, tz)} (Server Time). Total shift: ${res.data.status.activeSession?.elapsedFormatted || 'recorded'}.`;
      setConfirmation(msg);
      onNotify?.('success', type === 'check-in' ? 'Checked In' : 'Checked Out', msg);
    } else {
      setError(res.error || `Failed to submit ${type}.`);
      onNotify?.('error', 'Attendance Rejected', res.error || 'Submission failed.');
      await loadStatus();
    }

    setSubmitting(false);
  };

  const tz = statusData?.timezone || 'Asia/Kolkata';
  const session = statusData?.activeSession;
  const liveElapsedMs =
    statusData?.status === 'checked_in' && session?.checkInTime
      ? Math.max(0, nowMs - new Date(session.checkInTime).getTime())
      : (session?.workedMinutes ?? 0) * 60000;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: '820px', margin: '0 auto', width: '100%' }}>
      {/* Live Server Clock Hero Card */}
      <div
        className="card"
        style={{
          textAlign: 'center',
          padding: '2rem 1.25rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.85rem',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.75rem',
            fontWeight: 700,
            padding: '0.25rem 0.75rem',
            borderRadius: '999px',
            background:
              statusData?.status === 'checked_in'
                ? 'var(--info-bg)'
                : statusData?.status === 'checked_out'
                  ? 'var(--success-bg)'
                  : 'var(--bg-card-light)',
            color:
              statusData?.status === 'checked_in'
                ? 'var(--info)'
                : statusData?.status === 'checked_out'
                  ? 'var(--success)'
                  : 'var(--text-secondary)',
            border: `1px solid ${
              statusData?.status === 'checked_in'
                ? 'var(--info-border)'
                : statusData?.status === 'checked_out'
                  ? 'var(--success-border)'
                  : 'var(--border-color)'
            }`,
          }}
        >
          <Clock size={13} />
          <span>
            {loading
              ? 'Syncing with server...'
              : statusData?.status === 'checked_in'
                ? session?.isOvernightOpen
                  ? 'Currently Working (Overnight Shift Active)'
                  : 'Currently Working'
                : statusData?.status === 'checked_out'
                  ? 'Shift Completed Today'
                  : 'Not Checked In Yet'}
          </span>
        </div>

        <div
          className="font-mono"
          style={{
            fontSize: 'clamp(2rem, 6vw, 3.1rem)',
            fontWeight: 800,
            letterSpacing: '-0.02em',
            color: 'var(--text-primary)',
            lineHeight: 1.1,
          }}
        >
          {formatClockInTz(new Date(nowMs), tz)}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <Calendar size={14} /> {statusData?.todayDate || '—'}
          </span>
          <span>•</span>
          <span>{tz} (Server Time)</span>
          {statusData?.settings && (
            <>
              <span>•</span>
              <span>
                Shift: {statusData.settings.workdayStart} – {statusData.settings.workdayEnd}
              </span>
            </>
          )}
        </div>

        {/* Optional Note */}
        {(statusData?.canCheckIn || statusData?.canCheckOut) && (
          <div style={{ width: '100%', maxWidth: '460px', marginTop: '0.5rem', textAlign: 'left' }}>
            <label className="form-label" htmlFor="att-note-input">
              Optional Note (max 300 chars)
            </label>
            <input
              id="att-note-input"
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                statusData?.canCheckIn
                  ? 'e.g., Working from office / remote...'
                  : 'e.g., Completed client deliverables...'
              }
              className="form-input"
              disabled={submitting}
            />
          </div>
        )}

        {/* Primary Action Buttons */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '0.75rem',
            width: '100%',
            maxWidth: '460px',
            marginTop: '0.4rem',
          }}
        >
          <button
            type="button"
            className="btn btn-primary btn-lg"
            style={{ width: '100%', height: '50px', fontSize: '0.95rem', touchAction: 'manipulation' }}
            disabled={loading || submitting || !statusData?.canCheckIn}
            onClick={() => handleAction('check-in')}
          >
            <LogIn size={18} />
            <span>{submitting && statusData?.canCheckIn ? 'Recording...' : 'Check In'}</span>
          </button>

          <button
            type="button"
            className="btn btn-danger btn-lg"
            style={{ width: '100%', height: '50px', fontSize: '0.95rem', touchAction: 'manipulation' }}
            disabled={loading || submitting || !statusData?.canCheckOut}
            onClick={() => handleAction('check-out')}
          >
            <LogOut size={18} />
            <span>{submitting && statusData?.canCheckOut ? 'Recording...' : 'Check Out'}</span>
          </button>
        </div>

        {/* Refresh button */}
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={loadStatus}
          disabled={loading || submitting}
          style={{ marginTop: '0.2rem' }}
        >
          <RefreshCw size={13} />
          <span>Sync Server Status</span>
        </button>
      </div>

      {/* Confirmation Banner */}
      {confirmation && (
        <div
          className="card"
          style={{
            borderColor: 'var(--success-border)',
            background: 'var(--success-bg)',
            color: 'var(--success)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.65rem',
          }}
        >
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
          <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{confirmation}</div>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div
          className="card"
          style={{
            borderColor: 'var(--danger-border)',
            background: 'var(--danger-bg)',
            color: 'var(--danger)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.65rem',
          }}
        >
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
          <div style={{ fontSize: '0.85rem' }}>{error}</div>
        </div>
      )}

      {/* Today's / Active Session Summary */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.85rem',
        }}
      >
        <div className="card">
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Check-In Time
          </div>
          <div className="font-mono" style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: '0.35rem', color: 'var(--text-primary)' }}>
            {session?.checkInTime ? formatTimeInTz(session.checkInTime, tz) : '—'}
          </div>
          {session?.checkInTime && (
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              {formatDateTimeInTz(session.checkInTime, tz)}
            </div>
          )}
          {session?.isLate && (
            <div style={{ fontSize: '0.72rem', color: 'var(--warning)', fontWeight: 600, marginTop: '0.3rem' }}>
              Late arrival (+{session.lateByMinutes} min)
            </div>
          )}
        </div>

        <div className="card">
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Check-Out Time
          </div>
          <div className="font-mono" style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: '0.35rem', color: 'var(--text-primary)' }}>
            {session?.checkOutTime ? formatTimeInTz(session.checkOutTime, tz) : '—'}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            {session?.isOvernightOpen
              ? `Started on ${session.sessionDate} (overnight)`
              : session?.isOvernight
                ? 'Overnight shift completed'
                : session?.checkOutTime
                  ? formatDateTimeInTz(session.checkOutTime, tz)
                  : statusData?.status === 'checked_in'
                    ? 'Pending check-out'
                    : 'Not recorded'}
          </div>
          {(session?.isOvernightOpen || session?.isOvernight) && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', color: '#a78bfa', fontWeight: 600, marginTop: '0.3rem' }}>
              <Moon size={12} /> Overnight Shift
            </div>
          )}
        </div>

        <div className="card">
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Total Working Hours
          </div>
          <div className="font-mono" style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: '0.35rem', color: 'var(--text-primary)' }}>
            {session ? formatElapsedDuration(liveElapsedMs) : '00:00:00'}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            {statusData?.status === 'checked_in' ? 'Counting live' : session ? 'Final recorded duration' : 'No shift started'}
          </div>
        </div>
      </div>

      {/* Immutability Notice */}
      <div
        className="card"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          background: 'var(--bg-card-light)',
          padding: '0.85rem 1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          <ShieldCheck size={17} color="var(--success)" style={{ flexShrink: 0 }} />
          <span>
            Every submission uses a <strong>server-generated timestamp</strong> and is permanently stored as an
            append-only record. If you need an adjustment, submit a correction request.
          </span>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('history')}>
            View History
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('corrections')}>
            Request Correction
          </button>
        </div>
      </div>
    </div>
  );
};
