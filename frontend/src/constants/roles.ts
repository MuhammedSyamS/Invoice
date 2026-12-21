import type { UserRole } from '../types/invoice';

export interface RoleDefinition {
  value: UserRole;
  label: string;
  shortLabel: string;
  description: string;
  selectableOnSignup: boolean;
  bg: string;
  color: string;
  border: string;
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    value: 'Owner',
    label: 'Workspace Owner',
    shortLabel: 'Owner',
    description: 'Full access across billing, approvals, settings & team',
    selectableOnSignup: false,
    bg: 'rgba(245, 158, 11, 0.15)',
    color: '#f59e0b',
    border: 'rgba(245, 158, 11, 0.35)',
  },
  {
    value: 'Admin',
    label: 'Administrator',
    shortLabel: 'Admin',
    description: 'Billing, team & attendance management',
    selectableOnSignup: true,
    bg: 'rgba(99, 102, 241, 0.15)',
    color: '#818cf8',
    border: 'rgba(99, 102, 241, 0.35)',
  },
  {
    value: 'Accountant',
    label: 'Accountant',
    shortLabel: 'Accountant',
    description: 'Invoices, bills, expenses & tax reports',
    selectableOnSignup: true,
    bg: 'rgba(16, 185, 129, 0.15)',
    color: '#34d399',
    border: 'rgba(16, 185, 129, 0.35)',
  },
  {
    value: 'Designer',
    label: 'Designer (Employee)',
    shortLabel: 'Designer',
    description: 'Creative & design team employee — attendance & self-service',
    selectableOnSignup: true,
    bg: 'rgba(236, 72, 153, 0.15)',
    color: '#f472b6',
    border: 'rgba(236, 72, 153, 0.35)',
  },
  {
    value: 'Employee',
    label: 'Employee (Staff)',
    shortLabel: 'Employee',
    description: 'General staff member — attendance & self-service',
    selectableOnSignup: true,
    bg: 'rgba(59, 130, 246, 0.15)',
    color: '#60a5fa',
    border: 'rgba(59, 130, 246, 0.35)',
  },
  {
    value: 'Viewer',
    label: 'Viewer (Read-Only)',
    shortLabel: 'Viewer',
    description: 'Read-only access to reports & own attendance',
    selectableOnSignup: true,
    bg: 'rgba(148, 163, 184, 0.15)',
    color: '#94a3b8',
    border: 'rgba(148, 163, 184, 0.35)',
  },
];

export const ASSIGNABLE_ROLES = ROLE_DEFINITIONS.filter((r) => r.selectableOnSignup);

export const getRoleDefinition = (role?: string): RoleDefinition => {
  const found = ROLE_DEFINITIONS.find((r) => r.value.toLowerCase() === String(role || '').toLowerCase());
  return (
    found || {
      value: (role || 'Employee') as UserRole,
      label: role || 'Employee',
      shortLabel: role || 'Employee',
      description: 'Team member',
      selectableOnSignup: false,
      bg: 'var(--bg-card-light)',
      color: 'var(--text-secondary)',
      border: 'var(--border-color)',
    }
  );
};
