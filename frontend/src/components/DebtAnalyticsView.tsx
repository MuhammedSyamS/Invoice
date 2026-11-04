import React, { useState, useMemo } from 'react';
import type { Debt } from '../types/debt';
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
  Landmark,
  ArrowDownLeft,
  ArrowUpRight,
  Filter,
  Download,
  Percent,
  Plus,
  Scale,
  BarChart3,
  PieChart as PieIcon,
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface DebtAnalyticsViewProps {
  debts: Debt[];
  currencySymbol: string;
  onNavigateToDebts?: () => void;
}

const PALETTE = ['#10b981', '#ef4444', '#f59e0b', '#6366f1', '#06b6d4', '#ec4899', '#8b5cf6'];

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

export const DebtAnalyticsView: React.FC<DebtAnalyticsViewProps> = ({
  debts,
  currencySymbol,
  onNavigateToDebts,
}) => {
  const [dateFilter, setDateFilter] = useState<DateRangeFilterState>(() => buildDateFilterState('monthly'));
  const [partyTypeFilter, setPartyTypeFilter] = useState<string>('all');

  // Filtered by date
  const dateFilteredDebts = useMemo(() => {
    if (dateFilter.option === 'all') return debts;
    return debts.filter((d) => isDateInRange(d.issueDate, dateFilter.startDate, dateFilter.endDate));
  }, [debts, dateFilter]);

  // Overall Financial Totals
  const totalReceivable = useMemo(() => {
    return dateFilteredDebts
      .filter((d) => d.type === 'receivable' && (partyTypeFilter === 'all' || d.partyType === partyTypeFilter))
      .reduce((sum, d) => sum + d.balanceDue, 0);
  }, [dateFilteredDebts, partyTypeFilter]);

  const totalPayable = useMemo(() => {
    return dateFilteredDebts
      .filter((d) => d.type === 'payable' && (partyTypeFilter === 'all' || d.partyType === partyTypeFilter))
      .reduce((sum, d) => sum + d.balanceDue, 0);
  }, [dateFilteredDebts, partyTypeFilter]);

  const totalCollected = useMemo(() => {
    return dateFilteredDebts
      .filter((d) => partyTypeFilter === 'all' || d.partyType === partyTypeFilter)
      .reduce((sum, d) => sum + d.paidAmount, 0);
  }, [dateFilteredDebts, partyTypeFilter]);

  const totalPrincipal = useMemo(() => {
    return dateFilteredDebts
      .filter((d) => partyTypeFilter === 'all' || d.partyType === partyTypeFilter)
      .reduce((sum, d) => sum + d.initialAmount, 0);
  }, [dateFilteredDebts, partyTypeFilter]);

  const recoveryRate = totalPrincipal > 0 ? ((totalCollected / totalPrincipal) * 100).toFixed(1) : '0';
  const netDebtPosition = totalReceivable - totalPayable;

  // Chart 1 Data: Breakdown by Party Type
  const partyTypeChartData = useMemo(() => {
    const map = new Map<string, { partyType: string; receivables: number; payables: number }>();
    const types = ['customer', 'vendor', 'lender', 'employee', 'other'];

    types.forEach((t) => {
      map.set(t, { partyType: t.charAt(0).toUpperCase() + t.slice(1), receivables: 0, payables: 0 });
    });

    dateFilteredDebts.forEach((d) => {
      const entry = map.get(d.partyType);
      if (entry) {
        if (d.type === 'receivable') {
          entry.receivables += d.balanceDue;
        } else {
          entry.payables += d.balanceDue;
        }
      }
    });

    return Array.from(map.values()).filter((v) => v.receivables > 0 || v.payables > 0);
  }, [dateFilteredDebts]);

  // Chart 2 Data: Debt Overdue Aging Distribution
  const agingChartData = useMemo(() => {
    const today = new Date();
    const buckets = [
      { name: 'Current (Not Due)', value: 0 },
      { name: '1-30 Days Overdue', value: 0 },
      { name: '31-60 Days Overdue', value: 0 },
      { name: '60+ Days Overdue', value: 0 },
    ];

    dateFilteredDebts.forEach((d) => {
      if (d.balanceDue <= 0 || d.status === 'settled' || d.status === 'cancelled') return;

      if (!d.dueDate) {
        buckets[0].value += d.balanceDue;
        return;
      }

      const diff = Math.floor((today.getTime() - new Date(d.dueDate).getTime()) / (1000 * 60 * 60 * 24));
      if (diff <= 0) {
        buckets[0].value += d.balanceDue;
      } else if (diff <= 30) {
        buckets[1].value += d.balanceDue;
      } else if (diff <= 60) {
        buckets[2].value += d.balanceDue;
      } else {
        buckets[3].value += d.balanceDue;
      }
    });

    return buckets.filter((b) => b.value > 0);
  }, [dateFilteredDebts]);

  // Export to Excel
  const handleExportExcel = () => {
    const rows = dateFilteredDebts.map((d) => ({
      PartyName: d.partyName,
      PartyType: d.partyType,
      DebtDirection: d.type === 'receivable' ? 'Receivable (To Receive)' : 'Payable (To Pay)',
      InitialPrincipal: d.initialAmount,
      PaidAmount: d.paidAmount,
      RemainingDue: d.balanceDue,
      IssueDate: d.issueDate,
      DueDate: d.dueDate || 'No Due Date',
      Status: d.status,
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Debt Analytics');
    XLSX.writeFile(workbook, `Debt_Analytics_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Landmark size={24} style={{ color: 'var(--primary-color, #6366f1)' }} />
            Debt & Credit Financial Analytics
          </h1>
          <p className="page-subtitle">
            Receivables vs payables distribution, repayment recovery rate, and past-due risk analysis.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          {/* Party Type Filter */}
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
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Party Type:</span>
            <select
              value={partyTypeFilter}
              onChange={(e) => setPartyTypeFilter(e.target.value)}
              className="form-select"
              style={{
                fontSize: '0.75rem',
                height: '28px',
                padding: '0 0.5rem',
                minWidth: '140px',
                border: 'none',
                background: 'transparent',
                fontWeight: 600,
              }}
            >
              <option value="all">All Parties</option>
              <option value="customer">Customers</option>
              <option value="vendor">Vendors</option>
              <option value="lender">Lenders / Banks</option>
              <option value="employee">Employees</option>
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

          {onNavigateToDebts && (
            <button
              type="button"
              onClick={onNavigateToDebts}
              className="btn btn-primary btn-sm"
              style={{ fontWeight: 700, gap: '0.4rem' }}
            >
              <Plus size={14} />
              Manage Debts
            </button>
          )}
        </div>
      </div>

      {/* Universal Date Filter Toolbar */}
      <UniversalDateFilter filterState={dateFilter} onChange={setDateFilter} />

      {/* 4 Interactive KPI Metric Cards */}
      <div className="grid-4">
        {/* Card 1: Outstanding Receivables */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">To Receive (Receivables)</span>
            <div
              className="stat-icon"
              style={{
                background: 'rgba(16, 185, 129, 0.12)',
                color: 'var(--success)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
              }}
            >
              <ArrowDownLeft size={16} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--success)', marginTop: '0.25rem', fontSize: '1.4rem', fontWeight: 800 }}>
            {currencySymbol}
            {totalReceivable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            Total active money owed to you
          </div>
        </div>

        {/* Card 2: Outstanding Payables */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">To Pay (Payables)</span>
            <div
              className="stat-icon"
              style={{
                background: 'rgba(239, 68, 68, 0.12)',
                color: 'var(--danger)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
              }}
            >
              <ArrowUpRight size={16} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--danger)', marginTop: '0.25rem', fontSize: '1.4rem', fontWeight: 800 }}>
            {currencySymbol}
            {totalPayable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            Total borrowings owed to vendors/lenders
          </div>
        </div>

        {/* Card 3: Net Balance Position */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Net Balance Position</span>
            <div
              className="stat-icon"
              style={{
                background: 'rgba(99, 102, 241, 0.12)',
                color: 'var(--primary-color, #6366f1)',
                border: '1px solid rgba(99, 102, 241, 0.25)',
              }}
            >
              <Scale size={16} />
            </div>
          </div>
          <div
            className="stat-value"
            style={{
              color: netDebtPosition >= 0 ? 'var(--success)' : 'var(--danger)',
              marginTop: '0.25rem',
              fontSize: '1.4rem',
              fontWeight: 800,
            }}
          >
            {netDebtPosition >= 0 ? '+' : ''}
            {currencySymbol}
            {netDebtPosition.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            Receivables minus payables
          </div>
        </div>

        {/* Card 4: Recovery / Settlement Rate */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Settlement Rate</span>
            <div
              className="stat-icon"
              style={{
                background: 'rgba(245, 158, 11, 0.12)',
                color: 'var(--warning)',
                border: '1px solid rgba(245, 158, 11, 0.25)',
              }}
            >
              <Percent size={16} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--text-primary)', marginTop: '0.25rem', fontSize: '1.4rem', fontWeight: 800 }}>
            {recoveryRate}%
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            {currencySymbol}{totalCollected.toLocaleString('en-IN')} repaid of {currencySymbol}{totalPrincipal.toLocaleString('en-IN')} total
          </div>
        </div>
      </div>

      {/* Visual Analytics Grid: 2 Charts Side by Side */}
      <div className="grid-2">
        {/* Chart 1: Receivables vs Payables by Party Type */}
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <BarChart3 size={16} style={{ color: 'var(--primary-color, #6366f1)' }} />
                Receivables vs Payables by Party Type
              </div>
              <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                Comparison of outstanding credit given vs borrowings by role
              </div>
            </div>
          </div>

          <div style={{ width: '100%', height: '280px' }}>
            {partyTypeChartData.length === 0 ? (
              <div className="empty-state" style={{ padding: '3rem 1rem' }}>
                No active debt data in this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={partyTypeChartData} margin={{ top: 10, right: 10, left: -10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.12} stroke="var(--border-color)" />
                  <XAxis dataKey="partyType" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <YAxis
                    tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                    tickFormatter={(val) => `${currencySymbol}${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
                  />
                  <Tooltip content={<CustomBarTooltip currencySymbol={currencySymbol} />} />
                  <Legend
                    wrapperStyle={{ paddingTop: '8px', fontSize: '0.75rem' }}
                    formatter={(val) => <span style={{ color: 'var(--text-secondary)' }}>{val}</span>}
                  />
                  <Bar dataKey="receivables" name="To Receive (Given)" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="payables" name="To Pay (Borrowed)" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 2: Overdue Aging Breakdown */}
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <PieIcon size={16} style={{ color: '#f59e0b' }} />
                Debt Aging & Risk Distribution
              </div>
              <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                Categorization of remaining balance by past-due duration
              </div>
            </div>
          </div>

          <div style={{ width: '100%', height: '280px' }}>
            {agingChartData.length === 0 ? (
              <div className="empty-state" style={{ padding: '3rem 1rem' }}>
                No active outstanding balances.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={agingChartData}
                    cx="50%"
                    cy="45%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                    nameKey="name"
                  >
                    {agingChartData.map((_, idx) => (
                      <Cell key={`aging-${idx}`} fill={PALETTE[idx % PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any) => [
                      `${currencySymbol}${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
                      'Balance Due',
                    ]}
                  />
                  <Legend
                    wrapperStyle={{ paddingTop: '8px', fontSize: '0.725rem' }}
                    formatter={(val) => <span style={{ color: 'var(--text-secondary)' }}>{val}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
