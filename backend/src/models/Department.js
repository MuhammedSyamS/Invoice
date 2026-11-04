import mongoose from 'mongoose';
import applySoftDelete from '../utils/softDeletePlugin.js';

const departmentSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true, index: true },
    description: { type: String, default: '' },
    managerId: { type: String, default: null },
    managerName: { type: String, default: '' },
    managerEmail: { type: String, default: '' },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
    budgetMonthly: { type: Number, default: 0 },
    currency: { type: String, default: 'INR' },
    assignedMemberIds: [{ type: String }],
    createdBy: { type: String, default: 'Admin' },
    lastModifiedBy: { type: String },
    lastModifiedAt: { type: String },
  },
  { timestamps: true }
);

applySoftDelete(departmentSchema);

export const Department = mongoose.model('Department', departmentSchema);

