import React, { useState } from 'react';
import type { Payment, Invoice, Bill, BusinessSettings } from '../types/invoice';
import { getCurrencySymbol } from '../services/storageService';
import { ExportDropdown } from './ExportDropdown';
import type { ExportDataOptions } from '../services/exportService';
import {
  CreditCard,
  Search,
  Plus,
  Trash2,
  Receipt,
  FileText,
} from 'lucide-react';
import type { DateRangeFilterState } from '../types/dateFilter';
import { UniversalDateFilter } from './common/UniversalDateFilter';
import { buildDateFilterState, isDateInRange } from '../utils/dateFilterUtils';

interface PaymentListProps {
  payments: Payment[];
  invoices: Invoice[];
  bills: Bill[];
  settings: BusinessSettings;
  onOpenRecordPayment: () => void;
  onDeletePayment: (paymentId: string) => void;
}

export const PaymentList: React.FC<PaymentListProps> = ({
  payments,
  invoices,
  bills,
  settings,
  onOpenRecordPayment,
  onDeletePayment,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<DateRangeFilterState>(() => buildDateFilterState('all'));
  const currencySymbol = getCurrencySymbol(settings.currency);

  const filteredPayments = payments.filter((p) => {
    const term = (searchTerm || '').toLowerCase();
    const matchesSearch =
      (p.id || '').toLowerCase().includes(term) ||
      (p.documentNumber || '').toLowerCase().includes(term) ||
      (p.customerName || '').toLowerCase().includes(term) ||
      (p.customerCompany ? p.customerCompany.toLowerCase().includes(term) : false) ||
      (p.referenceNumber || '').toLowerCase().includes(term);

    const matchesMethod = methodFilter === 'all' || p.paymentMethod === methodFilter;
    const matchesDate = isDateInRange(p.paymentDate, dateFilter.startDate, dateFilter.endDate);
    return matchesSearch && matchesMethod && matchesDate;
  });

  const totalCollected = filteredPayments.reduce((sum, p) => sum + p.amount, 0);

  const totalOutstanding =
    invoices
      .filter((i) => i.status !== 'cancelled' && i.status !== 'paid')
      .reduce((s, i) => s + (i.balanceDue !== undefined ? i.balanceDue : i.total), 0) +
    bills
      .filter((b) => b.paymentStatus !== 'cancelled' && b.paymentStatus !== 'paid')
      .reduce((s, b) => s + b.balanceDue, 0);

  const getExportData = (): ExportDataOptions => {
    const headers = ['Payment ID', 'Document Type', 'Document #', 'Customer', 'Amount', 'Date', 'Method', 'Reference #'];
    const rows = filteredPayments.map((p) => [
      p.id,
      p.documentType.toUpperCase(),
      p.documentNumber,
      p.customerCompany || p.customerName,
      p.amount,
      p.paymentDate,
      p.paymentMethod,
      p.referenceNumber || '-',
    ]);

    return {
      filename: `payment_ledger_${new Date().toISOString().slice(0, 10)}`,
      title: 'Payments Ledger & Settlements Directory',
      subtitle: 'Complete Audit Trail of Customer Receipts & Bank Settlements',
      headers,
      rows,
      jsonData: filteredPayments,
      summaryCards: [
        { label: 'Total Inflow Realized', value: `${currencySymbol}${totalCollected.toLocaleString('en-IN')}` },
        { label: 'Settlements Count', value: String(filteredPayments.length) },
        { label: 'Method Filter', value: methodFilter === 'all' ? 'All Methods' : methodFilter },
      ],
    };
  };

  const methodsList = ['all', 'UPI', 'Bank Transfer', 'Card', 'Cash', 'Cheque'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title">Payments Ledger & Settlements</h1>
          <p className="page-subtitle">
            Comprehensive audit trail of all customer settlements, partial receipts, UPI transactions, and bank wires.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <ExportDropdown
            getData={getExportData}
            label="Export Ledger"
            tooltip="Export payment settlements to Excel, PDF, CSV, JSON and more"
          />
          <button onClick={onOpenRecordPayment} className="btn btn-primary">
            <Plus size={16} />
            <span>Record Payment</span>
          </button>
        </div>
      </div>

      {/* Universal Date Filter Toolbar */}
      <UniversalDateFilter filterState={dateFilter} onChange={setDateFilter} />

      {/* Metrics Banner */}
      <div className="grid-3">
        <div className="card">
          <div className="stat-label">Total Realized Inflow</div>
          <div className="stat-value" style={{ color: 'var(--success)', marginTop: '0.25rem' }}>
            {currencySymbol}{totalCollected.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="stat-footer">Across {payments.length} verified transactions</div>
        </div>

        <div className="card">
          <div className="stat-label">Total Payment Transactions</div>
          <div className="stat-value" style={{ marginTop: '0.25rem' }}>
            {payments.length}
          </div>
          <div className="stat-footer">Bank wire, UPI, POS & Cash collections</div>
        </div>

        <div className="card">
          <div className="stat-label">Pending Receivables Balance</div>
          <div className="stat-value" style={{ color: totalOutstanding > 0 ? 'var(--warning)' : 'var(--text-primary)', marginTop: '0.25rem' }}>
            {currencySymbol}{totalOutstanding.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="stat-footer">Across unpaid invoices & bills</div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="card" style={{ padding: '0.85rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div className="filter-tabs-scroll">
            {methodsList.map((m) => (
              <button
                key={m}
                onClick={() => setMethodFilter(m)}
                className={`filter-tab-btn ${methodFilter === m ? 'active' : ''}`}
              >
                {m === 'all' ? 'All Channels' : m}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', width: '100%', maxWidth: '320px' }}>
            <Search
              size={15}
              color="var(--text-muted)"
              style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              placeholder="Search by doc #, customer, ref..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="form-input"
              style={{ paddingLeft: '2.2rem' }}
            />
          </div>
        </div>
      </div>

      {/* Payments Desktop Table View */}
      <div className="table-container responsive-desktop-table">
        <table className="data-table">
          <thead>
            <tr>
              <th>Receipt / ID</th>
              <th>Document #</th>
              <th>Customer</th>
              <th>Date</th>
              <th>Method</th>
              <th>Reference #</th>
              <th>Amount Settled</th>
              <th>Notes</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredPayments.length === 0 ? (
              <tr>
                <td colSpan={9}>
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <CreditCard size={24} />
                    </div>
                    <div className="empty-state-title">No payment records found</div>
                    <div className="empty-state-desc">
                      Record client payments, partial settlements, or bank transfers against open invoices or bills.
                    </div>
                    <button onClick={onOpenRecordPayment} className="btn btn-primary btn-sm" style={{ marginTop: '0.5rem' }}>
                      <Plus size={14} />
                      <span>Record Payment</span>
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              filteredPayments.map((p) => (
                <tr key={p.id}>
                  <td className="font-mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                    {p.id}
                  </td>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 600 }}>
                      {p.documentType === 'invoice' ? <FileText size={13} color="var(--info)" /> : <Receipt size={13} color="var(--warning)" />}
                      <span>{p.documentNumber}</span>
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{p.customerCompany || p.customerName}</div>
                  </td>
                  <td>{p.paymentDate}</td>
                  <td>
                    <span className="badge badge-draft">{p.paymentMethod}</span>
                  </td>
                  <td className="font-mono" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {p.referenceNumber || '-'}
                  </td>
                  <td style={{ fontWeight: 800, color: 'var(--success)' }}>
                    {currencySymbol}{p.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.notes || '-'}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      onClick={() => onDeletePayment(p.id)}
                      className="btn btn-danger btn-sm"
                      title="Delete Payment Entry"
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Payments Mobile Cards View */}
      <div className="responsive-mobile-cards">
        {filteredPayments.length === 0 ? (
          <div className="card empty-state" style={{ padding: '2.5rem 1rem' }}>
            <div className="empty-state-icon">
              <CreditCard size={24} />
            </div>
            <div className="empty-state-title">No payment records found</div>
            <div className="empty-state-desc">
              Record client payments against open invoices or bills.
            </div>
            <button onClick={onOpenRecordPayment} className="btn btn-primary btn-sm" style={{ marginTop: '0.5rem' }}>
              <Plus size={14} />
              <span>Record Payment</span>
            </button>
          </div>
        ) : (
          filteredPayments.map((p) => (
            <div key={p.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="font-mono" style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                  {p.id}
                </span>
                <span className="badge badge-draft">{p.paymentMethod}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                    {p.customerCompany || p.customerName}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    {p.documentType === 'invoice' ? <FileText size={12} color="var(--info)" /> : <Receipt size={12} color="var(--warning)" />}
                    <span className="font-mono">{p.documentNumber}</span>
                    <span>• {p.paymentDate}</span>
                  </div>
                  {p.referenceNumber && p.referenceNumber !== 'N/A' && (
                    <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                      Ref: <span className="font-mono">{p.referenceNumber}</span>
                    </div>
                  )}
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.625rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Settled</div>
                  <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--success)' }}>
                    {currencySymbol}{p.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              {p.notes && (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', background: 'var(--bg-input)', padding: '0.4rem 0.65rem', borderRadius: 'var(--radius-xs)' }}>
                  {p.notes}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '0.35rem', borderTop: '1px solid var(--border-color)' }}>
                <button
                  onClick={() => onDeletePayment(p.id)}
                  className="btn btn-danger btn-sm"
                  style={{ gap: '0.35rem', padding: '0.4rem 0.75rem' }}
                  title="Delete Payment Entry"
                >
                  <Trash2 size={14} />
                  <span>Delete Entry</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
