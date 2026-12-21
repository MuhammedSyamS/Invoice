import express from 'express';
import { requireAttendanceAuth, requireAttendanceAdmin } from '../middleware/attendanceAuth.js';
import * as controller from '../controllers/attendanceController.js';

const router = express.Router();

// All Attendance endpoints strictly require a verified, approved DB user.
router.use(requireAttendanceAuth);

// Employee self-service (append-only check-in / check-out)
router.get('/status', controller.getStatus);
router.post('/check-in', controller.checkIn);
router.post('/check-out', controller.checkOut);
router.get('/history', controller.getMyHistory);

// Dashboard (org-wide for Admin/Owner, self-scoped for employees)
router.get('/dashboard', controller.getDashboard);

// Admin & individual employee reporting
router.get('/employees', requireAttendanceAdmin, controller.getEmployees);
router.post('/employees', requireAttendanceAdmin, controller.createEmployee);
router.patch('/employees/:userId', requireAttendanceAdmin, controller.updateEmployee);
router.post('/employees/:userId/mark', requireAttendanceAdmin, controller.markEmployeeAttendance);
router.get('/employees/:userId/history', controller.getEmployeeHistory);

router.get('/reports/monthly', controller.getMonthlyReport);
router.get('/reports/monthly/export', requireAttendanceAdmin, controller.exportMonthlyReport);

// Correction requests (separate collection; NEVER mutates attendance_events)
router.get('/corrections', controller.listCorrections);
router.post('/corrections', controller.createCorrection);
router.post('/corrections/:id/decision', requireAttendanceAdmin, controller.decideCorrection);

// Immutable attendance audit trail (Admin/Owner only)
router.get('/audit-events', requireAttendanceAdmin, controller.listAuditEvents);

// Attendance settings (timezone, shift hours, grace period)
router.get('/settings', controller.getSettings);
router.post('/settings', requireAttendanceAdmin, controller.updateSettings);

// Explicitly reject any attempt to edit or delete attendance event records (no edit/delete endpoints exist)
router.all('/events*', (req, res) => {
  res.status(405).json({
    success: false,
    error: 'Attendance event records are append-only and cannot be edited or deleted. Submit a correction request instead.',
    code: 'ATTENDANCE_IMMUTABLE',
  });
});

export default router;
