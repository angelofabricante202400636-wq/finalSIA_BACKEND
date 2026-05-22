const { query, get } = require('../config/database');

// REQ-HIST-1, REQ-HIST-2, REQ-HIST-3
const getTransactionHistory = (req, res) => {
  const { type, limit = 50, offset = 0 } = req.query;

  let sql = `
    SELECT id, type, amount, description, reference_id, status, created_at
    FROM transactions
    WHERE user_id = ?
  `;
  const params = [req.user.id];

  if (type) {
    sql += ` AND type = ?`;
    params.push(type);
  }

  // REQ-HIST-3: Chronological order (newest first)
  sql += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
  params.push(parseInt(limit), parseInt(offset));

  const transactions = query(sql, params);

  // Count total
  let countSql = `SELECT COUNT(*) as total FROM transactions WHERE user_id = ?`;
  const countParams = [req.user.id];
  if (type) { countSql += ` AND type = ?`; countParams.push(type); }

  const countResult = query(countSql, countParams);
  const total = countResult[0]?.total || 0;

  return res.status(200).json({
    success: true,
    data: transactions,
    pagination: {
      total,
      limit: parseInt(limit),
      offset: parseInt(offset),
      has_more: parseInt(offset) + transactions.length < total
    }
  });
};

// Get single transaction detail
const getTransactionById = (req, res) => {
  const { id } = req.params;

  const transaction = get(
    `SELECT id, type, amount, description, reference_id, status, created_at
     FROM transactions WHERE id = ? AND user_id = ?`,
    [id, req.user.id]
  );

  if (!transaction) {
    return res.status(404).json({ success: false, message: 'Transaction not found.' });
  }

  return res.status(200).json({ success: true, data: transaction });
};

module.exports = { getTransactionHistory, getTransactionById };
