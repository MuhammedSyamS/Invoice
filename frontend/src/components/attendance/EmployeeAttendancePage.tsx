import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  AlertCircle,
  Eye,
  X,
  Moon,
  ShieldCheck,
  UserPlus,
  Edit2,
  ClipboardCheck,
  CheckCircle2,
} from 'lucide-react';
import { attendanceApi } from '../../services/attendanceApi';
import type {
  AttendanceEmployeeOption,
  AttendanceEmployeesResponse,
  AttendanceHistoryResponse,
  AttendanceSessionRecord,
} from '../../types/attendance';
import { formatTimeInTz, getCurrentMonthStr, getStatusBadgeStyle, getTodayDateStr } from './attendanceHelpers';
import { ROLE_GROUPS, ROLE_DEFINITIONS, getRoleDefinition } from '../../constants/roles';

interface EmployeeAttendancePageProps {
  refreshKey?: number;
  onNotify?: (type: 'success' | 'error' | 'info', title: string, message: string) => void;
}

export const EmployeeAttendancePage: React.FC<EmployeeAttendancePageProps> = ({ refreshKey = 0, onNotify }) => {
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
  const [banner, setBanner] = useState<string | null>(null);

  // Drill-down History Modal
  const [selectedEmp, setSelectedEmp] = useState<{ id: string; name: string; email: string } | null>(null);
  const [empHistory, setEmpHistory] = useState<AttendanceHistoryResponse | null>(null);
  const [empHistoryLoading, setEmpHistoryLoading] = useState(false);

  // Add Employee Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addName, setAddName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addRole, setAddRole] = useState('Graphic Designer');
  const [addDept, setAddDept] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // Edit Employee Modal
  const [editingEmp, setEditingEmp] = useState<AttendanceEmployeeOption | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('Designer');
  const [editDept, setEditDept] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Admin Mark Attendance Modal
  const [showMarkModal, setShowMarkModal] = useState(false);
  const [markUserId, setMarkUserId] = useState('');
  const [markMode, setMarkMode] = useState<'CHECK_IN' | 'CHECK_OUT' | 'MARK_PRESENT'>('CHECK_IN');
  const [markDate, setMarkDate] = useState(getTodayDateStr());
  const [markCheckInTime, setMarkCheckInTime] = useState('');
  const [markCheckOutTime, setMarkCheckOutTime] = useState('');
  const [markNote, setMarkNote] = useState('');
  const [markError, setMarkError] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);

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
  }, [loadEmployees, refreshKey]);

  const openEmployeeHistory = async (record: AttendanceSessionRecord) => {
    setSelectedEmp({ id: record.userId, name: record.employeeName, email: record.employeeEmail });
    setEmpHistory(null);
    setEmpHistoryLoading(true);
    const res = await attendanceApi.getEmployeeHistory(record.userId, {
      month: filterMode === 'month' ? month : date.slice(0, 7),
    });
    if (res.success && res.data) {
      setEmpHistory(res.data);
    }
    setEmpHistoryLoading(false);
  };

  const openAddEmployee = () => {
    setAddName('');
    setAddEmail('');
    setAddRole('Graphic Designer');
    setAddDept('');
    setAddPassword('');
    setAddError(null);
    setShowAddModal(true);
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (addName.trim().length < 2) {
      setAddError('Employee full name is required.');
      return;
    }
    if (addPassword.length < 6) {
      setAddError('Initial password must be at least 6 characters.');
      return;
    }
    setAdding(true);
    const res = await attendanceApi.createEmployee({
      name: addName.trim(),
      email: addEmail.trim().toLowerCase(),
      password: addPassword,
      role: addRole,
      departmentName: addDept.trim(),
    });
    if (res.success && res.data) {
      const msg = `Added ${res.data.name} (${res.data.role}) with bcrypt-hashed password.`;
      setBanner(msg);
      onNotify?.('success', 'Employee Added', msg);
      setShowAddModal(false);
      await loadEmployees();
    } else {
      setAddError(res.error || 'Failed to add employee.');
    }
    setAdding(false);
  };

  const openEditEmployee = (record: AttendanceSessionRecord) => {
    setEditingEmp({
      id: record.userId,
      name: record.employeeName,
      email: record.employeeEmail,
      role: record.employeeRole,
      departmentName: record.departmentName || '',
    });
    setEditName(record.employeeName);
    setEditRole(record.employeeRole || 'Employee');
    setEditDept(record.departmentName || '');
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmp) return;
    setEditError(null);
    if (editName.trim().length < 2) {
      setEditError('Employee name must be at least 2 characters.');
      return;
    }
    setSavingEdit(true);
    const res = await attendanceApi.updateEmployee(editingEmp.id, {
      name: editName.trim(),
      role: editingEmp.role === 'Owner' ? undefined : editRole,
      departmentName: editDept.trim(),
    });
    if (res.success && res.data) {
      const msg = `Updated ${res.data.name} (${res.data.role}).`;
      setBanner(msg);
      onNotify?.('success', 'Employee Updated', msg);
      setEditingEmp(null);
      await loadEmployees();
    } else {
      setEditError(res.error || 'Failed to update employee.');
    }
    setSavingEdit(false);
  };

  const openMarkModal = (record?: AttendanceSessionRecord) => {
    const fallbackEmpId = record?.userId || data?.employees?.[0]?.id || '';
    setMarkUserId(fallbackEmpId);
    if (record?.isOpen) {
      setMarkMode('CHECK_OUT');
    } else if (record?.checkOutTime) {
      setMarkMode('MARK_PRESENT');
    } else {
      setMarkMode('CHECK_IN');
    }
    setMarkDate(record?.sessionDate || (filterMode === 'date' ? date : getTodayDateStr()));
    setMarkCheckInTime('');
    setMarkCheckOutTime('');
    setMarkNote('');
    setMarkError(null);
    setShowMarkModal(true);
  };

  const handleMarkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMarkError(null);
    if (!markUserId) {
      setMarkError('Please select an employee.');
      return;
    }
    setMarking(true);
    const res = await attendanceApi.markEmployeeAttendance(markUserId, {
      mode: markMode,
      sessionDate: markMode === 'MARK_PRESENT' ? markDate : undefined,
      checkInTime: markMode === 'MARK_PRESENT' && markCheckInTime ? new Date(markCheckInTime).toISOString() : undefined,
      checkOutTime: markMode === 'MARK_PRESENT' && markCheckOutTime ? new Date(markCheckOutTime).toISOString() : undefined,
      note: markNote.trim() || undefined,
    });
    if (res.success) {
      const msg = res.message || 'Attendance marked successfully.';
      setBanner(msg);
      onNotify?.('success', 'Attendance Marked', msg);
      setShowMarkModal(false);
      await loadEmployees();
    } else {
      setMarkError(res.error || 'Failed to mark attendance.');
    }
    setMarking(false);
  };

  const tz = data?.timezone || 'Asia/Kolkata';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Action Header */}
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
        <div>
          <h3 className="section-title">Employees &amp; Attendance Control</h3>
          <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
            Add/edit employees (e.g. Designer, Employee), and mark attendance via append-only events &amp; audit-logged adjustments.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openMarkModal()}>
            <ClipboardCheck size={14} />
            <span>Mark Attendance</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAddEmployee}>
            <UserPlus size={14} />
            <span>Add Employee</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className="card"
          style={{
            borderColor: 'var(--success-border)',
            background: 'var(--success-bg)',
            color: 'var(--success)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
            padding: '0.75rem 1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem', fontWeight: 600 }}>
            <CheckCircle2 size={16} />
            <span>{banner}</span>
          </div>
          <button type="button" className="btn-icon" onClick={() => setBanner(null)} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', padding: '1rem' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))',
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

      {/* Employee Attendance Table (original events remain immutable — NO delete/overwrite of events) */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.9rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 className="section-title">Employee Attendance Roster</h3>
            <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
              {filterMode === 'date' ? `Showing roster for ${date}` : `Showing sessions in ${month}`} • {data?.records.length || 0} row(s) • Timezone: {tz}
            </p>
          </div>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.72rem', color: 'var(--success)', fontWeight: 600 }}>
            <ShieldCheck size={14} /> Append-Only Events Preserved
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
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    Loading employee attendance...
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
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {r.employeeEmail}
                            {r.departmentName ? ` • ${r.departmentName}` : ''}
                          </div>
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
                              <span style={{ fontSize: '0.68rem', color: '#a78bfa', fontWeight: 700 }}>Adjusted</span>
                            )}
                          </div>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-success btn-sm"
                              onClick={() => openMarkModal(r)}
                              title="Mark Check-In, Check-Out, or Manual Present"
                            >
                              <ClipboardCheck size={13} />
                              <span>Mark</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => openEditEmployee(r)}
                              title="Edit Employee Name, Role, or Team"
                            >
                              <Edit2 size={13} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openEmployeeHistory(r)}
                              title="View Attendance History"
                            >
                              <Eye size={13} />
                            </button>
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

      {/* Add Employee Modal */}
      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal-content" style={{ maxWidth: '480px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 className="section-title">Add Employee</h3>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Creates an approved account with bcrypt-hashed password
                </p>
              </div>
              <button type="button" className="btn-icon" onClick={() => setShowAddModal(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAddEmployee} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="add-emp-name">Full Name *</label>
                <input
                  id="add-emp-name"
                  type="text"
                  required
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder="e.g. Aarav Nair"
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="add-emp-email">Work Email *</label>
                <input
                  id="add-emp-email"
                  type="email"
                  required
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  placeholder="designer@company.com"
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="add-emp-role">Role / Designation *</label>
                  <select
                    id="add-emp-role"
                    value={addRole}
                    onChange={(e) => setAddRole(e.target.value)}
                    className="form-select"
                  >
                    {ROLE_GROUPS.map((group) => (
                      <optgroup key={group.key} label={group.label}>
                        {group.items.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="add-emp-dept">Team / Label</label>
                  <input
                    id="add-emp-dept"
                    type="text"
                    value={addDept}
                    onChange={(e) => setAddDept(e.target.value)}
                    placeholder="e.g. Design Studio"
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="add-emp-pass">Initial Password * (bcrypt-hashed in MongoDB)</label>
                <input
                  id="add-emp-pass"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={addPassword}
                  onChange={(e) => setAddPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="form-input"
                />
              </div>

              {addError && <div style={{ fontSize: '0.8rem', color: 'var(--danger)' }}>{addError}</div>}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={adding}>
                  <UserPlus size={14} />
                  <span>{adding ? 'Adding...' : 'Add Employee'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Employee Modal */}
      {editingEmp && (
        <div className="modal-overlay" onClick={() => setEditingEmp(null)}>
          <div className="modal-content" style={{ maxWidth: '460px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 className="section-title">Edit Employee</h3>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  {editingEmp.email} • Attendance history stays preserved
                </p>
              </div>
              <button type="button" className="btn-icon" onClick={() => setEditingEmp(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="edit-emp-name">Full Name *</label>
                <input
                  id="edit-emp-name"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="edit-emp-role">Role / Designation</label>
                {editingEmp.role === 'Owner' ? (
                  <input type="text" value="Workspace Owner (protected)" disabled className="form-input" />
                ) : (
                  <select
                    id="edit-emp-role"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                    className="form-select"
                  >
                    {ROLE_GROUPS.map((group) => (
                      <optgroup key={group.key} label={group.label}>
                        {group.items.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                )}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="edit-emp-dept">Team / Label</label>
                <input
                  id="edit-emp-dept"
                  type="text"
                  value={editDept}
                  onChange={(e) => setEditDept(e.target.value)}
                  placeholder="e.g. Design Studio"
                  className="form-input"
                />
              </div>

              {editError && <div style={{ fontSize: '0.8rem', color: 'var(--danger)' }}>{editError}</div>}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingEmp(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Mark Attendance Modal */}
      {showMarkModal && (
        <div className="modal-overlay" onClick={() => setShowMarkModal(false)}>
          <div className="modal-content" style={{ maxWidth: '500px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 className="section-title">Mark Employee Attendance</h3>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Append-only — records new event or approved adjustment without modifying old events
                </p>
              </div>
              <button type="button" className="btn-icon" onClick={() => setShowMarkModal(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleMarkSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="mark-emp">Employee *</label>
                <select
                  id="mark-emp"
                  required
                  value={markUserId}
                  onChange={(e) => setMarkUserId(e.target.value)}
                  className="form-select"
                >
                  <option value="">Select employee...</option>
                  {(data?.employees || []).map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="mark-mode">Action *</label>
                <select
                  id="mark-mode"
                  value={markMode}
                  onChange={(e) => setMarkMode(e.target.value as 'CHECK_IN' | 'CHECK_OUT' | 'MARK_PRESENT')}
                  className="form-select"
                >
                  <option value="CHECK_IN">Check In Now (server timestamp)</option>
                  <option value="CHECK_OUT">Check Out Now (server timestamp)</option>
                  <option value="MARK_PRESENT">Mark Present / Backdated Adjustment (specific date &amp; times)</option>
                </select>
              </div>

              {markMode === 'MARK_PRESENT' && (
                <>
                  <div className="form-group">
                    <label className="form-label" htmlFor="mark-date">Shift Date *</label>
                    <input
                      id="mark-date"
                      type="date"
                      required
                      value={markDate}
                      onChange={(e) => setMarkDate(e.target.value)}
                      className="form-input"
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div className="form-group">
                      <label className="form-label" htmlFor="mark-in">Check-In Time (optional)</label>
                      <input
                        id="mark-in"
                        type="datetime-local"
                        value={markCheckInTime}
                        onChange={(e) => setMarkCheckInTime(e.target.value)}
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="mark-out">Check-Out Time (optional)</label>
                      <input
                        id="mark-out"
                        type="datetime-local"
                        value={markCheckOutTime}
                        onChange={(e) => setMarkCheckOutTime(e.target.value)}
                        className="form-input"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="form-group">
                <label className="form-label" htmlFor="mark-note">Note / Reason (logged in audit trail)</label>
                <textarea
                  id="mark-note"
                  maxLength={220}
                  value={markNote}
                  onChange={(e) => setMarkNote(e.target.value)}
                  placeholder="e.g. On-site client shoot, marked by Admin..."
                  className="form-textarea"
                />
              </div>

              {markError && <div style={{ fontSize: '0.8rem', color: 'var(--danger)' }}>{markError}</div>}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowMarkModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={marking}>
                  <ClipboardCheck size={14} />
                  <span>{marking ? 'Saving...' : 'Submit Attendance'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
