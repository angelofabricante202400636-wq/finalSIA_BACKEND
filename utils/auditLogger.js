const { v4: uuidv4 } = require('uuid');
const { run } = require('../config/database');

function auditLog(userId, action, details = '', ip = '') {
  try {
    run(
      `INSERT INTO audit_logs (id, user_id, action, ip_address, details) VALUES (?, ?, ?, ?, ?)`,
      [uuidv4(), userId || null, action, ip, typeof details === 'object' ? JSON.stringify(details) : details]
    );
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

module.exports = { auditLog };
