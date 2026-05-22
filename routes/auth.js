const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { register, login, logout, getProfile } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

// POST /api/auth/register
router.post('/register', [
  body('username')
    .trim()
    .isLength({ min: 3, max: 30 }).withMessage('Username must be 3–30 characters.')
    .matches(/^[a-zA-Z0-9_]+$/).withMessage('Username can only contain letters, numbers, and underscores.'),
  body('email')
    .isEmail().withMessage('Must be a valid email address.')
    .normalizeEmail(),
  body('password')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters.')
    .matches(/[A-Z]/).withMessage('Password must contain at least one uppercase letter.')
    .matches(/[0-9]/).withMessage('Password must contain at least one number.')
], register);

// POST /api/auth/login
router.post('/login', [
  body('email').isEmail().withMessage('Must be a valid email.').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required.')
], login);

// POST /api/auth/logout (requires token)
router.post('/logout', authenticate, logout);

// GET /api/auth/me
router.get('/me', authenticate, getProfile);

module.exports = router;
