import express from 'express';
import mongoose from 'mongoose';
import { Department } from '../models/Department.js';
import { User } from '../models/User.js';
import { Expense } from '../models/Expense.js';
import { recordAudit } from '../middleware/dataProtection.js';
import { stripMongoMeta } from '../utils/sanitize.js';

const router = express.Router();

const buildDepartmentQuery = (id) => {
  const isObjectId = mongoose.Types.ObjectId.isValid(id);
  return isObjectId ? { $or: [{ id }, { _id: id }, { code: id.toUpperCase() }] } : { $or: [{ id }, { code: id.toUpperCase() }] };
};

// GET /api/departments - List all departments with computed employee counts
router.get('/', async (req, res) => {
  try {
    const filter = req.query.includeDeleted === 'true' ? {} : { isDeleted: { $ne: true } };
    const departments = await Department.find(filter).sort({ name: 1 });

    // Compute live assigned members from User collection
    const users = await User.find({ isDeleted: { $ne: true } }).select('id name email role departmentId departmentName');

    const deptsWithStats = departments.map((d) => {
      const obj = d.toObject();
      const members = users.filter((u) => u.departmentId === d.id || (u.departmentId && String(u.departmentId) === String(d._id)));
      obj.memberCount = members.length;
      obj.assignedMemberIds = members.map((m) => m.id || m._id);
      return obj;
    });

    res.json({ success: true, data: deptsWithStats });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/departments/:id - Get single department details
router.get('/:id', async (req, res) => {
  try {
    const query = buildDepartmentQuery(req.params.id);
    const filter = req.query.includeDeleted === 'true' ? query : { ...query, isDeleted: { $ne: true } };
    const dept = await Department.findOne(filter);
    if (!dept) {
      return res.status(404).json({ success: false, error: 'Department not found' });
    }

    const assignedUsers = await User.find({
      departmentId: dept.id,
      isDeleted: { $ne: true },
    }).select('-password');

    const expenses = await Expense.find({
      $or: [{ departmentId: dept.id }, { 'allocations.departmentId': dept.id }],
      isDeleted: { $ne: true },
    });

    res.json({
      success: true,
      data: {
        ...dept.toObject(),
        members: assignedUsers,
        expenses,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/departments - Create or update department
router.post('/', async (req, res) => {
  try {
    const data = req.body;
    if (!data.name || !data.code) {
      return res.status(400).json({ success: false, error: 'Department name and unique code are required.' });
    }

    const cleanCode = String(data.code).trim().toUpperCase();
    const cleanId = data.id || `dept-${Date.now()}`;

    // Verify code uniqueness
    const duplicate = await Department.findOne({
      code: cleanCode,
      id: { $ne: cleanId },
      isDeleted: { $ne: true },
    });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        error: `Department code '${cleanCode}' is already in use by '${duplicate.name}'. Please choose a distinct code.`,
      });
    }

    const existing = await Department.findOne({ id: cleanId });
    const isNew = !existing;

    const department = await Department.findOneAndUpdate(
      { id: cleanId },
      {
        $set: {
          ...stripMongoMeta(data),
          id: cleanId,
          code: cleanCode,
          name: data.name.trim(),
          isDeleted: false,
          lastModifiedBy: req.user?.name || 'Admin',
          lastModifiedAt: new Date().toISOString(),
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    await recordAudit({
      action: isNew ? 'DEPARTMENT_CREATED' : 'DEPARTMENT_UPDATED',
      entityType: 'Department',
      entityId: department.id,
      entityIdentifier: `${department.name} (${department.code})`,
      req,
      reason: isNew ? 'Department created in organization structure' : 'Department details updated',
      impact: `Department ${department.name} (${department.code}) was ${isNew ? 'created' : 'updated'}.`,
      details: { code: cleanCode, name: department.name, status: department.status },
    });

    res.json({ success: true, data: department });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/departments/:id - Soft delete / Deactivate department
router.delete('/:id', async (req, res) => {
  try {
    const query = buildDepartmentQuery(req.params.id);
    const dept = await Department.findOne(query);
    if (!dept) {
      return res.status(404).json({ success: false, error: 'Department not found' });
    }

    const deleter = req.user?.name || req.body?.deletedBy || 'Admin';
    const reason = req.body?.reason || 'Department deactivated/archived';

    await dept.softDelete(deleter, reason);

    await recordAudit({
      action: 'DEPARTMENT_DEACTIVATED',
      entityType: 'Department',
      entityId: dept.id,
      entityIdentifier: `${dept.name} (${dept.code})`,
      req,
      reason,
      impact: `Department ${dept.name} (${dept.code}) soft-deleted / archived safely without data loss.`,
      details: { id: dept.id, code: dept.code, name: dept.name },
    });

    res.json({ success: true, message: `Department '${dept.name}' safely archived.` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/departments/:id/members - Assign or reassign user to department
router.post('/:id/members', async (req, res) => {
  try {
    const query = buildDepartmentQuery(req.params.id);
    const dept = await Department.findOne(query);
    if (!dept) {
      return res.status(404).json({ success: false, error: 'Department not found' });
    }

    const { userId, userEmail, action = 'assign' } = req.body;
    if (!userId && !userEmail) {
      return res.status(400).json({ success: false, error: 'User ID or Email is required.' });
    }

    const userQuery = userId ? { id: userId } : { email: userEmail.toLowerCase() };
    const user = await User.findOne(userQuery);
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found in team directory.' });
    }

    if (action === 'remove') {
      user.departmentId = null;
      user.departmentName = '';
    } else {
      user.departmentId = dept.id;
      user.departmentName = dept.name;
    }
    await user.save();

    await recordAudit({
      action: 'DEPARTMENT_MEMBER_ASSIGNED',
      entityType: 'Department',
      entityId: dept.id,
      entityIdentifier: `${user.name} -> ${action === 'remove' ? 'Unassigned' : dept.name}`,
      req,
      reason: `User ${user.name} (${user.email}) ${action === 'remove' ? 'removed from' : 'assigned to'} department ${dept.name}`,
      impact: `Department membership updated for ${user.name}`,
      details: { userId: user.id || user._id, departmentId: dept.id, action },
    });

    res.json({ success: true, data: { user, department: dept } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;

