const express = require('express');
const router = express.Router();
const { getItems, getItemById, getCategories } = require('../controllers/itemController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// GET /api/items
router.get('/', getItems);

// GET /api/items/categories
router.get('/categories', getCategories);

// GET /api/items/:id
router.get('/:id', getItemById);

module.exports = router;
