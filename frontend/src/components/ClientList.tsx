import React, { useMemo, useState } from 'react';
import type { Client, Invoice, Bill, Payment } from '../types/invoice';
import { getCurrencySymbol } from '../services/storageService';
import {
  Plus,
  Search,
  Building,
  Mail,
  Phone,
  MapPin,
  X,
  Edit,
  Trash2,
  Eye,
  Tag,
  ArrowUpDown,
} from 'lucide-react';
import { CI } from './ClearableInput';
import { ExportDropdown } from './ExportDropdown';
import type { ExportDataOptions } from '../services/exportService';

const CLIENT_TYPE_PRESETS = [
  'Permanent Client',
  'Brand Kit Client',
  'Retainer Client',
  'One-Time Client',
  'Project-Based Client',
  'Performance Marketing',
  'Social Media Client',
  'Website / Dev Client',
  'Video Production Client',
  'Lead / Prospect',
  'Other',
] as const;

const CUSTOM_TYPE_OPTION = '__custom__';
const UNCATEGORIZED_KEY = '__uncategorized__';

const CLIENT_TYPE_BADGE_STYLES: Record<string, { bg: string; color: string; border: string }> = {
  'Permanent Client': { bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: 'rgba(16, 185, 129, 0.35)' },
  'Brand Kit Client': { bg: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6', border: 'rgba(139, 92, 246, 0.35)' },
  'Retainer Client': { bg: 'rgba(59, 130, 246, 0.14)', color: '#3b82f6', border: 'rgba(59, 130, 246, 0.35)' },
  'One-Time Client': { bg: 'rgba(148, 163, 184, 0.14)', color: '#94a3b8', border: 'rgba(148, 163, 184, 0.3)' },
  'Project-Based Client': { bg: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.35)' },
  'Performance Marketing': { bg: 'rgba(236, 72, 153, 0.14)', color: '#ec4899', border: 'rgba(236, 72, 153, 0.35)' },
  'Social Media Client': { bg: 'rgba(14, 165, 233, 0.14)', color: '#0ea5e9', border: 'rgba(14, 165, 233, 0.35)' },
  'Website / Dev Client': { bg: 'rgba(99, 102, 241, 0.14)', color: '#6366f1', border: 'rgba(99, 102, 241, 0.35)' },
  'Video Production Client': { bg: 'rgba(249, 115, 22, 0.14)', color: '#f97316', border: 'rgba(249, 115, 22, 0.35)' },
  'Lead / Prospect': { bg: 'rgba(234, 179, 8, 0.14)', color: '#eab308', border: 'rgba(234, 179, 8, 0.35)' },
  Other: { bg: 'rgba(161, 161, 170, 0.14)', color: '#a1a1aa', border: 'rgba(161, 161, 170, 0.3)' },
};

const getClientTypeBadgeStyle = (clientType?: string) => {
  if (!clientType) {
    return { bg: 'rgba(161, 161, 170, 0.08)', color: 'var(--text-muted)', border: 'var(--border-color)' };
  }
  return (
    CLIENT_TYPE_BADGE_STYLES[clientType] || {
      bg: 'rgba(99, 102, 241, 0.12)',
      color: '#818cf8',
      border: 'rgba(99, 102, 241, 0.3)',
    }
  );
};

type ClientSortOption =
  | 'type'
  | 'name-asc'
  | 'name-desc'
  | 'billed-desc'
  | 'due-desc'
  | 'newest';

interface ClientListProps {
  clients: Client[];
  invoices: Invoice[];
  bills?: Bill[];
  payments?: Payment[];
  onAddClient: (client: Client) => void;
  onUpdateClient: (client: Client) => void;
  onDeleteClient: (clientId: string) => void;
}

export const ClientList: React.FC<ClientListProps> = ({
  clients,
  invoices,
  bills = [],
  payments = [],
  onAddClient,
  onUpdateClient,
  onDeleteClient,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [sortBy, setSortBy] = useState<ClientSortOption>('type');
  const [showModal, setShowModal] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [viewingClientDetails, setViewingClientDetails] = useState<Client | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [pincode, setPincode] = useState('');
  const [taxId, setTaxId] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [clientType, setClientType] = useState('');
  const [customClientType, setCustomClientType] = useState('');
  const [notes, setNotes] = useState('');

  const openAddModal = () => {
    setEditingClient(null);
    setName('');
    setCompany('');
    setEmail('');
    setPhone('');
    setAddress('');
    setCity('');
    setCountry('India');
    setPincode('');
    setTaxId('');
    setPanNumber('');
    setClientType(
      selectedType !== 'all' && selectedType !== UNCATEGORIZED_KEY
        ? (CLIENT_TYPE_PRESETS as readonly string[]).includes(selectedType)
          ? selectedType
          : CUSTOM_TYPE_OPTION
        : ''
    );
    setCustomClientType(
      selectedType !== 'all' &&
        selectedType !== UNCATEGORIZED_KEY &&
        !(CLIENT_TYPE_PRESETS as readonly string[]).includes(selectedType)
        ? selectedType
        : ''
    );
    setNotes('');
    setShowModal(true);
  };

  const openEditModal = (client: Client) => {
    setEditingClient(client);
    setName(client.name);
    setCompany(client.company);
    setEmail(client.email);
    setPhone(client.phone);
    setAddress(client.address);
    setCity(client.city);
    setCountry(client.country);
    setPincode(client.pincode || '');
    setTaxId(client.taxId);
    setPanNumber(client.panNumber || '');
    const existingType = (client.clientType || '').trim();
    if (!existingType) {
      setClientType('');
      setCustomClientType('');
    } else if ((CLIENT_TYPE_PRESETS as readonly string[]).includes(existingType)) {
      setClientType(existingType);
      setCustomClientType('');
    } else {
      setClientType(CUSTOM_TYPE_OPTION);
      setCustomClientType(existingType);
    }
    setNotes(client.notes || '');
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() && !name.trim()) return;

    const resolvedType =
      clientType === CUSTOM_TYPE_OPTION ? customClientType.trim() : clientType.trim();

    const newClient: Client = {
      ...(editingClient || {}),
      id: editingClient?.id || `cli-${Date.now()}`,
      name: name.trim() || company.trim(),
      company: company.trim() || name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      address: address.trim(),
      city: city.trim(),
      country: country.trim() || 'India',
      pincode: pincode.trim(),
      taxId: taxId.trim(),
      panNumber: panNumber.trim(),
      clientType: resolvedType,
      notes: notes.trim(),
      createdAt: editingClient?.createdAt || new Date().toISOString().slice(0, 10),
    };

    if (editingClient) {
      onUpdateClient(newClient);
    } else {
      onAddClient(newClient);
    }
    setShowModal(false);
  };

  // Discover all active client types (presets + any custom labels saved on clients)
  const typeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let uncategorized = 0;
    for (const c of clients) {
      const t = (c.clientType || '').trim();
      if (!t) {
        uncategorized += 1;
      } else {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return { counts, uncategorized };
  }, [clients]);

  const allTypeOptions = useMemo(() => {
    const customTypes = Array.from(typeCounts.counts.keys()).filter(
      (t) => !(CLIENT_TYPE_PRESETS as readonly string[]).includes(t)
    );
    return [...CLIENT_TYPE_PRESETS, ...customTypes.sort((a, b) => a.localeCompare(b))];
  }, [typeCounts]);

  const getClientMetrics = (clientId: string) => {
    const clientInvoices = invoices.filter((i) => i.clientId === clientId && i.status !== 'cancelled');
    const clientBills = bills.filter((b) => b.customerId === clientId && b.paymentStatus !== 'cancelled');
    const clientPayments = payments.filter((p) => p.customerId === clientId);

    const totalBilled =
      clientInvoices.reduce((sum, i) => sum + i.total, 0) +
      clientBills.reduce((sum, b) => sum + b.total, 0);

    const totalPaid = clientPayments.reduce((sum, p) => sum + p.amount, 0);
    const totalPending = Math.max(0, totalBilled - totalPaid);

    return {
      totalBilled,
      totalPaid,
      totalPending,
      invoiceCount: clientInvoices.length,
      billCount: clientBills.length,
      clientInvoices,
      clientBills,
      clientPayments,
    };
  };

  const term = (searchTerm || '').toLowerCase();
  const filteredClients = useMemo(() => {
    const matched = clients.filter((c) => {
      const cType = (c.clientType || '').trim();
      const matchesType =
        selectedType === 'all' ||
        (selectedType === UNCATEGORIZED_KEY ? !cType : cType === selectedType);

      if (!matchesType) return false;

      if (!term) return true;
      return (
        (c.company || '').toLowerCase().includes(term) ||
        (c.name || '').toLowerCase().includes(term) ||
        (c.email || '').toLowerCase().includes(term) ||
        (c.clientType || '').toLowerCase().includes(term) ||
        (c.taxId ? c.taxId.toLowerCase().includes(term) : false)
      );
    });

    const getTypeRank = (t?: string) => {
      const clean = (t || '').trim();
      if (!clean) return 999;
      const idx = (CLIENT_TYPE_PRESETS as readonly string[]).indexOf(clean);
      return idx !== -1 ? idx : 500;
    };

    return [...matched].sort((a, b) => {
      if (sortBy === 'type') {
        const ra = getTypeRank(a.clientType);
        const rb = getTypeRank(b.clientType);
        if (ra !== rb) return ra - rb;
        const ta = (a.clientType || '').localeCompare(b.clientType || '');
        if (ta !== 0) return ta;
        return (a.company || a.name || '').localeCompare(b.company || b.name || '');
      }
      if (sortBy === 'name-asc') {
        return (a.company || a.name || '').localeCompare(b.company || b.name || '');
      }
      if (sortBy === 'name-desc') {
        return (b.company || b.name || '').localeCompare(a.company || a.name || '');
      }
      if (sortBy === 'billed-desc') {
        return getClientMetrics(b.id).totalBilled - getClientMetrics(a.id).totalBilled;
      }
      if (sortBy === 'due-desc') {
        return getClientMetrics(b.id).totalPending - getClientMetrics(a.id).totalPending;
      }
      if (sortBy === 'newest') {
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      }
      return 0;
    });
  }, [clients, selectedType, term, sortBy, invoices, bills, payments]);

  const filteredTotals = useMemo(() => {
    let billed = 0;
    let due = 0;
    for (const c of filteredClients) {
      const m = getClientMetrics(c.id);
      billed += m.totalBilled;
      due += m.totalPending;
    }
    return { billed, due };
  }, [filteredClients, invoices, bills, payments]);

  const formatAmount = (num: number, currencyCode: string = 'INR') => {
    const symbol = getCurrencySymbol(currencyCode);
    return `${symbol}${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const getClientExportData = (): ExportDataOptions => {
    const headers = [
      'Company',
      'Contact Person',
      'Client Type',
      'Email',
      'Phone',
      'City',
      'Tax ID / GSTIN',
      'Total Invoiced / Billed',
      'Total Paid',
      'Outstanding Due',
    ];

    const rows = filteredClients.map((c) => {
      const m = getClientMetrics(c.id);
      return [
        c.company || c.name,
        c.name,
        c.clientType || 'Uncategorized',
        c.email,
        c.phone || '-',
        c.city || 'India',
        c.taxId || '-',
        m.totalBilled,
        m.totalPaid,
        m.totalPending,
      ];
    });

    const totalPortfolioBilled = filteredClients.reduce((sum, c) => sum + getClientMetrics(c.id).totalBilled, 0);
    const totalPortfolioDue = filteredClients.reduce((sum, c) => sum + getClientMetrics(c.id).totalPending, 0);

    return {
      filename: `clients_crm_${new Date().toISOString().slice(0, 10)}`,
      title: 'Customer & Client CRM Directory',
      subtitle:
        selectedType === 'all'
          ? 'Corporate Accounts, Billing Balances & GSTIN Records'
          : `Filtered by: ${selectedType === UNCATEGORIZED_KEY ? 'Uncategorized' : selectedType}`,
      headers,
      rows,
      jsonData: filteredClients,
      summaryCards: [
        { label: 'Total Accounts', value: String(filteredClients.length) },
        { label: 'Total Portfolio Billing', value: formatAmount(totalPortfolioBilled) },
        { label: 'Portfolio Outstanding', value: formatAmount(totalPortfolioDue) },
      ],
    };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header & Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title">Customer & Client CRM</h1>
          <p className="page-subtitle">
            Manage corporate client accounts, billing addresses, GSTIN registrations, and payment balances.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <ExportDropdown
            getData={getClientExportData}
            label="Export CRM"
            tooltip="Export clients to Excel, PDF, CSV, JSON and more"
          />
          <button onClick={openAddModal} className="btn btn-primary">
            <Plus size={16} />
            <span>Add New Customer</span>
          </button>
        </div>
      </div>

      {/* Search, Client Type Filter & Sort Bar */}
      <div className="card" style={{ padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '400px' }}>
            <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search by company, contact, type, or GSTIN..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="form-input"
              style={{ paddingLeft: '2.2rem' }}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Tag size={14} color="var(--text-muted)" />
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="form-select"
                style={{ width: 'auto', minWidth: '180px' }}
                aria-label="Filter by client type"
              >
                <option value="all">All Client Types ({clients.length})</option>
                {allTypeOptions.map((typeLabel) => (
                  <option key={typeLabel} value={typeLabel}>
                    {typeLabel} ({typeCounts.counts.get(typeLabel) || 0})
                  </option>
                ))}
                {typeCounts.uncategorized > 0 && (
                  <option value={UNCATEGORIZED_KEY}>
                    Uncategorized ({typeCounts.uncategorized})
                  </option>
                )}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <ArrowUpDown size={14} color="var(--text-muted)" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ClientSortOption)}
                className="form-select"
                style={{ width: 'auto', minWidth: '190px' }}
                aria-label="Sort clients"
              >
                <option value="type">Sort: Group by Type</option>
                <option value="name-asc">Sort: Name (A → Z)</option>
                <option value="name-desc">Sort: Name (Z → A)</option>
                <option value="billed-desc">Sort: Highest Billed</option>
                <option value="due-desc">Sort: Highest Due</option>
                <option value="newest">Sort: Newest First</option>
              </select>
            </div>
          </div>
        </div>

        {/* Quick Category Filter Pills */}
        <div className="filter-tabs-scroll" style={{ gap: '0.45rem' }}>
          {[
            { key: 'all', label: 'All Clients', count: clients.length },
            { key: 'Permanent Client', label: 'Permanent Client', count: typeCounts.counts.get('Permanent Client') || 0 },
            { key: 'Brand Kit Client', label: 'Brand Kit Client', count: typeCounts.counts.get('Brand Kit Client') || 0 },
            ...allTypeOptions
              .filter((t) => t !== 'Permanent Client' && t !== 'Brand Kit Client' && (typeCounts.counts.get(t) || 0) > 0)
              .map((t) => ({ key: t, label: t, count: typeCounts.counts.get(t) || 0 })),
            ...(typeCounts.uncategorized > 0
              ? [{ key: UNCATEGORIZED_KEY, label: 'Uncategorized', count: typeCounts.uncategorized }]
              : []),
          ].map((pill) => {
            const isActive = selectedType === pill.key;
            const styleTokens =
              pill.key !== 'all' && pill.key !== UNCATEGORIZED_KEY
                ? getClientTypeBadgeStyle(pill.key)
                : null;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => setSelectedType(pill.key)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.35rem 0.75rem',
                  borderRadius: '999px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  border: '1px solid',
                  borderColor: isActive
                    ? styleTokens?.color || 'var(--primary-color)'
                    : 'var(--border-color)',
                  background: isActive
                    ? styleTokens?.bg || 'rgba(99, 102, 241, 0.14)'
                    : 'var(--bg-input)',
                  color: isActive
                    ? styleTokens?.color || 'var(--text-primary)'
                    : 'var(--text-secondary)',
                  transition: 'all 0.15s ease',
                }}
              >
                <span>{pill.label}</span>
                <span style={{ opacity: 0.75, fontSize: '0.7rem' }}>({pill.count})</span>
              </button>
            );
          })}
        </div>

        {/* Active Summary Strip */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '1.25rem',
            paddingTop: '0.6rem',
            borderTop: '1px solid var(--border-color)',
            fontSize: '0.78rem',
            color: 'var(--text-secondary)',
          }}
        >
          <span>
            Showing <strong style={{ color: 'var(--text-primary)' }}>{filteredClients.length}</strong> of{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{clients.length}</strong> clients
          </span>
          <span>
            Total Billed: <strong style={{ color: 'var(--text-primary)' }}>{formatAmount(filteredTotals.billed)}</strong>
          </span>
          <span>
            Outstanding Due:{' '}
            <strong style={{ color: filteredTotals.due > 0 ? 'var(--warning)' : 'var(--success)' }}>
              {formatAmount(filteredTotals.due)}
            </strong>
          </span>
        </div>
      </div>

      {/* Customer Cards Grid */}
      {filteredClients.length === 0 ? (
        <div className="card" style={{ padding: '2.5rem 1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          <Tag size={28} style={{ opacity: 0.45, marginBottom: '0.5rem' }} />
          <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
            No customers match this filter
          </div>
          <div style={{ fontSize: '0.82rem', marginBottom: '1rem' }}>
            Try another client category, or edit a customer to assign them to this group.
          </div>
          {(selectedType !== 'all' || searchTerm) && (
            <button
              type="button"
              onClick={() => {
                setSelectedType('all');
                setSearchTerm('');
              }}
              className="btn btn-secondary btn-sm"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid-3">
          {filteredClients.map((client) => {
            const { totalBilled, totalPending } = getClientMetrics(client.id);
            const badgeStyle = getClientTypeBadgeStyle(client.clientType);

            return (
              <div key={client.id} className="card card-hover" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                      <div style={{ width: '38px', height: '38px', borderRadius: '6px', background: 'var(--bg-input)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--border-color)', flexShrink: 0 }}>
                        <Building size={18} color="var(--text-primary)" />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {client.company}
                        </h3>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          {client.name}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.25rem', flexShrink: 0 }}>
                      <button onClick={() => setViewingClientDetails(client)} className="btn btn-secondary btn-sm" title="View Account History">
                        <Eye size={13} />
                      </button>
                      <button onClick={() => openEditModal(client)} className="btn btn-secondary btn-sm" title="Edit Profile">
                        <Edit size={13} />
                      </button>
                      <button onClick={() => onDeleteClient(client.id)} className="btn btn-danger btn-sm" title="Delete Profile">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Client Type Badge */}
                  <div style={{ marginBottom: '0.65rem' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '999px',
                        fontSize: '0.69rem',
                        fontWeight: 700,
                        background: badgeStyle.bg,
                        color: badgeStyle.color,
                        border: `1px solid ${badgeStyle.border}`,
                      }}
                    >
                      <Tag size={10} />
                      <span>{client.clientType || 'Uncategorized'}</span>
                    </span>
                  </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.785rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                  {client.email && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Mail size={13} />
                      <span>{client.email}</span>
                    </div>
                  )}
                  {client.phone && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Phone size={13} />
                      <span>{client.phone}</span>
                    </div>
                  )}
                  {client.address && (
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem' }}>
                      <MapPin size={13} style={{ flexShrink: 0, marginTop: '2px' }} />
                      <span>{client.address}{client.city ? `, ${client.city}` : ''}</span>
                    </div>
                  )}
                  {client.taxId && (
                    <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                      GSTIN: <span className="font-mono" style={{ color: 'var(--text-primary)' }}>{client.taxId}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Financial Balance Summary Footer */}
              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                <div>
                  <div style={{ fontSize: '0.675rem', color: 'var(--text-muted)' }}>LIFETIME BILLED</div>
                  <div style={{ fontWeight: 800, color: 'var(--text-primary)' }}>{formatAmount(totalBilled)}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.675rem', color: 'var(--text-muted)' }}>OUTSTANDING DUE</div>
                  <div style={{ fontWeight: 800, color: totalPending > 0 ? 'var(--warning)' : 'var(--success)' }}>
                    {formatAmount(totalPending)}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '580px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                {editingClient ? 'Edit Customer Profile' : 'Add New Customer Profile'}
              </h3>
              <button onClick={() => setShowModal(false)} className="btn btn-secondary btn-sm" style={{ padding: '0.35rem' }}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Company / Legal Business Name</label>
                  <CI type="text" value={company} onChange={(e) => setCompany(e.target.value)} onClear={() => setCompany('')} className="form-input" placeholder="e.g. Apex Apparel & Lifestyle" required />
                </div>
                <div className="form-group">
                  <label className="form-label">Primary Contact Person</label>
                  <CI type="text" value={name} onChange={(e) => setName(e.target.value)} onClear={() => setName('')} className="form-input" placeholder="e.g. Robert Sterling" />
                </div>
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Email Address</label>
                  <CI type="email" value={email} onChange={(e) => setEmail(e.target.value)} onClear={() => setEmail('')} className="form-input" placeholder="billing@client.com" />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone Number</label>
                  <CI type="text" value={phone} onChange={(e) => setPhone(e.target.value)} onClear={() => setPhone('')} className="form-input" placeholder="+91..." />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Registered Office Address</label>
                <CI type="text" value={address} onChange={(e) => setAddress(e.target.value)} onClear={() => setAddress('')} className="form-input" placeholder="Street, Building, Area" />
              </div>

              <div className="grid-3">
                <div className="form-group">
                  <label className="form-label">City</label>
                  <CI type="text" value={city} onChange={(e) => setCity(e.target.value)} onClear={() => setCity('')} className="form-input" placeholder="Mumbai" />
                </div>
                <div className="form-group">
                  <label className="form-label">PIN Code</label>
                  <CI type="text" value={pincode} onChange={(e) => setPincode(e.target.value)} onClear={() => setPincode('')} className="form-input font-mono" placeholder="400013" />
                </div>
                <div className="form-group">
                  <label className="form-label">Country</label>
                  <CI type="text" value={country} onChange={(e) => setCountry(e.target.value)} onClear={() => setCountry('')} className="form-input" placeholder="India" />
                </div>
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">GSTIN (Optional)</label>
                  <CI type="text" value={taxId} onChange={(e) => setTaxId(e.target.value)} onClear={() => setTaxId('')} className="form-input font-mono" placeholder="27AAACH..." />
                </div>
                <div className="form-group">
                  <label className="form-label">PAN Number (Optional)</label>
                  <CI type="text" value={panNumber} onChange={(e) => setPanNumber(e.target.value)} onClear={() => setPanNumber('')} className="form-input font-mono" placeholder="AAACH9042K" />
                </div>
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label">Client Category / Type</label>
                  <select
                    value={clientType}
                    onChange={(e) => {
                      setClientType(e.target.value);
                      if (e.target.value !== CUSTOM_TYPE_OPTION) {
                        setCustomClientType('');
                      }
                    }}
                    className="form-select"
                  >
                    <option value="">Uncategorized (Optional)</option>
                    {allTypeOptions.map((typeLabel) => (
                      <option key={typeLabel} value={typeLabel}>
                        {typeLabel}
                      </option>
                    ))}
                    <option value={CUSTOM_TYPE_OPTION}>+ Custom Type...</option>
                  </select>
                </div>
                {clientType === CUSTOM_TYPE_OPTION ? (
                  <div className="form-group">
                    <label className="form-label">Custom Client Type</label>
                    <CI
                      type="text"
                      value={customClientType}
                      onChange={(e) => setCustomClientType(e.target.value)}
                      onClear={() => setCustomClientType('')}
                      className="form-input"
                      placeholder="e.g. Monthly Shoot Client"
                    />
                  </div>
                ) : (
                  <div className="form-group">
                    <label className="form-label">Account Notes</label>
                    <CI type="text" value={notes} onChange={(e) => setNotes(e.target.value)} onClear={() => setNotes('')} className="form-input" placeholder="Payment preferences or contract terms." />
                  </div>
                )}
              </div>

              {clientType === CUSTOM_TYPE_OPTION && (
                <div className="form-group">
                  <label className="form-label">Account Notes</label>
                  <CI type="text" value={notes} onChange={(e) => setNotes(e.target.value)} onClear={() => setNotes('')} className="form-input" placeholder="Payment preferences or contract terms." />
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  <span>{editingClient ? 'Save Changes' : 'Save Customer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Detail History Modal */}
      {viewingClientDetails && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '750px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span>{viewingClientDetails.company}</span>
                  {viewingClientDetails.clientType && (() => {
                    const bs = getClientTypeBadgeStyle(viewingClientDetails.clientType);
                    return (
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '0.18rem 0.55rem',
                          borderRadius: '999px',
                          background: bs.bg,
                          color: bs.color,
                          border: `1px solid ${bs.border}`,
                        }}
                      >
                        {viewingClientDetails.clientType}
                      </span>
                    );
                  })()}
                </h3>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  {viewingClientDetails.name} • {viewingClientDetails.email || 'No email'} • {viewingClientDetails.phone || 'No phone'}
                </div>
              </div>
              <button onClick={() => setViewingClientDetails(null)} className="btn btn-secondary btn-sm" style={{ padding: '0.35rem' }}>
                <X size={16} />
              </button>
            </div>

            {(() => {
              const metrics = getClientMetrics(viewingClientDetails.id);
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div className="grid-3" style={{ background: 'var(--bg-input)', padding: '0.85rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>LIFETIME BILLED</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>{formatAmount(metrics.totalBilled)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>TOTAL SETTLED</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--success)' }}>{formatAmount(metrics.totalPaid)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>BALANCE OUTSTANDING</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, color: metrics.totalPending > 0 ? 'var(--warning)' : 'var(--text-primary)' }}>
                        {formatAmount(metrics.totalPending)}
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                      Invoices & Bills Ledger ({metrics.clientInvoices.length + metrics.clientBills.length})
                    </h4>
                    <div className="table-container">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Doc Type</th>
                            <th>Number</th>
                            <th>Date</th>
                            <th>Total</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {metrics.clientInvoices.length === 0 && metrics.clientBills.length === 0 ? (
                            <tr>
                              <td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                                No documents issued yet for this customer.
                              </td>
                            </tr>
                          ) : (
                            [
                              ...metrics.clientInvoices.map((i) => ({ type: 'Invoice', num: i.invoiceNumber, date: i.issueDate, total: i.total, status: i.status })),
                              ...metrics.clientBills.map((b) => ({ type: 'Bill', num: b.billNumber, date: b.billDate, total: b.total, status: b.paymentStatus })),
                            ].map((doc, idx) => (
                              <tr key={idx}>
                                <td><span className="badge badge-draft">{doc.type}</span></td>
                                <td className="font-mono" style={{ fontWeight: 700 }}>{doc.num}</td>
                                <td>{doc.date}</td>
                                <td style={{ fontWeight: 700 }}>{formatAmount(doc.total)}</td>
                                <td><span className={`badge badge-${doc.status}`}>{doc.status.replace('_', ' ')}</span></td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {metrics.clientPayments.length > 0 && (
                    <div>
                      <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                        Payment Receipts History ({metrics.clientPayments.length})
                      </h4>
                      <div className="table-container">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Receipt ID</th>
                              <th>Date</th>
                              <th>Method</th>
                              <th>Amount Paid</th>
                              <th>Reference #</th>
                            </tr>
                          </thead>
                          <tbody>
                            {metrics.clientPayments.map((p) => (
                              <tr key={p.id}>
                                <td className="font-mono" style={{ fontWeight: 700 }}>{p.id}</td>
                                <td>{p.paymentDate}</td>
                                <td>{p.paymentMethod}</td>
                                <td style={{ fontWeight: 700, color: 'var(--success)' }}>{formatAmount(p.amount)}</td>
                                <td className="font-mono" style={{ fontSize: '0.75rem' }}>{p.referenceNumber}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
