import mongoose from 'mongoose';

/**
 * Append-only, immutable attendance event log.
 * Each CHECK_IN and CHECK_OUT creates a new document with a server-generated timestamp.
 * Updates and deletions are strictly blocked at the schema level.
 */
const attendanceEventSchema = new mongoose.Schema(
  {
    organizationId: {
      type: String,
      required: true,
      index: true,
      immutable: true,
    },
    userId: {
      type: String,
      required: true,
      index: true,
      immutable: true,
    },
    employeeName: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },
    employeeEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      immutable: true,
    },
    employeeRole: {
      type: String,
      default: 'Member',
      immutable: true,
    },
    eventType: {
      type: String,
      enum: ['CHECK_IN', 'CHECK_OUT'],
      required: true,
      index: true,
      immutable: true,
    },
    eventTime: {
      type: Date,
      required: true,
      index: true,
      immutable: true,
    },
    businessDate: {
      type: String,
      required: true,
      index: true,
      immutable: true,
    },
    sessionDate: {
      type: String,
      required: true,
      index: true,
      immutable: true,
    },
    workSessionId: {
      type: String,
      required: true,
      index: true,
      immutable: true,
    },
    timezone: {
      type: String,
      required: true,
      default: 'Asia/Kolkata',
      immutable: true,
    },
    isLate: {
      type: Boolean,
      default: false,
      immutable: true,
    },
    lateByMinutes: {
      type: Number,
      default: 0,
      min: 0,
      immutable: true,
    },
    isOvernight: {
      type: Boolean,
      default: false,
      immutable: true,
    },
    workedMinutes: {
      type: Number,
      default: null,
      min: 0,
      immutable: true,
    },
    note: {
      type: String,
      default: '',
      maxlength: 300,
      trim: true,
      immutable: true,
    },
    source: {
      type: String,
      enum: ['web', 'mobile', 'api', 'admin'],
      default: 'web',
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
    idempotencyKey: {
      type: String,
      default: undefined,
      immutable: true,
    },
  },
  {
    collection: 'attendance_events',
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

// Database-level duplicate prevention under concurrent submissions:
// 1. Only one CHECK_IN and one CHECK_OUT per session ID.
attendanceEventSchema.index(
  { organizationId: 1, workSessionId: 1, eventType: 1 },
  { unique: true, name: 'uniq_org_session_event_type' }
);
// 2. Only one CHECK_IN and one CHECK_OUT per employee per sessionDate.
attendanceEventSchema.index(
  { organizationId: 1, userId: 1, sessionDate: 1, eventType: 1 },
  { unique: true, name: 'uniq_org_user_sessiondate_event_type' }
);
// 3. Optional client idempotency key uniqueness for safe retries.
attendanceEventSchema.index(
  { organizationId: 1, userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
    name: 'uniq_org_user_idempotency_key',
  }
);
// Query performance indexes (on new attendance_events collection only).
attendanceEventSchema.index({ organizationId: 1, userId: 1, eventTime: -1 });
attendanceEventSchema.index({ organizationId: 1, sessionDate: -1, eventTime: -1 });
attendanceEventSchema.index({ organizationId: 1, eventTime: -1 });

// Strict append-only enforcement at Mongoose level.
const blockMutation = function (next) {
  const err = new Error(
    'ATTENDANCE_IMMUTABLE: Attendance events are append-only and cannot be modified or deleted. Submit a correction request instead.'
  );
  err.status = 403;
  err.code = 'ATTENDANCE_IMMUTABLE';
  next(err);
};

attendanceEventSchema.pre('save', function (next) {
  if (!this.isNew) {
    return blockMutation(next);
  }
  next();
});
attendanceEventSchema.pre('updateOne', blockMutation);
attendanceEventSchema.pre('updateMany', blockMutation);
attendanceEventSchema.pre('findOneAndUpdate', blockMutation);
attendanceEventSchema.pre('replaceOne', blockMutation);
attendanceEventSchema.pre('findOneAndReplace', blockMutation);
attendanceEventSchema.pre('deleteOne', blockMutation);
attendanceEventSchema.pre('deleteMany', blockMutation);
attendanceEventSchema.pre('findOneAndDelete', blockMutation);
attendanceEventSchema.pre('findOneAndRemove', blockMutation);

export const AttendanceEvent =
  mongoose.models.AttendanceEvent || mongoose.model('AttendanceEvent', attendanceEventSchema);
export default AttendanceEvent;
