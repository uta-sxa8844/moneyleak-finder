const express = require('express');
const bcrypt = require('bcryptjs');
const { body } = require('express-validator');
const User = require('../models/User');
const Category = require('../models/Category');
const { validate } = require('../middleware/validate');
const { signToken } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/helpers');
const { DEFAULT_CATEGORIES } = require('../utils/defaults');

const router = express.Router();

const passwordRule = (field) =>
  body(field)
    .isString()
    .isLength({ min: 8, max: 72 })
    .withMessage('Password must be 8 to 72 characters.')
    .matches(/[A-Za-z]/)
    .withMessage('Password must contain at least one letter.')
    .matches(/\d/)
    .withMessage('Password must contain at least one number.');

// POST /api/auth/register  { name, email, password, homeCurrency? }
router.post(
  '/register',
  validate([
    body('name').trim().notEmpty().withMessage('Name is required.').isLength({ max: 50 }).withMessage('Name is too long.'),
    body('email').trim().isEmail().withMessage('Enter a valid email address.').normalizeEmail({ gmail_remove_dots: false }),
    passwordRule('password'),
    body('homeCurrency')
      .optional()
      .trim()
      .toUpperCase()
      .matches(/^[A-Z]{3}$/)
      .withMessage('Currency must be a 3-letter code like USD.'),
  ]),
  asyncHandler(async (req, res) => {
    const { name, email, password, homeCurrency = 'USD' } = req.body;
    if (await User.exists({ email })) throw new ApiError(409, 'An account with this email already exists.');

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash, homeCurrency });
    await Category.insertMany(DEFAULT_CATEGORIES.map((c) => ({ ...c, userId: user._id })));

    res.status(201).json({ token: signToken(user._id), user });
  })
);

// POST /api/auth/login  { email, password }
router.post(
  '/login',
  validate([
    body('email').trim().isEmail().withMessage('Enter a valid email address.').normalizeEmail({ gmail_remove_dots: false }),
    body('password').isString().notEmpty().withMessage('Password is required.'),
  ]),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    // Same message for wrong email and wrong password, so attackers can't tell which emails exist.
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) throw new ApiError(401, 'Invalid email or password.');
    res.json({ token: signToken(user._id), user });
  })
);

module.exports = router;
module.exports.passwordRule = passwordRule;
