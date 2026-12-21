import mongoose from 'mongoose';

/**
 * Append-only audit log dedicated to the Attendance module.
 * All attendance submissions, rejected duplicate attempts, correction decisions,
 * setting changes, and report exports are immutably recorded here.
 */
const attendanceAuditEventSchema = new mongoose.Schema(
  {
    organizationId: {
      type: String,
      required: true,
      index: true,
      immutable: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
      enum: [
        'CHECK_IN_RECORDED',
        'CHECK_OUT_RECORDED',
        'CHECK_IN_REJECTED_DUPLICATE',
        'CHECK_OUT_REJECTED_INVALID',
        'CORRECTION_REQUEST_CREATED',
        'CORRECTION_REQUEST_APPROVED',
        'CORRECTION_REQUEST_REJECTED',
        'SETTINGS_UPDATED',
        'REPORT_EXPORTED',
        'UNAUTHORIZED_ACCESS_ATTEMPT',
        'EMPLOYEE_CREATED',
        'EMPLOYEE_UPDATED',
        'ADMIN_ATTENDANCE_MARKED',
      ],
      immutable: true,
    },
    actor: {
      userId: { type: String, required: true },
      name: { type: String, default: 'Unknown' },
      email: { type: String, default: '' },
      role: { type: String, default: 'Member' },
    },
    targetUserId: {
      type: String,
      default: null,
      index: true,
      immutable: true,
    },
    targetEventId: {
      type: String,
      default: null,
      immutable: true,
    },
    targetRequestId: {
      type: String,
      default: null,
      immutable: true,
    },
    sessionDate: {
      type: String,
      default: null,
      index: true,
      immutable: true,
    },
    status: {
      type: String,
      enum: ['success', 'rejected', 'blocked'],
      default: 'success',
      immutable: true,
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      immutable: true,
    },
    ipAddress: {
      type: String,
      default: '',
      immutable: true,
    },
    userAgent: {
      type: String,
      default: '',
      immutable: true,
    },
  },
  {
    collection: 'attendance_audit_events',
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

attendanceAuditEventSchema.index({ organizationId: 1, createdAt: -1 });
attendanceAuditEventSchema.index({ organizationId: 1, action: 1, createdAt: -1 });

const blockMutation = function (next) {
  const err = new Error('AUDIT_IMMUTABLE: Attendance audit events are append-only and cannot be modified or deleted.');
  err.status = 403;
  err.code = 'AUDIT_IMMUTABLE';
  next(err);
};

attendanceAuditEventSchema.pre('save', function (next) {
  if (!this.isNew) return blockMutation(next);
  next();
});
attendanceAuditEventSchema.pre('updateOne', blockMutation);
attendanceAuditEventSchema.pre('updateMany', blockMutation);
attendanceAuditEventSchema.pre('findOneAndUpdate', blockMutation);
attendanceAuditEventSchema.pre('replaceOne', blockMutation);
attendanceAuditEventSchema.pre('deleteOne', blockMutation);
attendanceAuditEventSchema.pre('deleteMany', blockMutation);
attendanceAuditEventSchema.pre('findOneAndDelete', blockMutation);
attendanceAuditEventSchema.pre('findOneAndRemove', blockMutation);

export const AttendanceAuditEvent =
  mongoose.models.AttendanceAuditEvent ||
  mongoose.model('AttendanceAuditEvent', attendanceAuditEventSchema);
export default AttendanceAuditEvent;
