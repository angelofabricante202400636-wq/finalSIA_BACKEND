const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { processPayment, getReceipt } = require('../controllers/paymentController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// POST /api/payments/checkout
router.post('/checkout', [
  body('items')
    .isArray({ min: 1 }).withMessage('At least one item is required.'),
  body('items.*.item_id')
    .notEmpty().withMessage('Each item must have an item_id.'),
  body('items.*.quantity')
    .optional()
    .isInt({ min: 1 }).withMessage('Quantity must be a positive integer.')
], processPayment);

// GET /api/payments/receipt/:paymentId
router.get('/receipt/:paymentId', getReceipt);

module.exports = router;
