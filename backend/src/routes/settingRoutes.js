import express from 'express';
import { Setting } from '../models/Setting.js';
import { stripMongoMeta } from '../utils/sanitize.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    let settings = await Setting.findOne({ id: 'global_settings' });
    if (!settings) {
      settings = await Setting.create({ id: 'global_settings' });
    }
    res.json({ success: true, data: settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message || 'Failed to load settings.' });
  }
});

const upsertSettings = async (req, res) => {
  try {
    const cleanBody = stripMongoMeta(req.body);
    // Never allow overwriting the singleton document identifier
    delete cleanBody.id;

    // Keep legacy and current field aliases in sync safely
    if (Object.prototype.hasOwnProperty.call(cleanBody, 'panNumber')) {
      cleanBody.pan = cleanBody.panNumber ?? '';
    } else if (Object.prototype.hasOwnProperty.call(cleanBody, 'pan')) {
      cleanBody.panNumber = cleanBody.pan ?? '';
    }

    if (Object.prototype.hasOwnProperty.call(cleanBody, 'accountName')) {
      cleanBody.accountHolderName = cleanBody.accountName ?? '';
    } else if (Object.prototype.hasOwnProperty.call(cleanBody, 'accountHolderName')) {
      cleanBody.accountName = cleanBody.accountHolderName ?? '';
    }

    // Coerce numeric defaults safely so empty strings/NaN never break saves
    if (Object.prototype.hasOwnProperty.call(cleanBody, 'defaultTaxRate')) {
      const n = Number(cleanBody.defaultTaxRate);
      cleanBody.defaultTaxRate = Number.isFinite(n) ? n : 0;
    }
    if (Object.prototype.hasOwnProperty.call(cleanBody, 'defaultPaymentTermsDays')) {
      const n = Number(cleanBody.defaultPaymentTermsDays);
      cleanBody.defaultPaymentTermsDays = Number.isFinite(n) ? n : 0;
    }

    const settings = await Setting.findOneAndUpdate(
      { id: 'global_settings' },
      { $set: cleanBody },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    res.json({ success: true, data: settings });
  } catch (err) {
    console.error('[Settings] Save error:', err.message);
    res.status(500).json({ success: false, error: err.message || 'Failed to save settings.' });
  }
};

router.put('/', upsertSettings);
router.post('/', upsertSettings);

export default router;
