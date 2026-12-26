import { Recurring } from '../models/Recurring.js';
import { Invoice } from '../models/Invoice.js';
import { Client } from '../models/Client.js';
import { Setting } from '../models/Setting.js';
import { recordAudit } from '../middleware/dataProtection.js';

const DEFAULT_TZ = 'Asia/Kolkata';

export const getTodayInTz = (tz = DEFAULT_TZ) => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

const addDays = (dateStr, days) => {
  const [y, m, d] = String(dateStr).slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
};

export const getPeriodKey = (dateStr, frequency = 'monthly') => {
  const clean = String(dateStr).slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (frequency === 'weekly') {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const start = new Date(Date.UTC(y, 0, 1));
    const week = Math.ceil(((dt - start) / 86400000 + start.getUTCDay() + 1) / 7);
    return `${y}-W${String(week).padStart(2, '0')}`;
  }
  if (frequency === 'quarterly') {
    const q = Math.floor((m - 1) / 3) + 1;
    return `${y}-Q${q}`;
  }
  if (frequency === 'yearly' || frequency === 'annually') {
    return `${y}`;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
};

export const computeNextDueDate = (currentDueDate, frequency = 'monthly', billingDay = 1) => {
  const clean = String(currentDueDate || getTodayInTz()).slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  const safeDay = Math.min(28, Math.max(1, Number(billingDay) || d || 1));

  if (frequency === 'weekly') {
    return addDays(clean, 7);
  }
  if (frequency === 'quarterly') {
    const dt = new Date(Date.UTC(y, m - 1 + 3, safeDay));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }
  if (frequency === 'yearly' || frequency === 'annually') {
    const dt = new Date(Date.UTC(y + 1, m - 1, safeDay));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }
  // Monthly (default)
  const dt = new Date(Date.UTC(y, m, safeDay)); // month is 0-indexed, so m is next month
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
};

const getNextInvoiceNumber = async (prefix = 'INV', issueDate = getTodayInTz()) => {
  const year = String(issueDate).slice(0, 4);
  const pattern = new RegExp(`^${prefix}-${year}-(\\d+)$`, 'i');
  const existing = await Invoice.find({}, { invoiceNumber: 1 }).lean();
  let maxSeq = 0;
  for (const inv of existing) {
    const match = String(inv.invoiceNumber || '').match(pattern);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Generates a single real Invoice from a Recurring template without modifying existing invoices.
 * Enforces idempotency per (recurringTemplateId, recurringPeriod) so duplicate invoices cannot happen.
 */
export const generateInvoiceFromTemplate = async (template, { issueDate = getTodayInTz(), actorName = 'Auto-Billing System', req = null, force = false } = {}) => {
  const period = getPeriodKey(force ? issueDate : template.nextDueDate || issueDate, template.frequency);

  if (!force) {
    if (template.lastGeneratedPeriod === period) {
      return { skipped: true, reason: `Already generated for period ${period}` };
    }
    const existing = await Invoice.findOne({ recurringTemplateId: template.id, recurringPeriod: period }).lean();
    if (existing) {
      return { skipped: true, reason: `Invoice ${existing.invoiceNumber} already exists for period ${period}` };
    }
  }

  const [settingsDoc, clientDoc] = await Promise.all([
    Setting.findOne({ id: 'global_settings' }).lean(),
    template.clientId ? Client.findOne({ id: template.clientId, isDeleted: { $ne: true } }).lean() : Promise.resolve(null),
  ]);

  const prefix = settingsDoc?.invoicePrefix || 'INV';
  const invoiceNumber = await getNextInvoiceNumber(prefix, issueDate);
  const termsDays = Math.max(0, Number(template.paymentTermsDays ?? settingsDoc?.defaultPaymentTermsDays ?? 15));
  const dueDate = addDays(issueDate, termsDays);
  const fallbackTaxRate = Number(template.taxRate ?? settingsDoc?.defaultTaxRate ?? 18);

  const rawItems =
    Array.isArray(template.items) && template.items.length > 0
      ? template.items
      : [
          {
            id: `ritem-${Date.now()}`,
            description: `${template.title} (${period})`,
            quantity: 1,
            unitPrice: Number(template.amount) || 0,
            taxRate: fallbackTaxRate,
            amount: Number(template.amount) || 0,
          },
        ];

  const items = rawItems.map((it, idx) => {
    const qty = Number(it.quantity) || 1;
    const unitPrice = Number(it.unitPrice) || 0;
    const taxRate = it.taxRate !== undefined && it.taxRate !== null ? Number(it.taxRate) : fallbackTaxRate;
    const amount = round2(qty * unitPrice);
    return {
      id: it.id || `li-rec-${Date.now()}-${idx}`,
      productId: it.productId,
      description: String(it.description || template.title).includes(period)
        ? it.description
        : `${it.description || template.title} (${period})`,
      quantity: qty,
      unitPrice,
      taxRate,
      amount,
    };
  });

  const subtotal = round2(items.reduce((s, it) => s + it.amount, 0));
  const taxTotal = round2(items.reduce((s, it) => s + (it.amount * (Number(it.taxRate) || 0)) / 100, 0));
  const rawTotal = subtotal + taxTotal;
  const total = Math.round(rawTotal);
  const roundOff = round2(total - rawTotal);

  const isInterState = false;
  const cgst = isInterState ? 0 : round2(taxTotal / 2);
  const sgst = isInterState ? 0 : round2(taxTotal - cgst);
  const igst = isInterState ? taxTotal : 0;

  const invId = `inv-rec-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  let created;
  try {
    created = await Invoice.create({
      id: invId,
      invoiceNumber,
      clientId: template.clientId || clientDoc?.id || 'unassigned',
      clientName: clientDoc?.name || template.clientName || 'Client',
      clientCompany: clientDoc?.company || template.clientCompany || '',
      clientEmail: clientDoc?.email || '',
      clientPhone: clientDoc?.phone || '',
      clientAddress: clientDoc?.address || '',
      clientGstin: clientDoc?.taxId || '',
      clientPan: clientDoc?.panNumber || '',
      issueDate,
      dueDate,
      status: 'sent',
      items,
      subtotal,
      discountRate: 0,
      discountTotal: 0,
      taxTotal,
      cgst,
      sgst,
      igst,
      isInterState,
      shippingFee: 0,
      roundOff,
      total,
      paidAmount: 0,
      balanceDue: total,
      currency: template.currency || settingsDoc?.currency || 'INR',
      paymentTermsDays: termsDays,
      notes: template.notes || settingsDoc?.notesFooter || '',
      terms: settingsDoc?.notesFooter || '',
      companyName: settingsDoc?.companyName,
      companyTagline: settingsDoc?.tagline,
      companyAddress: settingsDoc?.address,
      companyPincode: settingsDoc?.pincode,
      companyTaxId: settingsDoc?.taxId,
      companyPhone: settingsDoc?.phone,
      companyEmail: settingsDoc?.email,
      companyWebsite: settingsDoc?.website,
      bankName: settingsDoc?.bankName,
      accountName: settingsDoc?.accountHolderName,
      accountNumber: settingsDoc?.accountNumber,
      ifscSwift: settingsDoc?.ifscSwift,
      upiId: settingsDoc?.upiId,
      logoUrl: settingsDoc?.logoUrl,
      signatoryTitle: settingsDoc?.pdfSignatoryTitle,
      recurringTemplateId: template.id,
      recurringPeriod: force ? `${period}-${Date.now().toString().slice(-4)}` : period,
      lastModifiedBy: actorName,
      lastModifiedAt: new Date().toISOString(),
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return { skipped: true, reason: `Concurrent duplicate blocked for period ${period}` };
    }
    throw err;
  }

  // Advance template schedule safely
  const nextDue = computeNextDueDate(template.nextDueDate || issueDate, template.frequency, template.billingDay);
  await Recurring.updateOne(
    { id: template.id },
    {
      $set: {
        lastGeneratedDate: issueDate,
        lastGeneratedPeriod: period,
        nextDueDate: nextDue,
        lastModifiedBy: actorName,
        lastModifiedAt: new Date().toISOString(),
      },
    }
  );

  await recordAudit({
    action: 'SETTINGS_CHANGE',
    entityType: 'Invoice',
    entityId: created.id,
    entityIdentifier: created.invoiceNumber,
    req,
    reason: `Recurring invoice generated from "${template.title}" (${period})`,
    impact: `New invoice ${created.invoiceNumber} created for ${created.clientCompany || created.clientName} (Total: ${created.total}).`,
    status: 'success',
    details: { recurringTemplateId: template.id, period, total: created.total },
  });

  return { skipped: false, invoice: created.toObject(), nextDueDate: nextDue };
};

/**
 * Finds and generates all due recurring invoices.
 * When autoOnly=true (scheduled background job), ONLY processes templates with autoGenerate === true.
 */
export const generateDueRecurringInvoices = async ({ autoOnly = true, actorName = 'Auto-Billing Scheduler', req = null } = {}) => {
  const todayStr = getTodayInTz();
  const filter = {
    isDeleted: { $ne: true },
    status: 'active',
    nextDueDate: { $lte: todayStr },
  };
  if (autoOnly) {
    filter.autoGenerate = true;
  }

  const dueTemplates = await Recurring.find(filter).lean();
  const generated = [];
  const skipped = [];

  for (const tmpl of dueTemplates) {
    try {
      const res = await generateInvoiceFromTemplate(tmpl, { issueDate: todayStr, actorName, req });
      if (res.skipped) skipped.push({ id: tmpl.id, title: tmpl.title, reason: res.reason });
      else generated.push(res.invoice);
    } catch (err) {
      skipped.push({ id: tmpl.id, title: tmpl.title, reason: err.message });
    }
  }

  return {
    todayDate: todayStr,
    checkedCount: dueTemplates.length,
    generatedCount: generated.length,
    skippedCount: skipped.length,
    generated,
    skipped,
  };
};

/**
 * Computes exact live "How much amount we want to get" summary:
 * - Existing unpaid invoice receivables
 * - Monthly recurring expected revenue (incl. GST)
 * - Due-now auto-invoice totals
 * - Per-client receivable breakdown
 */
export const getRecurringSummary = async () => {
  const todayStr = getTodayInTz();
  const currentMonth = todayStr.slice(0, 7);

  const [templates, activeInvoices] = await Promise.all([
    Recurring.find({ isDeleted: { $ne: true } }).sort({ nextDueDate: 1 }).lean(),
    Invoice.find({ isDeleted: { $ne: true }, status: { $ne: 'cancelled' } }).lean(),
  ]);

  let monthlyRecurringTotal = 0;
  let dueNowAmount = 0;
  let dueNowCount = 0;
  let upcomingThisMonthAmount = 0;
  let activeAutoCount = 0;

  const clientMap = new Map();
  const ensureClient = (id, name, company) => {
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
        totalExpectedToGet: 0,
      });
    }
    return clientMap.get(key);
  };

  for (const inv of activeInvoices) {
    const total = Number(inv.total) || 0;
    const paid = Number(inv.paidAmount) || 0;
    const bal = inv.balanceDue !== undefined && inv.balanceDue !== null ? Math.max(0, Number(inv.balanceDue)) : Math.max(0, total - paid);
    if (inv.status !== 'paid' && bal > 0.01) {
      const entry = ensureClient(inv.clientId, inv.clientName, inv.clientCompany);
      entry.unpaidInvoiceBalance = round2(entry.unpaidInvoiceBalance + bal);
    }
  }

  let outstandingReceivables = 0;
  for (const entry of clientMap.values()) {
    outstandingReceivables = round2(outstandingReceivables + entry.unpaidInvoiceBalance);
  }

  for (const t of templates) {
    if (t.status !== 'active') continue;
    if (t.autoGenerate) activeAutoCount += 1;

    const baseAmt = Number(t.amount) || 0;
    const taxRate = Number(t.taxRate ?? 18);
    const cycleTotal = Math.round(baseAmt + (baseAmt * taxRate) / 100);

    let monthlyEq = cycleTotal;
    if (t.frequency === 'weekly') monthlyEq = Math.round(cycleTotal * 4.33);
    else if (t.frequency === 'quarterly') monthlyEq = Math.round(cycleTotal / 3);
    else if (t.frequency === 'yearly' || t.frequency === 'annually') monthlyEq = Math.round(cycleTotal / 12);

    monthlyRecurringTotal += monthlyEq;

    const isDueNow = Boolean(t.nextDueDate && t.nextDueDate <= todayStr && t.lastGeneratedPeriod !== getPeriodKey(t.nextDueDate, t.frequency));
    const isDueThisMonth = Boolean(t.nextDueDate && t.nextDueDate.slice(0, 7) <= currentMonth && t.lastGeneratedPeriod !== getPeriodKey(t.nextDueDate, t.frequency));

    if (isDueNow) {
      dueNowCount += 1;
      dueNowAmount += cycleTotal;
    }
    if (isDueThisMonth) {
      upcomingThisMonthAmount += cycleTotal;
    }

    const entry = ensureClient(t.clientId, t.clientName, t.clientCompany);
    entry.monthlyRecurringAmount += monthlyEq;
    entry.activeContracts += 1;
    if (!entry.nextBillingDate || (t.nextDueDate && t.nextDueDate < entry.nextBillingDate)) {
      entry.nextBillingDate = t.nextDueDate || null;
    }
  }

  const byClient = [];
  for (const entry of clientMap.values()) {
    entry.totalExpectedToGet = round2(entry.unpaidInvoiceBalance + entry.monthlyRecurringAmount);
    byClient.push(entry);
  }
  byClient.sort((a, b) => b.totalExpectedToGet - a.totalExpectedToGet);

  return {
    todayDate: todayStr,
    currentMonth,
    outstandingReceivables,
    monthlyRecurringTotal,
    dueNowAmount,
    dueNowCount,
    upcomingThisMonthAmount,
    totalExpectedToGet: round2(outstandingReceivables + upcomingThisMonthAmount),
    activeContractsCount: templates.filter((t) => t.status === 'active').length,
    activeAutoCount,
    byClient,
  };
};
