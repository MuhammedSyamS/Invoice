// ============================================================================
// CANONICAL CONTRACTS FOR ENTERPRISE DEBT & CREDIT MANAGEMENT (KHATA)
// ============================================================================

export type DebtType = 'receivable' | 'payable';
// 'receivable' = Money others owe you (You Gave / Credit given to customer/party)
// 'payable' = Money you owe to others (You Borrowed / Credit taken from supplier/lender)

export type DebtPartyType = 'customer' | 'vendor' | 'lender' | 'employee' | 'other';

export type DebtStatus = 'active' | 'partially_paid' | 'settled' | 'overdue' | 'cancelled';

export interface DebtRepayment {
  id: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  referenceNumber?: string;
  notes?: string;
  recordedBy?: string;
  createdAt?: string;
}

export interface Debt {
  id: string;
  debtNumber?: string; // e.g. D-001
  type: DebtType;
  partyName: string;
  partyType: DebtPartyType;
  partyPhone?: string;
  partyEmail?: string;
  linkedClientId?: string;
  initialAmount: number;
  paidAmount: number;
  balanceDue: number;
  issueDate: string;
  dueDate?: string;
  interestRate?: number;
  status: DebtStatus;
  description?: string;
  referenceNumber?: string;
  repayments?: DebtRepayment[];
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
  isDeleted?: boolean;
}

export interface DebtSummaryStats {
  totalReceivable: number; // You will receive
  totalPayable: number;    // You have to pay
  netBalance: number;      // Receivable - Payable
  activeCount: number;
  overdueCount: number;
  settledCount: number;
}

