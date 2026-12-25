import type { UserRole } from '../types/invoice';

export interface RoleDefinition {
  value: UserRole;
  label: string;
  shortLabel: string;
  description: string;
  group: 'access' | 'designation' | 'intern';
  selectableOnSignup: boolean;
  bg: string;
  color: string;
  border: string;
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  // Access / Platform Roles
  {
    value: 'Owner',
    label: 'Workspace Owner',
    shortLabel: 'Owner',
    description: 'Full access across billing, approvals, settings & team',
    group: 'access',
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
    group: 'access',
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
    group: 'access',
    selectableOnSignup: true,
    bg: 'rgba(16, 185, 129, 0.15)',
    color: '#34d399',
    border: 'rgba(16, 185, 129, 0.35)',
  },
  {
    value: 'Viewer',
    label: 'Viewer (Read-Only)',
    shortLabel: 'Viewer',
    description: 'Read-only access to reports & own attendance',
    group: 'access',
    selectableOnSignup: true,
    bg: 'rgba(148, 163, 184, 0.15)',
    color: '#94a3b8',
    border: 'rgba(148, 163, 184, 0.35)',
  },

  // Team Designations (Full-Time / Employees)
  {
    value: 'Founder',
    label: 'Founder',
    shortLabel: 'Founder',
    description: 'Agency leadership & executive team',
    group: 'designation',
    selectableOnSignup: true,
    bg: 'rgba(234, 179, 8, 0.16)',
    color: '#facc15',
    border: 'rgba(234, 179, 8, 0.38)',
  },
  {
    value: 'HR',
    label: 'HR',
    shortLabel: 'HR',
    description: 'Human resources, hiring & employee coordination',
    group: 'designation',
    selectableOnSignup: true,
    bg: 'rgba(20, 184, 166, 0.15)',
    color: '#2dd4bf',
    border: 'rgba(20, 184, 166, 0.35)',
  },
  {
    value: 'Developer',
    label: 'Developer',
    shortLabel: 'Developer',
    description: 'Software, web & technical engineering team',
    group: 'designation',
    selectableOnSignup: true,
    bg: 'rgba(59, 130, 246, 0.15)',
    color: '#60a5fa',
    border: 'rgba(59, 130, 246, 0.35)',
  },
  {
    value: 'Script Writer',
    label: 'Script Writer',
    shortLabel: 'Script Writer',
    description: 'Content strategy, copywriting & script writing',
    group: 'designation',
    selectableOnSignup: true,
    bg: 'rgba(168, 85, 247, 0.15)',
    color: '#c084fc',
    border: 'rgba(168, 85, 247, 0.35)',
  },
  {
    value: 'Video Editor',
    label: 'Video Editor',
    shortLabel: 'Video Editor',
    description: 'Video production, reels & post-editing team',
    group: 'designation',
    selectableOnSignup: true,
    bg: 'rgba(249, 115, 22, 0.15)',
    color: '#fb923c',
    border: 'rgba(249, 115, 22, 0.35)',
  },
  {
    value: 'Graphic Designer',
    label: 'Graphic Designer',
    shortLabel: 'Graphic Designer',
    description: 'Branding, creatives & visual design team',
    group: 'designation',
    selectableOnSignup: true,
    bg: 'rgba(236, 72, 153, 0.15)',
    color: '#f472b6',
    border: 'rgba(236, 72, 153, 0.35)',
  },
  {
    value: 'Performance Marketing',
    label: 'Performance Marketing',
    shortLabel: 'Perf. Marketing',
    description: 'Paid ads, funnels, analytics & ROAS team',
    group: 'designation',
    selectableOnSignup: true,
    bg: 'rgba(34, 197, 94, 0.15)',
    color: '#4ade80',
    border: 'rgba(34, 197, 94, 0.35)',
  },
  {
    value: 'Designer',
    label: 'Designer',
    shortLabel: 'Designer',
    description: 'Creative & design team employee',
    group: 'designation',
    selectableOnSignup: true,
    bg: 'rgba(236, 72, 153, 0.12)',
    color: '#f472b6',
    border: 'rgba(236, 72, 153, 0.3)',
  },
  {
    value: 'Employee',
    label: 'Employee (General)',
    shortLabel: 'Employee',
    description: 'General staff member — attendance & self-service',
    group: 'designation',
    selectableOnSignup: true,
    bg: 'rgba(59, 130, 246, 0.12)',
    color: '#60a5fa',
    border: 'rgba(59, 130, 246, 0.3)',
  },

  // Intern Designations
  {
    value: 'Developer Intern',
    label: 'Developer Intern',
    shortLabel: 'Dev Intern',
    description: 'Engineering & development internship',
    group: 'intern',
    selectableOnSignup: true,
    bg: 'rgba(56, 189, 248, 0.14)',
    color: '#38bdf8',
    border: 'rgba(56, 189, 248, 0.32)',
  },
  {
    value: 'HR Intern',
    label: 'HR Intern',
    shortLabel: 'HR Intern',
    description: 'Human resources internship',
    group: 'intern',
    selectableOnSignup: true,
    bg: 'rgba(45, 212, 191, 0.14)',
    color: '#5eead4',
    border: 'rgba(45, 212, 191, 0.32)',
  },
  {
    value: 'Script Writer Intern',
    label: 'Script Writer Intern',
    shortLabel: 'Script Intern',
    description: 'Copywriting & script writing internship',
    group: 'intern',
    selectableOnSignup: true,
    bg: 'rgba(192, 132, 252, 0.14)',
    color: '#d8b4fe',
    border: 'rgba(192, 132, 252, 0.32)',
  },
  {
    value: 'Video Editor Intern',
    label: 'Video Editor Intern',
    shortLabel: 'Video Intern',
    description: 'Video editing & post-production internship',
    group: 'intern',
    selectableOnSignup: true,
    bg: 'rgba(251, 146, 60, 0.14)',
    color: '#fdba74',
    border: 'rgba(251, 146, 60, 0.32)',
  },
  {
    value: 'Graphic Designer Intern',
    label: 'Graphic Designer Intern',
    shortLabel: 'Design Intern',
    description: 'Graphic & visual design internship',
    group: 'intern',
    selectableOnSignup: true,
    bg: 'rgba(244, 114, 182, 0.14)',
    color: '#f9a8d4',
    border: 'rgba(244, 114, 182, 0.32)',
  },
  {
    value: 'Performance Marketing Intern',
    label: 'Performance Marketing Intern',
    shortLabel: 'Perf. Mktg Intern',
    description: 'Performance marketing & ads internship',
    group: 'intern',
    selectableOnSignup: true,
    bg: 'rgba(74, 222, 128, 0.14)',
    color: '#86efac',
    border: 'rgba(74, 222, 128, 0.32)',
  },
  {
    value: 'Intern',
    label: 'Intern (General)',
    shortLabel: 'Intern',
    description: 'General intern — attendance & self-service',
    group: 'intern',
    selectableOnSignup: true,
    bg: 'rgba(148, 163, 184, 0.14)',
    color: '#cbd5e1',
    border: 'rgba(148, 163, 184, 0.32)',
  },
];

export const ASSIGNABLE_ROLES = ROLE_DEFINITIONS.filter((r) => r.selectableOnSignup);

export const ROLE_GROUPS: Array<{ key: RoleDefinition['group']; label: string; items: RoleDefinition[] }> = [
  { key: 'designation', label: 'Team Designations', items: ASSIGNABLE_ROLES.filter((r) => r.group === 'designation') },
  { key: 'intern', label: 'Interns', items: ASSIGNABLE_ROLES.filter((r) => r.group === 'intern') },
  { key: 'access', label: 'Admin & Access Roles', items: ASSIGNABLE_ROLES.filter((r) => r.group === 'access') },
];

export const getRoleDefinition = (role?: string): RoleDefinition => {
  const found = ROLE_DEFINITIONS.find((r) => r.value.toLowerCase() === String(role || '').toLowerCase());
  return (
    found || {
      value: (role || 'Employee') as UserRole,
      label: role || 'Employee',
      shortLabel: role || 'Employee',
      description: 'Team member',
      group: 'designation',
      selectableOnSignup: false,
      bg: 'var(--bg-card-light)',
      color: 'var(--text-secondary)',
      border: 'var(--border-color)',
    }
  );
};
