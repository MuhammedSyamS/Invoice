import React, { useMemo } from 'react';
import type { Invoice } from '../types/invoice';
import {
  Clock,
  X,
  FileText,
  Download,
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface PaymentAgingModalProps {
  invoices: Invoice[];
  currencySymbol: string;
  onClose: () => void;
  onViewInvoice?: (invoice: Invoice) => void;
}

interface AgingBucket {
  label: string;
  count: number;
  totalBalance: number;
  invoices: {
    invoice: Invoice;
    daysOverdue: number;
    balanceDue: number;
  }[];
}

export const PaymentAgingModal: React.FC<PaymentAgingModalProps> = ({
  invoices,
  currencySymbol,
  onClose,
  onViewInvoice,
}) => {
  const agingReport = useMemo(() => {
    const today = new Date();
    // 1. Exclude cancelled and fully paid invoices
    const activeUnpaid = invoices.filter((inv) => {
      if (inv.status === 'cancelled' || inv.status === 'paid') return false;
      const bal = inv.balanceDue !== undefined ? inv.balanceDue : inv.total;
      return bal > 0;
    });

    const buckets: Record<string, AgingBucket> = {
      current: { label: 'Not Yet Due (Current)', count: 0, totalBalance: 0, invoices: [] },
      d1_30: { label: '1 – 30 Days Overdue', count: 0, totalBalance: 0, invoices: [] },
      d31_60: { label: '31 – 60 Days Overdue', count: 0, totalBalance: 0, invoices: [] },
      d61_90: { label: '61 – 90 Days Overdue', count: 0, totalBalance: 0, invoices: [] },
      d90_plus: { label: '90+ Days Overdue (Critical)', count: 0, totalBalance: 0, invoices: [] },
    };

    activeUnpaid.forEach((inv) => {
      const balance = inv.balanceDue !== undefined ? inv.balanceDue : inv.total;
      const dueDate = new Date(inv.dueDate);
      const diffTime = today.getTime() - dueDate.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

      const item = { invoice: inv, daysOverdue: Math.max(0, diffDays), balanceDue: balance };

      if (diffDays <= 0) {
        buckets.current.count++;
        buckets.current.totalBalance += balance;
        buckets.current.invoices.push(item);
      } else if (diffDays <= 30) {
        buckets.d1_30.count++;
        buckets.d1_30.totalBalance += balance;
        buckets.d1_30.invoices.push(item);
      } else if (diffDays <= 60) {
        buckets.d31_60.count++;
        buckets.d31_60.totalBalance += balance;
        buckets.d31_60.invoices.push(item);
      } else if (diffDays <= 90) {
        buckets.d61_90.count++;
        buckets.d61_90.totalBalance += balance;
        buckets.d61_90.invoices.push(item);
      } else {
        buckets.d90_plus.count++;
        buckets.d90_plus.totalBalance += balance;
        buckets.d90_plus.invoices.push(item);
      }
    });

    return buckets;
  }, [invoices]);

  const totalOutstanding = Object.values(agingReport).reduce((sum, b) => sum + b.totalBalance, 0);

  const handleExportExcel = () => {
    const rows: any[] = [];
    Object.values(agingReport).forEach((bucket) => {
      bucket.invoices.forEach(({ invoice, daysOverdue, balanceDue }) => {
        rows.push({
          AgingBracket: bucket.label,
          InvoiceNumber: invoice.invoiceNumber,
          ClientName: invoice.clientName,
          ClientCompany: invoice.clientCompany || '',
          IssueDate: invoice.issueDate,
          DueDate: invoice.dueDate,
          DaysOverdue: daysOverdue,
          TotalInvoice: invoice.total,
          PaidAmount: invoice.paidAmount || 0,
          RemainingBalanceDue: balanceDue,
          Status: invoice.status,
        });
      });
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Payment Aging');
    XLSX.writeFile(workbook, `Payment_Aging_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 100 }}>
      <div
        className="modal-content"
        style={{
          maxWidth: '880px',
          maxHeight: '90vh',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ padding: '0.5rem', borderRadius: 'var(--radius-sm)', background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b', display: 'flex', alignItems: 'center' }}>
              <Clock size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                Accounts Receivable & Payment Aging Report
              </h2>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                Outstanding balance analysis categorized by past-due duration
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={handleExportExcel}
              className="btn btn-success btn-sm"
              style={{ fontWeight: 700 }}
            >
              <Download size={14} />
              Export Excel
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
              style={{ width: '28px', height: '28px', padding: 0 }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Summary Metric Cards */}
        <div className="aging-summary-grid">
          {Object.entries(agingReport).map(([key, bucket]) => {
            const percent = totalOutstanding > 0 ? ((bucket.totalBalance / totalOutstanding) * 100).toFixed(0) : '0';
            const isCritical = key === 'd90_plus' || key === 'd61_90';

            return (
              <div
                key={key}
                className="aging-card"
                style={{
                  border: isCritical && bucket.totalBalance > 0 ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid var(--border-color)',
                  background: isCritical && bucket.totalBalance > 0 ? 'rgba(239, 68, 68, 0.06)' : 'var(--bg-main)',
                }}
              >
                <div className="aging-card-title">{bucket.label}</div>
                <div
                  className="aging-card-amount"
                  style={{
                    color: isCritical && bucket.totalBalance > 0 ? '#ef4444' : 'var(--text-primary)',
                  }}
                >
                  {currencySymbol}
                  {bucket.totalBalance.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                </div>
                <div className="aging-card-count">
                  {bucket.count} invoices ({percent}%)
                </div>
              </div>
            );
          })}
        </div>

        {/* Breakdown Tables Accordion / List */}
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingRight: '0.25rem' }}>
          {Object.entries(agingReport).map(([key, bucket]) => {
            if (bucket.invoices.length === 0) return null;

            return (
              <div
                key={key}
                style={{
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-main)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    padding: '0.65rem 0.85rem',
                    background: 'var(--bg-card)',
                    borderBottom: '1px solid var(--border-color)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                  }}
                >
                  <span>{bucket.label}</span>
                  <span style={{ color: '#f59e0b', fontFamily: "'JetBrains Mono', monospace" }}>
                    {currencySymbol}
                    {bucket.totalBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>

                <div>
                  {bucket.invoices.map(({ invoice, daysOverdue, balanceDue }) => (
                    <div
                      key={invoice.id}
                      style={{
                        padding: '0.65rem 0.85rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        fontSize: '0.75rem',
                        borderBottom: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span>{invoice.invoiceNumber}</span>
                          <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>
                            • {invoice.clientName} ({invoice.clientCompany || 'Individual'})
                          </span>
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                          Issued: {invoice.issueDate} • Due: {invoice.dueDate}
                          {daysOverdue > 0 && (
                            <span style={{ color: '#ef4444', fontWeight: 600, marginLeft: '0.5rem' }}>
                              ({daysOverdue} days overdue)
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', fontFamily: "'JetBrains Mono', monospace" }}>
                            {currencySymbol}
                            {balanceDue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </div>
                          <div style={{ fontSize: '0.675rem', color: 'var(--text-muted)' }}>
                            of {currencySymbol}
                            {invoice.total.toLocaleString('en-IN')} total
                          </div>
                        </div>

                        {onViewInvoice && (
                          <button
                            type="button"
                            onClick={() => {
                              onViewInvoice(invoice);
                              onClose();
                            }}
                            className="btn btn-secondary btn-sm"
                            style={{ width: '28px', height: '28px', padding: 0 }}
                            title="View Invoice"
                          >
                            <FileText size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', fontSize: '0.75rem' }}>
          <span style={{ color: 'var(--text-secondary)' }}>
            Total Outstanding Receivables:
            <strong style={{ color: 'var(--text-primary)', marginLeft: '0.4rem', fontFamily: "'JetBrains Mono', monospace" }}>
              {currencySymbol}
              {totalOutstanding.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary btn-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
