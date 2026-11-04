import React, { useState, useMemo } from 'react';
import type { Debt, DebtType, DebtPartyType, DebtStatus } from '../types/debt';
import type { Client, TeamMember, AuthUser } from '../types/invoice';
import type { DateRangeFilterState } from '../types/dateFilter';
import { UniversalDateFilter } from './common/UniversalDateFilter';
import { buildDateFilterState, isDateInRange } from '../utils/dateFilterUtils';
import {
  Landmark,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit2,
  Trash2,
  X,
  Download,
  LayoutGrid,
  List,
  Phone,
  History,
  Scale,
} from 'lucide-react';
import { CI } from './ClearableInput';
import * as XLSX from 'xlsx';

interface DebtManagementViewProps {
  debts: Debt[];
  clients: Client[];
  team?: TeamMember[];
  currentUser?: AuthUser | null;
  currencySymbol: string;
  onSaveDebt: (debt: Debt) => Promise<void>;
  onDeleteDebt: (id: string, reason?: string) => Promise<void>;
  onRecordRepayment: (
    debtId: string,
    repayment: {
      amount: number;
      paymentDate: string;
      paymentMethod: string;
      referenceNumber?: string;
      notes?: string;
      recordedBy?: string;
    }
  ) => Promise<void>;
}

export const DebtManagementView: React.FC<DebtManagementViewProps> = ({
  debts,
  clients,
  currentUser,
  currencySymbol,
  onSaveDebt,
  onDeleteDebt,
  onRecordRepayment,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'receivable' | 'payable' | 'overdue' | 'settled'>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [dateFilter, setDateFilter] = useState<DateRangeFilterState>(() => buildDateFilterState('all'));

  // Modals state
  const [showEditorModal, setShowEditorModal] = useState(false);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);
  const [showRepayModal, setShowRepayModal] = useState(false);
  const [selectedDebtForRepay, setSelectedDebtForRepay] = useState<Debt | null>(null);
  const [selectedDebtForHistory, setSelectedDebtForHistory] = useState<Debt | null>(null);

  // Form State: Add / Edit Debt
  const [formType, setFormType] = useState<DebtType>('receivable');
  const [formPartyName, setFormPartyName] = useState('');
  const [formPartyType, setFormPartyType] = useState<DebtPartyType>('customer');
  const [formPartyPhone, setFormPartyPhone] = useState('');
  const [formPartyEmail, setFormPartyEmail] = useState('');
  const [formLinkedClientId, setFormLinkedClientId] = useState('');
  const [formInitialAmount, setFormInitialAmount] = useState<number | ''>('');
  const [formIssueDate, setFormIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [formDueDate, setFormDueDate] = useState('');
  const [formInterestRate, setFormInterestRate] = useState<number | ''>('');
  const [formDescription, setFormDescription] = useState('');
  const [formReferenceNumber, setFormReferenceNumber] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State: Record Repayment
  const [repayAmount, setRepayAmount] = useState<number | ''>('');
  const [repayDate, setRepayDate] = useState(new Date().toISOString().slice(0, 10));
  const [repayMethod, setRepayMethod] = useState('Cash');
  const [repayReference, setRepayReference] = useState('');
  const [repayNotes, setRepayNotes] = useState('');
  const [repayError, setRepayError] = useState<string | null>(null);

  // Date filtered debts
  const dateFilteredDebts = useMemo(() => {
    if (dateFilter.option === 'all') return debts;
    return debts.filter((d) => isDateInRange(d.issueDate, dateFilter.startDate, dateFilter.endDate));
  }, [debts, dateFilter]);

  // Search & Type Filtered
  const filteredDebts = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);

    return dateFilteredDebts.filter((d) => {
      const matchSearch =
        d.partyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (d.partyPhone && d.partyPhone.includes(searchTerm)) ||
        (d.referenceNumber && d.referenceNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (d.description && d.description.toLowerCase().includes(searchTerm.toLowerCase()));

      let matchType = true;
      if (typeFilter === 'receivable') {
        matchType = d.type === 'receivable';
      } else if (typeFilter === 'payable') {
        matchType = d.type === 'payable';
      } else if (typeFilter === 'settled') {
        matchType = d.status === 'settled';
      } else if (typeFilter === 'overdue') {
        matchType = d.status === 'overdue' || Boolean(d.dueDate && d.dueDate < todayStr && d.balanceDue > 0);
      }

      return matchSearch && matchType;
    });
  }, [dateFilteredDebts, searchTerm, typeFilter]);

  // Overall Financial Totals
  const totalReceivable = useMemo(() => {
    return dateFilteredDebts
      .filter((d) => d.type === 'receivable' && d.status !== 'cancelled')
      .reduce((sum, d) => sum + d.balanceDue, 0);
  }, [dateFilteredDebts]);

  const totalPayable = useMemo(() => {
    return dateFilteredDebts
      .filter((d) => d.type === 'payable' && d.status !== 'cancelled')
      .reduce((sum, d) => sum + d.balanceDue, 0);
  }, [dateFilteredDebts]);

  const netDebtPosition = totalReceivable - totalPayable;

  const overdueCount = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    return dateFilteredDebts.filter(
      (d) => d.status === 'overdue' || Boolean(d.dueDate && d.dueDate < todayStr && d.balanceDue > 0)
    ).length;
  }, [dateFilteredDebts]);

  // Open Create Modal
  const handleOpenCreateModal = (presetType: DebtType = 'receivable') => {
    setEditingDebt(null);
    setFormType(presetType);
    setFormPartyName('');
    setFormPartyType(presetType === 'receivable' ? 'customer' : 'vendor');
    setFormPartyPhone('');
    setFormPartyEmail('');
    setFormLinkedClientId('');
    setFormInitialAmount('');
    setFormIssueDate(new Date().toISOString().slice(0, 10));
    setFormDueDate('');
    setFormInterestRate('');
    setFormDescription('');
    setFormReferenceNumber('');
    setFormError(null);
    setShowEditorModal(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (debt: Debt) => {
    setEditingDebt(debt);
    setFormType(debt.type);
    setFormPartyName(debt.partyName);
    setFormPartyType(debt.partyType);
    setFormPartyPhone(debt.partyPhone || '');
    setFormPartyEmail(debt.partyEmail || '');
    setFormLinkedClientId(debt.linkedClientId || '');
    setFormInitialAmount(debt.initialAmount);
    setFormIssueDate(debt.issueDate);
    setFormDueDate(debt.dueDate || '');
    setFormInterestRate(debt.interestRate || '');
    setFormDescription(debt.description || '');
    setFormReferenceNumber(debt.referenceNumber || '');
    setFormError(null);
    setShowEditorModal(true);
  };

  // Open Repayment Modal
  const handleOpenRepayModal = (debt: Debt) => {
    setSelectedDebtForRepay(debt);
    setRepayAmount(debt.balanceDue);
    setRepayDate(new Date().toISOString().slice(0, 10));
    setRepayMethod('Cash');
    setRepayReference('');
    setRepayNotes('');
    setRepayError(null);
    setShowRepayModal(true);
  };

  // Submit Debt Create / Update
  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = formPartyName.trim();
    const numAmount = Number(formInitialAmount);

    if (!cleanName) {
      setFormError('Debtor / Creditor party name is required.');
      return;
    }
    if (!numAmount || numAmount <= 0) {
      setFormError('Please enter a valid initial debt amount greater than 0.');
      return;
    }

    const repayments = editingDebt?.repayments || [];
    const paidAmount = repayments.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const balanceDue = Math.max(0, numAmount - paidAmount);

    let calculatedStatus: DebtStatus = 'active';
    if (balanceDue === 0 && numAmount > 0) {
      calculatedStatus = 'settled';
    } else if (paidAmount > 0 && balanceDue > 0) {
      calculatedStatus = 'partially_paid';
    } else if (formDueDate && new Date(formDueDate) < new Date() && balanceDue > 0) {
      calculatedStatus = 'overdue';
    }

    const payload: Debt = {
      id: editingDebt ? editingDebt.id : `debt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      debtNumber: editingDebt?.debtNumber || `D-${Date.now().toString().slice(-4)}`,
      type: formType,
      partyName: cleanName,
      partyType: formPartyType,
      partyPhone: formPartyPhone.trim(),
      partyEmail: formPartyEmail.trim(),
      linkedClientId: formLinkedClientId || undefined,
      initialAmount: numAmount,
      paidAmount,
      balanceDue,
      issueDate: formIssueDate,
      dueDate: formDueDate || undefined,
      interestRate: formInterestRate !== '' ? Number(formInterestRate) : undefined,
      status: calculatedStatus,
      description: formDescription.trim(),
      referenceNumber: formReferenceNumber.trim(),
      repayments,
      createdBy: editingDebt?.createdBy || currentUser?.name || 'Admin',
      createdAt: editingDebt?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setIsSubmitting(true);
    try {
      await onSaveDebt(payload);
      setShowEditorModal(false);
    } catch (err: any) {
      setFormError(err.message || 'Failed to save debt entry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Repayment
  const handleRepaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDebtForRepay) return;

    const numAmount = Number(repayAmount);
    if (!numAmount || numAmount <= 0) {
      setRepayError('Please enter a valid repayment amount greater than 0.');
      return;
    }
    if (numAmount > selectedDebtForRepay.balanceDue) {
      setRepayError(`Amount exceeds current remaining balance (${currencySymbol}${selectedDebtForRepay.balanceDue.toLocaleString('en-IN')}).`);
      return;
    }

    setIsSubmitting(true);
    try {
      await onRecordRepayment(selectedDebtForRepay.id, {
        amount: numAmount,
        paymentDate: repayDate,
        paymentMethod: repayMethod,
        referenceNumber: repayReference.trim(),
        notes: repayNotes.trim(),
        recordedBy: currentUser?.name || 'Admin',
      });
      setShowRepayModal(false);
      setSelectedDebtForRepay(null);
    } catch (err: any) {
      setRepayError(err.message || 'Failed to record repayment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Debt
  const handleDelete = async (debt: Debt) => {
    const confirmMsg = `Are you sure you want to archive debt entry for "${debt.partyName}" (${currencySymbol}${debt.balanceDue} balance)?`;
    if (window.confirm(confirmMsg)) {
      await onDeleteDebt(debt.id, 'Archived via Debt Management');
      if (selectedDebtForHistory?.id === debt.id) {
        setSelectedDebtForHistory(null);
      }
    }
  };

  // Export to Excel
  const handleExportExcel = () => {
    const rows = filteredDebts.map((d) => ({
      'Debt Ref': d.debtNumber || d.id,
      'Debt Type': d.type === 'receivable' ? 'Receivable (You Gave / To Receive)' : 'Payable (You Took / To Pay)',
      'Party Name': d.partyName,
      'Party Type': d.partyType,
      'Phone': d.partyPhone || '',
      [`Initial Principal (${currencySymbol})`]: d.initialAmount,
      [`Paid / Repaid (${currencySymbol})`]: d.paidAmount,
      [`Remaining Balance (${currencySymbol})`]: d.balanceDue,
      'Issue Date': d.issueDate,
      'Due Date': d.dueDate || 'No Due Date',
      'Status': d.status,
      'Notes / Purpose': d.description || '',
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Debt Ledger');
    XLSX.writeFile(workbook, `Debt_Credit_Ledger_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Header & Action Buttons */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Landmark size={24} style={{ color: 'var(--primary-color, #6366f1)' }} />
            Debt & Credit Management (Khata Ledger)
          </h1>
          <p className="page-subtitle">
            Track customer receivables (money owed to you), vendor payables (money you owe), loan advances, and installment settlements.
          </p>
        </div>

        {/* Primary Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleExportExcel}
            className="btn btn-secondary btn-sm"
            style={{ fontWeight: 600, gap: '0.35rem' }}
          >
            <Download size={14} />
            Export Ledger
          </button>

          <button
            type="button"
            onClick={() => handleOpenCreateModal('receivable')}
            className="btn btn-primary"
            style={{ fontWeight: 700, gap: '0.45rem' }}
            id="btn-add-debt"
          >
            <Plus size={16} />
            <span>Add Debt Entry</span>
          </button>
        </div>
      </div>

      {/* Universal Date Filter Toolbar */}
      <UniversalDateFilter filterState={dateFilter} onChange={setDateFilter} />

      {/* 4 Interactive KPI Metric Cards */}
      <div className="grid-4">
        {/* Card 1: Total Receivables (You will receive) */}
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
            Money customers & parties owe you
          </div>
        </div>

        {/* Card 2: Total Payables (You will pay) */}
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
            Money you owe to suppliers & lenders
          </div>
        </div>

        {/* Card 3: Net Debt Position */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Net Debt Position</span>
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
            {netDebtPosition >= 0 ? 'Net positive receivables' : 'Net liabilities to settle'}
          </div>
        </div>

        {/* Card 4: Overdue & Active Accounts */}
        <div className="card stat-card" style={{ padding: '1.25rem' }}>
          <div className="stat-header">
            <span className="stat-label">Active / Overdue Accounts</span>
            <div
              className="stat-icon"
              style={{
                background: overdueCount > 0 ? 'rgba(239, 68, 68, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                color: overdueCount > 0 ? 'var(--danger)' : 'var(--warning)',
                border: overdueCount > 0 ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid rgba(245, 158, 11, 0.25)',
              }}
            >
              <Clock size={16} />
            </div>
          </div>
          <div className="stat-value" style={{ color: 'var(--text-primary)', marginTop: '0.25rem', fontSize: '1.4rem', fontWeight: 800 }}>
            {filteredDebts.filter((d) => d.status !== 'settled' && d.status !== 'cancelled').length}
            {overdueCount > 0 && (
              <span style={{ fontSize: '0.85rem', color: '#ef4444', fontWeight: 700, marginLeft: '0.4rem' }}>
                ({overdueCount} overdue)
              </span>
            )}
          </div>
          <div className="stat-footer" style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
            Unsettled ledger records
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
            placeholder="Search by party name, phone, or reference..."
            className="form-input"
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          {/* Debt Direction / Status Filter Tabs */}
          <div className="filter-tabs-scroll">
            {[
              { id: 'all', label: 'All Entries' },
              { id: 'receivable', label: 'To Receive (Given)' },
              { id: 'payable', label: 'To Pay (Taken)' },
              { id: 'overdue', label: 'Overdue Dues' },
              { id: 'settled', label: 'Settled' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id as any)}
                className={`filter-tab-btn ${typeFilter === tab.id ? 'active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* View Toggle */}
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

      {/* Main Content: Cards Grid or Data Table */}
      {filteredDebts.length === 0 ? (
        <div className="card empty-state" style={{ padding: '3.5rem 1.5rem' }}>
          <div className="empty-state-icon">
            <Landmark size={24} />
          </div>
          <div className="empty-state-title">No Debt Records Found</div>
          <div className="empty-state-desc" style={{ maxWidth: '420px' }}>
            {searchTerm
              ? 'No entries match your search criteria. Try a different keyword.'
              : 'Keep track of all money you gave to customers or borrowed from vendors and lenders.'}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
            <button
              type="button"
              onClick={() => handleOpenCreateModal('receivable')}
              className="btn btn-primary btn-sm"
              style={{ fontWeight: 700 }}
            >
              <Plus size={14} />
              <span>Record Money Given (Receivable)</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenCreateModal('payable')}
              className="btn btn-secondary btn-sm"
              style={{ fontWeight: 700 }}
            >
              <Plus size={14} />
              <span>Record Money Borrowed (Payable)</span>
            </button>
          </div>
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
          {filteredDebts.map((d) => {
            const isReceivable = d.type === 'receivable';
            const isSettled = d.status === 'settled' || d.balanceDue === 0;
            const isOverdue =
              d.status === 'overdue' || (Boolean(d.dueDate) && d.dueDate! < new Date().toISOString().slice(0, 10) && d.balanceDue > 0);
            const repayPercent = d.initialAmount > 0 ? Math.round((d.paidAmount / d.initialAmount) * 100) : 0;

            return (
              <div
                key={d.id}
                className="card card-hover"
                style={{
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.9rem',
                  border: isOverdue ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid var(--border-color)',
                  background: isOverdue ? 'rgba(239, 68, 68, 0.02)' : 'var(--bg-card)',
                }}
              >
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: 'var(--radius-sm)',
                        background: isReceivable ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                        color: isReceivable ? 'var(--success)' : 'var(--danger)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: isReceivable ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(239, 68, 68, 0.25)',
                      }}
                    >
                      {isReceivable ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>{d.partyName}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.15rem' }}>
                        <span
                          className="badge"
                          style={{
                            fontSize: '0.65rem',
                            padding: '0.1rem 0.4rem',
                            textTransform: 'capitalize',
                          }}
                        >
                          {d.partyType}
                        </span>
                        {d.partyPhone && (
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                            <Phone size={10} /> {d.partyPhone}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Direction Badge */}
                  <span
                    className="badge"
                    style={{
                      backgroundColor: isReceivable ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                      color: isReceivable ? 'var(--success)' : 'var(--danger)',
                      border: isReceivable ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(239, 68, 68, 0.25)',
                      fontSize: '0.675rem',
                      fontWeight: 700,
                    }}
                  >
                    {isReceivable ? 'To Receive' : 'To Pay'}
                  </span>
                </div>

                {/* Financial Balance Breakdown */}
                <div
                  style={{
                    padding: '0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-main)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Remaining Balance:</span>
                    <span
                      style={{
                        fontSize: '1.15rem',
                        fontWeight: 800,
                        fontFamily: "'JetBrains Mono', monospace",
                        color: isSettled ? 'var(--text-muted)' : isReceivable ? 'var(--success)' : 'var(--danger)',
                      }}
                    >
                      {currencySymbol}
                      {d.balanceDue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    <span>Principal: {currencySymbol}{d.initialAmount.toLocaleString('en-IN')}</span>
                    <span>Repaid: {currencySymbol}{d.paidAmount.toLocaleString('en-IN')} ({repayPercent}%)</span>
                  </div>

                  {/* Repayment Progress Bar */}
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
                        width: `${Math.min(100, repayPercent)}%`,
                        height: '100%',
                        background: isSettled ? 'var(--text-muted)' : isReceivable ? '#10b981' : '#f59e0b',
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                </div>

                {/* Date & Note Info */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.725rem' }}>
                  <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Calendar size={12} /> Issued: {d.issueDate}
                  </span>
                  {d.dueDate && (
                    <span
                      style={{
                        fontWeight: isOverdue ? 700 : 500,
                        color: isOverdue ? '#ef4444' : 'var(--text-secondary)',
                      }}
                    >
                      Due: {d.dueDate} {isOverdue && '(Overdue)'}
                    </span>
                  )}
                </div>

                {/* Footer Action Buttons */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)' }}>
                  {!isSettled ? (
                    <button
                      type="button"
                      onClick={() => handleOpenRepayModal(d)}
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: '0.725rem', gap: '0.35rem', fontWeight: 700 }}
                    >
                      <CreditCard size={13} />
                      <span>{isReceivable ? 'Receive Payment' : 'Pay Debt'}</span>
                    </button>
                  ) : (
                    <span className="badge" style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                      <CheckCircle2 size={12} style={{ color: 'var(--success)', marginRight: '4px' }} />
                      Fully Settled
                    </span>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedDebtForHistory(selectedDebtForHistory?.id === d.id ? null : d)}
                      title="View Installment History"
                      className="btn btn-secondary btn-sm"
                      style={{ width: '28px', height: '28px', padding: 0 }}
                    >
                      <History size={13} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(d)}
                      title="Edit Entry"
                      className="btn btn-secondary btn-sm"
                      style={{ width: '28px', height: '28px', padding: 0 }}
                    >
                      <Edit2 size={13} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(d)}
                      title="Archive Entry"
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
                  <th>Party Name</th>
                  <th>Type</th>
                  <th>Direction</th>
                  <th style={{ textAlign: 'right' }}>Principal</th>
                  <th style={{ textAlign: 'right' }}>Repaid</th>
                  <th style={{ textAlign: 'right' }}>Remaining Due</th>
                  <th>Issue Date</th>
                  <th>Due Date</th>
                  <th style={{ textAlign: 'center' }}>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDebts.map((d) => {
                  const isReceivable = d.type === 'receivable';
                  const isSettled = d.status === 'settled' || d.balanceDue === 0;
                  const isOverdue =
                    d.status === 'overdue' || (Boolean(d.dueDate) && d.dueDate! < new Date().toISOString().slice(0, 10) && d.balanceDue > 0);

                  return (
                    <tr key={d.id}>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                          <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{d.partyName}</span>
                          {d.partyPhone && (
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{d.partyPhone}</span>
                          )}
                        </div>
                      </td>

                      <td>
                        <span className="badge" style={{ fontSize: '0.675rem', textTransform: 'capitalize' }}>
                          {d.partyType}
                        </span>
                      </td>

                      <td>
                        <span
                          className="badge"
                          style={{
                            backgroundColor: isReceivable ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                            color: isReceivable ? 'var(--success)' : 'var(--danger)',
                            border: isReceivable ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(239, 68, 68, 0.25)',
                            fontSize: '0.675rem',
                            fontWeight: 700,
                          }}
                        >
                          {isReceivable ? 'To Receive' : 'To Pay'}
                        </span>
                      </td>

                      <td style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-secondary)' }}>
                        {currencySymbol}{d.initialAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>

                      <td style={{ textAlign: 'right', fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-secondary)' }}>
                        {currencySymbol}{d.paidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>

                      <td
                        style={{
                          textAlign: 'right',
                          fontFamily: "'JetBrains Mono', monospace",
                          fontWeight: 800,
                          color: isSettled ? 'var(--text-muted)' : isReceivable ? 'var(--success)' : 'var(--danger)',
                        }}
                      >
                        {currencySymbol}{d.balanceDue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>

                      <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{d.issueDate}</td>

                      <td style={{ fontSize: '0.75rem', color: isOverdue ? '#ef4444' : 'var(--text-secondary)', fontWeight: isOverdue ? 700 : 400 }}>
                        {d.dueDate || '—'} {isOverdue && '(Overdue)'}
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <span
                          className="badge"
                          style={{
                            fontSize: '0.675rem',
                            textTransform: 'capitalize',
                            color: isSettled ? 'var(--text-muted)' : isOverdue ? '#ef4444' : 'var(--text-primary)',
                          }}
                        >
                          {d.status}
                        </span>
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          {!isSettled && (
                            <button
                              type="button"
                              onClick={() => handleOpenRepayModal(d)}
                              className="btn btn-primary btn-sm"
                              style={{ height: '26px', padding: '0 0.5rem', fontSize: '0.7rem' }}
                            >
                              Pay
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedDebtForHistory(selectedDebtForHistory?.id === d.id ? null : d)}
                            className="btn btn-secondary btn-sm"
                            title="Installment History"
                            style={{ width: '26px', height: '26px', padding: 0 }}
                          >
                            <History size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(d)}
                            className="btn btn-secondary btn-sm"
                            title="Edit"
                            style={{ width: '26px', height: '26px', padding: 0 }}
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(d)}
                            className="btn btn-danger btn-sm"
                            title="Archive"
                            style={{ width: '26px', height: '26px', padding: 0 }}
                          >
                            <Trash2 size={12} />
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

      {/* Repayments History Drawer */}
      {selectedDebtForHistory && (
        <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem', border: '1px solid var(--primary-color, #6366f1)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <History size={18} style={{ color: 'var(--primary-color, #6366f1)' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                Repayment & Installment History: {selectedDebtForHistory.partyName}
              </h3>
              <span className="badge" style={{ fontSize: '0.7rem' }}>
                Remaining Balance: {currencySymbol}{selectedDebtForHistory.balanceDue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {selectedDebtForHistory.balanceDue > 0 && (
                <button
                  type="button"
                  onClick={() => handleOpenRepayModal(selectedDebtForHistory)}
                  className="btn btn-primary btn-sm"
                >
                  <CreditCard size={13} />
                  <span>Record Payment</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedDebtForHistory(null)}
                className="btn btn-secondary btn-sm"
                style={{ width: '28px', height: '28px', padding: 0 }}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div>
            {!selectedDebtForHistory.repayments || selectedDebtForHistory.repayments.length === 0 ? (
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                No repayments or installments have been recorded for this debt yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {selectedDebtForHistory.repayments.map((r, idx) => (
                  <div
                    key={r.id || idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.65rem 0.85rem',
                      background: 'var(--bg-main)',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.75rem',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                        Payment #{idx + 1} • {r.paymentMethod || 'Cash'}
                        {r.referenceNumber && (
                          <span style={{ fontWeight: 400, color: 'var(--text-secondary)', marginLeft: '0.4rem' }}>
                            (Ref: {r.referenceNumber})
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                        Date: {r.paymentDate} • Recorded by: {r.recordedBy || 'Admin'}
                        {r.notes && ` • "${r.notes}"`}
                      </div>
                    </div>

                    <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--success)', fontFamily: "'JetBrains Mono', monospace" }}>
                      +{currencySymbol}{Number(r.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Record Repayment Modal */}
      {showRepayModal && selectedDebtForRepay && (
        <div className="modal-overlay" style={{ zIndex: 100 }}>
          <div className="modal-content" style={{ maxWidth: '480px', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                  {selectedDebtForRepay.type === 'receivable' ? 'Record Received Payment' : 'Record Repayment Made'}
                </h3>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                  Party: <strong style={{ color: 'var(--text-primary)' }}>{selectedDebtForRepay.partyName}</strong> • Balance Due: <strong style={{ color: 'var(--primary-color, #6366f1)', fontFamily: "'JetBrains Mono', monospace" }}>{currencySymbol}{selectedDebtForRepay.balanceDue.toLocaleString('en-IN')}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRepayModal(false)}
                className="btn btn-secondary btn-sm"
                style={{ width: '28px', height: '28px', padding: 0 }}
              >
                <X size={16} />
              </button>
            </div>

            {repayError && (
              <div style={{ padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-sm)', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <AlertTriangle size={15} />
                {repayError}
              </div>
            )}

            <form onSubmit={handleRepaymentSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">
                  Repayment Amount ({currencySymbol}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={selectedDebtForRepay.balanceDue}
                  required
                  value={repayAmount}
                  onChange={(e) => setRepayAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder={`Max: ${selectedDebtForRepay.balanceDue}`}
                  className="form-input font-mono"
                  style={{ fontWeight: 700, fontSize: '1rem' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={repayDate}
                    onChange={(e) => setRepayDate(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Payment Mode</label>
                  <select
                    value={repayMethod}
                    onChange={(e) => setRepayMethod(e.target.value)}
                    className="form-select"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI / QR">UPI / QR Code</option>
                    <option value="Bank Transfer">Bank Transfer (NEFT/RTGS/IMPS)</option>
                    <option value="Credit/Debit Card">Credit/Debit Card</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Reference Number (UTR / Cheque No.)</label>
                <input
                  type="text"
                  value={repayReference}
                  onChange={(e) => setRepayReference(e.target.value)}
                  placeholder="e.g. UTR-982312 or Chq #4812"
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Notes</label>
                <input
                  type="text"
                  value={repayNotes}
                  onChange={(e) => setRepayNotes(e.target.value)}
                  placeholder="Optional payment notes..."
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setShowRepayModal(false)}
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
                  {isSubmitting ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Debt Modal */}
      {showEditorModal && (
        <div className="modal-overlay" style={{ zIndex: 100 }}>
          <div className="modal-content" style={{ maxWidth: '540px', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                <Landmark size={20} style={{ color: 'var(--primary-color, #6366f1)' }} />
                {editingDebt ? 'Edit Debt Record' : 'Record New Debt Entry'}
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
              {/* Debt Direction Selector */}
              <div className="form-group">
                <label className="form-label">Debt Type / Direction *</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setFormType('receivable');
                      if (formPartyType === 'vendor' || formPartyType === 'lender') {
                        setFormPartyType('customer');
                      }
                    }}
                    className={`btn btn-sm ${formType === 'receivable' ? 'btn-success' : 'btn-secondary'}`}
                    style={{ fontWeight: 700, gap: '0.35rem', height: '36px' }}
                  >
                    <ArrowDownLeft size={15} />
                    <span>To Receive (You Gave)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormType('payable');
                      if (formPartyType === 'customer') {
                        setFormPartyType('vendor');
                      }
                    }}
                    className={`btn btn-sm ${formType === 'payable' ? 'btn-danger' : 'btn-secondary'}`}
                    style={{ fontWeight: 700, gap: '0.35rem', height: '36px' }}
                  >
                    <ArrowUpRight size={15} />
                    <span>To Pay (You Borrowed)</span>
                  </button>
                </div>
              </div>

              {/* Party Information */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">Party / Person / Business Name *</label>
                  <input
                    type="text"
                    required
                    value={formPartyName}
                    onChange={(e) => setFormPartyName(e.target.value)}
                    placeholder="e.g. Ramesh Traders, John Doe"
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Party Role</label>
                  <select
                    value={formPartyType}
                    onChange={(e) => setFormPartyType(e.target.value as DebtPartyType)}
                    className="form-select"
                  >
                    <option value="customer">Customer</option>
                    <option value="vendor">Vendor / Supplier</option>
                    <option value="lender">Lender / Bank</option>
                    <option value="employee">Employee / Partner</option>
                    <option value="other">Other Party</option>
                  </select>
                </div>
              </div>

              {/* Contact Details */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">Phone Number</label>
                  <input
                    type="tel"
                    value={formPartyPhone}
                    onChange={(e) => setFormPartyPhone(e.target.value)}
                    placeholder="e.g. +91 98765 43210"
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Link CRM Client (Optional)</label>
                  <select
                    value={formLinkedClientId}
                    onChange={(e) => {
                      setFormLinkedClientId(e.target.value);
                      const matched = clients.find((c) => c.id === e.target.value);
                      if (matched && !formPartyName) {
                        setFormPartyName(matched.name);
                        setFormPartyPhone(matched.phone || '');
                        setFormPartyEmail(matched.email || '');
                      }
                    }}
                    className="form-select"
                  >
                    <option value="">-- No linked client --</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.company ? `(${c.company})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Financial Amounts & Dates */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">Principal Debt Amount ({currencySymbol}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={formInitialAmount}
                    onChange={(e) => setFormInitialAmount(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="e.g. 50000"
                    className="form-input font-mono"
                    style={{ fontWeight: 700 }}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Issue Date *</label>
                  <input
                    type="date"
                    required
                    value={formIssueDate}
                    onChange={(e) => setFormIssueDate(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">Target Repayment Due Date</label>
                  <input
                    type="date"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Interest Rate (% p.a. optional)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={formInterestRate}
                    onChange={(e) => setFormInterestRate(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="0 if zero-interest"
                    className="form-input font-mono"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Description / Reason / Purpose</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="e.g. Advance payment for bulk raw materials, emergency loan, or credit purchase"
                  className="form-textarea"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Reference / Agreement / Voucher Number</label>
                <input
                  type="text"
                  value={formReferenceNumber}
                  onChange={(e) => setFormReferenceNumber(e.target.value)}
                  placeholder="e.g. AGR-2026-09 or PO-883"
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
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
                  {isSubmitting ? 'Saving...' : editingDebt ? 'Update Debt Record' : 'Save Debt Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
