import React, { useState, useMemo } from 'react';
import type { Department, DepartmentFinancialSummary } from '../types/department';
import type { TeamMember, Expense, AuthUser } from '../types/invoice';
import type { DateRangeFilterState } from '../types/dateFilter';
import { UniversalDateFilter } from './common/UniversalDateFilter';
import { buildDateFilterState, isDateInRange } from '../utils/dateFilterUtils';
import {
  Building2,
  Plus,
  Users,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  UserCheck,
  X,
  FileText,
  DollarSign,
  AlertTriangle,
  LayoutGrid,
  List,
  Wallet,
  TrendingDown,
} from 'lucide-react';
import { CI } from './ClearableInput';

interface DepartmentManagementViewProps {
  departments: Department[];
  team: TeamMember[];
  expenses: Expense[];
  currentUser?: AuthUser | null;
  currencySymbol: string;
  onSaveDepartment: (dept: Department) => Promise<void>;
  onDeleteDepartment: (id: string, reason?: string) => Promise<void>;
  onAssignMember: (departmentId: string, userId: string, action: 'assign' | 'remove') => Promise<void>;
}

export const DepartmentManagementView: React.FC<DepartmentManagementViewProps> = ({
  departments,
  team,
  expenses,
  currentUser,
  currencySymbol,
  onSaveDepartment,
  onDeleteDepartment,
  onAssignMember,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [dateFilter, setDateFilter] = useState<DateRangeFilterState>(() => buildDateFilterState('all'));

  // Modals state
  const [showEditorModal, setShowEditorModal] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(null);
  const [selectedDeptForDetails, setSelectedDeptForDetails] = useState<Department | null>(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assigningDept, setAssigningDept] = useState<Department | null>(null);

  // Form State
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formManagerId, setFormManagerId] = useState('');
  const [formBudget, setFormBudget] = useState<number>(0);
  const [formStatus, setFormStatus] = useState<'active' | 'inactive'>('active');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Always enable department management for authorized roles or open workspace mode
  const canManage =
    !currentUser ||
    currentUser.role === 'Owner' ||
    currentUser.role === 'Admin' ||
    currentUser.role === 'Accountant' ||
    currentUser.email === 'admin@highphaus.com';

  // Filtered expenses based on Universal Date Filter
  const dateFilteredExpenses = useMemo(() => {
    if (dateFilter.option === 'all') return expenses;
    return expenses.filter((e) => isDateInRange(e.date, dateFilter.startDate, dateFilter.endDate));
  }, [expenses, dateFilter]);

  // Aggregate stats per department
  const departmentSummaries = useMemo<DepartmentFinancialSummary[]>(() => {
    return departments.map((dept) => {
      const assignedUsers = team.filter((m) => m.departmentId === dept.id);

      // Direct expenses + multi-allocation expenses
      let deptExpenses = 0;
      let count = 0;

      dateFilteredExpenses.forEach((exp) => {
        if (exp.departmentId === dept.id) {
          deptExpenses += exp.amount;
          count++;
        } else if (Array.isArray(exp.allocations)) {
          const alloc = exp.allocations.find((a) => a.departmentId === dept.id);
          if (alloc) {
            deptExpenses += alloc.amount;
            count++;
          }
        }
      });

      const budgetUtil =
        dept.budgetMonthly && dept.budgetMonthly > 0
          ? Math.round((deptExpenses / dept.budgetMonthly) * 100)
          : undefined;

      return {
        department: dept,
        totalExpenses: deptExpenses,
        totalAllocatedExpenses: deptExpenses,
        expenseCount: count,
        memberCount: assignedUsers.length,
        budgetUtilizationPercent: budgetUtil,
      };
    });
  }, [departments, team, dateFilteredExpenses]);

  // Filtered by Search & Status
  const filteredSummaries = useMemo(() => {
    return departmentSummaries.filter(({ department: d }) => {
      const matchSearch =
        d.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        d.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (d.managerName && d.managerName.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchStatus = statusFilter === 'all' || d.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [departmentSummaries, searchTerm, statusFilter]);

  // High level KPIs
  const totalActiveDepts = departments.filter((d) => d.status === 'active').length;
  const totalAssignedStaff = team.filter((m) => m.departmentId).length;
  const totalAllocatedBudgets = departments.reduce((sum, d) => sum + (d.budgetMonthly || 0), 0);
  const totalPeriodExpenditure = departmentSummaries.reduce((sum, s) => sum + s.totalExpenses, 0);

  const handleOpenCreateModal = () => {
    setEditingDepartment(null);
    setFormName('');
    setFormCode('');
    setFormDescription('');
    setFormManagerId('');
    setFormBudget(0);
    setFormStatus('active');
    setFormError(null);
    setShowEditorModal(true);
  };

  const handleOpenEditModal = (dept: Department) => {
    setEditingDepartment(dept);
    setFormName(dept.name);
    setFormCode(dept.code);
    setFormDescription(dept.description || '');
    setFormManagerId(dept.managerId || '');
    setFormBudget(dept.budgetMonthly || 0);
    setFormStatus(dept.status);
    setFormError(null);
    setShowEditorModal(true);
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanCode = formCode.trim().toUpperCase();
    const cleanName = formName.trim();

    if (!cleanName) {
      setFormError('Department name is required.');
      return;
    }
    if (!cleanCode) {
      setFormError('Unique department code is required.');
      return;
    }

    // Code uniqueness check
    const existingCode = departments.find(
      (d) => d.code.toUpperCase() === cleanCode && d.id !== editingDepartment?.id
    );
    if (existingCode) {
      setFormError(`Department code '${cleanCode}' is already used by '${existingCode.name}'.`);
      return;
    }

    const selectedManager = team.find((m) => m.id === formManagerId);

    const payload: Department = {
      id: editingDepartment ? editingDepartment.id : `dept-${Date.now()}`,
      name: cleanName,
      code: cleanCode,
      description: formDescription.trim(),
      managerId: selectedManager ? selectedManager.id : undefined,
      managerName: selectedManager ? selectedManager.name : '',
      managerEmail: selectedManager ? selectedManager.email : '',
      budgetMonthly: Number(formBudget) || 0,
      status: formStatus,
      createdAt: editingDepartment?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: editingDepartment?.createdBy || currentUser?.name || 'Admin',
    };

    setIsSubmitting(true);
    try {
      await onSaveDepartment(payload);
      setShowEditorModal(false);
    } catch (err: any) {
      setFormError(err.message || 'Failed to save department.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (dept: Department) => {
    if (!canManage) return;
    const newStatus = dept.status === 'active' ? 'inactive' : 'active';
    await onSaveDepartment({
      ...dept,
      status: newStatus,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDelete = async (dept: Department) => {
    if (!canManage) return;
    const confirmMessage = `Are you sure you want to archive department '${dept.name}' (${dept.code})? Existing historical expenses and invoices will remain intact.`;
    if (window.confirm(confirmMessage)) {
      await onDeleteDepartment(dept.id, 'Archived via Department Management');
      if (selectedDeptForDetails?.id === dept.id) {
        setSelectedDeptForDetails(null);
      }
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Header & Add Department Action */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Building2 size={24} style={{ color: 'var(--primary-color, #6366f1)' }} />
            Department Management
          </h1>
          <p className="page-subtitle">
            Organizational units, cost center budgeting, employee assignments, and expense attribution.
          </p>
        </div>

        {/* Prominent Add Department Button */}
        <button
          type="button"
          onClick={handleOpenCreateModal}
          className="btn btn-primary"
          style={{ fontWeight: 700, gap: '0.45rem' }}
          id="btn-add-department"
        >
          <Plus size={16} />
          <span>Add Department</span>
        </button>
      </div>

      {/* Universal Date Filter Toolbar */}
      <UniversalDateFilter filterState={dateFilter} onChange={setDateFilter} />

      {/* 4 KPI Summary Metric Cards */}
      <div className="grid-4">
        {/* Metric 1: Total Departments */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Total Departments</span>
            <div
              className="stat-icon"
              style={{
                background: 'rgba(99, 102, 241, 0.12)',
                color: 'var(--primary-color, #6366f1)',
                border: '1px solid rgba(99, 102, 241, 0.25)',
              }}
            >
              <Building2 size={16} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--text-primary)', marginTop: '0.25rem', fontSize: '1.4rem', fontWeight: 800 }}>
            {departments.length}
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            {totalActiveDepts} active • {departments.length - totalActiveDepts} inactive
          </div>
        </div>

        {/* Metric 2: Assigned Staff */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Assigned Staff</span>
            <div
              className="stat-icon"
              style={{
                background: 'rgba(16, 185, 129, 0.12)',
                color: 'var(--success)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
              }}
            >
              <Users size={16} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--success)', marginTop: '0.25rem', fontSize: '1.4rem', fontWeight: 800 }}>
            {totalAssignedStaff} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-muted)' }}>/ {team.length}</span>
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            Employees allocated to cost centers
          </div>
        </div>

        {/* Metric 3: Total Monthly Budget */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Total Monthly Budgets</span>
            <div
              className="stat-icon"
              style={{
                background: 'rgba(245, 158, 11, 0.12)',
                color: 'var(--warning)',
                border: '1px solid rgba(245, 158, 11, 0.25)',
              }}
            >
              <Wallet size={16} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--text-primary)', marginTop: '0.25rem', fontSize: '1.4rem', fontWeight: 800 }}>
            {currencySymbol}
            {totalAllocatedBudgets.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            Aggregated cost center budget limit
          </div>
        </div>

        {/* Metric 4: Period Spend */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Attributed Period Spend</span>
            <div
              className="stat-icon"
              style={{
                background: 'rgba(239, 68, 68, 0.12)',
                color: 'var(--danger)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
              }}
            >
              <TrendingDown size={16} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--text-primary)', marginTop: '0.25rem', fontSize: '1.4rem', fontWeight: 800 }}>
            {currencySymbol}
            {totalPeriodExpenditure.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            In selected period ({dateFilter.label})
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="card" style={{ padding: '0.75rem 1rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
        <div style={{ flex: '1 1 240px', maxWidth: '360px' }}>
          <CI
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onClear={() => setSearchTerm('')}
            placeholder="Search departments by name, code, or manager..."
            className="form-input"
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          {/* Status Tabs */}
          <div className="filter-tabs-scroll">
            {(['all', 'active', 'inactive'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`filter-tab-btn ${statusFilter === st ? 'active' : ''}`}
                style={{ textTransform: 'capitalize' }}
              >
                {st === 'all' ? 'All Units' : st}
              </button>
            ))}
          </div>

          {/* View Mode Toggle: Cards vs Table */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', background: 'var(--bg-main)', padding: '0.2rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              title="Cards Grid View"
              className={`btn-icon btn-icon-sm ${viewMode === 'cards' ? 'active' : ''}`}
            >
              <LayoutGrid size={14} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Data Table View"
              className={`btn-icon btn-icon-sm ${viewMode === 'table' ? 'active' : ''}`}
            >
              <List size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content: Cards Grid or Table */}
      {filteredSummaries.length === 0 ? (
        <div className="card empty-state" style={{ padding: '3.5rem 1.5rem' }}>
          <div className="empty-state-icon">
            <Building2 size={24} />
          </div>
          <div className="empty-state-title">No Departments Found</div>
          <div className="empty-state-desc" style={{ maxWidth: '420px' }}>
            {searchTerm
              ? 'No departments match your search criteria. Try a different keyword or reset the filter.'
              : 'Create organizational departments to attribute expenses, team members, and cost centers.'}
          </div>
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="btn btn-primary btn-sm"
            style={{ marginTop: '0.5rem', fontWeight: 700 }}
          >
            <Plus size={14} />
            <span>Add First Department</span>
          </button>
        </div>
      ) : viewMode === 'cards' ? (
        /* ================= CARDS VIEW ================= */
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: '1rem',
          }}
        >
          {filteredSummaries.map(({ department: d, totalExpenses, memberCount, budgetUtilizationPercent }) => {
            const isSelected = selectedDeptForDetails?.id === d.id;
            const isOverBudget = budgetUtilizationPercent !== undefined && budgetUtilizationPercent > 100;

            return (
              <div
                key={d.id}
                className="card card-hover"
                style={{
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  border: isSelected ? '1px solid var(--primary-color, #6366f1)' : '1px solid var(--border-color)',
                  boxShadow: isSelected ? '0 0 0 2px rgba(99, 102, 241, 0.2)' : undefined,
                }}
              >
                {/* Header Row */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div
                      style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(99, 102, 241, 0.12)',
                        color: 'var(--primary-color, #6366f1)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: '0.85rem',
                        border: '1px solid rgba(99, 102, 241, 0.25)',
                      }}
                    >
                      {d.code.slice(0, 3)}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>{d.name}</span>
                        <span
                          className="font-mono"
                          style={{
                            fontSize: '0.675rem',
                            fontWeight: 700,
                            padding: '0.1rem 0.4rem',
                            borderRadius: 'var(--radius-xs)',
                            background: 'var(--bg-input)',
                            color: 'var(--text-secondary)',
                            border: '1px solid var(--border-color)',
                          }}
                        >
                          {d.code}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                        {d.description ? (d.description.length > 55 ? `${d.description.slice(0, 55)}...` : d.description) : 'No description'}
                      </div>
                    </div>
                  </div>

                  {/* Status Badge */}
                  <span
                    className="badge"
                    style={{
                      backgroundColor: d.status === 'active' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(113, 113, 122, 0.15)',
                      color: d.status === 'active' ? 'var(--success)' : 'var(--text-muted)',
                      border: d.status === 'active' ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(113, 113, 122, 0.25)',
                      textTransform: 'uppercase',
                      fontSize: '0.675rem',
                      fontWeight: 700,
                    }}
                  >
                    {d.status}
                  </span>
                </div>

                {/* Manager & Team Info */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.4rem',
                    padding: '0.65rem 0',
                    borderTop: '1px solid var(--border-subtle)',
                    borderBottom: '1px solid var(--border-subtle)',
                    fontSize: '0.775rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-secondary)' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <UserCheck size={13} style={{ color: 'var(--primary-color, #6366f1)' }} />
                      Head / Manager:
                    </span>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      {d.managerName || 'Unassigned'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-secondary)' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Users size={13} style={{ color: 'var(--success)' }} />
                      Assigned Members:
                    </span>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      {memberCount} {memberCount === 1 ? 'member' : 'members'}
                    </span>
                  </div>
                </div>

                {/* Financial Summary & Budget Utilization */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.775rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Period Expenses:</span>
                    <span style={{ fontWeight: 800, fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                      {currencySymbol}
                      {totalExpenses.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  {d.budgetMonthly && d.budgetMonthly > 0 ? (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
                        <span>Budget: {currencySymbol}{d.budgetMonthly.toLocaleString('en-IN')}</span>
                        <span style={{ fontWeight: 700, color: isOverBudget ? '#ef4444' : budgetUtilizationPercent && budgetUtilizationPercent > 80 ? '#f59e0b' : '#10b981' }}>
                          {budgetUtilizationPercent}% {isOverBudget && '(Over Budget)'}
                        </span>
                      </div>
                      <div
                        style={{
                          width: '100%',
                          height: '5px',
                          borderRadius: '9999px',
                          background: 'var(--bg-input)',
                          overflow: 'hidden',
                          border: '1px solid var(--border-color)',
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.min(100, budgetUtilizationPercent || 0)}%`,
                            height: '100%',
                            borderRadius: '9999px',
                            background: isOverBudget ? '#ef4444' : budgetUtilizationPercent && budgetUtilizationPercent > 80 ? '#f59e0b' : '#10b981',
                            transition: 'width 0.3s ease',
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      No monthly budget set
                    </div>
                  )}
                </div>

                {/* Footer Action Buttons */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)' }}>
                  <button
                    type="button"
                    onClick={() => setSelectedDeptForDetails(isSelected ? null : d)}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.725rem', gap: '0.35rem', color: isSelected ? 'var(--primary-color, #6366f1)' : undefined }}
                  >
                    <FileText size={13} />
                    <span>{isSelected ? 'Hide Details' : 'View Details'}</span>
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setAssigningDept(d);
                        setShowAssignModal(true);
                      }}
                      title="Assign Staff Members"
                      className="btn btn-secondary btn-sm"
                      style={{ width: '28px', height: '28px', padding: 0 }}
                    >
                      <Users size={13} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(d)}
                      title="Edit Department"
                      className="btn btn-secondary btn-sm"
                      style={{ width: '28px', height: '28px', padding: 0 }}
                    >
                      <Edit2 size={13} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleStatus(d)}
                      title={d.status === 'active' ? 'Deactivate Department' : 'Activate Department'}
                      className="btn btn-secondary btn-sm"
                      style={{ width: '28px', height: '28px', padding: 0, color: d.status === 'active' ? '#f59e0b' : '#10b981' }}
                    >
                      {d.status === 'active' ? <XCircle size={13} /> : <CheckCircle2 size={13} />}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(d)}
                      title="Archive Department"
                      className="btn btn-danger btn-sm"
                      style={{ width: '28px', height: '28px', padding: 0 }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ================= TABLE VIEW ================= */
        <div className="card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Code</th>
                  <th>Head / Manager</th>
                  <th style={{ textAlign: 'center' }}>Staff</th>
                  <th style={{ textAlign: 'right' }}>Period Expenses</th>
                  <th style={{ textAlign: 'right' }}>Monthly Budget</th>
                  <th style={{ textAlign: 'center', width: '140px' }}>Budget Health</th>
                  <th style={{ textAlign: 'center' }}>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSummaries.map(({ department: d, totalExpenses, memberCount, budgetUtilizationPercent }) => {
                  const isOverBudget = budgetUtilizationPercent !== undefined && budgetUtilizationPercent > 100;

                  return (
                    <tr key={d.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          <div
                            style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: 'var(--radius-xs)',
                              background: 'rgba(99, 102, 241, 0.12)',
                              color: 'var(--primary-color, #6366f1)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Building2 size={14} />
                          </div>
                          <span>{d.name}</span>
                        </div>
                      </td>

                      <td>
                        <span
                          className="font-mono"
                          style={{
                            fontSize: '0.725rem',
                            fontWeight: 700,
                            padding: '0.15rem 0.45rem',
                            borderRadius: 'var(--radius-xs)',
                            background: 'var(--bg-input)',
                            color: 'var(--text-secondary)',
                            border: '1px solid var(--border-color)',
                          }}
                        >
                          {d.code}
                        </span>
                      </td>

                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          <UserCheck size={13} style={{ color: 'var(--text-muted)' }} />
                          <span>{d.managerName || 'Unassigned'}</span>
                        </div>
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <span className="badge" style={{ fontSize: '0.7rem' }}>
                          {memberCount} staff
                        </span>
                      </td>

                      <td style={{ textAlign: 'right', fontWeight: 800, fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-primary)' }}>
                        {currencySymbol}
                        {totalExpenses.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>

                      <td style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-secondary)' }}>
                        {d.budgetMonthly && d.budgetMonthly > 0
                          ? `${currencySymbol}${d.budgetMonthly.toLocaleString('en-IN')}`
                          : 'Not Set'}
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        {budgetUtilizationPercent !== undefined ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', alignItems: 'center' }}>
                            <div
                              style={{
                                width: '100%',
                                maxWidth: '100px',
                                height: '5px',
                                borderRadius: '9999px',
                                background: 'var(--bg-input)',
                                overflow: 'hidden',
                                border: '1px solid var(--border-color)',
                              }}
                            >
                              <div
                                style={{
                                  width: `${Math.min(100, budgetUtilizationPercent)}%`,
                                  height: '100%',
                                  background: isOverBudget ? '#ef4444' : budgetUtilizationPercent > 80 ? '#f59e0b' : '#10b981',
                                }}
                              />
                            </div>
                            <span style={{ fontSize: '0.675rem', fontWeight: 700, color: isOverBudget ? '#ef4444' : budgetUtilizationPercent > 80 ? '#f59e0b' : '#10b981' }}>
                              {budgetUtilizationPercent}%
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>—</span>
                        )}
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <span
                          className="badge"
                          style={{
                            backgroundColor: d.status === 'active' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(113, 113, 122, 0.15)',
                            color: d.status === 'active' ? 'var(--success)' : 'var(--text-muted)',
                            border: d.status === 'active' ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(113, 113, 122, 0.25)',
                            fontSize: '0.675rem',
                          }}
                        >
                          {d.status}
                        </span>
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          <button
                            type="button"
                            onClick={() => setSelectedDeptForDetails(selectedDeptForDetails?.id === d.id ? null : d)}
                            className="btn btn-secondary btn-sm"
                            title="View Department Details"
                            style={{ width: '28px', height: '28px', padding: 0 }}
                          >
                            <FileText size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAssigningDept(d);
                              setShowAssignModal(true);
                            }}
                            className="btn btn-secondary btn-sm"
                            title="Assign Staff"
                            style={{ width: '28px', height: '28px', padding: 0 }}
                          >
                            <Users size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(d)}
                            className="btn btn-secondary btn-sm"
                            title="Edit"
                            style={{ width: '28px', height: '28px', padding: 0 }}
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(d)}
                            className="btn btn-danger btn-sm"
                            title="Archive"
                            style={{ width: '28px', height: '28px', padding: 0 }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Selected Department Details Drawer / Panel */}
      {selectedDeptForDetails && (
        <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', border: '1px solid var(--primary-color, #6366f1)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(99, 102, 241, 0.12)',
                  color: 'var(--primary-color, #6366f1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Building2 size={22} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                    {selectedDeptForDetails.name}
                  </h2>
                  <span
                    className="font-mono"
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '0.15rem 0.45rem',
                      borderRadius: 'var(--radius-xs)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    {selectedDeptForDetails.code}
                  </span>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                  {selectedDeptForDetails.description || 'No description provided'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedDeptForDetails(null)}
              className="btn btn-secondary btn-sm"
              style={{ width: '28px', height: '28px', padding: 0 }}
            >
              <X size={16} />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
            {/* Assigned Employees List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h4 style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: 0 }}>
                  <Users size={14} style={{ color: 'var(--primary-color, #6366f1)' }} />
                  Assigned Team Members ({team.filter((m) => m.departmentId === selectedDeptForDetails.id).length})
                </h4>

                <button
                  type="button"
                  onClick={() => {
                    setAssigningDept(selectedDeptForDetails);
                    setShowAssignModal(true);
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.7rem', height: '26px' }}
                >
                  <Plus size={12} />
                  <span>Assign Staff</span>
                </button>
              </div>

              <div style={{ maxHeight: '240px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingRight: '0.25rem' }}>
                {team.filter((m) => m.departmentId === selectedDeptForDetails.id).length === 0 ? (
                  <div className="card" style={{ padding: '1rem', textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    No team members assigned to this department yet.
                  </div>
                ) : (
                  team
                    .filter((m) => m.departmentId === selectedDeptForDetails.id)
                    .map((member) => (
                      <div
                        key={member.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.6rem 0.85rem',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-main)',
                          border: '1px solid var(--border-color)',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>{member.name}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{member.email}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span className="badge" style={{ fontSize: '0.675rem' }}>{member.role}</span>
                          <button
                            type="button"
                            onClick={() => onAssignMember(selectedDeptForDetails.id, member.id, 'remove')}
                            className="btn btn-danger btn-sm"
                            style={{ height: '22px', padding: '0 0.5rem', fontSize: '0.675rem' }}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>

            {/* Department Expenses Breakdown */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h4 style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: 0 }}>
                  <DollarSign size={14} style={{ color: '#10b981' }} />
                  Period Expenses Attributed
                </h4>
                <span style={{ fontSize: '0.8rem', fontWeight: 800, fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-primary)' }}>
                  {currencySymbol}
                  {dateFilteredExpenses
                    .filter(
                      (e) =>
                        e.departmentId === selectedDeptForDetails.id ||
                        e.allocations?.some((a) => a.departmentId === selectedDeptForDetails.id)
                    )
                    .reduce((sum, e) => {
                      if (e.departmentId === selectedDeptForDetails.id) return sum + e.amount;
                      const a = e.allocations?.find((al) => al.departmentId === selectedDeptForDetails.id);
                      return sum + (a ? a.amount : 0);
                    }, 0)
                    .toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div style={{ maxHeight: '240px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingRight: '0.25rem' }}>
                {dateFilteredExpenses.filter(
                  (e) =>
                    e.departmentId === selectedDeptForDetails.id ||
                    e.allocations?.some((a) => a.departmentId === selectedDeptForDetails.id)
                ).length === 0 ? (
                  <div className="card" style={{ padding: '1rem', textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    No expenses recorded for this department in the selected date range.
                  </div>
                ) : (
                  dateFilteredExpenses
                    .filter(
                      (e) =>
                        e.departmentId === selectedDeptForDetails.id ||
                        e.allocations?.some((a) => a.departmentId === selectedDeptForDetails.id)
                    )
                    .map((exp) => (
                      <div
                        key={exp.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.6rem 0.85rem',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-main)',
                          border: '1px solid var(--border-color)',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '0.775rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {exp.category}
                            <span style={{ fontWeight: 400, color: 'var(--text-secondary)', marginLeft: '0.35rem' }}>
                              • {exp.payee || 'Expense'}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.675rem', color: 'var(--text-muted)' }}>
                            {exp.date} • {exp.paymentMethod}
                          </div>
                        </div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 800, fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-primary)' }}>
                          {currencySymbol}
                          {exp.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Department Modal */}
      {showEditorModal && (
        <div className="modal-overlay" style={{ zIndex: 100 }}>
          <div className="modal-content" style={{ maxWidth: '540px', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                <Building2 size={20} style={{ color: 'var(--primary-color, #6366f1)' }} />
                {editingDepartment ? 'Edit Department' : 'Create Department'}
              </div>
              <button
                type="button"
                onClick={() => setShowEditorModal(false)}
                className="btn btn-secondary btn-sm"
                style={{ width: '28px', height: '28px', padding: 0 }}
              >
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div style={{ padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-sm)', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <AlertTriangle size={15} />
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">
                    Department Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Creative Production"
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">
                    Department Code * (Unique)
                  </label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                    placeholder="e.g. CRTV"
                    className="form-input font-mono"
                    style={{ textTransform: 'uppercase' }}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Operational scope, key objectives, or department function..."
                  className="form-textarea"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">
                    Department Head / Manager
                  </label>
                  <select
                    value={formManagerId}
                    onChange={(e) => setFormManagerId(e.target.value)}
                    className="form-select"
                  >
                    <option value="">-- Select Manager --</option>
                    {team.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">
                    Monthly Budget ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={formBudget}
                    onChange={(e) => setFormBudget(Number(e.target.value))}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">
                  Status
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="deptStatus"
                      checked={formStatus === 'active'}
                      onChange={() => setFormStatus('active')}
                    />
                    Active
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="deptStatus"
                      checked={formStatus === 'inactive'}
                      onChange={() => setFormStatus('inactive')}
                    />
                    Inactive
                  </label>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setShowEditorModal(false)}
                  className="btn btn-secondary btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn btn-primary btn-sm"
                  style={{ fontWeight: 700 }}
                >
                  {isSubmitting ? 'Saving...' : editingDepartment ? 'Update Department' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Member Assignment Modal */}
      {showAssignModal && assigningDept && (
        <div className="modal-overlay" style={{ zIndex: 100 }}>
          <div className="modal-content" style={{ maxWidth: '480px', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>Assign Team Members</h3>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                  Department: <span style={{ fontWeight: 700, color: 'var(--primary-color, #6366f1)' }}>{assigningDept.name}</span> ({assigningDept.code})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="btn btn-secondary btn-sm"
                style={{ width: '28px', height: '28px', padding: 0 }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ maxHeight: '280px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingRight: '0.25rem' }}>
              {team.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                  No team members found in workspace.
                </div>
              ) : (
                team.map((member) => {
                  const isAssigned = member.departmentId === assigningDept.id;

                  return (
                    <div
                      key={member.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.65rem 0.85rem',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-main)',
                        border: '1px solid var(--border-color)',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>{member.name}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                          {member.email} • {member.role}
                        </div>
                        {member.departmentName && !isAssigned && (
                          <div style={{ fontSize: '0.675rem', color: '#f59e0b', marginTop: '0.15rem' }}>
                            Currently in: {member.departmentName}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          onAssignMember(
                            assigningDept.id,
                            member.id,
                            isAssigned ? 'remove' : 'assign'
                          )
                        }
                        className={isAssigned ? 'btn btn-danger btn-sm' : 'btn btn-primary btn-sm'}
                        style={{ height: '28px', padding: '0 0.75rem', fontSize: '0.725rem', fontWeight: 700 }}
                      >
                        {isAssigned ? 'Remove' : 'Assign'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="btn btn-secondary btn-sm"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
