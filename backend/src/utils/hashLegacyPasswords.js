import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const BCRYPT_REGEX = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const isApplyMode = process.argv.includes('--apply');

/**
 * Safe, idempotent legacy password hasher for the `users` collection.
 *
 * SAFETY GUARANTEES:
 * - Defaults to DRY-RUN mode (read-only). Pass `--apply` only after explicit approval & backup.
 * - Never prints passwords, hashes, emails, or connection secrets.
 * - Never deletes documents, drops collections, or modifies any field other than `password`.
 * - Skips every document whose `password` is already a valid bcrypt hash ($2a$/$2b$/$2y$).
 * - Uses conditional updateOne({ _id, password: originalValue }) to avoid overwriting concurrent password changes.
 */
async function main() {
  const mongoUrl = process.env.MONGODB_URI || process.env.MONGO_URL;
  if (!mongoUrl) {
    console.error('[Error] Set MONGODB_URI or MONGO_URL in environment before running this script.');
    process.exit(1);
  }

  console.log(`[Mode] ${isApplyMode ? 'APPLY (will hash unhashed passwords in-place)' : 'DRY-RUN (read-only preview)'}`);
  await mongoose.connect(mongoUrl, {
    dbName: process.env.MONGO_DB_NAME || 'highphaus_invoices',
    serverSelectionTimeoutMS: 8000,
  });

  try {
    const usersCol = mongoose.connection.collection('users');
    const cursor = usersCol.find({}, { projection: { _id: 1, password: 1 } });

    let total = 0;
    let alreadyHashed = 0;
    let missingPassword = 0;
    let unhashed = 0;
    let updated = 0;
    let skippedRace = 0;

    for await (const doc of cursor) {
      total += 1;
      const pwd = doc.password;

      if (typeof pwd !== 'string' || pwd.length === 0) {
        missingPassword += 1;
        continue;
      }

      if (BCRYPT_REGEX.test(pwd)) {
        alreadyHashed += 1;
        continue;
      }

      unhashed += 1;
      if (isApplyMode) {
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(pwd, salt);
        const res = await usersCol.updateOne(
          { _id: doc._id, password: pwd },
          { $set: { password: hashedPassword } }
        );
        if (res.modifiedCount === 1) updated += 1;
        else skippedRace += 1;
      }
    }

    console.log('\n=== Password Hash Audit Summary ===');
    console.log(`Total user documents scanned : ${total}`);
    console.log(`Already bcrypt-hashed        : ${alreadyHashed}`);
    console.log(`Unhashed (legacy plaintext)  : ${unhashed}`);
    console.log(`Missing/empty password field : ${missingPassword}`);
    if (isApplyMode) {
      console.log(`Successfully hashed in-place : ${updated}`);
      console.log(`Skipped (concurrent change)  : ${skippedRace}`);
    } else {
      console.log('\nNo database changes were made (dry-run mode).');
      console.log('To apply after taking a backup and getting approval, run with: --apply');
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error('[Error]', err.message);
  process.exit(1);
});
