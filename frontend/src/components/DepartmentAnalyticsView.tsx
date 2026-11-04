import React, { useState, useMemo } from 'react';
import type { Department } from '../types/department';
import type { Expense, Invoice, Bill, Payment } from '../types/invoice';
import type { DateRangeFilterState } from '../types/dateFilter';
import { UniversalDateFilter } from './common/UniversalDateFilter';
import { buildDateFilterState, isDateInRange } from '../utils/dateFilterUtils';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  Building2,
  Plus,
  TrendingDown,
  TrendingUp,
  Filter,
  Download,
  Percent,
  Layers,
  PieChart as PieIcon,
  BarChart3,
  UserCheck,
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface DepartmentAnalyticsViewProps {
  departments: Department[];
  expenses: Expense[];
  invoices: Invoice[];
  bills: Bill[];
  payments: Payment[];
  currencySymbol: string;
  onNavigateToDepartments?: () => void;
}

const PALETTE = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#3b82f6', '#14b8a6'];

interface CustomTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string;
  currencySymbol?: string;
}

const CustomBarTooltip: React.FC<CustomTooltipProps> = ({ active, payload, label, currencySymbol = '₹' }) => {
  if (!active || !payload || !payload.length) return null;
  return (
    <div
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        padding: '0.65rem 0.85rem',
        borderRadius: 'var(--radius-md)',
        boxShadow: 'var(--shadow-md)',
        fontSize: '0.75rem',
      }}
    >
      <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>{label}</div>
      {payload.map((entry: any, idx: number) => (
        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: entry.color, display: 'inline-block' }} />
          <span>{entry.name}:</span>
          <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontFamily: "'JetBrains Mono', monospace" }}>
            {currencySymbol}{Number(entry.value).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
        </div>
      ))}
    </div>
  );
};

export const DepartmentAnalyticsView: React.FC<DepartmentAnalyticsViewProps> = ({
  departments,
  expenses,
  invoices,
  bills: _bills,
  currencySymbol,
  onNavigateToDepartments,
}) => {
  const [dateFilter, setDateFilter] = useState<DateRangeFilterState>(() => buildDateFilterState('monthly'));
  const [selectedDeptId, setSelectedDeptId] = useState<string>('all');

  // Filtered expenses based on Universal Date Filter
  const dateFilteredExpenses = useMemo(() => {
    if (dateFilter.option === 'all') return expenses;
    return expenses.filter((e) => isDateInRange(e.date, dateFilter.startDate, dateFilter.endDate));
  }, [expenses, dateFilter]);

  // Filtered Invoices for revenue attribution where available
  const dateFilteredInvoices = useMemo(() => {
    if (dateFilter.option === 'all') return invoices;
    return invoices.filter((i) => isDateInRange(i.issueDate, dateFilter.startDate, dateFilter.endDate));
  }, [invoices, dateFilter]);

  // Department-wise expense aggregation (handling direct + multi-department allocations)
  const departmentExpenseBreakdown = useMemo(() => {
    const map = new Map<string, { id: string; name: string; code: string; managerName: string; expenses: number; budget: number }>();

    // Initialize all departments
    departments.forEach((d) => {
      map.set(d.id, {
        id: d.id,
        name: d.name,
        code: d.code,
        managerName: d.managerName || 'Unassigned',
        expenses: 0,
        budget: d.budgetMonthly || 0,
      });
    });

    // Also bucket unassigned expenses
    let unassignedTotal = 0;

    dateFilteredExpenses.forEach((exp) => {
      if (Array.isArray(exp.allocations) && exp.allocations.length > 0) {
        exp.allocations.forEach((alloc) => {
          const entry = map.get(alloc.departmentId);
          if (entry) {
            entry.expenses += alloc.amount;
          } else {
            unassignedTotal += alloc.amount;
          }
        });
      } else if (exp.departmentId && map.has(exp.departmentId)) {
        const entry = map.get(exp.departmentId)!;
        entry.expenses += exp.amount;
      } else {
        unassignedTotal += exp.amount;
      }
    });

    const result = Array.from(map.values());
    if (unassignedTotal > 0) {
      result.push({
        id: 'unassigned',
        name: 'General / Unassigned',
        code: 'GEN',
        managerName: '—',
        expenses: unassignedTotal,
        budget: 0,
      });
    }

    return result.sort((a, b) => b.expenses - a.expenses);
  }, [departments, dateFilteredExpenses]);

  // Revenue attribution by department (where recorded on invoice)
  const departmentRevenueBreakdown = useMemo(() => {
    const map = new Map<string, number>();

    dateFilteredInvoices.forEach((inv) => {
      if (inv.status !== 'cancelled') {
        const dId = inv.departmentId || 'unassigned';
        map.set(dId, (map.get(dId) || 0) + inv.total);
      }
    });

    return departments.map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      revenue: map.get(d.id) || 0,
    }));
  }, [departments, dateFilteredInvoices]);

  // Category breakdown for selected department
  const categoryBreakdown = useMemo(() => {
    const catMap = new Map<string, number>();

    dateFilteredExpenses.forEach((exp) => {
      const matchDept =
        selectedDeptId === 'all' ||
        exp.departmentId === selectedDeptId ||
        exp.allocations?.some((a) => a.departmentId === selectedDeptId);

      if (matchDept) {
        let amount = exp.amount;
        if (selectedDeptId !== 'all' && exp.allocations && exp.allocations.length > 0) {
          const alloc = exp.allocations.find((a) => a.departmentId === selectedDeptId);
          if (alloc) amount = alloc.amount;
        }
        catMap.set(exp.category, (catMap.get(exp.category) || 0) + amount);
      }
    });

    return Array.from(catMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [dateFilteredExpenses, selectedDeptId]);

  // Overall Totals
  const totalDepartmentExpenses = departmentExpenseBreakdown.reduce((sum, d) => sum + d.expenses, 0);
  const totalAttributedRevenue = departmentRevenueBreakdown.reduce((sum, d) => sum + d.revenue, 0);
  const overallCostRatio = totalAttributedRevenue > 0 ? ((totalDepartmentExpenses / totalAttributedRevenue) * 100).toFixed(1) : null;
  const activeDeptsCount = departments.filter((d) => d.status === 'active').length;

  // Chart data preparing side-by-side comparison (Actual vs Budget)
  const chartData = useMemo(() => {
    return departmentExpenseBreakdown
      .filter((d) => selectedDeptId === 'all' || d.id === selectedDeptId)
      .map((d) => ({
        name: d.code || d.name.slice(0, 8),
        fullName: d.name,
        actual: d.expenses,
        budget: d.budget,
      }));
  }, [departmentExpenseBreakdown, selectedDeptId]);

  // Export Table Data to Excel
  const handleExportExcel = () => {
    const rows = departmentExpenseBreakdown.map((d) => {
      const rev = departmentRevenueBreakdown.find((r) => r.id === d.id)?.revenue || 0;
      const util = d.budget > 0 ? `${Math.round((d.expenses / d.budget) * 100)}%` : 'Not Set';
      const costRatio = rev > 0 ? `${((d.expenses / rev) * 100).toFixed(1)}%` : 'N/A';

      return {
        'Department Name': d.name,
        'Code': d.code,
        'Manager / Head': d.managerName,
        [`Period Expenses (${currencySymbol})`]: d.expenses,
        [`Monthly Budget (${currencySymbol})`]: d.budget > 0 ? d.budget : 'Not Set',
        'Budget Utilization': util,
        [`Attributed Revenue (${currencySymbol})`]: rev,
        'Cost-to-Revenue Ratio': costRatio,
        'Reporting Period': dateFilter.label,
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Dept Analytics');
    XLSX.writeFile(workbook, `Department_Analytics_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Building2 size={24} style={{ color: 'var(--primary-color, #6366f1)' }} />
            Department Financial Analytics
          </h1>
          <p className="page-subtitle">
            Cross-department cost center analysis, expenditure comparisons, budget performance, and revenue attribution.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          {/* Department Focus Filter */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              background: 'var(--bg-card)',
              padding: '0.3rem 0.65rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-color)',
            }}
          >
            <Filter size={14} style={{ color: 'var(--text-muted)' }} />
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Focus:</span>
            <select
              value={selectedDeptId}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              className="form-select"
              style={{
                fontSize: '0.75rem',
                height: '28px',
                padding: '0 0.5rem',
                minWidth: '160px',
                border: 'none',
                background: 'transparent',
                fontWeight: 600,
              }}
            >
              <option value="all">🏢 All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="btn btn-secondary btn-sm"
            style={{ fontWeight: 600, gap: '0.4rem' }}
          >
            <Download size={14} />
            Export to Excel
          </button>

          {onNavigateToDepartments && (
            <button
              type="button"
              onClick={onNavigateToDepartments}
              className="btn btn-primary btn-sm"
              style={{ fontWeight: 700, gap: '0.4rem' }}
            >
              <Plus size={14} />
              Add / Manage Departments
            </button>
          )}
        </div>
      </div>

      {/* Universal Date Filter Toolbar */}
      <UniversalDateFilter filterState={dateFilter} onChange={setDateFilter} />

      {/* 4 Interactive KPI Summary Cards */}
      <div className="grid-4">
        {/* Card 1: Total Dept Expenses */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Total Dept Expenses</span>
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
            {totalDepartmentExpenses.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            Across {departmentExpenseBreakdown.length} units in selected period
          </div>
        </div>

        {/* Card 2: Attributed Revenue */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Attributed Revenue</span>
            <div
              className="stat-icon"
              style={{
                background: 'rgba(16, 185, 129, 0.12)',
                color: 'var(--success)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
              }}
            >
              <TrendingUp size={16} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--success)', marginTop: '0.25rem', fontSize: '1.4rem', fontWeight: 800 }}>
            {currencySymbol}
            {totalAttributedRevenue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            Invoiced with department attribution
          </div>
        </div>

        {/* Card 3: Cost-to-Revenue Ratio */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Cost-to-Revenue Ratio</span>
            <div
              className="stat-icon"
              style={{
                background: 'rgba(99, 102, 241, 0.12)',
                color: 'var(--primary-color, #6366f1)',
                border: '1px solid rgba(99, 102, 241, 0.25)',
              }}
            >
              <Percent size={16} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--text-primary)', marginTop: '0.25rem', fontSize: '1.4rem', fontWeight: 800 }}>
            {overallCostRatio !== null ? `${overallCostRatio}%` : 'N/A'}
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            {overallCostRatio !== null && Number(overallCostRatio) <= 100
              ? 'Operating within attributed revenue'
              : 'Overall expenditure ratio'}
          </div>
        </div>

        {/* Card 4: Active Departments */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Active Departments</span>
            <div
              className="stat-icon"
              style={{
                background: 'rgba(245, 158, 11, 0.12)',
                color: 'var(--warning)',
                border: '1px solid rgba(245, 158, 11, 0.25)',
              }}
            >
              <Layers size={16} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--text-primary)', marginTop: '0.25rem', fontSize: '1.4rem', fontWeight: 800 }}>
            {activeDeptsCount} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-muted)' }}>/ {departments.length}</span>
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            Registered cost centers & units
          </div>
        </div>
      </div>

      {/* Visual Analytics Grid: 2 Charts Side by Side */}
      <div className="grid-2">
        {/* Chart 1: Expenditure vs Budget Bar Chart */}
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <BarChart3 size={16} style={{ color: 'var(--primary-color, #6366f1)' }} />
                Cost Center Expenditure vs Budget
              </div>
              <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                Comparison of actual period spend against allocated monthly budget
              </div>
            </div>
          </div>

          <div style={{ width: '100%', height: '280px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.12} stroke="var(--border-color)" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                  interval={0}
                />
                <YAxis
                  tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                  tickFormatter={(val) => `${currencySymbol}${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
                />
                <Tooltip content={<CustomBarTooltip currencySymbol={currencySymbol} />} />
                <Legend
                  wrapperStyle={{ paddingTop: '8px', fontSize: '0.75rem' }}
                  formatter={(val) => <span style={{ color: 'var(--text-secondary)' }}>{val}</span>}
                />
                <Bar dataKey="actual" name="Actual Expenditure" fill="#6366f1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="budget" name="Monthly Budget" fill="#10b981" radius={[4, 4, 0, 0]} opacity={0.85} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Category Breakdown Donut / Pie Chart */}
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <PieIcon size={16} style={{ color: '#10b981' }} />
                Expenditure by Category
              </div>
              <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                {selectedDeptId === 'all'
                  ? 'Categorical breakdown across all organizational units'
                  : `Distribution for ${departments.find((d) => d.id === selectedDeptId)?.name || 'selected unit'}`}
              </div>
            </div>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="empty-state" style={{ padding: '3rem 1rem', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                No categorized expenses recorded in this period.
              </div>
            </div>
          ) : (
            <div style={{ width: '100%', height: '280px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    cx="50%"
                    cy="45%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                    nameKey="name"
                  >
                    {categoryBreakdown.map((_, idx) => (
                      <Cell key={`cat-${idx}`} fill={PALETTE[idx % PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any) => [
                      `${currencySymbol}${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
                      'Amount',
                    ]}
                  />
                  <Legend
                    wrapperStyle={{ paddingTop: '8px', fontSize: '0.725rem' }}
                    formatter={(val) => <span style={{ color: 'var(--text-secondary)' }}>{val}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Detailed Department Cost Centers Table */}
      <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              Department Performance & Cost Center Breakdown
            </h3>
            <p style={{ fontSize: '0.725rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
              Summary metrics for each organizational department in selected period ({dateFilter.label})
            </p>
          </div>

          <span className="badge" style={{ padding: '0.25rem 0.65rem', fontSize: '0.725rem', fontWeight: 600 }}>
            {departmentExpenseBreakdown.length} Departments Reported
          </span>
        </div>

        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Department</th>
                <th>Code</th>
                <th>Manager / Head</th>
                <th style={{ textAlign: 'right' }}>Period Expenses</th>
                <th style={{ textAlign: 'right' }}>Monthly Budget</th>
                <th style={{ textAlign: 'center', width: '160px' }}>Budget Utilization</th>
                <th style={{ textAlign: 'right' }}>Attributed Revenue</th>
                <th style={{ textAlign: 'center' }}>Cost-to-Revenue</th>
              </tr>
            </thead>
            <tbody>
              {departmentExpenseBreakdown.map((d) => {
                const rev = departmentRevenueBreakdown.find((r) => r.id === d.id)?.revenue || 0;
                const costRatio = rev > 0 ? ((d.expenses / rev) * 100).toFixed(1) : 'N/A';
                const utilPercent = d.budget > 0 ? Math.round((d.expenses / d.budget) * 100) : null;
                const isOverBudget = utilPercent !== null && utilPercent > 100;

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
                          <Building2 size={15} />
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
                        <span>{d.managerName}</span>
                      </div>
                    </td>

                    <td style={{ textAlign: 'right', fontWeight: 800, fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-primary)' }}>
                      {currencySymbol}
                      {d.expenses.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>

                    <td style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-secondary)' }}>
                      {d.budget > 0 ? `${currencySymbol}${d.budget.toLocaleString('en-IN')}` : 'Not Set'}
                    </td>

                    <td style={{ textAlign: 'center' }}>
                      {utilPercent !== null ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'center' }}>
                          <div
                            style={{
                              width: '100%',
                              maxWidth: '120px',
                              height: '6px',
                              borderRadius: '9999px',
                              background: 'var(--bg-input)',
                              overflow: 'hidden',
                              border: '1px solid var(--border-color)',
                            }}
                          >
                            <div
                              style={{
                                width: `${Math.min(100, utilPercent)}%`,
                                height: '100%',
                                borderRadius: '9999px',
                                background: isOverBudget ? '#ef4444' : utilPercent > 80 ? '#f59e0b' : '#10b981',
                              }}
                            />
                          </div>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              fontFamily: "'JetBrains Mono', monospace",
                              color: isOverBudget ? '#ef4444' : utilPercent > 80 ? '#f59e0b' : '#10b981',
                            }}
                          >
                            {utilPercent}% {isOverBudget && '(Over)'}
                          </span>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>—</span>
                      )}
                    </td>

                    <td style={{ textAlign: 'right', fontWeight: 600, fontFamily: "'JetBrains Mono', monospace", color: rev > 0 ? 'var(--success)' : 'var(--text-muted)' }}>
                      {rev > 0 ? `${currencySymbol}${rev.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                    </td>

                    <td style={{ textAlign: 'center' }}>
                      {costRatio !== 'N/A' ? (
                        <span
                          className="badge"
                          style={{
                            backgroundColor: Number(costRatio) > 100 ? 'rgba(239, 68, 68, 0.12)' : 'rgba(99, 102, 241, 0.12)',
                            color: Number(costRatio) > 100 ? '#ef4444' : 'var(--primary-color, #6366f1)',
                            border: Number(costRatio) > 100 ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid rgba(99, 102, 241, 0.25)',
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: '0.7rem',
                            fontWeight: 700,
                          }}
                        >
                          {costRatio}%
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
