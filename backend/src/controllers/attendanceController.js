import * as attendanceService from '../services/attendanceService.js';

const getReqMeta = (req) => ({
  ipAddress: String(req.ip || req.headers?.['x-forwarded-for'] || req.connection?.remoteAddress || ''),
  userAgent: String(req.headers?.['user-agent'] || ''),
});

const handleError = (res, err) => {
  const status = err?.status || (err?.name === 'CastError' ? 400 : 500);
  const message =
    err?.name === 'CastError'
      ? 'Invalid resource identifier.'
      : status >= 500 && process.env.NODE_ENV === 'production'
        ? 'Internal server error occurred.'
        : err?.message || 'Unexpected error occurred.';
  return res.status(status).json({
    success: false,
    error: message,
    ...(err?.code ? { code: err.code } : {}),
  });
};

export const getStatus = async (req, res) => {
  try {
    const data = await attendanceService.getMyStatus(req.attendanceUser.organizationId, req.attendanceUser);
    res.json({ success: true, data });
  } catch (err) {
    handleError(res, err);
  }
};

export const checkIn = async (req, res) => {
  try {
    const result = await attendanceService.recordCheckIn(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      req.body || {},
      getReqMeta(req)
    );
    res.status(result.duplicate ? 200 : 201).json({
      success: true,
      message: result.duplicate ? 'Check-in already recorded.' : 'Check-in recorded successfully.',
      data: result,
    });
  } catch (err) {
    handleError(res, err);
  }
};

export const checkOut = async (req, res) => {
  try {
    const result = await attendanceService.recordCheckOut(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      req.body || {},
      getReqMeta(req)
    );
    res.status(result.duplicate ? 200 : 201).json({
      success: true,
      message: result.duplicate ? 'Check-out already recorded.' : 'Check-out recorded successfully.',
      data: result,
    });
  } catch (err) {
    handleError(res, err);
  }
};

export const getMyHistory = async (req, res) => {
  try {
    const data = await attendanceService.getEmployeeHistory(
      req.attendanceUser.organizationId,
      req.attendanceUser.id,
      req.query || {}
    );
    res.json({ success: true, data });
  } catch (err) {
    handleError(res, err);
  }
};

export const getDashboard = async (req, res) => {
  try {
    const data = await attendanceService.getDashboardSummary(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      req.query || {}
    );
    res.json({ success: true, data });
  } catch (err) {
    handleError(res, err);
  }
};

export const getEmployees = async (req, res) => {
  try {
    const data = await attendanceService.getEmployeesAttendance(
      req.attendanceUser.organizationId,
      req.query || {}
    );
    res.json({ success: true, data });
  } catch (err) {
    handleError(res, err);
  }
};

export const createEmployee = async (req, res) => {
  try {
    const data = await attendanceService.createEmployee(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      req.body || {},
      getReqMeta(req)
    );
    res.status(201).json({
      success: true,
      message: `Employee ${data.name} (${data.role}) added with bcrypt-hashed password.`,
      data,
    });
  } catch (err) {
    handleError(res, err);
  }
};

export const updateEmployee = async (req, res) => {
  try {
    const data = await attendanceService.updateEmployee(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      String(req.params.userId),
      req.body || {},
      getReqMeta(req)
    );
    res.json({
      success: true,
      message: `Updated ${data.name} (${data.role}).`,
      data,
    });
  } catch (err) {
    handleError(res, err);
  }
};

export const markEmployeeAttendance = async (req, res) => {
  try {
    const data = await attendanceService.adminMarkAttendance(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      String(req.params.userId),
      req.body || {},
      getReqMeta(req)
    );
    res.status(201).json({
      success: true,
      message:
        data.mode === 'CHECK_IN'
          ? 'Check-in recorded for employee.'
          : data.mode === 'CHECK_OUT'
            ? 'Check-out recorded for employee.'
            : 'Attendance marked via append-only adjustment record.',
      data,
    });
  } catch (err) {
    handleError(res, err);
  }
};

export const getEmployeeHistory = async (req, res) => {
  try {
    const targetUserId = String(req.params.userId);
    if (!req.attendanceUser.isAdmin && targetUserId !== req.attendanceUser.id) {
      return res.status(403).json({
        success: false,
        error: 'You can only view your own attendance history.',
        code: 'ATTENDANCE_FORBIDDEN',
      });
    }
    const data = await attendanceService.getEmployeeHistory(
      req.attendanceUser.organizationId,
      targetUserId,
      req.query || {}
    );
    res.json({ success: true, data });
  } catch (err) {
    handleError(res, err);
  }
};

export const getMonthlyReport = async (req, res) => {
  try {
    const data = await attendanceService.getMonthlyReport(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      req.query || {}
    );
    res.json({ success: true, data });
  } catch (err) {
    handleError(res, err);
  }
};

export const exportMonthlyReport = async (req, res) => {
  try {
    const { filename, csv } = await attendanceService.exportMonthlyReportCsv(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      req.query || {},
      getReqMeta(req)
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) {
    handleError(res, err);
  }
};

export const listCorrections = async (req, res) => {
  try {
    const data = await attendanceService.listCorrectionRequests(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      req.query || {}
    );
    res.json({ success: true, data });
  } catch (err) {
    handleError(res, err);
  }
};

export const createCorrection = async (req, res) => {
  try {
    const data = await attendanceService.createCorrectionRequest(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      req.body || {},
      getReqMeta(req)
    );
    res.status(201).json({
      success: true,
      message: 'Correction request submitted. Original attendance records remain unchanged.',
      data,
    });
  } catch (err) {
    handleError(res, err);
  }
};

export const decideCorrection = async (req, res) => {
  try {
    const data = await attendanceService.decideCorrectionRequest(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      req.params.id,
      req.body || {},
      getReqMeta(req)
    );
    res.json({
      success: true,
      message: `Correction request ${data.status}. Original attendance events remain immutable.`,
      data,
    });
  } catch (err) {
    handleError(res, err);
  }
};

export const listAuditEvents = async (req, res) => {
  try {
    const data = await attendanceService.listAuditEvents(
      req.attendanceUser.organizationId,
      req.query || {}
    );
    res.json({ success: true, data });
  } catch (err) {
    handleError(res, err);
  }
};

export const getSettings = async (req, res) => {
  try {
    const data = await attendanceService.getSettings(req.attendanceUser.organizationId);
    res.json({ success: true, data });
  } catch (err) {
    handleError(res, err);
  }
};

export const updateSettings = async (req, res) => {
  try {
    const data = await attendanceService.updateSettings(
      req.attendanceUser.organizationId,
      req.attendanceUser,
      req.body || {},
      getReqMeta(req)
    );
    res.json({
      success: true,
      message: 'Attendance settings saved successfully.',
      data,
    });
  } catch (err) {
    handleError(res, err);
  }
};
