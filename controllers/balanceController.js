const { v4: uuidv4 } = require('uuid');
const { get, run } = require('../config/database');
const { validationResult } = require('express-validator');
const { auditLog } = require('../utils/auditLogger');

// REQ-BAL-1: Get current balance
const getBalance = (req, res) => {
  const user = get(`SELECT id, username, balance FROM users WHERE id = ?`, [req.user.id]);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

  return res.status(200).json({
    success: true,
    data: { balance: user.balance, username: user.username }
  });
};

// REQ-CASH-1 to REQ-CASH-4: Cash In
const cashIn = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const { amount } = req.body;
  const parsedAmount = parseFloat(amount);

  // REQ-CASH-2: Validate amount
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid amount. Must be a positive number.' });
  }
  if (parsedAmount > 100000) {
    return res.status(400).json({ success: false, message: 'Cash in amount exceeds the maximum limit of ₱100,000.' });
  }

  const user = get(`SELECT * FROM users WHERE id = ?`, [req.user.id]);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

  const newBalance = parseFloat(user.balance) + parsedAmount;

  // REQ-CASH-3: Update balance
  run(`UPDATE users SET balance = ?, updated_at = datetime('now') WHERE id = ?`, [newBalance, req.user.id]);

  const txId = uuidv4();
  run(
    `INSERT INTO transactions (id, user_id, type, amount, description, status) VALUES (?, ?, 'cash_in', ?, ?, 'completed')`,
    [txId, req.user.id, parsedAmount, `Cash in of ₱${parsedAmount.toFixed(2)}`]
  );

  auditLog(req.user.id, 'CASH_IN', { amount: parsedAmount, newBalance }, req.ip);

  // REQ-CASH-4: Confirmation response
  return res.status(200).json({
    success: true,
    message: `Successfully cashed in ₱${parsedAmount.toFixed(2)}.`,
    data: {
      transaction_id: txId,
      amount_added: parsedAmount,
      new_balance: newBalance
    }
  });
};

// REQ-SEND-1 to REQ-SEND-5: Send Money
const sendMoney = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const { recipient_username, amount } = req.body;
  const parsedAmount = parseFloat(amount);

  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid amount.' });
  }

  const sender = get(`SELECT * FROM users WHERE id = ?`, [req.user.id]);
  if (!sender) return res.status(404).json({ success: false, message: 'Sender not found.' });

  // Prevent sending to self
  if (sender.username.toLowerCase() === recipient_username.toLowerCase()) {
    return res.status(400).json({ success: false, message: 'You cannot send money to yourself.' });
  }

  // REQ-SEND-1: Find recipient
  const recipient = get(`SELECT * FROM users WHERE username = ?`, [recipient_username.trim()]);
  if (!recipient) {
    return res.status(404).json({ success: false, message: `Recipient "${recipient_username}" not found.` });
  }

  // REQ-SEND-2: Check balance
  if (parseFloat(sender.balance) < parsedAmount) {
    return res.status(400).json({
      success: false,
      message: 'Insufficient balance.',
      data: { available_balance: sender.balance, requested_amount: parsedAmount }
    });
  }

  const senderNewBalance = parseFloat(sender.balance) - parsedAmount;
  const recipientNewBalance = parseFloat(recipient.balance) + parsedAmount;

  // REQ-SEND-3: Deduct from sender
  run(`UPDATE users SET balance = ?, updated_at = datetime('now') WHERE id = ?`, [senderNewBalance, sender.id]);
  // REQ-SEND-4: Add to recipient
  run(`UPDATE users SET balance = ?, updated_at = datetime('now') WHERE id = ?`, [recipientNewBalance, recipient.id]);

  const refId = uuidv4();
  const sendTxId = uuidv4();
  const receiveTxId = uuidv4();

  run(
    `INSERT INTO transactions (id, user_id, type, amount, description, reference_id, status) VALUES (?, ?, 'send_money', ?, ?, ?, 'completed')`,
    [sendTxId, sender.id, parsedAmount, `Sent ₱${parsedAmount.toFixed(2)} to @${recipient.username}`, refId]
  );
  run(
    `INSERT INTO transactions (id, user_id, type, amount, description, reference_id, status) VALUES (?, ?, 'receive_money', ?, ?, ?, 'completed')`,
    [receiveTxId, recipient.id, parsedAmount, `Received ₱${parsedAmount.toFixed(2)} from @${sender.username}`, refId]
  );

  auditLog(sender.id, 'SEND_MONEY', { to: recipient.username, amount: parsedAmount }, req.ip);

  // REQ-SEND-5: Confirmation
  return res.status(200).json({
    success: true,
    message: `Successfully sent ₱${parsedAmount.toFixed(2)} to @${recipient.username}.`,
    data: {
      transaction_id: sendTxId,
      reference_id: refId,
      recipient: recipient.username,
      amount_sent: parsedAmount,
      new_balance: senderNewBalance
    }
  });
};

module.exports = { getBalance, cashIn, sendMoney };
