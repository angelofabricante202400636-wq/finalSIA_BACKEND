const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { get, run } = require('../config/database');
const { validationResult } = require('express-validator');
const { auditLog } = require('../utils/auditLogger');

// REQ-AUTH-1, REQ-AUTH-2: Register
const register = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const { username, email, password } = req.body;
  const ip = req.ip;

  try {
    const existingUser = get(
      `SELECT id FROM users WHERE username = ? OR email = ?`,
      [username, email]
    );

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Username or email already exists.'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const userId = uuidv4();

    run(
      `INSERT INTO users (id, username, email, password, balance) VALUES (?, ?, ?, ?, 0.00)`,
      [userId, username.trim(), email.toLowerCase().trim(), hashedPassword]
    );

    auditLog(userId, 'REGISTER', { username, email }, ip);

    return res.status(201).json({
      success: true,
      message: 'Registration successful.',
      data: { id: userId, username, email }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Registration failed. Please try again.' });
  }
};

// REQ-AUTH-3, REQ-AUTH-4, REQ-AUTH-5: Login
const login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const { email, password } = req.body;
  const ip = req.ip;

  try {
    const user = get(`SELECT * FROM users WHERE email = ?`, [email.toLowerCase().trim()]);

    if (!user) {
      auditLog(null, 'LOGIN_FAILED', { email, reason: 'User not found' }, ip);
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      auditLog(user.id, 'LOGIN_FAILED', { email, reason: 'Wrong password' }, ip);
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, email: user.email },
      process.env.JWT_SECRET || 'simpay_secret',
      { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
    );

    auditLog(user.id, 'LOGIN_SUCCESS', { email }, ip);

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: {
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          balance: user.balance
        }
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Login failed. Please try again.' });
  }
};

// REQ-AUTH-6: Logout
const logout = (req, res) => {
  auditLog(req.user.id, 'LOGOUT', {}, req.ip);
  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.'
  });
};

// Get current user profile with balance
const getProfile = (req, res) => {
  const user = get(
    `SELECT id, username, email, balance, created_at FROM users WHERE id = ?`,
    [req.user.id]
  );

  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }

  return res.status(200).json({ success: true, data: user });
};

module.exports = { register, login, logout, getProfile };
