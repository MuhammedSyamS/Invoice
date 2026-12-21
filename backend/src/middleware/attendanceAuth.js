import { User } from '../models/User.js';
import { AttendanceAuditEvent } from '../models/AttendanceAuditEvent.js';

export const DEFAULT_ORGANIZATION_ID = process.env.DEFAULT_ORGANIZATION_ID || 'highphaus_default';
const ADMIN_ROLES = new Set(['Owner', 'Admin']);

/**
 * Helper to check whether a role has Attendance Admin privileges.
 */
export const isAttendanceAdmin = (user) => {
  return Boolean(user && ADMIN_ROLES.has(String(user.role || '').trim()));
};

/**
 * Dedicated authentication middleware for Attendance routes ONLY.
 * Reuses the existing MongoDB User collection without modifying existing
 * authenticateUser middleware or existing User documents.
 *
 * Security guarantees:
 * - Never trusts x-user-role headers; role is always read from the DB.
 * - Rejects missing, unknown, soft-deleted, pending, or rejected accounts.
 * - Derives organizationId from the DB user document (falling back to DEFAULT_ORGANIZATION_ID
 *   for single-tenant legacy users) to enforce strict tenant isolation across all queries.
 */
export const requireAttendanceAuth = async (req, res, next) => {
  try {
    const emailHeader = req.headers['x-user-email'];
    const authHeader = req.headers['authorization'];

    let targetEmail = null;
    if (emailHeader) {
      targetEmail = String(emailHeader).trim().toLowerCase();
    } else if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7).trim();
      if (token.includes('@')) {
        targetEmail = token.toLowerCase();
      }
    }

    if (!targetEmail) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. Please sign in to access Attendance.',
        code: 'ATTENDANCE_AUTH_REQUIRED',
      });
    }

    const dbUser = await User.findOne({ email: targetEmail }).select('-password').lean();
    if (!dbUser || dbUser.isDeleted === true) {
      return res.status(401).json({
        success: false,
        error: 'Authenticated user account not found or deactivated.',
        code: 'ATTENDANCE_USER_NOT_FOUND',
      });
    }

    if (dbUser.status !== 'approved') {
      return res.status(403).json({
        success: false,
        error: 'Your account must be approved before using Attendance.',
        code: 'ATTENDANCE_USER_NOT_APPROVED',
      });
    }

    const organizationId = dbUser.organizationId
      ? String(dbUser.organizationId).trim()
      : DEFAULT_ORGANIZATION_ID;

    // Never allow a client header to override tenant/org in production requests;
    // always bind tenant scope to the authenticated user's DB record.
    req.attendanceUser = {
      id: dbUser._id.toString(),
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role || 'Member',
      status: dbUser.status,
      organizationId,
      isAdmin: ADMIN_ROLES.has(dbUser.role || ''),
      isOwner: dbUser.role === 'Owner',
    };

    next();
  } catch (err) {
    next(err);
  }
};

/**
 * Role guard for Admin/Owner-only attendance endpoints.
 */
export const requireAttendanceAdmin = async (req, res, next) => {
  if (!req.attendanceUser || !req.attendanceUser.isAdmin) {
    if (req.attendanceUser) {
      try {
        await AttendanceAuditEvent.create({
          organizationId: req.attendanceUser.organizationId,
          action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
          actor: {
            userId: req.attendanceUser.id,
            name: req.attendanceUser.name,
            email: req.attendanceUser.email,
            role: req.attendanceUser.role,
          },
          status: 'blocked',
          details: {
            method: req.method,
            path: req.originalUrl,
          },
          ipAddress: String(req.ip || req.headers?.['x-forwarded-for'] || ''),
          userAgent: String(req.headers?.['user-agent'] || ''),
        });
      } catch {
        // Ignore audit failure so access denial is still returned immediately
      }
    }

    return res.status(403).json({
      success: false,
      error: 'Admin or Owner permission is required for this attendance operation.',
      code: 'ATTENDANCE_ADMIN_REQUIRED',
    });
  }

  next();
};
