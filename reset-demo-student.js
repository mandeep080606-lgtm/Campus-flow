'use strict';
// Reset only the built-in demo student account; all other campus data is preserved.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dbFile = path.join(__dirname, 'data', 'campusflow.json');
const email = 'student@campusflow.local';
const password = 'Student@12345';
if (!fs.existsSync(dbFile)) {
  console.error('Database not found. Run npm start once to create it, then run this command again.');
  process.exit(1);
}
const db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
const user = (db.users || []).find(u => String(u.email).toLowerCase() === email);
if (!user) {
  console.error(`Demo student account (${email}) was not found. No data was changed.`);
  process.exit(1);
}
const salt = crypto.randomBytes(16).toString('hex');
user.password = { salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') };
const tmp = dbFile + '.tmp';
fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
fs.renameSync(tmp, dbFile);
console.log('Demo student password reset successfully.');
console.log(`Email: ${email}`);
console.log(`Password: ${password}`);
console.log('Other users, events, rooms, and student records were preserved.');
