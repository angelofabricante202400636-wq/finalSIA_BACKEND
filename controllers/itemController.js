const { v4: uuidv4 } = require('uuid');
const { query, get, run } = require('../config/database');
const { validationResult } = require('express-validator');

// REQ-ITEM-1, REQ-ITEM-2, REQ-ITEM-5: Get all available items
const getItems = (req, res) => {
  const { category } = req.query;

  let sql = `SELECT id, name, description, price, category FROM items WHERE is_available = 1`;
  const params = [];

  if (category) {
    sql += ` AND category = ?`;
    params.push(category);
  }

  sql += ` ORDER BY category, name`;

  const items = query(sql, params);

  return res.status(200).json({
    success: true,
    data: items,
    count: items.length
  });
};

// REQ-ITEM-2: Get single item details
const getItemById = (req, res) => {
  const { id } = req.params;
  const item = get(
    `SELECT id, name, description, price, category FROM items WHERE id = ? AND is_available = 1`,
    [id]
  );

  if (!item) {
    return res.status(404).json({ success: false, message: 'Item not found.' });
  }

  return res.status(200).json({ success: true, data: item });
};

// Get all item categories
const getCategories = (req, res) => {
  const cats = query(`SELECT DISTINCT category FROM items WHERE is_available = 1 ORDER BY category`);
  return res.status(200).json({ success: true, data: cats.map(c => c.category) });
};

module.exports = { getItems, getItemById, getCategories };
