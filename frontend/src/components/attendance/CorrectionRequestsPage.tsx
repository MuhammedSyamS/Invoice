import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  RefreshCw,
  AlertCircle,
  Check,
  X,
  ShieldCheck,
  History,
} from 'lucide-react';
import { attendanceApi } from '../../services/attendanceApi';
import type {
  AttendanceAuditItem,
  AttendanceCorrectionRequestItem,
  AttendanceSessionRecord,
  CorrectionRequestType,
} from '../../types/attendance';
import {
  CORRECTION_TYPE_LABELS,
  formatDateTimeInTz,
  getStatusBadgeStyle,
  getTodayDateStr,
} from './attendanceHelpers';

interface CorrectionRequestsPageProps {
  isAdmin: boolean;
  prefillSession?: AttendanceSessionRecord | null;
  onClearPrefill?: () => void;
  onNotify?: (type: 'success' | 'error' | 'info', title: string, message: string) => void;
}

export const CorrectionRequestsPage: React.FC<CorrectionRequestsPageProps> = ({
  isAdmin,
  prefillSession,
  onClearPrefill,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState('all');
  const [requests, setRequests] = useState<AttendanceCorrectionRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create Request Modal
  const [showCreate, setShowCreate] = useState(false);
  const [sessionDate, setSessionDate] = useState(getTodayDateStr());
  const [requestType, setRequestType] = useState<CorrectionRequestType>('MISSED_CHECK_OUT');
  const [requestedCheckInTime, setRequestedCheckInTime] = useState('');
  const [requestedCheckOutTime, setRequestedCheckOutTime] = useState('');
  const [originalEventId, setOriginalEventId] = useState<string | undefined>(undefined);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Decision Modal (Admin)
  const [decisionTarget, setDecisionTarget] = useState<{
    req: AttendanceCorrectionRequestItem;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [deciding, setDeciding] = useState(false);

  // Audit Log Drawer (Admin)
  const [showAudit, setShowAudit] = useState(false);
  const [auditEvents, setAuditEvents] = useState<AttendanceAuditItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await attendanceApi.listCorrections({ status: statusFilter === 'all' ? undefined : statusFilter });
    if (res.success && res.data) {
      setRequests(res.data);
    } else {
      setError(res.error || 'Failed to load correction requests.');
    }
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  // Open prefilled modal if navigated from History
  useEffect(() => {
    if (prefillSession) {
      setSessionDate(prefillSession.sessionDate);
      setOriginalEventId(prefillSession.checkInEventId || undefined);
      setRequestType(prefillSession.checkOutTime ? 'WRONG_TIME' : 'MISSED_CHECK_OUT');
      setRequestedCheckInTime('');
      setRequestedCheckOutTime('');
      setReason('');
      setFormError(null);
      setShowCreate(true);
      onClearPrefill?.();
    }
  }, [prefillSession, onClearPrefill]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (reason.trim().length < 5) {
      setFormError('Please provide a clear reason (at least 5 characters).');
      return;
    }
    setSubmitting(true);
    const res = await attendanceApi.createCorrection({
      sessionDate,
      requestType,
      originalEventId,
      requestedCheckInTime: requestedCheckInTime ? new Date(requestedCheckInTime).toISOString() : undefined,
      requestedCheckOutTime: requestedCheckOutTime ? new Date(requestedCheckOutTime).toISOString() : undefined,
      reason: reason.trim(),
    });
    if (res.success) {
      setShowCreate(false);
      setReason('');
      setOriginalEventId(undefined);
      onNotify?.('success', 'Request Submitted', 'Correction request created. Original event remains unchanged.');
      await loadRequests();
    } else {
      setFormError(res.error || 'Failed to submit request.');
    }
    setSubmitting(false);
  };

  const handleDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    setDeciding(true);
    const res = await attendanceApi.decideCorrection(decisionTarget.req.id, {
      decision: decisionTarget.decision,
      reviewNote: reviewNote.trim() || undefined,
    });
    if (res.success) {
      onNotify?.(
        'success',
        `Request ${decisionTarget.decision === 'approved' ? 'Approved' : 'Rejected'}`,
        'Audit record appended. Original attendance event was not modified.'
      );
      setDecisionTarget(null);
      setReviewNote('');
      await loadRequests();
    } else {
      onNotify?.('error', 'Decision Failed', res.error || 'Could not process decision.');
    }
    setDeciding(false);
  };

  const openAuditDrawer = async () => {
    setShowAudit(true);
    setAuditLoading(true);
    const res = await attendanceApi.listAuditEvents({ limit: 80 });
    if (res.success && res.data) {
      setAuditEvents(res.data);
    }
    setAuditLoading(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Toolbar */}
      <div
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          padding: '0.9rem 1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-outline'}`}
              style={{ textTransform: 'capitalize' }}
            >
              {st}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {isAdmin && (
            <button type="button" className="btn btn-outline btn-sm" onClick={openAuditDrawer}>
              <History size={14} />
              <span>Audit Log</span>
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadRequests} disabled={loading}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setOriginalEventId(undefined);
              setFormError(null);
              setShowCreate(true);
            }}
          >
            <Plus size={14} />
            <span>New Correction Request</span>
          </button>
        </div>
      </div>

      {/* Policy Notice */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', background: 'var(--bg-card-light)', padding: '0.8rem 1rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
        <ShieldCheck size={16} color="var(--success)" style={{ flexShrink: 0 }} />
        <span>
          Approving or rejecting a correction request creates a <strong>new audit record</strong>. Original{' '}
          <code>attendance_events</code> entries are strictly append-only and never modified or deleted.
        </span>
      </div>

      {error && (
        <div className="card" style={{ borderColor: 'var(--danger-border)', background: 'var(--danger-bg)', color: 'var(--danger)', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <AlertCircle size={16} />
          <span style={{ fontSize: '0.85rem' }}>{error}</span>
        </div>
      )}

      {/* Requests Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Shift Date</th>
                <th>Type</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Review Info</th>
                {isAdmin && <th>Decision</th>}
              </tr>
            </thead>
            <tbody>
              {loading && requests.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    Loading correction requests...
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    No correction requests found.
                  </td>
                </tr>
              ) : (
                requests.map((r) => {
                  const badge = getStatusBadgeStyle(r.status);
                  return (
                    <tr key={r.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{r.employeeName}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{r.employeeEmail}</div>
                      </td>
                      <td className="font-mono">{r.sessionDate}</td>
                      <td style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                        {CORRECTION_TYPE_LABELS[r.requestType] || r.requestType}
                      </td>
                      <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', maxWidth: '250px' }}>{r.reason}</td>
                      <td>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.18rem 0.55rem', borderRadius: '999px', background: badge.bg, color: badge.color, border: `1px solid ${badge.border}` }}>
                          {badge.label}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.74rem', color: 'var(--text-muted)', maxWidth: '200px' }}>
                        {r.reviewedBy?.name ? (
                          <div>
                            <div style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{r.reviewedBy.name}</div>
                            {r.reviewNote && <div>{r.reviewNote}</div>}
                          </div>
                        ) : (
                          'Awaiting review'
                        )}
                      </td>
                      {isAdmin && (
                        <td>
                          {r.status === 'pending' ? (
                            <div style={{ display: 'flex', gap: '0.35rem' }}>
                              <button
                                type="button"
                                className="btn btn-success btn-sm"
                                onClick={() => {
                                  setReviewNote('');
                                  setDecisionTarget({ req: r, decision: 'approved' });
                                }}
                              >
                                <Check size={13} />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => {
                                  setReviewNote('');
                                  setDecisionTarget({ req: r, decision: 'rejected' });
                                }}
                              >
                                <X size={13} />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Decided</span>
                          )}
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

      {/* Create Correction Request Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal-content" style={{ maxWidth: '500px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 className="section-title">Submit Correction Request</h3>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Creates a separate request; original event stays untouched</p>
              </div>
              <button type="button" className="btn-icon" onClick={() => setShowCreate(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSubmitRequest} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="corr-date">Shift Date</label>
                  <input id="corr-date" type="date" required value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} className="form-input" />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="corr-type">Request Type</label>
                  <select id="corr-type" value={requestType} onChange={(e) => setRequestType(e.target.value as CorrectionRequestType)} className="form-select">
                    {Object.entries(CORRECTION_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="corr-in">Requested Check-In (Optional)</label>
                  <input id="corr-in" type="datetime-local" value={requestedCheckInTime} onChange={(e) => setRequestedCheckInTime(e.target.value)} className="form-input" />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="corr-out">Requested Check-Out (Optional)</label>
                  <input id="corr-out" type="datetime-local" value={requestedCheckOutTime} onChange={(e) => setRequestedCheckOutTime(e.target.value)} className="form-input" />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="corr-reason">Reason</label>
                <textarea
                  id="corr-reason"
                  required
                  minLength={5}
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain why this attendance correction is needed..."
                  className="form-textarea"
                />
              </div>

              {formError && <div style={{ fontSize: '0.8rem', color: 'var(--danger)' }}>{formError}</div>}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Decision Modal */}
      {decisionTarget && (
        <div className="modal-overlay" onClick={() => setDecisionTarget(null)}>
          <div className="modal-content" style={{ maxWidth: '460px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <h3 className="section-title">
                {decisionTarget.decision === 'approved' ? 'Approve Correction Request' : 'Reject Correction Request'}
              </h3>
              <button type="button" className="btn-icon" onClick={() => setDecisionTarget(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.85rem' }}>
              <strong>{decisionTarget.req.employeeName}</strong> — {decisionTarget.req.sessionDate} (
              {CORRECTION_TYPE_LABELS[decisionTarget.req.requestType]})
            </p>
            <form onSubmit={handleDecisionSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="dec-note">Review Note (Optional)</label>
                <textarea
                  id="dec-note"
                  maxLength={500}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Add an audit note explaining your decision..."
                  className="form-textarea"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setDecisionTarget(null)}>Cancel</button>
                <button
                  type="submit"
                  className={`btn ${decisionTarget.decision === 'approved' ? 'btn-success' : 'btn-danger'}`}
                  disabled={deciding}
                >
                  {deciding ? 'Saving...' : decisionTarget.decision === 'approved' ? 'Confirm Approve' : 'Confirm Reject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Audit Trail Modal */}
      {showAudit && (
        <div className="modal-overlay" onClick={() => setShowAudit(false)}>
          <div className="modal-content" style={{ maxWidth: '820px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
              <div>
                <h3 className="section-title">Attendance Audit Events</h3>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Immutable append-only audit trail</p>
              </div>
              <button type="button" className="btn-icon" onClick={() => setShowAudit(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            {auditLoading ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading audit events...</div>
            ) : auditEvents.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>No audit events yet.</div>
            ) : (
              <div className="table-container" style={{ maxHeight: '420px', overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Action</th>
                      <th>Actor</th>
                      <th>Shift Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditEvents.map((ev) => (
                      <tr key={ev.id}>
                        <td className="font-mono" style={{ fontSize: '0.74rem' }}>{formatDateTimeInTz(ev.createdAt)}</td>
                        <td className="font-mono" style={{ fontSize: '0.74rem', fontWeight: 600 }}>{ev.action}</td>
                        <td style={{ fontSize: '0.78rem' }}>{ev.actor.name} ({ev.actor.role})</td>
                        <td className="font-mono" style={{ fontSize: '0.74rem' }}>{ev.sessionDate || '—'}</td>
                        <td style={{ fontSize: '0.74rem', fontWeight: 600 }}>{ev.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
