const express = require('express');
const { query } = require('express-validator');
const { validate } = require('../middleware/validate');
const { getRate } = require('../services/rates');
const { asyncHandler, toDateString } = require('../utils/helpers');

const router = express.Router();

// GET /api/rates?from=EUR&to=USD&date=YYYY-MM-DD
// The browser calls this (not Frankfurter directly) so rates are cached on the server.
router.get(
  '/',
  validate([
    query('from').trim().toUpperCase().matches(/^[A-Z]{3}$/).withMessage('from must be a 3-letter currency code.'),
    query('to').optional().trim().toUpperCase().matches(/^[A-Z]{3}$/).withMessage('to must be a 3-letter currency code.'),
    query('date').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid date.'),
  ]),
  asyncHandler(async (req, res) => {
    const from = req.query.from;
    const to = req.query.to || req.user.homeCurrency;
    const date = req.query.date ? req.query.date.slice(0, 10) : toDateString(new Date());
    const rate = await getRate(from, to, date);
    res.json({ from, to, date, rate });
  })
);

module.exports = router;
