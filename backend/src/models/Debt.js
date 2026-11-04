import mongoose from 'mongoose';

const debtRepaymentSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    paymentDate: { type: String, required: true },
    paymentMethod: { type: String, default: 'Cash' },
    referenceNumber: { type: String, default: '' },
    notes: { type: String, default: '' },
    recordedBy: { type: String, default: 'Admin' },
    createdAt: { type: String, default: () => new Date().toISOString() },
  },
  { _id: false }
);

const debtSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    debtNumber: { type: String, index: true },
    type: {
      type: String,
      enum: ['receivable', 'payable'], // receivable: party owes you (you gave); payable: you owe party (you took)
      required: true,
      index: true,
    },
    partyName: { type: String, required: true, index: true },
    partyType: {
      type: String,
      enum: ['customer', 'vendor', 'lender', 'employee', 'other'],
      default: 'customer',
      index: true,
    },
    partyPhone: { type: String, default: '' },
    partyEmail: { type: String, default: '' },
    linkedClientId: { type: String, default: null, index: true },
    initialAmount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    balanceDue: { type: Number, required: true, min: 0 },
    issueDate: { type: String, required: true, index: true },
    dueDate: { type: String, default: '', index: true },
    interestRate: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['active', 'partially_paid', 'settled', 'overdue', 'cancelled'],
      default: 'active',
      index: true,
    },
    description: { type: String, default: '' },
    referenceNumber: { type: String, default: '' },
    repayments: [debtRepaymentSchema],
    createdBy: { type: String, default: 'Admin' },
    createdAt: { type: String, default: () => new Date().toISOString() },
    updatedAt: { type: String, default: () => new Date().toISOString() },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  {
    timestamps: true,
  }
);

// Pre-save recalculation of balanceDue and status
debtSchema.pre('save', function (next) {
  if (Array.isArray(this.repayments)) {
    this.paidAmount = this.repayments.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  }
  this.balanceDue = Math.max(0, (this.initialAmount || 0) - (this.paidAmount || 0));

  if (this.balanceDue === 0 && this.initialAmount > 0) {
    this.status = 'settled';
  } else if (this.paidAmount > 0 && this.balanceDue > 0) {
    this.status = 'partially_paid';
  } else if (this.dueDate && new Date(this.dueDate) < new Date() && this.balanceDue > 0) {
    this.status = 'overdue';
  } else {
    this.status = 'active';
  }
  this.updatedAt = new Date().toISOString();
  next();
});

export const Debt = mongoose.model('Debt', debtSchema);

