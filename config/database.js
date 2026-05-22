const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = process.env.DB_PATH || './simpay.db';
let db = null;

// Persist DB to disk
function saveDb() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// Auto-save every 30 seconds
function startAutosave() {
  setInterval(() => {
    if (db) saveDb();
  }, 30000);
}

async function initDb() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  createTables();
  startAutosave();
  return db;
}

function createTables() {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      balance REAL DEFAULT 0.00,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL,
      category TEXT DEFAULT 'general',
      is_available INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('payment', 'cash_in', 'send_money', 'receive_money')),
      amount REAL NOT NULL,
      description TEXT,
      reference_id TEXT,
      status TEXT DEFAULT 'completed' CHECK(status IN ('pending', 'completed', 'failed')),
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      total_amount REAL NOT NULL,
      status TEXT DEFAULT 'completed',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS payment_items (
      id TEXT PRIMARY KEY,
      payment_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      quantity INTEGER DEFAULT 1,
      unit_price REAL NOT NULL,
      subtotal REAL NOT NULL,
      FOREIGN KEY (payment_id) REFERENCES payments(id),
      FOREIGN KEY (item_id) REFERENCES items(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action TEXT NOT NULL,
      ip_address TEXT,
      details TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  // Seed sample items if none exist
  const result = db.exec("SELECT COUNT(*) as count FROM items");
  const count = result[0]?.values[0][0];
  if (count === 0) {
    seedItems();
  }

  saveDb();
}

function seedItems() {
  const { v4: uuidv4 } = require('uuid');
  const items = [
    { id: uuidv4(), name: 'Internet Load', description: '1GB Mobile Data - 30 days', price: 99.00, category: 'data' },
    { id: uuidv4(), name: 'Prepaid Load', description: '₱100 prepaid mobile credit', price: 100.00, category: 'load' },
    { id: uuidv4(), name: 'Water Bill', description: 'Monthly water utility payment', price: 250.00, category: 'bills' },
    { id: uuidv4(), name: 'Electricity Bill', description: 'Monthly electricity utility payment', price: 500.00, category: 'bills' },
    { id: uuidv4(), name: 'Cable TV', description: 'Monthly cable subscription', price: 350.00, category: 'subscription' },
    { id: uuidv4(), name: 'Netflix Subscription', description: '1 Month standard plan', price: 549.00, category: 'subscription' },
    { id: uuidv4(), name: 'Grocery Bundle', description: 'Basic grocery essentials package', price: 1200.00, category: 'goods' },
    { id: uuidv4(), name: 'Delivery Fee', description: 'Standard courier delivery charge', price: 80.00, category: 'service' },
  ];
  const stmt = db.prepare(
    `INSERT INTO items (id, name, description, price, category) VALUES (?, ?, ?, ?, ?)`
  );
  items.forEach(i => stmt.run([i.id, i.name, i.description, i.price, i.category]));
  stmt.free();
}

function getDb() {
  return db;
}

// Helper: run a query and return rows as array of objects
function query(sql, params = []) {
  const result = db.exec(sql, params);
  if (!result.length) return [];
  const { columns, values } = result[0];
  return values.map(row =>
    columns.reduce((obj, col, i) => { obj[col] = row[i]; return obj; }, {})
  );
}

// Helper: run a mutating statement
function run(sql, params = []) {
  db.run(sql, params);
  saveDb();
}

// Helper: get single row
function get(sql, params = []) {
  const rows = query(sql, params);
  return rows[0] || null;
}

module.exports = { initDb, getDb, query, run, get, saveDb };
