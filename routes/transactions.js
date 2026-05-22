const express = require('express');
const router = express.Router();
const { getTransactionHistory, getTransactionById } = require('../controllers/transactionController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// GET /api/transactions
router.get('/', getTransactionHistory);

// GET /api/transactions/:id
router.get('/:id', getTransactionById);

module.exports = router;
