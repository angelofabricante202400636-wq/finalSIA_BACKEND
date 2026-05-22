const { v4: uuidv4 } = require('uuid');
const { get, query, run } = require('../config/database');
const { validationResult } = require('express-validator');
const { auditLog } = require('../utils/auditLogger');

// REQ-PAY-1 to REQ-PAY-5, REQ-REC-1 to REQ-REC-3
const processPayment = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const { items } = req.body;
  // items: [{ item_id, quantity }]

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: 'No items selected for payment.' });
  }

  const user = get(`SELECT * FROM users WHERE id = ?`, [req.user.id]);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

  // Resolve item details
  const resolvedItems = [];
  for (const entry of items) {
    const { item_id, quantity = 1 } = entry;
    const qty = parseInt(quantity);
    if (!item_id || isNaN(qty) || qty < 1) {
      return res.status(400).json({ success: false, message: 'Invalid item or quantity.' });
    }

    const item = get(`SELECT * FROM items WHERE id = ? AND is_available = 1`, [item_id]);
    if (!item) {
      return res.status(404).json({ success: false, message: `Item with id "${item_id}" not found or unavailable.` });
    }
    resolvedItems.push({ ...item, quantity: qty, subtotal: item.price * qty });
  }

  const totalAmount = resolvedItems.reduce((sum, i) => sum + i.subtotal, 0);

  // REQ-BAL-2, REQ-PAY-4: Check balance
  if (parseFloat(user.balance) < totalAmount) {
    return res.status(400).json({
      success: false,
      message: 'Insufficient balance to complete payment.',
      data: {
        available_balance: user.balance,
        total_required: totalAmount
      }
    });
  }

  // REQ-BAL-3, REQ-PAY-2: Deduct balance
  const newBalance = parseFloat(user.balance) - totalAmount;
  run(`UPDATE users SET balance = ?, updated_at = datetime('now') WHERE id = ?`, [newBalance, user.id]);

  // REQ-PAY-5: Store payment record
  const paymentId = uuidv4();
  run(
    `INSERT INTO payments (id, user_id, total_amount, status) VALUES (?, ?, ?, 'completed')`,
    [paymentId, user.id, totalAmount]
  );

  // Store payment items
  for (const item of resolvedItems) {
    run(
      `INSERT INTO payment_items (id, payment_id, item_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?, ?)`,
      [uuidv4(), paymentId, item.id, item.quantity, item.price, item.subtotal]
    );
  }

  // Create transaction record
  const txId = uuidv4();
  run(
    `INSERT INTO transactions (id, user_id, type, amount, description, reference_id, status) VALUES (?, ?, 'payment', ?, ?, ?, 'completed')`,
    [txId, user.id, totalAmount, `Payment for ${resolvedItems.length} item(s)`, paymentId]
  );

  auditLog(user.id, 'PAYMENT', { payment_id: paymentId, total: totalAmount, items: resolvedItems.length }, req.ip);

  // REQ-REC-1, REQ-REC-2: Generate receipt inline
  const receipt = buildReceipt(paymentId, user, resolvedItems, totalAmount, newBalance);

  // REQ-PAY-3, REQ-REC-3: Return confirmation + receipt
  return res.status(200).json({
    success: true,
    message: 'Payment successful.',
    data: {
      transaction_id: txId,
      payment_id: paymentId,
      receipt
    }
  });
};

// REQ-REC-3: View receipt by payment ID
const getReceipt = (req, res) => {
  const { paymentId } = req.params;

  const payment = get(
    `SELECT p.*, u.username, u.email FROM payments p JOIN users u ON p.user_id = u.id WHERE p.id = ? AND p.user_id = ?`,
    [paymentId, req.user.id]
  );

  if (!payment) {
    return res.status(404).json({ success: false, message: 'Receipt not found.' });
  }

  const paymentItems = query(
    `SELECT pi.quantity, pi.unit_price, pi.subtotal, i.name, i.description
     FROM payment_items pi JOIN items i ON pi.item_id = i.id
     WHERE pi.payment_id = ?`,
    [paymentId]
  );

  const receipt = buildReceipt(paymentId, payment, paymentItems, payment.total_amount, null, payment.created_at);

  return res.status(200).json({ success: true, data: receipt });
};

function buildReceipt(paymentId, user, items, totalAmount, newBalance, createdAt) {
  return {
    receipt_number: `REC-${paymentId.slice(0, 8).toUpperCase()}`,
    payment_id: paymentId,
    issued_at: createdAt || new Date().toISOString(),
    customer: {
      username: user.username,
      email: user.email
    },
    items: items.map(i => ({
      name: i.name,
      description: i.description,
      quantity: i.quantity,
      unit_price: parseFloat(i.unit_price || i.price).toFixed(2),
      subtotal: parseFloat(i.subtotal).toFixed(2)
    })),
    summary: {
      subtotal: totalAmount.toFixed(2),
      tax: (0).toFixed(2),
      total_amount: totalAmount.toFixed(2)
    },
    ...(newBalance !== null && { remaining_balance: newBalance.toFixed(2) }),
    status: 'PAID'
  };
}

module.exports = { processPayment, getReceipt };
