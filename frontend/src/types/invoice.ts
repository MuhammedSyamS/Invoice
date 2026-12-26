export type InvoiceStatus = 'draft' | 'sent' | 'partially_paid' | 'overdue' | 'paid' | 'cancelled';
export type BillStatus = 'paid' | 'partially_paid' | 'unpaid' | 'cancelled';
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'converted';
export type Frequency = 'weekly' | 'monthly' | 'quarterly' | 'annually' | 'yearly';

export type PaymentMethod =
  | 'Cash'
  | 'UPI'
  | 'Card'
  | 'Bank Transfer'
  | 'Cheque'
  | 'Other';

export interface Currency {
  code: string;
  symbol: string;
  name: string;
}

// ----------------------------------------------------------------------------
// CATEGORY / SERVICE MODEL
// ----------------------------------------------------------------------------
export interface Category {
  id: string;
  name: string;
  description?: string;
  color?: string; // Hex color code for badges & charts (e.g. #3b82f6)
  icon?: string;
  sortOrder?: number;
  status: 'active' | 'archived';
  createdAt: string;
  departmentId?: string;
  departmentName?: string;
  updatedAt?: string;
}

export interface LineItem {
  id: string;
  productId?: string;
  categoryId?: string; // Links line item to a Category for granular analytics
  categoryName?: string; // Denormalized category name for resilience
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number; // percentage, e.g. 18 for 18%
  hsnSac?: string; // Indian HSN/SAC Code
  unit?: string; // 'unit', 'hrs', 'pcs', 'mo', etc.
  amount: number;
}

export interface Client {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  pincode?: string;
  taxId: string; // GSTIN / PAN / Tax ID
  panNumber?: string;
  createdAt: string;
  departmentId?: string;
  departmentName?: string;
  clientType?: string;
  notes?: string;
}

// ----------------------------------------------------------------------------
// PRODUCT / SERVICE CATALOG
// ----------------------------------------------------------------------------
export interface Product {
  id: string;
  name: string;
  sku: string;
  description: string;
  price: number;
  taxRate: number;
  hsnSac: string;
  unit: string;
  categoryId?: string; // Default category assigned to product
  categoryName?: string;
  status: 'active' | 'archived';
  createdAt: string;
  departmentId?: string;
  departmentName?: string;
}

// ----------------------------------------------------------------------------
// PAYMENT RECORD
// ----------------------------------------------------------------------------
export interface Payment {
  id: string;
  documentType: 'invoice' | 'bill';
  documentId: string;
  documentNumber: string;
  customerId: string;
  customerName: string;
  clientName?: string;
  customerCompany?: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  referenceNumber: string;
  notes?: string;
  isAdvance?: boolean; // Flag identifying initial advance receipt
  recordedBy?: string;
  createdAt: string;
  departmentId?: string;
  departmentName?: string;
}

// ----------------------------------------------------------------------------
// INVOICE DOCUMENT
// ----------------------------------------------------------------------------
export interface Invoice {
  id: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  clientCompany: string;
  clientEmail: string;
  clientPhone?: string;
  clientAddress: string;
  clientPincode?: string;
  clientTaxId?: string;
  issueDate: string;
  dueDate: string;
  items: LineItem[];
  subtotal: number;
  taxTotal: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  isInterState?: boolean;
  discountRate: number; // percentage
  discountTotal: number;
  shippingFee: number;
  roundOff?: number;
  total: number;
  paidAmount?: number;
  balanceDue?: number;
  advancePaymentAmount?: number;
  advanceReference?: string;
  advanceNotes?: string;
  categoryId?: string; // Invoice-level default category
  categoryName?: string;
  status: InvoiceStatus;
  notes: string;
  terms: string;
  paymentTermsDays?: number;
  currency: string;
  paidAt?: string;
  paymentMethod?: string;
  createdAt: string;
  departmentId?: string;
  departmentName?: string;

  // Invoice-specific Sender & Company Details (Editable in Invoice Editor)
  companyName?: string;
  companyTagline?: string;
  companyAddress?: string;
  companyPincode?: string;
  companyTaxId?: string;
  companyLogoUrl?: string;
  showCompanyLogo?: boolean;

  // Invoice-specific Payment & Banking Details (Editable in Invoice Editor)
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  ifscSwift?: string;
  upiId?: string;

  // Invoice-specific Footer & Signatory (Editable in Invoice Editor)
  contactPhone?: string;
  contactEmail?: string;
  contactWebsite?: string;
  signatoryTitle?: string;

  // PDF Optional Field Choices & Visibility Toggles
  showDueDate?: boolean;
  showPaymentTerms?: boolean;
  showClientAddress?: boolean;
  showClientEmail?: boolean;
  showClientPhone?: boolean;
  showClientTaxId?: boolean;
  showCompanyTagline?: boolean;
  showCompanyAddress?: boolean;
  showCompanyTaxId?: boolean;
  showBankDetails?: boolean;
  showAmountInWords?: boolean;
  showSignatory?: boolean;
  showSeal?: boolean;
  showContactFooter?: boolean;
  showPaymentHistory?: boolean;

  // Audit Tracking: Who Edited & When Edited
  lastModifiedBy?: string;
  lastModifiedAt?: string;
}

// ----------------------------------------------------------------------------
// BILL DOCUMENT (Sales Bill / Receipt / POS)
// ----------------------------------------------------------------------------
export interface Bill {
  id: string;
  billNumber: string;
  customerId: string;
  customerName: string;
  customerCompany?: string;
  customerPhone?: string;
  customerEmail?: string;
  customerAddress?: string;
  customerGstin?: string;
  billDate: string;
  dueDate?: string;
  items: LineItem[];
  subtotal: number;
  discountRate: number;
  discountTotal: number;
  taxTotal: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  isInterState?: boolean;
  roundOff?: number;
  total: number;
  paidAmount: number;
  balanceDue: number;
  categoryId?: string;
  categoryName?: string;
  paymentStatus: BillStatus;
  paymentMethod: PaymentMethod;
  notes: string;
  currency: string;
  createdAt: string;
  departmentId?: string;
  departmentName?: string;

  // Business Details Override
  companyName?: string;
  companyAddress?: string;
  companyTaxId?: string;
  companyPhone?: string;
  companyEmail?: string;
  signatoryTitle?: string;
  lastModifiedBy?: string;
  lastModifiedAt?: string;
}

// ----------------------------------------------------------------------------
// QUOTES & PROPOSALS
// ----------------------------------------------------------------------------
export interface Quote {
  id: string;
  quoteNumber: string;
  clientId: string;
  clientName: string;
  clientCompany: string;
  clientEmail: string;
  issueDate: string;
  validUntil: string;
  items: LineItem[];
  subtotal: number;
  taxTotal: number;
  discountRate: number;
  discountTotal: number;
  total: number;
  status: QuoteStatus;
  notes: string;
  terms: string;
  currency: string;
  convertedInvoiceId?: string;
  createdAt: string;
  departmentId?: string;
  departmentName?: string;
  lastModifiedBy?: string;
  lastModifiedAt?: string;
}

// ----------------------------------------------------------------------------
// RECURRING SUBSCRIPTIONS / CLIENT RETAINERS
// ----------------------------------------------------------------------------
export interface RecurringTemplate {
  id: string;
  title: string;
  clientId: string;
  clientName: string;
  clientCompany: string;
  frequency: Frequency;
  items: LineItem[];
  amount: number;
  taxRate?: number;
  paymentTermsDays?: number;
  billingDay?: number;
  autoGenerate?: boolean;
  currency: string;
  nextDueDate: string;
  lastGeneratedDate?: string;
  lastGeneratedPeriod?: string;
  notes?: string;
  status: 'active' | 'paused';
}

// ----------------------------------------------------------------------------
// EXPENSES
// ----------------------------------------------------------------------------
export interface Expense {
  id: string;
  category: string;
  payee: string;
  reason?: string; // Purpose / Reason / Campaign / Project (Why)
  description?: string;
  amount: number;
  taxAmount?: number;
  date: string;
  paymentMethod: PaymentMethod;
  referenceNumber?: string;
  notes?: string;
  status: 'paid' | 'pending';
  createdAt: string;
  departmentId?: string;
  departmentName?: string;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  approvedBy?: string;
  approvedAt?: string;
  allocations?: {
    departmentId: string;
    departmentName: string;
    amount: number;
    percentage: number;
  }[];
  createdBy?: string; // Who added it
  lastModifiedBy?: string; // Who edited it
  lastModifiedAt?: string; // When edited (timestamp)
}

export type UserRole =
  | 'Owner'
  | 'Admin'
  | 'Accountant'
  | 'Founder'
  | 'HR'
  | 'Developer'
  | 'Script Writer'
  | 'Video Editor'
  | 'Graphic Designer'
  | 'Performance Marketing'
  | 'Designer'
  | 'Employee'
  | 'Developer Intern'
  | 'HR Intern'
  | 'Script Writer Intern'
  | 'Video Editor Intern'
  | 'Graphic Designer Intern'
  | 'Performance Marketing Intern'
  | 'Intern'
  | 'Viewer';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status?: 'pending' | 'approved' | 'rejected' | 'active';
  approvedBy?: string;
  approvedAt?: string;
  rejectedReason?: string;
  avatar?: string;
  departmentId?: string;
  departmentName?: string;
}

// ----------------------------------------------------------------------------
// SAAS BILLING & SUBSCRIPTION (Application Subscription)
// ----------------------------------------------------------------------------
export interface SaaSSubscriptionPlan {
  id: 'free' | 'starter' | 'pro' | 'enterprise';
  name: string;
  priceMonthlyINR: number;
  priceAnnualINR: number;
  features: string[];
  maxInvoicesPerMonth: number;
  maxTeamMembers: number;
  hasCustomBranding: boolean;
  hasPrioritySupport: boolean;
  hasGstReports: boolean;
}

export interface SaaSSubscriptionState {
  currentPlanId: 'free' | 'starter' | 'pro' | 'enterprise';
  billingCycle: 'monthly' | 'annually';
  subscriptionStatus: 'active' | 'trialing' | 'past_due' | 'cancelled';
  nextBillingDate: string;
  paymentMethodSummary: string;
  invoicesIssuedThisMonth: number;
  storageUsedMB: number;
}

// ----------------------------------------------------------------------------
// USER & TEAM MANAGEMENT
// ----------------------------------------------------------------------------
export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: 'active' | 'invited' | 'pending' | 'approved' | 'rejected';
  joinedDate: string;
  departmentId?: string;
  departmentName?: string;
  departmentRole?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectedReason?: string;
}

// ----------------------------------------------------------------------------
// AUDIT LOG
// ----------------------------------------------------------------------------
export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userName: string;
  action: string;
  entityType: 'Invoice' | 'Bill' | 'Customer' | 'Product' | 'Payment' | 'Expense' | 'Settings' | 'Category';
  entityId: string;
  details: string;
}

// ----------------------------------------------------------------------------
// BUSINESS SETTINGS
// ----------------------------------------------------------------------------
export interface BusinessSettings {
  companyName: string;
  tagline: string;
  logoText: string;
  logoUrl?: string;
  showLogo?: boolean;
  email: string;
  phone: string;
  website: string;
  address: string;
  pincode?: string;
  taxId: string;
  panNumber?: string;
  invoicePrefix?: string;
  billPrefix?: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifscSwift: string;
  upiId: string;
  currency: string;
  defaultTaxRate: number;
  isGstRegistered?: boolean;
  defaultPaymentTermsDays: number;
  notesFooter: string;
  billNotesFooter?: string;

  // PDF Template Styling & Customization
  pdfPrimaryColor?: string;
  pdfAccentColor?: string;
  pdfBalanceTheme?: 'brown' | 'espresso' | 'soft-red' | 'slate';
  pdfFontFamily?: 'Plus Jakarta Sans' | 'Inter' | 'Outfit' | 'Playfair' | 'Roboto';
  pdfShowPaymentHistory?: boolean;
  pdfShowAmountInWords?: boolean;
  pdfShowSignatory?: boolean;
  pdfSignatoryTitle?: string;
  pdfFooterSeparator?: string;
  pdfFooterDisclaimer?: string;
  // Company Seal / Official Stamp
  showSeal?: boolean;
  sealUrl?: string;
  sealColor?: string;
  sealText?: string;
  sealSubtext?: string;
}
