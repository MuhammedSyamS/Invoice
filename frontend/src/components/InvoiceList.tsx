import React, { useState } from 'react';
import type { Invoice, Category, Payment } from '../types/invoice';
import { getCurrencySymbol, formatAuditDateTime } from '../services/storageService';
import { ExportDropdown } from './ExportDropdown';
import type { ExportDataOptions } from '../services/exportService';
import {
  Search,
  Plus,
  Eye,
  Edit,
  CheckCircle,
  Copy,
  Trash2,
  FileText,
  CreditCard,
  Filter,
  Clock,
} from 'lucide-react';
import type { DateRangeFilterState } from '../types/dateFilter';
import { UniversalDateFilter } from './common/UniversalDateFilter';
import { buildDateFilterState, isDateInRange } from '../utils/dateFilterUtils';
import { PaymentAgingModal } from './PaymentAgingModal';

interface InvoiceListProps {
  invoices: Invoice[];
  categories?: Category[];
  payments?: Payment[];
  onNewInvoice: () => void;
  onViewInvoice: (invoice: Invoice) => void;
  onEditInvoice: (invoice: Invoice) => void;
  onMarkPaid: (invoiceId: string) => void;
  onOpenRecordPayment?: (invoice: Invoice) => void;
  onDuplicateInvoice: (invoice: Invoice) => void;
  onDeleteInvoice: (invoiceId: string) => void;
}

export const InvoiceList: React.FC<InvoiceListProps> = ({
  invoices,
  categories = [],
  onNewInvoice,
  onViewInvoice,
  onEditInvoice,
  onMarkPaid,
  onOpenRecordPayment,
  onDuplicateInvoice,
  onDeleteInvoice,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<DateRangeFilterState>(() => buildDateFilterState('all'));
  const [showAgingModal, setShowAgingModal] = useState(false);

  const filteredInvoices = invoices.filter((inv) => {
    const term = (searchTerm || '').toLowerCase();
    const matchesSearch =
      (inv.invoiceNumber || '').toLowerCase().includes(term) ||
      (inv.clientCompany || '').toLowerCase().includes(term) ||
      (inv.clientName || '').toLowerCase().includes(term);

    const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;

    let matchesCategory = true;
    if (categoryFilter !== 'all') {
      if (categoryFilter === 'uncategorized') {
        const hasDirectCat = !!inv.categoryId;
        const hasItemCat = inv.items?.some((it) => !!it.categoryId);
        matchesCategory = !hasDirectCat && !hasItemCat;
      } else {
        const matchesDirect = inv.categoryId === categoryFilter;
        const matchesItem = inv.items?.some((it) => it.categoryId === categoryFilter);
        matchesCategory = matchesDirect || matchesItem;
      }
    }

    const matchesDate = isDateInRange(inv.issueDate, dateFilter.startDate, dateFilter.endDate);

    return matchesSearch && matchesStatus && matchesCategory && matchesDate;
  });

  const getExportData = (): ExportDataOptions => {
    const headers = [
      'Invoice #',
      'Category',
      'Client Company',
      'Client Name',
      'Issue Date',
      'Due Date',
      'Total',
      'Paid Amount',
      'Balance Due',
      'Currency',
      'Status',
    ];
    const rows = filteredInvoices.map((inv) => [
      inv.invoiceNumber,
      inv.categoryName || 'General',
      inv.clientCompany || '',
      inv.clientName || '',
      inv.issueDate,
      inv.dueDate,
      inv.total,
      inv.paidAmount || 0,
      inv.balanceDue ?? inv.total,
      inv.currency,
      inv.status.toUpperCase(),
    ]);

    const totalRevenue = filteredInvoices.reduce((sum, inv) => sum + (inv.total || 0), 0);
    const totalCollected = filteredInvoices.reduce((sum, inv) => sum + (inv.paidAmount || 0), 0);
    const totalPending = filteredInvoices.reduce((sum, inv) => sum + (inv.balanceDue ?? inv.total ?? 0), 0);

    return {
      filename: `invoices_directory_${new Date().toISOString().slice(0, 10)}`,
      title: 'Invoices Directory & Customer Ledger',
      subtitle: 'Tax Invoices, Payment Statuses & Receivables',
      headers,
      rows,
      jsonData: filteredInvoices,
      summaryCards: [
        { label: 'Total Invoiced', value: `$${totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 2 })}` },
        { label: 'Total Realized', value: `$${totalCollected.toLocaleString('en-US', { minimumFractionDigits: 2 })}` },
        { label: 'Total Outstanding', value: `$${totalPending.toLocaleString('en-US', { minimumFractionDigits: 2 })}` },
        { label: 'Invoice Count', value: String(filteredInvoices.length) },
      ],
    };
  };

  const getStatusCount = (status: string) => {
    if (status === 'all') return invoices.length;
    return invoices.filter((i) => i.status === status).length;
  };

  const formatAmount = (num: number, currencyCode: string) => {
    const symbol = getCurrencySymbol(currencyCode);
    return `${symbol}${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header & Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            Invoice Directory & Ledger
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.2rem' }}>
            Manage invoices, status updates, PDF downloads, and payments.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowAgingModal(true)}
            className="btn btn-warning"
            style={{ fontWeight: 700 }}
          >
            <Clock size={15} />
            <span>Aging Report</span>
          </button>
          <ExportDropdown
            getData={getExportData}
            label="Export Data"
            tooltip="Export invoices to Excel, PDF, CSV, JSON and more"
          />
          <button onClick={onNewInvoice} className="btn btn-primary">
            <Plus size={18} />
            <span>Create Invoice</span>
          </button>
        </div>
      </div>

      {/* Universal Date Filter Toolbar */}
      <UniversalDateFilter filterState={dateFilter} onChange={setDateFilter} />

      {/* Filter Tabs & Search Bar */}
      <div className="card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          {/* Status Tabs */}
          <div className="filter-tabs-scroll">
            {['all', 'draft', 'sent', 'partially_paid', 'overdue', 'paid', 'cancelled'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.825rem',
                  fontWeight: 600,
                  textTransform: 'capitalize',
                  cursor: 'pointer',
                  border: '1px solid',
                  borderColor: statusFilter === st ? 'var(--text-primary)' : 'transparent',
                  background: statusFilter === st ? 'var(--bg-card-light)' : 'var(--bg-input)',
                  color: statusFilter === st ? 'var(--text-primary)' : 'var(--text-secondary)',
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap',
                }}
              >
                {st.replace('_', ' ')} ({getStatusCount(st)})
              </button>
            ))}
          </div>

          {/* Controls: Category Selector & Search Box */}
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap', width: '100%', maxWidth: '620px', justifyContent: 'flex-end' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: '180px' }}>
              <Filter size={15} color="var(--text-muted)" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="form-select"
                style={{ fontSize: '0.825rem', padding: '0.45rem 0.65rem' }}
                aria-label="Filter by Category"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value="uncategorized">Uncategorized</option>
              </select>
            </div>

            {/* Search Box */}
            <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
              <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search invoices or clients..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="form-input"
                style={{ paddingLeft: '2.3rem' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Invoices Desktop Table View */}
      <div className="table-container responsive-desktop-table">
        <table className="data-table">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Client / Category</th>
              <th>Issue Date</th>
              <th>Due Date</th>
              <th>Amount / Balance</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                  <FileText size={40} style={{ opacity: 0.3, marginBottom: '0.5rem' }} />
                  <div>No invoices match your filter criteria.</div>
                </td>
              </tr>
            ) : (
              filteredInvoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="font-mono" style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                    <div>{inv.invoiceNumber}</div>
                    {inv.lastModifiedAt ? (
                      <div style={{ fontSize: '0.675rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '3px' }}>
                        Edited by <strong style={{ color: 'var(--text-secondary)' }}>{inv.lastModifiedBy || 'Admin'}</strong>
                        <br />
                        {formatAuditDateTime(inv.lastModifiedAt)}
                      </div>
                    ) : inv.createdAt ? (
                      <div style={{ fontSize: '0.675rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '3px' }}>
                        Created: {formatAuditDateTime(inv.createdAt)}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{inv.clientCompany}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.2rem' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{inv.clientName}</span>
                      {inv.categoryName && (
                        <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '4px', background: 'var(--bg-input)', border: '1px solid var(--border-color)', fontWeight: 700, color: 'var(--text-secondary)' }}>
                          {inv.categoryName}
                        </span>
                      )}
                    </div>
                  </td>
                  <td>{inv.issueDate}</td>
                  <td>{inv.dueDate}</td>
                  <td>
                    <div style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                      {formatAmount(inv.total, inv.currency)}
                    </div>
                    {inv.paidAmount !== undefined && inv.paidAmount > 0 && (
                      <div style={{ fontSize: '0.725rem', marginTop: '2px' }}>
                        <span style={{ color: '#059669', fontWeight: 600 }}>
                          Paid: {formatAmount(inv.paidAmount, inv.currency)}
                        </span>
                        {inv.balanceDue !== undefined && inv.balanceDue > 0 && (
                          <span style={{ color: '#ef4444', fontWeight: 700, marginLeft: '4px' }}>
                            • Due: {formatAmount(inv.balanceDue, inv.currency)}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className={`badge badge-${inv.status}`} style={{ textTransform: 'capitalize' }}>
                      {inv.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                      {inv.status !== 'paid' && onOpenRecordPayment && (
                        <button
                          onClick={() => onOpenRecordPayment(inv)}
                          className="btn btn-primary btn-sm"
                          title="Record Payment"
                          style={{ padding: '0.35rem 0.5rem' }}
                        >
                          <CreditCard size={14} />
                        </button>
                      )}
                      <button
                        onClick={() => onViewInvoice(inv)}
                        className="btn btn-secondary btn-sm"
                        title="View / Download PDF"
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        onClick={() => onEditInvoice(inv)}
                        className="btn btn-secondary btn-sm"
                        title="Edit Invoice"
                      >
                        <Edit size={14} />
                      </button>
                      {inv.status !== 'paid' && !onOpenRecordPayment && (
                        <button
                          onClick={() => onMarkPaid(inv.id)}
                          className="btn btn-secondary btn-sm"
                          title="Mark as Paid"
                        >
                          <CheckCircle size={14} />
                        </button>
                      )}
                      <button
                        onClick={() => onDuplicateInvoice(inv)}
                        className="btn btn-secondary btn-sm"
                        title="Duplicate Invoice"
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        onClick={() => onDeleteInvoice(inv.id)}
                        className="btn btn-danger btn-sm"
                        title="Delete Invoice"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Invoices Mobile Cards View */}
      <div className="responsive-mobile-cards">
        {filteredInvoices.length === 0 ? (
          <div className="card empty-state" style={{ padding: '2.5rem 1rem' }}>
            <FileText size={36} style={{ opacity: 0.3 }} />
            <div className="empty-state-title">No invoices found</div>
            <div className="empty-state-desc">No invoices match your filter criteria.</div>
            <button onClick={onNewInvoice} className="btn btn-primary btn-sm" style={{ marginTop: '0.5rem' }}>
              <Plus size={14} />
              <span>Create First Invoice</span>
            </button>
          </div>
        ) : (
          filteredInvoices.map((inv) => (
            <div key={inv.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="font-mono" style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                  {inv.invoiceNumber}
                </span>
                <span className={`badge badge-${inv.status}`} style={{ textTransform: 'capitalize' }}>
                  {inv.status.replace('_', ' ')}
                </span>
              </div>

              <div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{inv.clientCompany}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.2rem' }}>
                  {inv.clientName && inv.clientName !== inv.clientCompany && (
                    <span style={{ fontSize: '0.775rem', color: 'var(--text-secondary)' }}>{inv.clientName}</span>
                  )}
                  {inv.categoryName && (
                    <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '4px', background: 'var(--bg-input)', border: '1px solid var(--border-color)', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      {inv.categoryName}
                    </span>
                  )}
                </div>
                {inv.lastModifiedAt ? (
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Edited by <strong style={{ color: 'var(--text-secondary)' }}>{inv.lastModifiedBy || 'Admin'}</strong> on {formatAuditDateTime(inv.lastModifiedAt)}
                  </div>
                ) : inv.createdAt ? (
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Created: {formatAuditDateTime(inv.createdAt)}
                  </div>
                ) : null}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-input)', padding: '0.5rem 0.75rem', borderRadius: 'var(--radius-sm)' }}>
                <div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Due Date</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{inv.dueDate}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Total / Balance</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {formatAmount(inv.total, inv.currency)}
                  </div>
                  {inv.balanceDue !== undefined && inv.balanceDue > 0 && (
                    <div style={{ fontSize: '0.725rem', color: '#ef4444', fontWeight: 700 }}>
                      Due: {formatAmount(inv.balanceDue, inv.currency)}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: inv.status !== 'paid' && onOpenRecordPayment ? 'repeat(5, 1fr)' : (inv.status !== 'paid' ? 'repeat(5, 1fr)' : 'repeat(4, 1fr)'), gap: '0.35rem', paddingTop: '0.35rem', borderTop: '1px solid var(--border-color)' }}>
                {inv.status !== 'paid' && onOpenRecordPayment && (
                  <button onClick={() => onOpenRecordPayment(inv)} className="btn btn-primary btn-sm" style={{ width: '100%', padding: '0.45rem 0' }} title="Record Payment">
                    <CreditCard size={15} />
                  </button>
                )}
                <button onClick={() => onViewInvoice(inv)} className="btn btn-secondary btn-sm" style={{ width: '100%', padding: '0.45rem 0' }} title="View / Download PDF">
                  <Eye size={15} />
                </button>
                <button onClick={() => onEditInvoice(inv)} className="btn btn-secondary btn-sm" style={{ width: '100%', padding: '0.45rem 0' }} title="Edit Invoice">
                  <Edit size={15} />
                </button>
                {inv.status !== 'paid' && !onOpenRecordPayment && (
                  <button onClick={() => onMarkPaid(inv.id)} className="btn btn-primary btn-sm" style={{ width: '100%', padding: '0.45rem 0' }} title="Mark as Paid">
                    <CheckCircle size={15} />
                  </button>
                )}
                <button onClick={() => onDuplicateInvoice(inv)} className="btn btn-secondary btn-sm" style={{ width: '100%', padding: '0.45rem 0' }} title="Duplicate Invoice">
                  <Copy size={15} />
                </button>
                <button onClick={() => onDeleteInvoice(inv.id)} className="btn btn-danger btn-sm" style={{ width: '100%', padding: '0.45rem 0' }} title="Delete Invoice">
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Payment Aging Report Modal */}
      {showAgingModal && (
        <PaymentAgingModal
          invoices={invoices}
          currencySymbol={getCurrencySymbol('INR')}
          onClose={() => setShowAgingModal(false)}
          onViewInvoice={onViewInvoice}
        />
      )}
    </div>
  );
};
