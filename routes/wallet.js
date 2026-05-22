const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { getBalance, cashIn, sendMoney } = require('../controllers/balanceController');
const { authenticate } = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// GET /api/wallet/balance
router.get('/balance', getBalance);

// POST /api/wallet/cash-in
router.post('/cash-in', [
  body('amount')
    .isFloat({ min: 1, max: 100000 })
    .withMessage('Amount must be between ₱1 and ₱100,000.')
], cashIn);

// POST /api/wallet/send-money
router.post('/send-money', [
  body('recipient_username')
    .trim()
    .notEmpty().withMessage('Recipient username is required.')
    .isLength({ min: 3 }).withMessage('Invalid recipient username.'),
  body('amount')
    .isFloat({ min: 1 }).withMessage('Amount must be at least ₱1.')
], sendMoney);

module.exports = router;
