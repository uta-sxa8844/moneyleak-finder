const express = require('express');
const bcrypt = require('bcryptjs');
const { body } = require('express-validator');
const Expense = require('../models/Expense');
const { validate } = require('../middleware/validate');
const { ApiError, asyncHandler } = require('../utils/helpers');
const { passwordRule } = require('./auth');

const router = express.Router();

// GET /api/users/me
router.get('/me', (req, res) => res.json({ user: req.user }));

// PUT /api/users/me  { name?, homeCurrency? }
router.put(
  '/me',
  validate([
    body('name').optional().trim().notEmpty().withMessage('Name cannot be empty.').isLength({ max: 50 }),
    body('homeCurrency')
      .optional()
      .trim()
      .toUpperCase()
      .matches(/^[A-Z]{3}$/)
      .withMessage('Currency must be a 3-letter code like USD.'),
  ]),
  asyncHandler(async (req, res) => {
    const { name, homeCurrency } = req.body;
    if (homeCurrency && homeCurrency !== req.user.homeCurrency) {
      // Stored totals are in the old home currency, so only allow a change before any expenses exist.
      if (await Expense.exists({ userId: req.user._id })) {
        throw new ApiError(400, 'Home currency can only be changed before you add expenses.');
      }
      req.user.homeCurrency = homeCurrency;
    }
    if (name !== undefined) req.user.name = name;
    await req.user.save();
    res.json({ user: req.user });
  })
);

// PUT /api/users/me/password  { currentPassword, newPassword }
router.put(
  '/me/password',
  validate([body('currentPassword').isString().notEmpty().withMessage('Current password is required.'), passwordRule('newPassword')]),
  asyncHandler(async (req, res) => {
    const ok = await bcrypt.compare(req.body.currentPassword, req.user.passwordHash);
    if (!ok) throw new ApiError(400, 'Current password is incorrect.', [{ field: 'currentPassword', message: 'Current password is incorrect.' }]);
    req.user.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
    await req.user.save();
    res.json({ message: 'Password updated.' });
  })
);

module.exports = router;
