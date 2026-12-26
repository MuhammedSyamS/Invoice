import React, { useState, useMemo } from 'react';
import type { RecurringTemplate, Client, Invoice, BusinessSettings } from '../types/invoice';
import { DEFAULT_CURRENCIES, getCurrencySymbol } from '../services/storageService';
import {
  Repeat,
  Plus,
  Zap,
  Trash2,
  X,
  TrendingUp,
  IndianRupee,
  Clock,
  Pause,
  Play,
  Calendar,
  RefreshCw,
} from 'lucide-react';

interface RecurringListProps {
  recurring: RecurringTemplate[];
  clients: Client[];
  invoices?: Invoice[];
  settings: BusinessSettings;
  onGenerateInvoice: (template: RecurringTemplate) => Promise<void> | void;
  onGenerateAllDue?: () => Promise<void> | void;
  onAddRecurring: (template: RecurringTemplate) => Promise<void> | void;
  onToggleRecurring?: (templateId: string, patch: { status?: 'active' | 'paused'; autoGenerate?: boolean }) => Promise<void> | void;
  onDeleteRecurring: (templateId: string) => Promise<void> | void;
}

const computeInitialNextDueDate = (billingDay: number): string => {
  const safeDay = Math.min(28, Math.max(1, Number(billingDay) || 1));
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = now.getDate();
  const target = today <= safeDay ? new Date(y, m, safeDay) : new Date(y, m + 1, safeDay);
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
};

const cycleTotalWithTax = (amount: number, taxRate = 18): number => {
  const base = Number(amount) || 0;
  return Math.round(base + (base * (Number(taxRate) || 0)) / 100);
};

const monthlyEquivalent = (cycleTotal: number, frequency: string): number => {
  if (frequency === 'weekly') return Math.round(cycleTotal * 4.33);
  if (frequency === 'quarterly') return Math.round(cycleTotal / 3);
  if (frequency === 'yearly' || frequency === 'annually') return Math.round(cycleTotal / 12);
  return cycleTotal;
};

export const RecurringList: React.FC<RecurringListProps> = ({
  recurring,
  clients,
  invoices = [],
  settings,
  onGenerateInvoice,
  onGenerateAllDue,
  onAddRecurring,
  onToggleRecurring,
  onDeleteRecurring,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('Monthly Retainer & Services');
  const [selectedClientId, setSelectedClientId] = useState<string>(() => clients[0]?.id || '');
  const [frequency, setFrequency] = useState<'weekly' | 'monthly' | 'quarterly' | 'annually'>('monthly');
  const [billingDay, setBillingDay] = useState<number>(1);
  const [amount, setAmount] = useState<number>(0);
  const [taxRate, setTaxRate] = useState<number>(() => settings.defaultTaxRate ?? 18);
  const [paymentTermsDays, setPaymentTermsDays] = useState<number>(() => settings.defaultPaymentTermsDays ?? 15);
  const [autoGenerate, setAutoGenerate] = useState<boolean>(true);
  const [currency, setCurrency] = useState<string>(() => settings.currency || 'INR');
  const [notes, setNotes] = useState<string>('');
  const [isGeneratingAll, setIsGeneratingAllDue] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const defaultSymbol = getCurrencySymbol(settings.currency || 'INR');
  const todayStr = new Date().toISOString().slice(0, 10);
  const currentMonth = todayStr.slice(0, 7);

  const selectedClient = clients.find((c) => c.id === selectedClientId) || clients[0];

  // Real-time calculation of "How much amount we want to get"
  const analytics = useMemo(() => {
    let monthlyRecurringTotal = 0;
    let dueNowCount = 0;
    let dueNowAmount = 0;
    let upcomingThisMonth = 0;
    let activeAutoCount = 0;

    const clientMap = new Map<
      string,
      {
        clientId: string;
        clientName: string;
        clientCompany: string;
        unpaidInvoiceBalance: number;
        monthlyRecurringAmount: number;
        activeContracts: number;
        nextBillingDate: string | null;
      }
    >();

    const ensure = (id: string, name: string, company: string) => {
      const key = id || name || 'unknown';
      if (!clientMap.has(key)) {
        clientMap.set(key, {
          clientId: key,
          clientName: name || 'Client',
          clientCompany: company || '',
          unpaidInvoiceBalance: 0,
          monthlyRecurringAmount: 0,
          activeContracts: 0,
          nextBillingDate: null,
        });
      }
      return clientMap.get(key)!;
    };

    let outstandingReceivables = 0;
    for (const inv of invoices) {
      if (inv.status === 'cancelled' || inv.status === 'paid') continue;
      const total = Number(inv.total) || 0;
      const paid = Number(inv.paidAmount) || 0;
      const bal = inv.balanceDue !== undefined && inv.balanceDue !== null ? Math.max(0, Number(inv.balanceDue)) : Math.max(0, total - paid);
      if (bal > 0.01) {
        outstandingReceivables += bal;
        const entry = ensure(inv.clientId, inv.clientName, inv.clientCompany);
        entry.unpaidInvoiceBalance += bal;
      }
    }

    for (const t of recurring) {
      if (t.status !== 'active') continue;
      if (t.autoGenerate) activeAutoCount += 1;

      const tTax = t.taxRate ?? settings.defaultTaxRate ?? 18;
      const cycleTotal = cycleTotalWithTax(t.amount, tTax);
      const mEq = monthlyEquivalent(cycleTotal, t.frequency);
      monthlyRecurringTotal += mEq;

      const currentPeriod = t.nextDueDate ? t.nextDueDate.slice(0, 7) : '';
      const alreadyDone = t.lastGeneratedPeriod && t.nextDueDate && t.lastGeneratedPeriod === currentPeriod;
      if (t.nextDueDate && t.nextDueDate <= todayStr && !alreadyDone) {
        dueNowCount += 1;
        dueNowAmount += cycleTotal;
      }
      if (t.nextDueDate && t.nextDueDate.slice(0, 7) <= currentMonth && !alreadyDone) {
        upcomingThisMonth += cycleTotal;
      }

      const entry = ensure(t.clientId, t.clientName, t.clientCompany);
      entry.monthlyRecurringAmount += mEq;
      entry.activeContracts += 1;
      if (!entry.nextBillingDate || (t.nextDueDate && t.nextDueDate < entry.nextBillingDate)) {
        entry.nextBillingDate = t.nextDueDate || null;
      }
    }

    const byClient = Array.from(clientMap.values())
      .map((c) => ({ ...c, totalExpectedToGet: c.unpaidInvoiceBalance + c.monthlyRecurringAmount }))
      .sort((a, b) => b.totalExpectedToGet - a.totalExpectedToGet);

    return {
      outstandingReceivables: Math.round(outstandingReceivables),
      monthlyRecurringTotal,
      dueNowCount,
      dueNowAmount,
      upcomingThisMonth,
      activeAutoCount,
      totalExpectedToGet: Math.round(outstandingReceivables + upcomingThisMonth),
      byClient,
    };
  }, [recurring, invoices, settings.defaultTaxRate, todayStr, currentMonth]);

  const handleOpenModal = () => {
    setSelectedClientId(clients[0]?.id || '');
    setTitle('Monthly Retainer & Services');
    setFrequency('monthly');
    setBillingDay(1);
    setAmount(0);
    setTaxRate(settings.defaultTaxRate ?? 18);
    setPaymentTermsDays(settings.defaultPaymentTermsDays ?? 15);
    setAutoGenerate(true);
    setCurrency(settings.currency || 'INR');
    setNotes('');
    setShowModal(true);
  };

  const handleCreateRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !amount || Number(amount) <= 0) return;

    const targetClient = clients.find((c) => c.id === selectedClientId) || selectedClient;
    const baseAmount = Number(amount);
    const nextDueDate = computeInitialNextDueDate(billingDay);

    const newTemplate: RecurringTemplate = {
      id: `rec-${Date.now()}`,
      title: title.trim(),
      clientId: targetClient?.id || selectedClientId || `cli-${Date.now()}`,
      clientName: targetClient?.name || 'Client',
      clientCompany: targetClient?.company || targetClient?.name || 'Company',
      frequency,
      items: [
        {
          id: `ritem-${Date.now()}`,
          description: title.trim(),
          quantity: 1,
          unitPrice: baseAmount,
          taxRate: Number(taxRate) || 0,
          amount: baseAmount,
        },
      ],
      amount: baseAmount,
      taxRate: Number(taxRate) || 0,
      paymentTermsDays: Number(paymentTermsDays) || 15,
      billingDay: Math.min(28, Math.max(1, Number(billingDay) || 1)),
      autoGenerate,
      currency,
      nextDueDate,
      notes: notes.trim(),
      status: 'active',
    };

    await onAddRecurring(newTemplate);
    setShowModal(false);
  };

  const handleRunDue = async () => {
    if (!onGenerateAllDue || isGeneratingAll) return;
    setIsGeneratingAllDue(true);
    try {
      await onGenerateAllDue();
    } finally {
      setIsGeneratingAllDue(false);
    }
  };

  const handleSingleAction = async (id: string, fn: () => Promise<void> | void) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const formatAmount = (num: number, code?: string) => {
    const symbol = code ? getCurrencySymbol(code) : defaultSymbol;
    return `${symbol}${Math.round(num).toLocaleString('en-IN')}`;
  };

  const previewTotal = cycleTotalWithTax(amount, taxRate);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header & Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Repeat size={24} color="var(--primary-color)" />
            <span>Auto-Invoices &amp; Monthly Receivables</span>
          </h1>
          <p className="page-subtitle">
            Set up monthly auto-generated client invoices and track the exact total amount to receive every month.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
          {onGenerateAllDue && (
            <button
              type="button"
              onClick={handleRunDue}
              disabled={isGeneratingAll}
              className="btn btn-secondary"
              title="Check and generate all active recurring invoices that are due today"
            >
              <RefreshCw size={15} className={isGeneratingAll ? 'spin' : ''} />
              <span>{isGeneratingAll ? 'Generating...' : `Generate Due Now (${analytics.dueNowCount})`}</span>
            </button>
          )}
          <button type="button" onClick={handleOpenModal} className="btn btn-primary">
            <Plus size={16} />
            <span>New Monthly Auto-Invoice</span>
          </button>
        </div>
      </div>

      {/* 4 Receivable KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.9rem' }}>
        <div className="card" style={{ borderLeft: '4px solid var(--primary-color)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--primary-color)', textTransform: 'uppercase' }}>
              Total Amount to Get
            </span>
            <TrendingUp size={17} color="var(--primary-color)" />
          </div>
          <div className="font-mono" style={{ fontSize: '1.65rem', fontWeight: 900, marginTop: '0.35rem', color: 'var(--text-primary)' }}>
            {formatAmount(analytics.totalExpectedToGet)}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            Unpaid invoices + upcoming auto-invoices
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Monthly Recurring (incl. GST)
            </span>
            <Repeat size={16} color="var(--success)" />
          </div>
          <div className="font-mono" style={{ fontSize: '1.55rem', fontWeight: 800, marginTop: '0.35rem', color: 'var(--success)' }}>
            {formatAmount(analytics.monthlyRecurringTotal)}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            Across {recurring.filter((t) => t.status === 'active').length} active contract(s)
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Existing Unpaid Balance
            </span>
            <IndianRupee size={16} color="var(--warning)" />
          </div>
          <div className="font-mono" style={{ fontSize: '1.55rem', fontWeight: 800, marginTop: '0.35rem', color: 'var(--warning)' }}>
            {formatAmount(analytics.outstandingReceivables)}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            Remaining balance on issued invoices
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Auto-Generate Active
            </span>
            <Clock size={16} color="var(--info)" />
          </div>
          <div style={{ fontSize: '1.55rem', fontWeight: 800, marginTop: '0.35rem', color: 'var(--text-primary)' }}>
            {analytics.activeAutoCount}
          </div>
          <div style={{ fontSize: '0.72rem', color: analytics.dueNowCount > 0 ? 'var(--warning)' : 'var(--text-muted)', marginTop: '0.25rem' }}>
            {analytics.dueNowCount > 0
              ? `${analytics.dueNowCount} due now (${formatAmount(analytics.dueNowAmount)})`
              : 'Runs automatically every hour on server'}
          </div>
        </div>
      </div>

      {/* Per-Client "How Much Amount to Get" Breakdown */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.9rem 1.25rem', borderBottom: '1px solid var(--border-color)' }}>
          <h3 className="section-title">Client-Wise Amount to Receive</h3>
          <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
            Combines remaining unpaid invoice balances with active monthly recurring contracts (incl. GST)
          </p>
        </div>
        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Client</th>
                <th>Active Contracts</th>
                <th>Unpaid Invoices</th>
                <th>Monthly Recurring</th>
                <th>Next Billing</th>
                <th style={{ textAlign: 'right' }}>Total to Get</th>
              </tr>
            </thead>
            <tbody>
              {analytics.byClient.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '1.75rem', color: 'var(--text-muted)' }}>
                    No unpaid invoices or active monthly retainers yet. Click &ldquo;New Monthly Auto-Invoice&rdquo; to set one up.
                  </td>
                </tr>
              ) : (
                analytics.byClient.map((row) => (
                  <tr key={row.clientId}>
                    <td>
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                        {row.clientCompany || row.clientName}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{row.clientName}</div>
                    </td>
                    <td className="font-mono">{row.activeContracts}</td>
                    <td className="font-mono" style={{ color: row.unpaidInvoiceBalance > 0 ? 'var(--warning)' : 'var(--text-muted)' }}>
                      {formatAmount(row.unpaidInvoiceBalance)}
                    </td>
                    <td className="font-mono" style={{ color: row.monthlyRecurringAmount > 0 ? 'var(--success)' : 'var(--text-muted)' }}>
                      {formatAmount(row.monthlyRecurringAmount)}
                    </td>
                    <td className="font-mono" style={{ fontSize: '0.78rem' }}>
                      {row.nextBillingDate || '—'}
                    </td>
                    <td className="font-mono" style={{ textAlign: 'right', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {formatAmount(row.totalExpectedToGet)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Grid of Auto-Invoice Templates */}
      {recurring.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.5rem' }}>
          <Repeat size={30} color="var(--text-muted)" style={{ marginBottom: '0.6rem' }} />
          <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
            No monthly auto-invoice contracts configured yet
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.25rem', marginBottom: '1rem' }}>
            Create a monthly retainer so Highphaus automatically generates invoices on your chosen billing day and calculates total receivables.
          </p>
          <button type="button" className="btn btn-primary" onClick={handleOpenModal}>
            <Plus size={16} />
            <span>Create First Auto-Invoice</span>
          </button>
        </div>
      ) : (
        <div className="grid-2">
          {recurring.map((tmpl) => {
            const tTax = tmpl.taxRate ?? settings.defaultTaxRate ?? 18;
            const totalWithTax = cycleTotalWithTax(tmpl.amount, tTax);
            const isActive = tmpl.status === 'active';
            const isBusy = busyId === tmpl.id;

            return (
              <div key={tmpl.id} className="card card-hover" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.9rem' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.85rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                      <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'var(--bg-input)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--border-color)', flexShrink: 0 }}>
                        <Repeat size={18} color={isActive ? 'var(--success)' : 'var(--text-muted)'} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {tmpl.title}
                        </h3>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          {tmpl.clientCompany} ({tmpl.clientName})
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      <span className={`badge ${isActive ? 'badge-paid' : 'badge-draft'}`} style={{ textTransform: 'capitalize' }}>
                        {tmpl.frequency} • {tmpl.status}
                      </span>
                      <span
                        className="badge"
                        style={{
                          background: tmpl.autoGenerate ? 'var(--info-bg)' : 'var(--bg-card-light)',
                          color: tmpl.autoGenerate ? 'var(--info)' : 'var(--text-muted)',
                          border: `1px solid ${tmpl.autoGenerate ? 'var(--info-border)' : 'var(--border-color)'}`,
                        }}
                      >
                        {tmpl.autoGenerate ? 'Auto: ON' : 'Auto: OFF'}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', background: 'var(--bg-input)', padding: '0.8rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                    <div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        Cycle Total (incl. {tTax}% GST)
                      </div>
                      <div className="font-mono" style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.15rem' }}>
                        {formatAmount(totalWithTax, tmpl.currency)}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        Base: {formatAmount(tmpl.amount, tmpl.currency)}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Next Billing Date</div>
                      <div className="font-mono" style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.15rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        <Calendar size={13} />
                        {tmpl.nextDueDate}
                      </div>
                      {tmpl.lastGeneratedDate && (
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          Last: {tmpl.lastGeneratedDate}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', borderTop: '1px solid var(--border-color)', paddingTop: '0.8rem' }}>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSingleAction(tmpl.id, () => onGenerateInvoice(tmpl))}
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1, minWidth: '140px' }}
                  >
                    <Zap size={13} />
                    <span>{isBusy ? 'Generating...' : 'Generate Now'}</span>
                  </button>

                  {onToggleRecurring && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSingleAction(tmpl.id, () => onToggleRecurring(tmpl.id, { autoGenerate: !tmpl.autoGenerate }))}
                        className="btn btn-outline btn-sm"
                        title="Toggle automatic monthly generation"
                      >
                        <span>{tmpl.autoGenerate ? 'Disable Auto' : 'Enable Auto'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSingleAction(tmpl.id, () => onToggleRecurring(tmpl.id, { status: isActive ? 'paused' : 'active' }))}
                        className="btn btn-secondary btn-sm"
                        title={isActive ? 'Pause Contract' : 'Resume Contract'}
                      >
                        {isActive ? <Pause size={13} /> : <Play size={13} />}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSingleAction(tmpl.id, () => onDeleteRecurring(tmpl.id))}
                    className="btn btn-danger btn-sm"
                    title="Archive Contract"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Monthly Auto-Invoice Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" style={{ maxWidth: '520px', width: '95%', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 className="section-title">Setup Monthly Auto-Invoice</h3>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Automatically generates invoices on schedule and prevents duplicates
                </p>
              </div>
              <button type="button" onClick={() => setShowModal(false)} className="btn-icon" aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateRecurring} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label">Contract / Service Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Monthly Performance Marketing Retainer"
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Client *</label>
                {clients.length === 0 ? (
                  <div style={{ fontSize: '0.78rem', color: 'var(--warning)' }}>
                    Please add a customer in the Customers section first.
                  </div>
                ) : (
                  <select
                    required
                    value={selectedClientId}
                    onChange={(e) => setSelectedClientId(e.target.value)}
                    className="form-select"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company || c.name} ({c.name})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">Billing Frequency</label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as 'weekly' | 'monthly' | 'quarterly' | 'annually')}
                    className="form-select"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="annually">Yearly</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Billing Day (1–28)</label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={billingDay}
                    onChange={(e) => setBillingDay(Math.min(28, Math.max(1, Number(e.target.value) || 1)))}
                    className="form-input font-mono"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">Amount (Excl. GST) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={amount || ''}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    placeholder="e.g. 50000"
                    className="form-input font-mono"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">GST Rate (%)</label>
                  <select
                    value={taxRate}
                    onChange={(e) => setTaxRate(Number(e.target.value))}
                    className="form-select font-mono"
                  >
                    {[0, 5, 12, 18, 28].map((r) => (
                      <option key={r} value={r}>{r}%</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Due Terms (Days)</label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={paymentTermsDays}
                    onChange={(e) => setPaymentTermsDays(Number(e.target.value) || 0)}
                    className="form-input font-mono"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Currency</label>
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="form-select">
                  {DEFAULT_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0.7rem 0.9rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.82rem',
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  Invoice Total (Next: <strong className="font-mono">{computeInitialNextDueDate(billingDay)}</strong>)
                </span>
                <strong className="font-mono" style={{ fontSize: '1.05rem', color: 'var(--success)' }}>
                  {formatAmount(previewTotal, currency)}
                </strong>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoGenerate}
                  onChange={(e) => setAutoGenerate(e.target.checked)}
                />
                <span>Enable automatic invoice generation every {frequency === 'annually' ? 'year' : frequency.slice(0, -2)}</span>
              </label>

              <div className="form-group">
                <label className="form-label">Invoice Notes (Optional)</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Terms or payment instructions included on auto-generated invoices..."
                  className="form-textarea"
                  style={{ minHeight: '56px' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.35rem' }}>
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary" style={{ flex: 1 }}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={clients.length === 0}>
                  Save Auto-Invoice Setup
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
