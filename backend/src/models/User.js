import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    password: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      default: 'Admin',
    },
    status: {
      type: String,
      default: 'pending',
      index: true,
    },
    departmentId: {
      type: String,
      default: null,
      index: true,
    },
    departmentName: {
      type: String,
      default: '',
    },
    approvedBy: {
      type: String,
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectedReason: {
      type: String,
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        ret.id = ret._id ? ret._id.toString() : ret.id;
        delete ret.password;
        return ret;
      },
    },
  }
);

// Pre-save hook: Hash password with bcrypt before saving to MongoDB
userSchema.pre('save', async function (next) {
  // Only hash the password if it has been modified or is new
  if (!this.isModified('password')) {
    return next ? next() : undefined;
  }

  // If already a bcrypt hash ($2a$, $2b$, $2y$), skip hashing to prevent double-hashing
  if (typeof this.password === 'string' && /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(this.password)) {
    return next ? next() : undefined;
  }

  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    if (next) next();
  } catch (err) {
    if (next) next(err);
    else throw err;
  }
});

// Instance method: compare password safely with backward-compatible support for legacy unhashed passwords
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password || !candidatePassword) {
    return false;
  }

  // Check if current password is a bcrypt hash
  const isBcrypt = typeof this.password === 'string' && /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(this.password);

  if (isBcrypt) {
    return await bcrypt.compare(candidatePassword, this.password);
  }

  // Safe fallback for legacy client accounts stored prior to hashing
  return this.password === candidatePassword;
};

// Helper to determine if stored password is a bcrypt hash
userSchema.methods.isPasswordHashed = function () {
  return typeof this.password === 'string' && /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(this.password);
};

import applySoftDelete from '../utils/softDeletePlugin.js';
applySoftDelete(userSchema);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export default User;

