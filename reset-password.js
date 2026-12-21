'use strict';
// Local development utility: reset one existing account without changing campus records.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const [rawEmail, ...passwordParts] = process.argv.slice(2);
const email = String(rawEmail || '').trim().toLowerCase();
const password = passwordParts.join(' ');
if (!email || !password) {
  console.error('Usage: npm run reset-password -- <account-email> <new-password>');
  process.exit(1);
}
if (password.length < 10) {
  console.error('Password must contain at least 10 characters.');
  process.exit(1);
}
const dbFile = path.join(__dirname, 'data', 'campusflow.json');
if (!fs.existsSync(dbFile)) {
  console.error('Database not found. Start CampusFlow once with npm start, then retry.');
  process.exit(1);
}
const db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
const user = (db.users || []).find(u => String(u.email || '').trim().toLowerCase() === email);
if (!user) {
  console.error(`No account found for ${email}. No data was changed.`);
  process.exit(1);
}
const salt = crypto.randomBytes(16).toString('hex');
user.password = { salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') };
const tmp = dbFile + '.tmp';
fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
fs.renameSync(tmp, dbFile);
console.log(`Password reset successfully for ${email}.`);
console.log('All student, event, room, and registration data was preserved.');
