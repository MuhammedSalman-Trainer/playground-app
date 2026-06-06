/**
 * Creates or updates an admin user.
 *
 * Usage:
 *   node scripts/seedAdmin.js <email> <password> [name]
 *
 * Falls back to ADMIN_EMAIL / ADMIN_PASSWORD env vars if args are omitted.
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('../db');
const User = require('../models/User');

async function main() {
  const email = (process.argv[2] || process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.argv[3] || process.env.ADMIN_PASSWORD || '';
  const name = process.argv[4] || 'Admin';

  if (!email || !password) {
    console.error('Usage: node scripts/seedAdmin.js <email> <password> [name]');
    process.exit(1);
  }

  await connectDB();
  const passwordHash = await bcrypt.hash(password, 10);

  const user = await User.findOneAndUpdate(
    { email },
    {
      $set: { passwordHash, role: 'admin', provider: 'local' },
      $setOnInsert: { email, name },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  console.log(`Admin ready: ${user.email} (role=${user.role}, id=${user._id})`);
  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error('Failed to seed admin:', err);
  process.exit(1);
});
