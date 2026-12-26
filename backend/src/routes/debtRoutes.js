import express from 'express';
import mongoose from 'mongoose';
import { Debt } from '../models/Debt.js';
import { recordAudit } from '../middleware/dataProtection.js';
import { stripMongoMeta } from '../utils/sanitize.js';

const router = express.Router();

const buildDebtQuery = (id) => {
  const isObjectId = mongoose.Types.ObjectId.isValid(id);
  return isObjectId ? { $or: [{ id }, { _id: id }] } : { id };
};

// GET /api/debts - List debts with optional filters
router.get('/', async (req, res) => {
  try {
    const { type, status, partyName, startDate, endDate, includeDeleted } = req.query;
    const filter = includeDeleted === 'true' ? {} : { isDeleted: { $ne: true } };

    if (type && type !== 'all') {
      filter.type = type;
    }
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (partyName) {
      filter.partyName = { $regex: partyName, $options: 'i' };
    }
    if (startDate && endDate) {
      filter.issueDate = { $gte: startDate, $lte: endDate };
    }

    const debts = await Debt.find(filter).sort({ issueDate: -1, createdAt: -1 });
    res.json({ success: true, data: debts });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/debts/:id - Get single debt
router.get('/:id', async (req, res) => {
  try {
    const query = buildDebtQuery(req.params.id);
    const filter = req.query.includeDeleted === 'true' ? query : { ...query, isDeleted: { $ne: true } };
    const debt = await Debt.findOne(filter);
    if (!debt) {
      return res.status(404).json({ success: false, error: 'Debt record not found' });
    }
    res.json({ success: true, data: debt });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/debts - Create or Update Debt record
router.post('/', async (req, res) => {
  try {
    const payload = req.body;
    if (!payload.partyName) {
      return res.status(400).json({ success: false, error: 'Party name is required.' });
    }
    if (!payload.initialAmount || Number(payload.initialAmount) <= 0) {
      return res.status(400).json({ success: false, error: 'Valid initial debt amount is required.' });
    }

    const id = payload.id || `debt-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const actorName = req.body.createdBy || 'Admin';

    let debt = await Debt.findOne({ id });
    const isNew = !debt;

    const initialAmount = Number(payload.initialAmount) || 0;
    const repayments = Array.isArray(payload.repayments) ? payload.repayments : [];
    const paidAmount = repayments.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const balanceDue = Math.max(0, initialAmount - paidAmount);

    let calculatedStatus = payload.status || 'active';
    if (balanceDue === 0 && initialAmount > 0) {
      calculatedStatus = 'settled';
    } else if (paidAmount > 0 && balanceDue > 0) {
      calculatedStatus = 'partially_paid';
    } else if (payload.dueDate && new Date(payload.dueDate) < new Date() && balanceDue > 0) {
      calculatedStatus = 'overdue';
    }

    const dataToSave = {
      ...stripMongoMeta(payload),
      id,
      initialAmount,
      paidAmount,
      balanceDue,
      status: calculatedStatus,
      repayments,
      updatedAt: new Date().toISOString(),
    };

    if (isNew) {
      dataToSave.createdAt = payload.createdAt || new Date().toISOString();
      debt = new Debt(dataToSave);
      await debt.save();

      await recordAudit({
        action: 'DEBT_CREATED',
        entityType: 'Debt',
        entityId: debt.id,
        entityIdentifier: `${debt.type.toUpperCase()}: ${debt.partyName}`,
        performedBy: actorName,
        details: `Created ${debt.type} debt entry for ${debt.partyName} (Principal: ${initialAmount}).`,
      });
    } else {
      Object.assign(debt, dataToSave);
      await debt.save();

      await recordAudit({
        action: 'DEBT_UPDATED',
        entityType: 'Debt',
        entityId: debt.id,
        entityIdentifier: `${debt.type.toUpperCase()}: ${debt.partyName}`,
        performedBy: actorName,
        details: `Updated ${debt.type} debt entry for ${debt.partyName} (Balance Due: ${balanceDue}).`,
      });
    }

    res.json({ success: true, data: debt });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/debts/:id/repayments - Record a repayment/installment
router.post('/:id/repayments', async (req, res) => {
  try {
    const { amount, paymentDate, paymentMethod, referenceNumber, notes, recordedBy } = req.body;
    const payAmount = Number(amount);

    if (!payAmount || payAmount <= 0) {
      return res.status(400).json({ success: false, error: 'Valid repayment amount is required.' });
    }

    const debt = await Debt.findOne(buildDebtQuery(req.params.id));
    if (!debt) {
      return res.status(404).json({ success: false, error: 'Debt entry not found.' });
    }

    const repaymentItem = {
      id: `repay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      amount: payAmount,
      paymentDate: paymentDate || new Date().toISOString().slice(0, 10),
      paymentMethod: paymentMethod || 'Cash',
      referenceNumber: referenceNumber || '',
      notes: notes || '',
      recordedBy: recordedBy || 'Admin',
      createdAt: new Date().toISOString(),
    };

    debt.repayments.push(repaymentItem);
    await debt.save();

    await recordAudit({
      action: debt.balanceDue === 0 ? 'DEBT_SETTLED' : 'DEBT_REPAYMENT_RECORDED',
      entityType: 'Debt',
      entityId: debt.id,
      entityIdentifier: `${debt.partyName} - ${debt.type}`,
      performedBy: recordedBy || 'Admin',
      details: `Recorded repayment of ${payAmount} for ${debt.partyName}. Remaining balance: ${debt.balanceDue}.`,
    });

    res.json({ success: true, data: debt });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/debts/:id - Soft delete debt
router.delete('/:id', async (req, res) => {
  try {
    const debt = await Debt.findOne(buildDebtQuery(req.params.id));
    if (!debt) {
      return res.status(404).json({ success: false, error: 'Debt record not found.' });
    }

    debt.isDeleted = true;
    debt.status = 'cancelled';
    debt.updatedAt = new Date().toISOString();
    await debt.save();

    await recordAudit({
      action: 'DEBT_CANCELLED',
      entityType: 'Debt',
      entityId: debt.id,
      entityIdentifier: `${debt.partyName}`,
      performedBy: req.body.userName || 'Admin',
      details: `Soft-deleted debt record for ${debt.partyName}.`,
    });

    res.json({ success: true, message: 'Debt entry archived.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;

