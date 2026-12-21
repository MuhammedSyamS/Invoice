import React, { useState } from 'react';
import {
  LayoutDashboard,
  Clock,
  History,
  Users,
  FileSpreadsheet,
  FileWarning,
  ShieldCheck,
} from 'lucide-react';
import type { AuthUser } from '../../types/invoice';
import type { AttendanceSessionRecord, AttendanceSubPage } from '../../types/attendance';
import { AttendanceDashboardPage } from './AttendanceDashboardPage';
import { MarkAttendancePage } from './MarkAttendancePage';
import { AttendanceHistoryPage } from './AttendanceHistoryPage';
import { EmployeeAttendancePage } from './EmployeeAttendancePage';
import { MonthlyReportsPage } from './MonthlyReportsPage';
import { CorrectionRequestsPage } from './CorrectionRequestsPage';

interface AttendanceModuleProps {
  currentUser: AuthUser | null;
  onNotify?: (type: 'success' | 'error' | 'info', title: string, message: string) => void;
}

export const AttendanceModule: React.FC<AttendanceModuleProps> = ({ currentUser, onNotify }) => {
  const [activePage, setActivePage] = useState<AttendanceSubPage>('dashboard');
  const [prefillCorrectionSession, setPrefillCorrectionSession] = useState<AttendanceSessionRecord | null>(null);

  const isAdmin = currentUser?.role === 'Owner' || currentUser?.role === 'Admin';

  const tabs: Array<{ id: AttendanceSubPage; label: string; icon: React.ComponentType<{ size?: number }>; adminOnly?: boolean }> = [
    { id: 'dashboard', label: 'Attendance Dashboard', icon: LayoutDashboard },
    { id: 'mark', label: 'Mark Attendance', icon: Clock },
    { id: 'history', label: 'Attendance History', icon: History },
    { id: 'employees', label: 'Employee Attendance', icon: Users, adminOnly: true },
    { id: 'reports', label: 'Monthly Reports', icon: FileSpreadsheet },
    { id: 'corrections', label: 'Correction Requests', icon: FileWarning },
  ];

  const visibleTabs = tabs.filter((t) => !t.adminOnly || isAdmin);

  const handleRequestCorrection = (session: AttendanceSessionRecord) => {
    setPrefillCorrectionSession(session);
    setActivePage('corrections');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Clock size={24} color="var(--primary-color)" />
            <span>Attendance Management</span>
          </h1>
          <p className="page-subtitle">
            Append-only employee check-in/out tracking, server-verified timestamps, overnight shifts, and audit-safe reporting.
          </p>
        </div>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.72rem',
            fontWeight: 700,
            padding: '0.3rem 0.65rem',
            borderRadius: '999px',
            background: 'var(--success-bg)',
            color: 'var(--success)',
            border: '1px solid var(--success-border)',
          }}
        >
          <ShieldCheck size={14} />
          <span>Append-Only Protected</span>
        </div>
      </div>

      {/* Sub-navigation Tabs (horizontally scrollable on small mobile screens) */}
      <div
        role="tablist"
        aria-label="Attendance Module Pages"
        style={{
          display: 'flex',
          gap: '0.4rem',
          overflowX: 'auto',
          paddingBottom: '0.35rem',
          borderBottom: '1px solid var(--border-color)',
          WebkitOverflowScrolling: 'touch',
        }}
      >
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activePage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActivePage(tab.id)}
              className={`btn btn-sm ${active ? 'btn-primary' : 'btn-outline'}`}
              style={{
                flexShrink: 0,
                height: '36px',
                padding: '0 0.85rem',
                touchAction: 'manipulation',
              }}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Sub-page */}
      {activePage === 'dashboard' && <AttendanceDashboardPage onNavigate={setActivePage} />}
      {activePage === 'mark' && <MarkAttendancePage onNavigate={setActivePage} onNotify={onNotify} />}
      {activePage === 'history' && <AttendanceHistoryPage onRequestCorrection={handleRequestCorrection} />}
      {activePage === 'employees' && isAdmin && <EmployeeAttendancePage onNotify={onNotify} />}
      {activePage === 'reports' && <MonthlyReportsPage isAdmin={isAdmin} onNotify={onNotify} />}
      {activePage === 'corrections' && (
        <CorrectionRequestsPage
          isAdmin={isAdmin}
          prefillSession={prefillCorrectionSession}
          onClearPrefill={() => setPrefillCorrectionSession(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};

export default AttendanceModule;
