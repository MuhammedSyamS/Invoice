// ============================================================================
// CANONICAL CONTRACTS FOR ENTERPRISE DEPARTMENT MANAGEMENT
// ============================================================================

export interface Department {
  id: string;
  name: string;
  code: string; // Unique, uppercase code (e.g. "MKTG", "CREATIVE", "LEGAL", "OPERATIONS")
  description?: string;
  managerId?: string;
  managerName?: string;
  managerEmail?: string;
  status: 'active' | 'inactive';
  memberCount?: number;
  assignedMemberIds?: string[];
  budgetMonthly?: number;
  currency?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  isDeleted?: boolean;
}

export interface DepartmentMemberAssignment {
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  departmentId: string;
  departmentName: string;
  departmentRole?: 'Lead' | 'Senior' | 'Member' | 'Manager';
  assignedAt: string;
  assignedBy?: string;
}

export interface DepartmentExpenseAllocation {
  departmentId: string;
  departmentName: string;
  amount: number;
  percentage: number;
}

export interface DepartmentFinancialSummary {
  department: Department;
  totalExpenses: number;
  totalAllocatedExpenses: number;
  expenseCount: number;
  attributedRevenue?: number;
  memberCount: number;
  budgetUtilizationPercent?: number;
}

