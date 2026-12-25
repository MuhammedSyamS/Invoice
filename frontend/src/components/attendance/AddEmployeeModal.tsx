import React, { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { attendanceApi } from '../../services/attendanceApi';
import { ROLE_GROUPS } from '../../constants/roles';

interface AddEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (employee: { id: string; name: string; email: string; role: string; departmentName: string }) => void;
}

export const AddEmployeeModal: React.FC<AddEmployeeModalProps> = ({ isOpen, onClose, onCreated }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Graphic Designer');
  const [departmentName, setDepartmentName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Employee full name is required (min 2 characters).');
      return;
    }
    if (password.length < 6) {
      setError('Initial password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    const res = await attendanceApi.createEmployee({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
      role,
      departmentName: departmentName.trim(),
    });
    setSubmitting(false);

    if (res.success && res.data) {
      const created = res.data;
      setName('');
      setEmail('');
      setRole('Graphic Designer');
      setDepartmentName('');
      setPassword('');
      onCreated(created);
      onClose();
    } else {
      setError(res.error || 'Failed to add employee.');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: '480px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div>
            <h3 className="section-title">Add Employee</h3>
            <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              Creates an approved account with bcrypt-hashed password in MongoDB
            </p>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="shared-add-emp-name">Full Name *</label>
            <input
              id="shared-add-emp-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Aarav Nair"
              className="form-input"
              autoFocus
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="shared-add-emp-email">Work Email *</label>
            <input
              id="shared-add-emp-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="designer@company.com"
              className="form-input"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="shared-add-emp-role">Role / Designation *</label>
              <select
                id="shared-add-emp-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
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
              <label className="form-label" htmlFor="shared-add-emp-dept">Team / Label</label>
              <input
                id="shared-add-emp-dept"
                type="text"
                value={departmentName}
                onChange={(e) => setDepartmentName(e.target.value)}
                placeholder="e.g. Design Studio"
                className="form-input"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="shared-add-emp-pass">Initial Password * (bcrypt-hashed)</label>
            <input
              id="shared-add-emp-pass"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="form-input"
            />
          </div>

          {error && <div style={{ fontSize: '0.8rem', color: 'var(--danger)' }}>{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <UserPlus size={14} />
              <span>{submitting ? 'Adding...' : 'Add Employee'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
