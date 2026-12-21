import mongoose from 'mongoose';

/**
 * Per-organization attendance configuration.
 * Stored in its own collection so existing Setting documents remain untouched.
 */
const attendanceSettingsSchema = new mongoose.Schema(
  {
    organizationId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
      trim: true,
    },
    workdayStart: {
      type: String,
      default: '09:30', // HH:mm in business timezone
      trim: true,
    },
    workdayEnd: {
      type: String,
      default: '18:30', // HH:mm in business timezone
      trim: true,
    },
    graceMinutes: {
      type: Number,
      default: 15,
      min: 0,
      max: 180,
    },
    standardShiftMinutes: {
      type: Number,
      default: 480, // 8 hours
      min: 60,
      max: 1440,
    },
    allowOvernightShifts: {
      type: Boolean,
      default: true,
    },
    maxShiftHours: {
      type: Number,
      default: 20,
      min: 1,
      max: 36,
    },
    workingDays: {
      type: [Number], // 0 = Sun, 1 = Mon, ... 6 = Sat
      default: [1, 2, 3, 4, 5, 6],
    },
    updatedBy: {
      userId: { type: String, default: null },
      name: { type: String, default: null },
      email: { type: String, default: null },
    },
  },
  {
    collection: 'attendance_settings',
    timestamps: true,
    versionKey: false,
  }
);

export const AttendanceSettings =
  mongoose.models.AttendanceSettings ||
  mongoose.model('AttendanceSettings', attendanceSettingsSchema);
export default AttendanceSettings;
