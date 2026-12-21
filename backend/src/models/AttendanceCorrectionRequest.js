import mongoose from 'mongoose';

/**
 * Separate collection for attendance correction requests.
 * Original attendance_events documents are NEVER modified when a request is created or approved.
 */
const attendanceCorrectionRequestSchema = new mongoose.Schema(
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
    originalEventId: {
      type: String,
      default: null,
      immutable: true,
    },
    workSessionId: {
      type: String,
      default: null,
      immutable: true,
    },
    sessionDate: {
      type: String,
      required: true,
      index: true,
      immutable: true,
    },
    requestType: {
      type: String,
      enum: ['MISSED_CHECK_IN', 'MISSED_CHECK_OUT', 'WRONG_TIME', 'MARK_PRESENT', 'OTHER'],
      required: true,
      immutable: true,
    },
    requestedCheckInTime: {
      type: Date,
      default: null,
      immutable: true,
    },
    requestedCheckOutTime: {
      type: Date,
      default: null,
      immutable: true,
    },
    effectiveWorkedMinutes: {
      type: Number,
      default: null,
      min: 0,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
      immutable: true,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    reviewedBy: {
      userId: { type: String, default: null },
      name: { type: String, default: null },
      email: { type: String, default: null },
      role: { type: String, default: null },
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewNote: {
      type: String,
      default: '',
      maxlength: 500,
      trim: true,
    },
  },
  {
    collection: 'attendance_correction_requests',
    timestamps: true,
    versionKey: false,
  }
);

attendanceCorrectionRequestSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
attendanceCorrectionRequestSchema.index({ organizationId: 1, userId: 1, sessionDate: -1 });

// Deletions are strictly forbidden to preserve complete correction history.
const blockDelete = function (next) {
  const err = new Error('CORRECTION_DELETE_FORBIDDEN: Attendance correction requests cannot be deleted.');
  err.status = 403;
  err.code = 'CORRECTION_DELETE_FORBIDDEN';
  next(err);
};

attendanceCorrectionRequestSchema.pre('deleteOne', blockDelete);
attendanceCorrectionRequestSchema.pre('deleteMany', blockDelete);
attendanceCorrectionRequestSchema.pre('findOneAndDelete', blockDelete);
attendanceCorrectionRequestSchema.pre('findOneAndRemove', blockDelete);

export const AttendanceCorrectionRequest =
  mongoose.models.AttendanceCorrectionRequest ||
  mongoose.model('AttendanceCorrectionRequest', attendanceCorrectionRequestSchema);
export default AttendanceCorrectionRequest;
