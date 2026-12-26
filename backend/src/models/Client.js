import mongoose from 'mongoose';

const clientSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    company: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    taxId: { type: String, default: '' },
    pan: { type: String, default: '' },
    clientType: { type: String, default: '', index: true },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

import applySoftDelete from '../utils/softDeletePlugin.js';
applySoftDelete(clientSchema);

export const Client = mongoose.model('Client', clientSchema);

