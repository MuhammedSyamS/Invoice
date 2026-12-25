import crypto from 'crypto';
import { AttendanceEvent } from '../models/AttendanceEvent.js';
import { AttendanceCorrectionRequest } from '../models/AttendanceCorrectionRequest.js';
import { AttendanceAuditEvent } from '../models/AttendanceAuditEvent.js';
import { AttendanceSettings } from '../models/AttendanceSettings.js';
import { User } from '../models/User.js';
import { DEFAULT_ORGANIZATION_ID } from '../middleware/attendanceAuth.js';
import {
  DEFAULT_TIMEZONE,
  csvCell,
  countWorkingDays,
  countWorkingDaysInRange,
  evaluateLateness,
  formatDateInTz,
  formatMinutesHuman,
  formatMonthInTz,
  getDatesInMonth,
  isValidDateStr,
  isValidMonthStr,
  isValidTimeZone,
  normalizeTimeZone,
} from './attendanceTimeService.js';

const DEFAULT_SETTINGS = {
  timezone: DEFAULT_TIMEZONE,
  workdayStart: '09:30',
  workdayEnd: '18:30',
  graceMinutes: 15,
  standardShiftMinutes: 480,
  allowOvernightShifts: true,
  maxShiftHours: 20,
  workingDays: [1, 2, 3, 4, 5, 6],
};

const createHttpError = (status, message, code) => {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
};

const buildTenantUserFilter = (organizationId) => {
  if (organizationId === DEFAULT_ORGANIZATION_ID) {
    return {
      isDeleted: { $ne: true },
      status: 'approved',
      $or: [
        { organizationId: { $exists: false } },
        { organizationId: null },
        { organizationId: '' },
        { organizationId },
      ],
    };
  }
  return {
    isDeleted: { $ne: true },
    status: 'approved',
    organizationId,
  };
};

const recordAttendanceAudit = async ({
  organizationId,
  action,
  user,
  targetUserId = null,
  targetEventId = null,
  targetRequestId = null,
  sessionDate = null,
  status = 'success',
  details = {},
  reqMeta = {},
}) => {
  try {
    await AttendanceAuditEvent.create({
      organizationId,
      action,
      actor: {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      targetUserId,
      targetEventId,
      targetRequestId,
      sessionDate,
      status,
      details,
      ipAddress: reqMeta.ipAddress || '',
      userAgent: reqMeta.userAgent || '',
    });
  } catch (err) {
    console.error('[Attendance Audit] Failed to write audit event:', err.message);
  }
};

/**
 * Returns org attendance settings from MongoDB, or safe in-memory defaults
 * without writing/seeding any document until an Admin explicitly saves settings.
 */
export const getSettings = async (organizationId) => {
  const doc = await AttendanceSettings.findOne({ organizationId }).lean();
  if (!doc) {
    return {
      organizationId,
      ...DEFAULT_SETTINGS,
      isDefault: true,
    };
  }
  return {
    organizationId: doc.organizationId,
    timezone: normalizeTimeZone(doc.timezone),
    workdayStart: doc.workdayStart || DEFAULT_SETTINGS.workdayStart,
    workdayEnd: doc.workdayEnd || DEFAULT_SETTINGS.workdayEnd,
    graceMinutes: typeof doc.graceMinutes === 'number' ? doc.graceMinutes : DEFAULT_SETTINGS.graceMinutes,
    standardShiftMinutes:
      typeof doc.standardShiftMinutes === 'number' ? doc.standardShiftMinutes : DEFAULT_SETTINGS.standardShiftMinutes,
    allowOvernightShifts:
      typeof doc.allowOvernightShifts === 'boolean' ? doc.allowOvernightShifts : DEFAULT_SETTINGS.allowOvernightShifts,
    maxShiftHours: typeof doc.maxShiftHours === 'number' ? doc.maxShiftHours : DEFAULT_SETTINGS.maxShiftHours,
    workingDays:
      Array.isArray(doc.workingDays) && doc.workingDays.length > 0 ? doc.workingDays : DEFAULT_SETTINGS.workingDays,
    updatedBy: doc.updatedBy || null,
    updatedAt: doc.updatedAt || null,
    isDefault: false,
  };
};

export const updateSettings = async (organizationId, user, payload = {}, reqMeta = {}) => {
  const current = await getSettings(organizationId);
  const update = {};

  if (payload.timezone !== undefined) {
    if (!isValidTimeZone(payload.timezone)) {
      throw createHttpError(400, `Invalid IANA timezone: "${payload.timezone}".`, 'INVALID_TIMEZONE');
    }
    update.timezone = payload.timezone.trim();
  }
  if (payload.workdayStart !== undefined) {
    if (!/^\d{2}:\d{2}$/.test(String(payload.workdayStart).trim())) {
      throw createHttpError(400, 'workdayStart must be in HH:mm format.', 'INVALID_TIME');
    }
    update.workdayStart = String(payload.workdayStart).trim();
  }
  if (payload.workdayEnd !== undefined) {
    if (!/^\d{2}:\d{2}$/.test(String(payload.workdayEnd).trim())) {
      throw createHttpError(400, 'workdayEnd must be in HH:mm format.', 'INVALID_TIME');
    }
    update.workdayEnd = String(payload.workdayEnd).trim();
  }
  if (payload.graceMinutes !== undefined) {
    const val = Number(payload.graceMinutes);
    if (!Number.isFinite(val) || val < 0 || val > 180) {
      throw createHttpError(400, 'graceMinutes must be between 0 and 180.', 'INVALID_GRACE');
    }
    update.graceMinutes = Math.round(val);
  }
  if (payload.standardShiftMinutes !== undefined) {
    const val = Number(payload.standardShiftMinutes);
    if (!Number.isFinite(val) || val < 60 || val > 1440) {
      throw createHttpError(400, 'standardShiftMinutes must be between 60 and 1440.', 'INVALID_SHIFT');
    }
    update.standardShiftMinutes = Math.round(val);
  }
  if (payload.allowOvernightShifts !== undefined) {
    update.allowOvernightShifts = Boolean(payload.allowOvernightShifts);
  }
  if (payload.maxShiftHours !== undefined) {
    const val = Number(payload.maxShiftHours);
    if (!Number.isFinite(val) || val < 1 || val > 36) {
      throw createHttpError(400, 'maxShiftHours must be between 1 and 36.', 'INVALID_MAX_SHIFT');
    }
    update.maxShiftHours = Math.round(val);
  }
  if (payload.workingDays !== undefined) {
    if (!Array.isArray(payload.workingDays)) {
      throw createHttpError(400, 'workingDays must be an array of integers (0-6).', 'INVALID_WORKING_DAYS');
    }
    const cleanDays = [...new Set(payload.workingDays.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
    if (cleanDays.length === 0) {
      throw createHttpError(400, 'At least one working day is required.', 'INVALID_WORKING_DAYS');
    }
    update.workingDays = cleanDays.sort((a, b) => a - b);
  }

  update.updatedBy = { userId: user.id, name: user.name, email: user.email };

  const saved = await AttendanceSettings.findOneAndUpdate(
    { organizationId },
    { $set: update, $setOnInsert: { organizationId } },
    { new: true, upsert: true, runValidators: true }
  ).lean();

  await recordAttendanceAudit({
    organizationId,
    action: 'SETTINGS_UPDATED',
    user,
    details: { previous: current, updated: update },
    reqMeta,
  });

  return saved;
};

/**
 * Groups raw append-only attendance_events into work sessions without mutating anything.
 */
const pairEventsIntoSessions = (events, approvedCorrections = [], currentServerTime = new Date()) => {
  const sessionMap = new Map();

  for (const ev of events) {
    const sid = ev.workSessionId;
    if (!sessionMap.has(sid)) {
      sessionMap.set(sid, {
        workSessionId: sid,
        userId: ev.userId,
        employeeName: ev.employeeName,
        employeeEmail: ev.employeeEmail,
        employeeRole: ev.employeeRole,
        sessionDate: ev.sessionDate,
        timezone: ev.timezone,
        checkInEvent: null,
        checkOutEvent: null,
      });
    }
    const s = sessionMap.get(sid);
    if (ev.eventType === 'CHECK_IN') {
      s.checkInEvent = ev;
    } else if (ev.eventType === 'CHECK_OUT') {
      s.checkOutEvent = ev;
    }
  }

  const correctionByKey = new Map();
  for (const corr of approvedCorrections) {
    const key = `${corr.userId}::${corr.sessionDate}`;
    if (!correctionByKey.has(key)) {
      correctionByKey.set(key, []);
    }
    correctionByKey.get(key).push(corr);
  }

  const sessions = [];
  for (const s of sessionMap.values()) {
    const checkInTime = s.checkInEvent ? new Date(s.checkInEvent.eventTime) : null;
    const checkOutTime = s.checkOutEvent ? new Date(s.checkOutEvent.eventTime) : null;
    const isOpen = Boolean(checkInTime && !checkOutTime);
    const workedMinutes =
      s.checkOutEvent && typeof s.checkOutEvent.workedMinutes === 'number'
        ? s.checkOutEvent.workedMinutes
        : checkInTime && checkOutTime
          ? Math.max(0, Math.round((checkOutTime.getTime() - checkInTime.getTime()) / 60000))
          : checkInTime
            ? Math.max(0, Math.round((currentServerTime.getTime() - checkInTime.getTime()) / 60000))
            : 0;

    const corrKey = `${s.userId}::${s.sessionDate}`;
    const appliedCorrections = correctionByKey.get(corrKey) || [];
    const isLate = Boolean(s.checkInEvent?.isLate);
    const isOvernight = Boolean(s.checkOutEvent?.isOvernight);

    let status = 'working';
    if (!isOpen && checkOutTime) {
      status = isLate ? 'late' : 'present';
    } else if (isOpen && isLate) {
      status = 'working_late';
    }

    sessions.push({
      workSessionId: s.workSessionId,
      userId: s.userId,
      employeeName: s.employeeName,
      employeeEmail: s.employeeEmail,
      employeeRole: s.employeeRole,
      sessionDate: s.sessionDate,
      timezone: s.timezone,
      checkInEventId: s.checkInEvent ? s.checkInEvent._id.toString() : null,
      checkOutEventId: s.checkOutEvent ? s.checkOutEvent._id.toString() : null,
      checkInTime: checkInTime ? checkInTime.toISOString() : null,
      checkOutTime: checkOutTime ? checkOutTime.toISOString() : null,
      checkOutBusinessDate: s.checkOutEvent ? s.checkOutEvent.businessDate : null,
      checkInNote: s.checkInEvent?.note || '',
      checkOutNote: s.checkOutEvent?.note || '',
      workedMinutes,
      workedFormatted: formatMinutesHuman(workedMinutes),
      isOpen,
      isLate,
      lateByMinutes: s.checkInEvent?.lateByMinutes || 0,
      isOvernight,
      status,
      hasApprovedCorrection: appliedCorrections.length > 0,
      approvedCorrections: appliedCorrections.map((c) => ({
        id: c._id.toString(),
        requestType: c.requestType,
        requestedCheckInTime: c.requestedCheckInTime,
        requestedCheckOutTime: c.requestedCheckOutTime,
        effectiveWorkedMinutes: c.effectiveWorkedMinutes,
        reason: c.reason,
        reviewedBy: c.reviewedBy,
        reviewedAt: c.reviewedAt,
        reviewNote: c.reviewNote,
      })),
    });
  }

  // Include approved MARK_PRESENT / MISSED_CHECK_IN corrections that had no original check-in event
  for (const corr of approvedCorrections) {
    const exists = sessions.some((s) => s.userId === corr.userId && s.sessionDate === corr.sessionDate);
    if (!exists && (corr.requestType === 'MARK_PRESENT' || corr.requestType === 'MISSED_CHECK_IN')) {
      const mins = typeof corr.effectiveWorkedMinutes === 'number' ? corr.effectiveWorkedMinutes : 0;
      sessions.push({
        workSessionId: `corr-${corr._id.toString()}`,
        userId: corr.userId,
        employeeName: corr.employeeName,
        employeeEmail: corr.employeeEmail,
        employeeRole: 'Member',
        sessionDate: corr.sessionDate,
        timezone: DEFAULT_TIMEZONE,
        checkInEventId: null,
        checkOutEventId: null,
        checkInTime: corr.requestedCheckInTime ? new Date(corr.requestedCheckInTime).toISOString() : null,
        checkOutTime: corr.requestedCheckOutTime ? new Date(corr.requestedCheckOutTime).toISOString() : null,
        checkOutBusinessDate: corr.sessionDate,
        checkInNote: '',
        checkOutNote: '',
        workedMinutes: mins,
        workedFormatted: formatMinutesHuman(mins),
        isOpen: false,
        isLate: false,
        lateByMinutes: 0,
        isOvernight: false,
        status: 'corrected',
        hasApprovedCorrection: true,
        approvedCorrections: [
          {
            id: corr._id.toString(),
            requestType: corr.requestType,
            requestedCheckInTime: corr.requestedCheckInTime,
            requestedCheckOutTime: corr.requestedCheckOutTime,
            effectiveWorkedMinutes: corr.effectiveWorkedMinutes,
            reason: corr.reason,
            reviewedBy: corr.reviewedBy,
            reviewedAt: corr.reviewedAt,
            reviewNote: corr.reviewNote,
          },
        ],
      });
    }
  }

  sessions.sort((a, b) => {
    const cmp = b.sessionDate.localeCompare(a.sessionDate);
    if (cmp !== 0) return cmp;
    return String(b.checkInTime || '').localeCompare(String(a.checkInTime || ''));
  });

  return sessions;
};

/**
 * Finds the employee's latest event to determine open session (supports overnight shifts).
 */
const getOpenSessionForUser = async (organizationId, userId) => {
  const latestEvent = await AttendanceEvent.findOne({ organizationId, userId })
    .sort({ eventTime: -1, createdAt: -1 })
    .lean();

  if (!latestEvent || latestEvent.eventType !== 'CHECK_IN') {
    return null;
  }

  // Defensive check: verify there is no CHECK_OUT already linked to this workSessionId
  const existingOut = await AttendanceEvent.findOne({
    organizationId,
    workSessionId: latestEvent.workSessionId,
    eventType: 'CHECK_OUT',
  }).lean();

  return existingOut ? null : latestEvent;
};

/**
 * Current attendance status for the authenticated employee.
 */
export const getMyStatus = async (organizationId, user) => {
  const now = new Date();
  const settings = await getSettings(organizationId);
  const todayStr = formatDateInTz(now, settings.timezone);

  const openCheckIn = await getOpenSessionForUser(organizationId, user.id);

  // Also fetch today's events (in case employee already checked in and out today)
  const todayEvents = await AttendanceEvent.find({
    organizationId,
    userId: user.id,
    sessionDate: todayStr,
  })
    .sort({ eventTime: 1 })
    .lean();

  const todayCheckIn = todayEvents.find((e) => e.eventType === 'CHECK_IN') || null;
  const todayCheckOut = todayEvents.find((e) => e.eventType === 'CHECK_OUT') || null;

  let currentStatus = 'not_checked_in';
  let activeSession = null;

  if (openCheckIn) {
    const elapsedMinutes = Math.max(0, Math.round((now.getTime() - new Date(openCheckIn.eventTime).getTime()) / 60000));
    const isOvernightOpen = openCheckIn.sessionDate !== todayStr;
    currentStatus = 'checked_in';
    activeSession = {
      workSessionId: openCheckIn.workSessionId,
      sessionDate: openCheckIn.sessionDate,
      checkInEventId: openCheckIn._id.toString(),
      checkInTime: new Date(openCheckIn.eventTime).toISOString(),
      checkOutTime: null,
      isLate: Boolean(openCheckIn.isLate),
      lateByMinutes: openCheckIn.lateByMinutes || 0,
      isOvernightOpen,
      elapsedMinutes,
      elapsedFormatted: formatMinutesHuman(elapsedMinutes),
      timezone: openCheckIn.timezone,
    };
  } else if (todayCheckIn && todayCheckOut) {
    currentStatus = 'checked_out';
    const workedMinutes =
      typeof todayCheckOut.workedMinutes === 'number'
        ? todayCheckOut.workedMinutes
        : Math.max(0, Math.round((new Date(todayCheckOut.eventTime).getTime() - new Date(todayCheckIn.eventTime).getTime()) / 60000));
    activeSession = {
      workSessionId: todayCheckIn.workSessionId,
      sessionDate: todayCheckIn.sessionDate,
      checkInEventId: todayCheckIn._id.toString(),
      checkOutEventId: todayCheckOut._id.toString(),
      checkInTime: new Date(todayCheckIn.eventTime).toISOString(),
      checkOutTime: new Date(todayCheckOut.eventTime).toISOString(),
      isLate: Boolean(todayCheckIn.isLate),
      lateByMinutes: todayCheckIn.lateByMinutes || 0,
      isOvernightOpen: false,
      isOvernight: Boolean(todayCheckOut.isOvernight),
      workedMinutes,
      elapsedMinutes: workedMinutes,
      elapsedFormatted: formatMinutesHuman(workedMinutes),
      timezone: todayCheckIn.timezone,
    };
  }

  return {
    serverTime: now.toISOString(),
    timezone: settings.timezone,
    todayDate: todayStr,
    status: currentStatus,
    canCheckIn: !openCheckIn && !todayCheckIn,
    canCheckOut: Boolean(openCheckIn),
    activeSession,
    settings,
  };
};

/**
 * Append-only CHECK_IN with server-generated timestamp and duplicate/race protection.
 */
export const recordCheckIn = async (organizationId, user, payload = {}, reqMeta = {}) => {
  const now = new Date(); // Strictly server-generated timestamp
  const settings = await getSettings(organizationId);
  const todayStr = formatDateInTz(now, settings.timezone);
  const note = String(payload.note || '').trim().slice(0, 300);
  const source = ['web', 'mobile', 'api'].includes(payload.source) ? payload.source : 'web';
  const idempotencyKey =
    typeof payload.idempotencyKey === 'string' && payload.idempotencyKey.trim()
      ? payload.idempotencyKey.trim().slice(0, 128)
      : undefined;

  // Idempotent retry support
  if (idempotencyKey) {
    const existingByKey = await AttendanceEvent.findOne({ organizationId, userId: user.id, idempotencyKey }).lean();
    if (existingByKey) {
      return { event: existingByKey, duplicate: true, status: await getMyStatus(organizationId, user) };
    }
  }

  // Block if already checked in (including open overnight shift from previous day)
  const openCheckIn = await getOpenSessionForUser(organizationId, user.id);
  if (openCheckIn) {
    await recordAttendanceAudit({
      organizationId,
      action: 'CHECK_IN_REJECTED_DUPLICATE',
      user,
      targetUserId: user.id,
      targetEventId: openCheckIn._id.toString(),
      sessionDate: openCheckIn.sessionDate,
      status: 'rejected',
      details: { reason: 'Active open check-in session exists', openSessionDate: openCheckIn.sessionDate },
      reqMeta,
    });
    throw createHttpError(
      409,
      `You are already checked in since ${new Date(openCheckIn.eventTime).toLocaleString('en-IN', { timeZone: settings.timezone })}. Please check out first.`,
      'DUPLICATE_CHECK_IN'
    );
  }

  // Block duplicate check-in for the same business date
  const existingToday = await AttendanceEvent.findOne({
    organizationId,
    userId: user.id,
    sessionDate: todayStr,
    eventType: 'CHECK_IN',
  }).lean();

  if (existingToday) {
    await recordAttendanceAudit({
      organizationId,
      action: 'CHECK_IN_REJECTED_DUPLICATE',
      user,
      targetUserId: user.id,
      targetEventId: existingToday._id.toString(),
      sessionDate: todayStr,
      status: 'rejected',
      details: { reason: 'Check-in already recorded for today' },
      reqMeta,
    });
    throw createHttpError(
      409,
      `You have already checked in for ${todayStr}. Submit a correction request if an adjustment is required.`,
      'ALREADY_CHECKED_IN_TODAY'
    );
  }

  const { isLate, lateByMinutes } = evaluateLateness(now, settings);
  const workSessionId = crypto.randomUUID();

  let created;
  try {
    created = await AttendanceEvent.create({
      organizationId,
      userId: user.id,
      employeeName: user.name,
      employeeEmail: user.email,
      employeeRole: user.role,
      eventType: 'CHECK_IN',
      eventTime: now,
      businessDate: todayStr,
      sessionDate: todayStr,
      workSessionId,
      timezone: settings.timezone,
      isLate,
      lateByMinutes,
      isOvernight: false,
      workedMinutes: null,
      note,
      source,
      ipAddress: reqMeta.ipAddress || '',
      userAgent: reqMeta.userAgent || '',
      idempotencyKey,
    });
  } catch (err) {
    if (err && err.code === 11000) {
      await recordAttendanceAudit({
        organizationId,
        action: 'CHECK_IN_REJECTED_DUPLICATE',
        user,
        targetUserId: user.id,
        sessionDate: todayStr,
        status: 'rejected',
        details: { reason: 'Concurrent duplicate check-in blocked by DB unique index' },
        reqMeta,
      });
      throw createHttpError(
        409,
        'Duplicate check-in detected and blocked safely. Please refresh your attendance status.',
        'CONCURRENT_DUPLICATE_CHECK_IN'
      );
    }
    throw err;
  }

  await recordAttendanceAudit({
    organizationId,
    action: 'CHECK_IN_RECORDED',
    user,
    targetUserId: user.id,
    targetEventId: created._id.toString(),
    sessionDate: todayStr,
    status: 'success',
    details: {
      eventTime: now.toISOString(),
      timezone: settings.timezone,
      workSessionId,
      isLate,
      lateByMinutes,
      source,
    },
    reqMeta,
  });

  return {
    event: created.toObject(),
    duplicate: false,
    status: await getMyStatus(organizationId, user),
  };
};

/**
 * Append-only CHECK_OUT with server-generated timestamp, overnight handling, and duplicate/race protection.
 */
export const recordCheckOut = async (organizationId, user, payload = {}, reqMeta = {}) => {
  const now = new Date(); // Strictly server-generated timestamp
  const settings = await getSettings(organizationId);
  const todayStr = formatDateInTz(now, settings.timezone);
  const note = String(payload.note || '').trim().slice(0, 300);
  const source = ['web', 'mobile', 'api'].includes(payload.source) ? payload.source : 'web';
  const idempotencyKey =
    typeof payload.idempotencyKey === 'string' && payload.idempotencyKey.trim()
      ? payload.idempotencyKey.trim().slice(0, 128)
      : undefined;

  if (idempotencyKey) {
    const existingByKey = await AttendanceEvent.findOne({ organizationId, userId: user.id, idempotencyKey }).lean();
    if (existingByKey) {
      return { event: existingByKey, duplicate: true, status: await getMyStatus(organizationId, user) };
    }
  }

  const openCheckIn = await getOpenSessionForUser(organizationId, user.id);
  if (!openCheckIn) {
    await recordAttendanceAudit({
      organizationId,
      action: 'CHECK_OUT_REJECTED_INVALID',
      user,
      targetUserId: user.id,
      sessionDate: todayStr,
      status: 'rejected',
      details: { reason: 'Check-out attempted without active check-in' },
      reqMeta,
    });
    throw createHttpError(
      409,
      'Cannot check out without an active check-in. Please check in first.',
      'NO_ACTIVE_CHECK_IN'
    );
  }

  const isOvernight = todayStr !== openCheckIn.sessionDate;
  if (isOvernight && !settings.allowOvernightShifts) {
    await recordAttendanceAudit({
      organizationId,
      action: 'CHECK_OUT_REJECTED_INVALID',
      user,
      targetUserId: user.id,
      targetEventId: openCheckIn._id.toString(),
      sessionDate: openCheckIn.sessionDate,
      status: 'rejected',
      details: { reason: 'Overnight shifts disabled in settings' },
      reqMeta,
    });
    throw createHttpError(
      409,
      `Overnight checkout is disabled for your check-in on ${openCheckIn.sessionDate}. Please submit a correction request.`,
      'OVERNIGHT_CHECKOUT_DISABLED'
    );
  }

  const checkInTimeMs = new Date(openCheckIn.eventTime).getTime();
  const workedMinutes = Math.max(0, Math.round((now.getTime() - checkInTimeMs) / 60000));
  const maxShiftMinutes = (Number(settings.maxShiftHours) || 20) * 60;
  const exceededMaxShift = workedMinutes > maxShiftMinutes;

  let created;
  try {
    created = await AttendanceEvent.create({
      organizationId,
      userId: user.id,
      employeeName: user.name,
      employeeEmail: user.email,
      employeeRole: user.role,
      eventType: 'CHECK_OUT',
      eventTime: now,
      businessDate: todayStr,
      sessionDate: openCheckIn.sessionDate,
      workSessionId: openCheckIn.workSessionId,
      timezone: settings.timezone,
      isLate: false,
      lateByMinutes: 0,
      isOvernight,
      workedMinutes,
      note,
      source,
      ipAddress: reqMeta.ipAddress || '',
      userAgent: reqMeta.userAgent || '',
      idempotencyKey,
    });
  } catch (err) {
    if (err && err.code === 11000) {
      await recordAttendanceAudit({
        organizationId,
        action: 'CHECK_OUT_REJECTED_INVALID',
        user,
        targetUserId: user.id,
        sessionDate: openCheckIn.sessionDate,
        status: 'rejected',
        details: { reason: 'Concurrent duplicate check-out blocked by DB unique index' },
        reqMeta,
      });
      throw createHttpError(
        409,
        'Duplicate check-out detected and blocked safely. Please refresh your attendance status.',
        'CONCURRENT_DUPLICATE_CHECK_OUT'
      );
    }
    throw err;
  }

  await recordAttendanceAudit({
    organizationId,
    action: 'CHECK_OUT_RECORDED',
    user,
    targetUserId: user.id,
    targetEventId: created._id.toString(),
    sessionDate: openCheckIn.sessionDate,
    status: 'success',
    details: {
      eventTime: now.toISOString(),
      businessDate: todayStr,
      sessionDate: openCheckIn.sessionDate,
      workSessionId: openCheckIn.workSessionId,
      workedMinutes,
      isOvernight,
      exceededMaxShift,
      source,
    },
    reqMeta,
  });

  return {
    event: created.toObject(),
    duplicate: false,
    exceededMaxShift,
    status: await getMyStatus(organizationId, user),
  };
};

/**
 * Retrieves attendance history (sessions + immutable events) for a specific employee.
 */
export const getEmployeeHistory = async (organizationId, targetUserId, query = {}) => {
  const settings = await getSettings(organizationId);
  const now = new Date();
  const filter = { organizationId, userId: targetUserId };
  const corrFilter = { organizationId, userId: targetUserId, status: 'approved' };

  if (query.month && isValidMonthStr(query.month)) {
    const start = `${query.month}-01`;
    const end = `${query.month}-31`;
    filter.sessionDate = { $gte: start, $lte: end };
    corrFilter.sessionDate = { $gte: start, $lte: end };
  } else if (query.startDate || query.endDate) {
    filter.sessionDate = {};
    corrFilter.sessionDate = {};
    if (query.startDate && isValidDateStr(query.startDate)) {
      filter.sessionDate.$gte = query.startDate;
      corrFilter.sessionDate.$gte = query.startDate;
    }
    if (query.endDate && isValidDateStr(query.endDate)) {
      filter.sessionDate.$lte = query.endDate;
      corrFilter.sessionDate.$lte = query.endDate;
    }
    if (Object.keys(filter.sessionDate).length === 0) {
      delete filter.sessionDate;
      delete corrFilter.sessionDate;
    }
  }

  const [events, approvedCorrections] = await Promise.all([
    AttendanceEvent.find(filter).sort({ eventTime: -1 }).lean(),
    AttendanceCorrectionRequest.find(corrFilter).sort({ sessionDate: -1 }).lean(),
  ]);

  let sessions = pairEventsIntoSessions(events, approvedCorrections, now);

  if (query.status && query.status !== 'all') {
    const st = String(query.status).toLowerCase();
    sessions = sessions.filter((s) => {
      if (st === 'late') return s.isLate;
      if (st === 'overnight') return s.isOvernight;
      if (st === 'working') return s.isOpen;
      if (st === 'checked_out') return !s.isOpen && Boolean(s.checkOutTime);
      if (st === 'corrected') return s.hasApprovedCorrection;
      if (st === 'present') return true;
      return s.status === st;
    });
  }

  const totalWorkedMinutes = sessions.reduce((sum, s) => sum + (s.workedMinutes || 0), 0);
  const lateDays = sessions.filter((s) => s.isLate).length;
  const overnightDays = sessions.filter((s) => s.isOvernight).length;

  return {
    timezone: settings.timezone,
    sessions,
    summary: {
      totalDays: sessions.length,
      totalWorkedMinutes,
      totalWorkedFormatted: formatMinutesHuman(totalWorkedMinutes),
      lateDays,
      overnightDays,
      currentlyWorking: sessions.some((s) => s.isOpen),
    },
  };
};

/**
 * Attendance Dashboard KPIs, chart series, and recent activity table.
 * Admin/Owner sees org-wide metrics; regular employees see their own personal dashboard.
 */
export const getDashboardSummary = async (organizationId, user, query = {}) => {
  const settings = await getSettings(organizationId);
  const now = new Date();
  const todayStr = formatDateInTz(now, settings.timezone);
  const currentMonth = formatMonthInTz(now, settings.timezone);
  const monthStr = query.month && isValidMonthStr(query.month) ? query.month : currentMonth;
  const monthStart = `${monthStr}-01`;
  const monthEnd = `${monthStr}-31`;

  const scopeFilter = user.isAdmin ? { organizationId } : { organizationId, userId: user.id };

  const [employees, monthEvents, openCheckIns, pendingCorrectionsCount, recentEvents, approvedCorrections] =
    await Promise.all([
      user.isAdmin
        ? User.find(buildTenantUserFilter(organizationId)).select('name email role status').lean()
        : Promise.resolve([{ _id: user.id, name: user.name, email: user.email, role: user.role }]),
      AttendanceEvent.find({
        ...scopeFilter,
        sessionDate: { $gte: monthStart, $lte: monthEnd },
      })
        .sort({ eventTime: -1 })
        .lean(),
      // Active open sessions (supports overnight check-ins from yesterday!)
      AttendanceEvent.find({
        ...scopeFilter,
        sessionDate: { $gte: formatDateInTz(new Date(now.getTime() - 7 * 86400000), settings.timezone) },
      })
        .sort({ eventTime: -1 })
        .lean(),
      AttendanceCorrectionRequest.countDocuments({
        ...scopeFilter,
        status: 'pending',
      }),
      AttendanceEvent.find(scopeFilter).sort({ eventTime: -1 }).limit(15).lean(),
      AttendanceCorrectionRequest.find({
        ...scopeFilter,
        status: 'approved',
        sessionDate: { $gte: monthStart, $lte: monthEnd },
      }).lean(),
    ]);

  const monthSessions = pairEventsIntoSessions(monthEvents, approvedCorrections, now);
  const recentOpenSessions = pairEventsIntoSessions(openCheckIns, [], now);

  // Present today (unique userIds with a session on todayStr OR currently open overnight session)
  const todaySessions = monthSessions.filter((s) => s.sessionDate === todayStr);
  const presentTodayUserIds = new Set(todaySessions.map((s) => s.userId));
  const currentlyWorkingSessions = recentOpenSessions.filter((s) => s.isOpen);
  const currentlyWorkingUserIds = new Set(currentlyWorkingSessions.map((s) => s.userId));
  const checkedOutTodayUserIds = new Set(
    todaySessions.filter((s) => !s.isOpen && s.checkOutTime).map((s) => s.userId)
  );
  const lateTodayCount = todaySessions.filter((s) => s.isLate).length;

  const totalEmployees = employees.length;
  const presentToday = presentTodayUserIds.size;
  const absentToday = Math.max(0, totalEmployees - presentToday);
  const currentlyWorking = currentlyWorkingUserIds.size;
  const checkedOutToday = checkedOutTodayUserIds.size;
  const totalWorkingMinutes = monthSessions.reduce((sum, s) => sum + (s.workedMinutes || 0), 0);

  const upToDate = monthStr === currentMonth ? todayStr : null;
  const workingDaysElapsed = Math.max(1, countWorkingDays(monthStr, settings.workingDays, upToDate));
  const totalPossiblePersonDays = Math.max(1, totalEmployees * workingDaysElapsed);
  const uniquePersonDaySet = new Set(monthSessions.map((s) => `${s.userId}::${s.sessionDate}`));
  const monthlyAttendancePercentage = Number(
    Math.min(100, (uniquePersonDaySet.size / totalPossiblePersonDays) * 100).toFixed(1)
  );

  // Daily trend chart for the selected month (capped at today if current month)
  const dates = getDatesInMonth(monthStr).filter((d) => !upToDate || d.dateStr <= upToDate);
  const dailyTrend = dates.map(({ dateStr }) => {
    const daySessions = monthSessions.filter((s) => s.sessionDate === dateStr);
    const present = new Set(daySessions.map((s) => s.userId)).size;
    const late = daySessions.filter((s) => s.isLate).length;
    const hours = Number((daySessions.reduce((sum, s) => sum + (s.workedMinutes || 0), 0) / 60).toFixed(1));
    return {
      date: dateStr,
      label: dateStr.slice(8),
      present,
      late,
      absent: Math.max(0, totalEmployees - present),
      hours,
    };
  });

  const statusBreakdown = [
    { name: 'Working Now', value: currentlyWorking, color: '#3b82f6' },
    { name: 'Checked Out', value: checkedOutToday, color: '#10b981' },
    { name: 'Late Today', value: lateTodayCount, color: '#f59e0b' },
    { name: 'Absent Today', value: absentToday, color: '#ef4444' },
  ].filter((item) => item.value > 0);

  return {
    serverTime: now.toISOString(),
    timezone: settings.timezone,
    todayDate: todayStr,
    month: monthStr,
    isAdminView: user.isAdmin,
    kpis: {
      totalEmployees,
      presentToday,
      absentToday,
      currentlyWorking,
      checkedOutToday,
      lateArrivals: lateTodayCount,
      lateArrivalsMonth: monthSessions.filter((s) => s.isLate).length,
      totalWorkingMinutes,
      totalWorkingHours: Number((totalWorkingMinutes / 60).toFixed(1)),
      totalWorkingFormatted: formatMinutesHuman(totalWorkingMinutes),
      monthlyAttendancePercentage,
      pendingCorrections: pendingCorrectionsCount,
    },
    dailyTrend,
    statusBreakdown,
    recentActivity: recentEvents.map((ev) => ({
      id: ev._id.toString(),
      userId: ev.userId,
      employeeName: ev.employeeName,
      employeeEmail: ev.employeeEmail,
      eventType: ev.eventType,
      eventTime: new Date(ev.eventTime).toISOString(),
      sessionDate: ev.sessionDate,
      businessDate: ev.businessDate,
      isLate: Boolean(ev.isLate),
      lateByMinutes: ev.lateByMinutes || 0,
      isOvernight: Boolean(ev.isOvernight),
      workedMinutes: ev.workedMinutes,
      workedFormatted: ev.workedMinutes != null ? formatMinutesHuman(ev.workedMinutes) : null,
      note: ev.note || '',
    })),
  };
};

/**
 * Admin view: All employee attendance with search, employee, date, month, and status filtering.
 */
export const getEmployeesAttendance = async (organizationId, query = {}) => {
  const settings = await getSettings(organizationId);
  const now = new Date();
  const todayStr = formatDateInTz(now, settings.timezone);

  const employees = await User.find(buildTenantUserFilter(organizationId))
    .select('name email role departmentName status')
    .sort({ name: 1 })
    .lean();

  const targetDate = query.date && isValidDateStr(query.date) ? query.date : null;
  const targetMonth = query.month && isValidMonthStr(query.month) ? query.month : null;

  const eventFilter = { organizationId };
  const corrFilter = { organizationId, status: 'approved' };

  if (query.userId && query.userId !== 'all') {
    eventFilter.userId = String(query.userId);
    corrFilter.userId = String(query.userId);
  }

  if (targetDate) {
    eventFilter.sessionDate = targetDate;
    corrFilter.sessionDate = targetDate;
  } else if (targetMonth) {
    eventFilter.sessionDate = { $gte: `${targetMonth}-01`, $lte: `${targetMonth}-31` };
    corrFilter.sessionDate = { $gte: `${targetMonth}-01`, $lte: `${targetMonth}-31` };
  } else {
    eventFilter.sessionDate = todayStr;
    corrFilter.sessionDate = todayStr;
  }

  const [events, approvedCorrections] = await Promise.all([
    AttendanceEvent.find(eventFilter).sort({ eventTime: -1 }).lean(),
    AttendanceCorrectionRequest.find(corrFilter).lean(),
  ]);

  const sessions = pairEventsIntoSessions(events, approvedCorrections, now);

  const searchTerm = String(query.search || '').trim().toLowerCase();
  const statusFilter = String(query.status || 'all').toLowerCase();

  let records = [];

  if (targetDate || !targetMonth) {
    // Daily roster mode: include every employee (even absent ones!)
    const activeDate = targetDate || todayStr;
    const sessionByUser = new Map();
    for (const s of sessions) {
      sessionByUser.set(s.userId, s);
    }

    records = employees
      .filter((emp) => {
        if (query.userId && query.userId !== 'all' && emp._id.toString() !== query.userId) return false;
        if (searchTerm) {
          const hay = `${emp.name} ${emp.email} ${emp.role || ''} ${emp.departmentName || ''}`.toLowerCase();
          if (!hay.includes(searchTerm)) return false;
        }
        return true;
      })
      .map((emp) => {
        const uid = emp._id.toString();
        const s = sessionByUser.get(uid);
        if (!s) {
          return {
            userId: uid,
            employeeName: emp.name,
            employeeEmail: emp.email,
            employeeRole: emp.role || 'Member',
            departmentName: emp.departmentName || '',
            sessionDate: activeDate,
            workSessionId: null,
            checkInTime: null,
            checkOutTime: null,
            workedMinutes: 0,
            workedFormatted: '0h 00m',
            isOpen: false,
            isLate: false,
            lateByMinutes: 0,
            isOvernight: false,
            status: 'absent',
            hasApprovedCorrection: false,
          };
        }
        return {
          ...s,
          departmentName: emp.departmentName || '',
        };
      });
  } else {
    // Monthly list mode: return recorded sessions matching filters
    const empById = new Map(employees.map((e) => [e._id.toString(), e]));
    records = sessions
      .filter((s) => {
        if (searchTerm) {
          const emp = empById.get(s.userId);
          const hay = `${s.employeeName} ${s.employeeEmail} ${emp?.departmentName || ''}`.toLowerCase();
          if (!hay.includes(searchTerm)) return false;
        }
        return true;
      })
      .map((s) => ({
        ...s,
        departmentName: empById.get(s.userId)?.departmentName || '',
      }));
  }

  if (statusFilter !== 'all') {
    records = records.filter((r) => {
      if (statusFilter === 'absent') return r.status === 'absent';
      if (statusFilter === 'present') return r.status !== 'absent';
      if (statusFilter === 'working') return r.isOpen;
      if (statusFilter === 'checked_out') return !r.isOpen && Boolean(r.checkOutTime);
      if (statusFilter === 'late') return r.isLate;
      if (statusFilter === 'overnight') return r.isOvernight;
      if (statusFilter === 'corrected') return r.hasApprovedCorrection;
      return r.status === statusFilter;
    });
  }

  return {
    timezone: settings.timezone,
    date: targetDate || (!targetMonth ? todayStr : null),
    month: targetMonth || null,
    employees: employees.map((e) => ({
      id: e._id.toString(),
      name: e.name,
      email: e.email,
      role: e.role || 'Member',
      departmentName: e.departmentName || '',
    })),
    records,
  };
};

/**
 * Monthly or custom date-range attendance calculation per employee.
 * Computes present/absent/full/half/short days, late minutes, expected/worked/overtime/shortfall hours,
 * payable day equivalents, and attendance percentage from immutable events + approved correction overlays.
 */
export const getMonthlyReport = async (organizationId, user, query = {}) => {
  const settings = await getSettings(organizationId);
  const now = new Date();
  const todayStr = formatDateInTz(now, settings.timezone);
  const currentMonth = formatMonthInTz(now, settings.timezone);
  const hasCustomRange =
    query.startDate && query.endDate && isValidDateStr(query.startDate) && isValidDateStr(query.endDate);

  const monthStr = query.month && isValidMonthStr(query.month) ? query.month : currentMonth;
  let rangeStart;
  let rangeEnd;
  let totalWorkingDays;

  if (hasCustomRange) {
    rangeStart = query.startDate <= query.endDate ? query.startDate : query.endDate;
    rangeEnd = query.startDate <= query.endDate ? query.endDate : query.startDate;
    const upToDate = rangeEnd > todayStr && rangeStart <= todayStr ? todayStr : null;
    totalWorkingDays = Math.max(1, countWorkingDaysInRange(rangeStart, rangeEnd, settings.workingDays, upToDate));
  } else {
    rangeStart = `${monthStr}-01`;
    rangeEnd = `${monthStr}-31`;
    const upToDate = monthStr === currentMonth ? todayStr : null;
    totalWorkingDays = Math.max(1, countWorkingDays(monthStr, settings.workingDays, upToDate));
  }

  const standardShiftMinutes = Math.max(60, Number(settings.standardShiftMinutes) || 480);
  const fullDayThreshold = Math.round(standardShiftMinutes * 0.75);
  const halfDayThreshold = Math.round(standardShiftMinutes * 0.4);

  const empFilter = buildTenantUserFilter(organizationId);
  if (!user.isAdmin) {
    empFilter._id = user.id;
  } else if (query.userId && query.userId !== 'all') {
    empFilter._id = query.userId;
  }

  const [employees, events, approvedCorrections] = await Promise.all([
    User.find(empFilter).select('name email role departmentName').sort({ name: 1 }).lean(),
    AttendanceEvent.find({
      organizationId,
      ...(user.isAdmin
        ? query.userId && query.userId !== 'all'
          ? { userId: String(query.userId) }
          : {}
        : { userId: user.id }),
      sessionDate: { $gte: rangeStart, $lte: rangeEnd },
    })
      .sort({ eventTime: 1 })
      .lean(),
    AttendanceCorrectionRequest.find({
      organizationId,
      status: 'approved',
      ...(user.isAdmin
        ? query.userId && query.userId !== 'all'
          ? { userId: String(query.userId) }
          : {}
        : { userId: user.id }),
      sessionDate: { $gte: rangeStart, $lte: rangeEnd },
    }).lean(),
  ]);

  const sessions = pairEventsIntoSessions(events, approvedCorrections, now);
  const sessionsByUser = new Map();
  for (const s of sessions) {
    if (!sessionsByUser.has(s.userId)) sessionsByUser.set(s.userId, []);
    sessionsByUser.get(s.userId).push(s);
  }

  const searchTerm = String(query.search || '').trim().toLowerCase();

  const rows = employees
    .filter((emp) => {
      if (!searchTerm) return true;
      return `${emp.name} ${emp.email} ${emp.departmentName || ''}`.toLowerCase().includes(searchTerm);
    })
    .map((emp) => {
      const uid = emp._id.toString();
      const userSessions = sessionsByUser.get(uid) || [];
      const uniqueDaysPresent = new Set(userSessions.map((s) => s.sessionDate)).size;
      const absentDays = Math.max(0, totalWorkingDays - uniqueDaysPresent);
      const lateDays = userSessions.filter((s) => s.isLate).length;
      const totalLateMinutes = userSessions.reduce((sum, s) => sum + (s.lateByMinutes || 0), 0);
      const overnightShifts = userSessions.filter((s) => s.isOvernight).length;
      const correctedDays = userSessions.filter((s) => s.hasApprovedCorrection).length;

      let fullDays = 0;
      let halfDays = 0;
      let shortDays = 0;
      let openDays = 0;
      let overtimeMinutes = 0;
      let shortfallMinutes = 0;
      let totalWorkedMinutes = 0;

      for (const s of userSessions) {
        const mins = Math.max(0, Number(s.workedMinutes) || 0);
        totalWorkedMinutes += mins;

        if (s.isOpen) {
          openDays += 1;
          continue;
        }
        if (mins >= fullDayThreshold) {
          fullDays += 1;
        } else if (mins >= halfDayThreshold) {
          halfDays += 1;
        } else if (mins > 0 || s.hasApprovedCorrection) {
          // If an approved MARK_PRESENT correction didn't specify timestamps, count it as full day
          if (s.hasApprovedCorrection && mins === 0) {
            fullDays += 1;
          } else {
            shortDays += 1;
          }
        }
        if (mins > standardShiftMinutes) {
          overtimeMinutes += mins - standardShiftMinutes;
        } else if (mins > 0) {
          shortfallMinutes += standardShiftMinutes - mins;
        }
      }

      const expectedMinutes = totalWorkingDays * standardShiftMinutes;
      const payableDays = Number((fullDays + openDays + halfDays * 0.5).toFixed(1));
      const avgMinutesPerDay = uniqueDaysPresent > 0 ? Math.round(totalWorkedMinutes / uniqueDaysPresent) : 0;
      const attendancePercentage = Number(Math.min(100, (uniqueDaysPresent / totalWorkingDays) * 100).toFixed(1));

      return {
        userId: uid,
        employeeName: emp.name,
        employeeEmail: emp.email,
        employeeRole: emp.role || 'Employee',
        departmentName: emp.departmentName || '',
        presentDays: uniqueDaysPresent,
        absentDays,
        fullDays,
        halfDays,
        shortDays,
        openDays,
        payableDays,
        lateDays,
        totalLateMinutes,
        totalLateFormatted: formatMinutesHuman(totalLateMinutes),
        overnightShifts,
        correctedDays,
        totalWorkingDays,
        expectedMinutes,
        expectedHours: Number((expectedMinutes / 60).toFixed(2)),
        totalWorkedMinutes,
        totalWorkedHours: Number((totalWorkedMinutes / 60).toFixed(2)),
        totalWorkedFormatted: formatMinutesHuman(totalWorkedMinutes),
        overtimeMinutes,
        overtimeHours: Number((overtimeMinutes / 60).toFixed(2)),
        overtimeFormatted: formatMinutesHuman(overtimeMinutes),
        shortfallMinutes,
        shortfallHours: Number((shortfallMinutes / 60).toFixed(2)),
        shortfallFormatted: formatMinutesHuman(shortfallMinutes),
        averageMinutesPerDay: avgMinutesPerDay,
        averageFormattedPerDay: formatMinutesHuman(avgMinutesPerDay),
        attendancePercentage,
      };
    });

  const totalOvertimeMinutes = rows.reduce((s, r) => s + r.overtimeMinutes, 0);
  const totals = {
    totalEmployees: rows.length,
    totalWorkingDays,
    standardShiftMinutes,
    totalPresentDays: rows.reduce((s, r) => s + r.presentDays, 0),
    totalAbsentDays: rows.reduce((s, r) => s + r.absentDays, 0),
    totalFullDays: rows.reduce((s, r) => s + r.fullDays, 0),
    totalHalfDays: rows.reduce((s, r) => s + r.halfDays, 0),
    totalLateDays: rows.reduce((s, r) => s + r.lateDays, 0),
    totalWorkedHours: Number(rows.reduce((s, r) => s + r.totalWorkedHours, 0).toFixed(2)),
    totalOvertimeHours: Number((totalOvertimeMinutes / 60).toFixed(2)),
    totalOvertimeFormatted: formatMinutesHuman(totalOvertimeMinutes),
    totalPayableDays: Number(rows.reduce((s, r) => s + r.payableDays, 0).toFixed(1)),
    averageAttendancePercentage:
      rows.length > 0
        ? Number((rows.reduce((s, r) => s + r.attendancePercentage, 0) / rows.length).toFixed(1))
        : 0,
  };

  return {
    month: hasCustomRange ? `${rangeStart} to ${rangeEnd}` : monthStr,
    startDate: rangeStart,
    endDate: rangeEnd,
    standardShiftMinutes,
    timezone: settings.timezone,
    totals,
    rows,
  };
};

export const exportMonthlyReportCsv = async (organizationId, user, query = {}, reqMeta = {}) => {
  const report = await getMonthlyReport(organizationId, user, query);

  const header = [
    'Period',
    'Timezone',
    'Employee Name',
    'Email',
    'Role',
    'Working Days',
    'Present Days',
    'Full Days',
    'Half Days',
    'Short Days',
    'Absent Days',
    'Payable Days',
    'Late Days',
    'Late Minutes',
    'Overnight Shifts',
    'Approved Corrections',
    'Expected Hours',
    'Total Worked Hours',
    'Overtime Hours',
    'Shortfall Hours',
    'Avg Hours/Day',
    'Attendance %',
  ];

  const lines = [header.map(csvCell).join(',')];
  for (const r of report.rows) {
    lines.push(
      [
        report.month,
        report.timezone,
        r.employeeName,
        r.employeeEmail,
        r.employeeRole,
        r.totalWorkingDays,
        r.presentDays,
        r.fullDays,
        r.halfDays,
        r.shortDays,
        r.absentDays,
        r.payableDays,
        r.lateDays,
        r.totalLateMinutes,
        r.overnightShifts,
        r.correctedDays,
        r.expectedHours,
        r.totalWorkedHours,
        r.overtimeHours,
        r.shortfallHours,
        Number((r.averageMinutesPerDay / 60).toFixed(2)),
        `${r.attendancePercentage}%`,
      ]
        .map(csvCell)
        .join(',')
    );
  }

  await recordAttendanceAudit({
    organizationId,
    action: 'REPORT_EXPORTED',
    user,
    details: { period: report.month, rowCount: report.rows.length, filters: query },
    reqMeta,
  });

  const safeFile = report.month.replace(/[^a-zA-Z0-9_-]/g, '_');
  return {
    filename: `attendance-report-${safeFile}.csv`,
    csv: lines.join('\r\n'),
  };
};

/**
 * Correction Requests — strictly separate from append-only attendance_events.
 */
export const createCorrectionRequest = async (organizationId, user, payload = {}, reqMeta = {}) => {
  const sessionDate = String(payload.sessionDate || '').trim();
  const requestType = String(payload.requestType || '').trim();
  const reason = String(payload.reason || '').trim();

  if (!isValidDateStr(sessionDate)) {
    throw createHttpError(400, 'A valid sessionDate (YYYY-MM-DD) is required.', 'INVALID_DATE');
  }
  const allowedTypes = ['MISSED_CHECK_IN', 'MISSED_CHECK_OUT', 'WRONG_TIME', 'MARK_PRESENT', 'OTHER'];
  if (!allowedTypes.includes(requestType)) {
    throw createHttpError(400, 'Invalid correction request type.', 'INVALID_REQUEST_TYPE');
  }
  if (reason.length < 5) {
    throw createHttpError(400, 'Please provide a clear reason (at least 5 characters).', 'INVALID_REASON');
  }

  let requestedCheckInTime = null;
  let requestedCheckOutTime = null;
  if (payload.requestedCheckInTime) {
    const dt = new Date(payload.requestedCheckInTime);
    if (Number.isNaN(dt.getTime())) {
      throw createHttpError(400, 'Invalid requestedCheckInTime.', 'INVALID_TIME');
    }
    requestedCheckInTime = dt;
  }
  if (payload.requestedCheckOutTime) {
    const dt = new Date(payload.requestedCheckOutTime);
    if (Number.isNaN(dt.getTime())) {
      throw createHttpError(400, 'Invalid requestedCheckOutTime.', 'INVALID_TIME');
    }
    requestedCheckOutTime = dt;
  }
  if (requestedCheckInTime && requestedCheckOutTime && requestedCheckOutTime <= requestedCheckInTime) {
    throw createHttpError(400, 'Requested check-out time must be after check-in time.', 'INVALID_TIME_RANGE');
  }

  let originalEventId = null;
  let workSessionId = null;
  if (payload.originalEventId) {
    const orig = await AttendanceEvent.findOne({
      _id: payload.originalEventId,
      organizationId,
      userId: user.id,
    }).lean();
    if (!orig) {
      throw createHttpError(404, 'Referenced attendance event not found in your account.', 'EVENT_NOT_FOUND');
    }
    originalEventId = orig._id.toString();
    workSessionId = orig.workSessionId;
  }

  const created = await AttendanceCorrectionRequest.create({
    organizationId,
    userId: user.id,
    employeeName: user.name,
    employeeEmail: user.email,
    originalEventId,
    workSessionId,
    sessionDate,
    requestType,
    requestedCheckInTime,
    requestedCheckOutTime,
    effectiveWorkedMinutes:
      requestedCheckInTime && requestedCheckOutTime
        ? Math.max(0, Math.round((requestedCheckOutTime.getTime() - requestedCheckInTime.getTime()) / 60000))
        : null,
    reason,
    status: 'pending',
  });

  await recordAttendanceAudit({
    organizationId,
    action: 'CORRECTION_REQUEST_CREATED',
    user,
    targetUserId: user.id,
    targetEventId: originalEventId,
    targetRequestId: created._id.toString(),
    sessionDate,
    status: 'success',
    details: { requestType, reason },
    reqMeta,
  });

  return created.toObject();
};

export const listCorrectionRequests = async (organizationId, user, query = {}) => {
  const filter = { organizationId };
  if (!user.isAdmin) {
    filter.userId = user.id;
  } else if (query.userId && query.userId !== 'all') {
    filter.userId = String(query.userId);
  }
  if (query.status && ['pending', 'approved', 'rejected'].includes(query.status)) {
    filter.status = query.status;
  }

  const requests = await AttendanceCorrectionRequest.find(filter).sort({ createdAt: -1 }).lean();
  return requests.map((r) => ({
    id: r._id.toString(),
    userId: r.userId,
    employeeName: r.employeeName,
    employeeEmail: r.employeeEmail,
    originalEventId: r.originalEventId,
    workSessionId: r.workSessionId,
    sessionDate: r.sessionDate,
    requestType: r.requestType,
    requestedCheckInTime: r.requestedCheckInTime,
    requestedCheckOutTime: r.requestedCheckOutTime,
    effectiveWorkedMinutes: r.effectiveWorkedMinutes,
    reason: r.reason,
    status: r.status,
    reviewedBy: r.reviewedBy,
    reviewedAt: r.reviewedAt,
    reviewNote: r.reviewNote,
    createdAt: r.createdAt,
  }));
};

/**
 * Approve or reject a pending correction request.
 * Original attendance_events record is NEVER altered; decision writes an immutable audit event.
 */
export const decideCorrectionRequest = async (organizationId, adminUser, requestId, payload = {}, reqMeta = {}) => {
  const decision = String(payload.decision || '').trim().toLowerCase();
  if (!['approved', 'rejected'].includes(decision)) {
    throw createHttpError(400, 'decision must be either "approved" or "rejected".', 'INVALID_DECISION');
  }
  const reviewNote = String(payload.reviewNote || '').trim().slice(0, 500);

  const now = new Date();
  const updated = await AttendanceCorrectionRequest.findOneAndUpdate(
    { _id: requestId, organizationId, status: 'pending' },
    {
      $set: {
        status: decision,
        reviewedBy: {
          userId: adminUser.id,
          name: adminUser.name,
          email: adminUser.email,
          role: adminUser.role,
        },
        reviewedAt: now,
        reviewNote,
      },
    },
    { new: true }
  ).lean();

  if (!updated) {
    const existing = await AttendanceCorrectionRequest.findOne({ _id: requestId, organizationId }).lean();
    if (!existing) {
      throw createHttpError(404, 'Correction request not found.', 'CORRECTION_NOT_FOUND');
    }
    throw createHttpError(409, `This correction request has already been ${existing.status}.`, 'ALREADY_DECIDED');
  }

  await recordAttendanceAudit({
    organizationId,
    action: decision === 'approved' ? 'CORRECTION_REQUEST_APPROVED' : 'CORRECTION_REQUEST_REJECTED',
    user: adminUser,
    targetUserId: updated.userId,
    targetEventId: updated.originalEventId,
    targetRequestId: updated._id.toString(),
    sessionDate: updated.sessionDate,
    status: 'success',
    details: {
      decision,
      reviewNote,
      requestType: updated.requestType,
      note: 'Original attendance_events records remain untouched and immutable.',
    },
    reqMeta,
  });

  return {
    id: updated._id.toString(),
    ...updated,
  };
};

export const listAuditEvents = async (organizationId, query = {}) => {
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 100));
  const filter = { organizationId };
  if (query.action && query.action !== 'all') {
    filter.action = String(query.action);
  }
  const events = await AttendanceAuditEvent.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
  return events.map((e) => ({
    id: e._id.toString(),
    action: e.action,
    actor: e.actor,
    targetUserId: e.targetUserId,
    targetEventId: e.targetEventId,
    targetRequestId: e.targetRequestId,
    sessionDate: e.sessionDate,
    status: e.status,
    details: e.details,
    createdAt: e.createdAt,
  }));
};

const ASSIGNABLE_EMPLOYEE_ROLES = [
  'Admin',
  'Accountant',
  'Founder',
  'HR',
  'Developer',
  'Script Writer',
  'Video Editor',
  'Graphic Designer',
  'Performance Marketing',
  'Designer',
  'Employee',
  'Developer Intern',
  'HR Intern',
  'Script Writer Intern',
  'Video Editor Intern',
  'Graphic Designer Intern',
  'Performance Marketing Intern',
  'Intern',
  'Viewer',
];

/**
 * Admin creates a new approved employee directly from the Attendance module.
 * Password is automatically bcrypt-hashed by User model pre-save hook.
 */
export const createEmployee = async (organizationId, adminUser, payload = {}, reqMeta = {}) => {
  const name = String(payload.name || '').trim();
  const email = String(payload.email || '').trim().toLowerCase();
  const password = String(payload.password || '');
  const requestedRole = String(payload.role || 'Designer').trim();
  const departmentName = String(payload.departmentName || '').trim().slice(0, 100);

  if (!name || name.length < 2) {
    throw createHttpError(400, 'Employee full name is required (min 2 characters).', 'INVALID_NAME');
  }
  if (!email || !email.includes('@') || !email.includes('.')) {
    throw createHttpError(400, 'A valid work email address is required.', 'INVALID_EMAIL');
  }
  if (password.length < 6) {
    throw createHttpError(400, 'Initial password must be at least 6 characters long.', 'INVALID_PASSWORD');
  }
  const role = ASSIGNABLE_EMPLOYEE_ROLES.includes(requestedRole) ? requestedRole : 'Employee';

  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw createHttpError(409, 'An account with this email already exists.', 'DUPLICATE_EMAIL');
  }

  const created = await User.create({
    name,
    email,
    password, // bcrypt-hashed automatically by User pre-save hook
    role,
    departmentName,
    status: 'approved',
    approvedBy: adminUser.name || 'Workspace Admin',
    approvedAt: new Date(),
  });

  if (organizationId && organizationId !== DEFAULT_ORGANIZATION_ID) {
    await User.collection.updateOne({ _id: created._id }, { $set: { organizationId } });
  }

  await recordAttendanceAudit({
    organizationId,
    action: 'EMPLOYEE_CREATED',
    user: adminUser,
    targetUserId: created._id.toString(),
    status: 'success',
    details: { name, email, role, departmentName },
    reqMeta,
  });

  return {
    id: created._id.toString(),
    name: created.name,
    email: created.email,
    role: created.role,
    departmentName: created.departmentName || '',
    status: created.status,
  };
};

/**
 * Admin updates an employee's profile / role / designation (never deletes or alters email/password/events).
 */
export const updateEmployee = async (organizationId, adminUser, targetUserId, payload = {}, reqMeta = {}) => {
  const employee = await User.findOne({ _id: targetUserId, ...buildTenantUserFilter(organizationId) });
  if (!employee) {
    throw createHttpError(404, 'Employee not found in this organization.', 'EMPLOYEE_NOT_FOUND');
  }

  const previous = {
    name: employee.name,
    role: employee.role,
    departmentName: employee.departmentName || '',
  };

  if (payload.name !== undefined) {
    const cleanName = String(payload.name).trim();
    if (cleanName.length < 2) {
      throw createHttpError(400, 'Employee name must be at least 2 characters.', 'INVALID_NAME');
    }
    employee.name = cleanName;
  }

  if (payload.role !== undefined) {
    const newRole = String(payload.role).trim();
    if (employee.role === 'Owner' && newRole !== 'Owner') {
      throw createHttpError(400, 'Workspace Owner role cannot be changed.', 'OWNER_PROTECTED');
    }
    if (employee.role !== 'Owner') {
      if (!ASSIGNABLE_EMPLOYEE_ROLES.includes(newRole)) {
        throw createHttpError(400, `Invalid role "${newRole}". Allowed: ${ASSIGNABLE_EMPLOYEE_ROLES.join(', ')}.`, 'INVALID_ROLE');
      }
      employee.role = newRole;
    }
  }

  if (payload.departmentName !== undefined) {
    employee.departmentName = String(payload.departmentName).trim().slice(0, 100);
  }

  await employee.save();

  await recordAttendanceAudit({
    organizationId,
    action: 'EMPLOYEE_UPDATED',
    user: adminUser,
    targetUserId: employee._id.toString(),
    status: 'success',
    details: {
      previous,
      updated: {
        name: employee.name,
        role: employee.role,
        departmentName: employee.departmentName || '',
      },
    },
    reqMeta,
  });

  return {
    id: employee._id.toString(),
    name: employee.name,
    email: employee.email,
    role: employee.role,
    departmentName: employee.departmentName || '',
    status: employee.status,
  };
};

/**
 * Admin marks attendance on behalf of an employee while strictly preserving append-only immutability:
 * - mode === 'CHECK_IN' / 'CHECK_OUT': appends a new server-timestamped attendance_events document (source: 'admin').
 * - mode === 'MANUAL_ADJUSTMENT': creates a new approved attendance_correction_requests record (for backdated/full-day entries)
 *   without ever modifying or deleting existing attendance_events documents.
 */
export const adminMarkAttendance = async (organizationId, adminUser, targetUserId, payload = {}, reqMeta = {}) => {
  const employee = await User.findOne({ _id: targetUserId, ...buildTenantUserFilter(organizationId) })
    .select('-password')
    .lean();
  if (!employee) {
    throw createHttpError(404, 'Employee not found in this organization.', 'EMPLOYEE_NOT_FOUND');
  }

  const mode = String(payload.mode || 'CHECK_IN').trim().toUpperCase();
  const rawNote = String(payload.note || '').trim().slice(0, 220);
  const adminNote = rawNote ? `[Marked by ${adminUser.name}] ${rawNote}` : `[Marked by ${adminUser.name}]`;

  const targetUserCtx = {
    id: employee._id.toString(),
    name: employee.name,
    email: employee.email,
    role: employee.role || 'Employee',
  };

  if (mode === 'CHECK_IN') {
    const result = await recordCheckIn(
      organizationId,
      targetUserCtx,
      { note: adminNote, source: 'admin' },
      reqMeta
    );
    await recordAttendanceAudit({
      organizationId,
      action: 'ADMIN_ATTENDANCE_MARKED',
      user: adminUser,
      targetUserId: targetUserCtx.id,
      targetEventId: result.event?._id?.toString() || null,
      sessionDate: result.event?.sessionDate || null,
      status: 'success',
      details: { mode: 'CHECK_IN', note: rawNote },
      reqMeta,
    });
    return { mode: 'CHECK_IN', event: result.event };
  }

  if (mode === 'CHECK_OUT') {
    const result = await recordCheckOut(
      organizationId,
      targetUserCtx,
      { note: adminNote, source: 'admin' },
      reqMeta
    );
    await recordAttendanceAudit({
      organizationId,
      action: 'ADMIN_ATTENDANCE_MARKED',
      user: adminUser,
      targetUserId: targetUserCtx.id,
      targetEventId: result.event?._id?.toString() || null,
      sessionDate: result.event?.sessionDate || null,
      status: 'success',
      details: { mode: 'CHECK_OUT', note: rawNote },
      reqMeta,
    });
    return { mode: 'CHECK_OUT', event: result.event };
  }

  if (mode === 'MANUAL_ADJUSTMENT' || mode === 'MARK_PRESENT') {
    const sessionDate = String(payload.sessionDate || '').trim();
    if (!isValidDateStr(sessionDate)) {
      throw createHttpError(400, 'A valid date (YYYY-MM-DD) is required.', 'INVALID_DATE');
    }
    const reason = rawNote.length >= 5 ? rawNote : `Attendance marked present by ${adminUser.name}`;

    let requestedCheckInTime = null;
    let requestedCheckOutTime = null;
    if (payload.checkInTime) {
      const dt = new Date(payload.checkInTime);
      if (Number.isNaN(dt.getTime())) {
        throw createHttpError(400, 'Invalid check-in time.', 'INVALID_TIME');
      }
      requestedCheckInTime = dt;
    }
    if (payload.checkOutTime) {
      const dt = new Date(payload.checkOutTime);
      if (Number.isNaN(dt.getTime())) {
        throw createHttpError(400, 'Invalid check-out time.', 'INVALID_TIME');
      }
      requestedCheckOutTime = dt;
    }
    if (requestedCheckInTime && requestedCheckOutTime && requestedCheckOutTime <= requestedCheckInTime) {
      throw createHttpError(400, 'Check-out time must be after check-in time.', 'INVALID_TIME_RANGE');
    }

    const settings = await getSettings(organizationId);
    const effectiveWorkedMinutes =
      requestedCheckInTime && requestedCheckOutTime
        ? Math.max(0, Math.round((requestedCheckOutTime.getTime() - requestedCheckInTime.getTime()) / 60000))
        : settings.standardShiftMinutes || 480;

    const now = new Date();
    const adjustment = await AttendanceCorrectionRequest.create({
      organizationId,
      userId: targetUserCtx.id,
      employeeName: targetUserCtx.name,
      employeeEmail: targetUserCtx.email,
      sessionDate,
      requestType: 'MARK_PRESENT',
      requestedCheckInTime,
      requestedCheckOutTime,
      effectiveWorkedMinutes,
      reason,
      status: 'approved',
      reviewedBy: {
        userId: adminUser.id,
        name: adminUser.name,
        email: adminUser.email,
        role: adminUser.role,
      },
      reviewedAt: now,
      reviewNote: `Marked directly by ${adminUser.name} (append-only adjustment record; original events preserved).`,
    });

    await recordAttendanceAudit({
      organizationId,
      action: 'ADMIN_ATTENDANCE_MARKED',
      user: adminUser,
      targetUserId: targetUserCtx.id,
      targetRequestId: adjustment._id.toString(),
      sessionDate,
      status: 'success',
      details: { mode: 'MARK_PRESENT', effectiveWorkedMinutes, reason },
      reqMeta,
    });

    return {
      mode: 'MARK_PRESENT',
      adjustment: {
        id: adjustment._id.toString(),
        ...adjustment.toObject(),
      },
    };
  }

  throw createHttpError(400, 'Invalid mode. Use CHECK_IN, CHECK_OUT, or MARK_PRESENT.', 'INVALID_MODE');
};
