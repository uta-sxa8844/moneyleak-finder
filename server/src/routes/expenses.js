const express = require('express');
const mongoose = require('mongoose');
const { body, param, query } = require('express-validator');
const Expense = require('../models/Expense');
const Category = require('../models/Category');
const { validate } = require('../middleware/validate');
const { getRate } = require('../services/rates');
const { ApiError, asyncHandler, round2, escapeRegex, toUtcDate, toDateString } = require('../utils/helpers');
const { PAYMENT_METHODS } = require('../utils/defaults');

const router = express.Router();

const SORTS = {
  date_desc: { date: -1, createdAt: -1 },
  date_asc: { date: 1, createdAt: 1 },
  amount_desc: { amountHome: -1, date: -1 },
  amount_asc: { amountHome: 1, date: -1 },
};

/** Shapes an expense (with populated category) for the frontend. */
function serialize(e) {
  const cat = e.categoryId && e.categoryId.name ? e.categoryId : null;
  return {
    id: e._id,
    amount: e.amount,
    currency: e.currency,
    exchangeRate: e.exchangeRate,
    amountHome: e.amountHome,
    date: toDateString(e.date),
    description: e.description,
    paymentMethod: e.paymentMethod,
    notes: e.notes,
    category: cat ? { id: cat._id, name: cat.name, color: cat.color } : null,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  };
}

// ---------- validation rules ----------
const todayPlusOne = () => toDateString(new Date(Date.now() + 24 * 60 * 60 * 1000));

const expenseRules = (optional) => {
  const maybe = (chain) => (optional ? chain.optional() : chain);
  return [
    maybe(body('amount')).isFloat({ gt: 0, max: 1e9 }).withMessage('Amount must be a number greater than 0.').toFloat(),
    body('currency').optional().trim().toUpperCase().matches(/^[A-Z]{3}$/).withMessage('Currency must be a 3-letter code like USD.'),
    maybe(body('date'))
      .isISO8601({ strict: true })
      .withMessage('Enter a valid date.')
      .custom((v) => {
        const d = String(v).slice(0, 10);
        if (d < '2000-01-01') throw new Error('Date must be in the year 2000 or later.');
        if (d > todayPlusOne()) throw new Error('Date cannot be in the future.');
        return true;
      }),
    maybe(body('categoryId')).isMongoId().withMessage('Choose a category.'),
    body('description').optional().isString().trim().isLength({ max: 100 }).withMessage('Description must be 100 characters or fewer.'),
    body('paymentMethod').optional().isIn(PAYMENT_METHODS).withMessage('Choose a valid payment method.'),
    body('notes').optional().isString().trim().isLength({ max: 500 }).withMessage('Notes must be 500 characters or fewer.'),
    body('exchangeRate').optional({ values: 'null' }).isFloat({ gt: 0, max: 1e6 }).withMessage('Exchange rate must be greater than 0.').toFloat(),
  ];
};

const listRules = [
  query('q').optional().isString().trim().isLength({ max: 100 }),
  query('category').optional().custom((v) => v === 'all' || mongoose.isValidObjectId(v)).withMessage('Invalid category filter.'),
  query('from').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid start date.'),
  query('to').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid end date.'),
  query('min').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('Minimum amount must be 0 or more.').toFloat(),
  query('max').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('Maximum amount must be 0 or more.').toFloat(),
  query('payment').optional({ values: 'falsy' }).isIn([...PAYMENT_METHODS, 'all']),
  query('sort').optional().isIn(Object.keys(SORTS)).withMessage('Invalid sort option.'),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
];

// ---------- helpers ----------
async function assertOwnCategory(userId, categoryId) {
  const ok = await Category.exists({ _id: categoryId, userId });
  if (!ok) throw new ApiError(400, 'Choose one of your categories.', [{ field: 'categoryId', message: 'Choose one of your categories.' }]);
}

/** Works out exchangeRate and amountHome for an expense in any currency. */
async function convert(user, { amount, currency, date, exchangeRate }) {
  const home = user.homeCurrency;
  let rate = 1;
  if (currency !== home) {
    if (exchangeRate) rate = exchangeRate; // user typed the rate manually
    else rate = await getRate(currency, home, toDateString(date));
  }
  return { exchangeRate: rate, amountHome: round2(amount * rate) };
}

async function findOwned(userId, id) {
  const expense = await Expense.findOne({ _id: id, userId });
  if (!expense) throw new ApiError(404, 'Expense not found.');
  return expense;
}

// ---------- routes ----------

// GET /api/expenses?q=&category=&from=&to=&min=&max=&payment=&sort=&page=&limit=
router.get(
  '/',
  validate(listRules),
  asyncHandler(async (req, res) => {
    const { q, category, from, to, min, max, payment, sort = 'date_desc' } = req.query;
    const page = req.query.page || 1;
    const limit = req.query.limit || 10;

    const filter = { userId: req.user._id };
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ description: rx }, { notes: rx }];
    }
    if (category && category !== 'all') filter.categoryId = new mongoose.Types.ObjectId(category);
    if (from || to) {
      filter.date = {};
      if (from) filter.date.$gte = toUtcDate(from);
      if (to) filter.date.$lte = toUtcDate(to);
    }
    if (min !== undefined || max !== undefined) {
      filter.amountHome = {};
      if (min !== undefined) filter.amountHome.$gte = min;
      if (max !== undefined) filter.amountHome.$lte = max;
    }
    if (payment && payment !== 'all') filter.paymentMethod = payment;

    const [items, total, sum] = await Promise.all([
      Expense.find(filter)
        .sort(SORTS[sort])
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('categoryId', 'name color')
        .lean(),
      Expense.countDocuments(filter),
      Expense.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: '$amountHome' } } }]),
    ]);

    res.json({
      items: items.map(serialize),
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
      totalAmount: round2(sum[0]?.total || 0),
      homeCurrency: req.user.homeCurrency,
    });
  })
);

// GET /api/expenses/:id
router.get(
  '/:id',
  validate([param('id').isMongoId().withMessage('Invalid expense id.')]),
  asyncHandler(async (req, res) => {
    const expense = await Expense.findOne({ _id: req.params.id, userId: req.user._id }).populate('categoryId', 'name color').lean();
    if (!expense) throw new ApiError(404, 'Expense not found.');
    res.json({ expense: serialize(expense) });
  })
);

// POST /api/expenses
router.post(
  '/',
  validate(expenseRules(false)),
  asyncHandler(async (req, res) => {
    const { amount, date, categoryId, description = '', paymentMethod, notes = '', exchangeRate } = req.body;
    const currency = req.body.currency || req.user.homeCurrency;
    await assertOwnCategory(req.user._id, categoryId);

    const conv = await convert(req.user, { amount, currency, date: toUtcDate(date), exchangeRate });
    const expense = await Expense.create({
      userId: req.user._id,
      categoryId,
      amount: round2(amount),
      currency,
      date: toUtcDate(date),
      description,
      paymentMethod,
      notes,
      ...conv,
    });
    await expense.populate('categoryId', 'name color');
    res.status(201).json({ expense: serialize(expense) });
  })
);

// PUT /api/expenses/:id  (any subset of fields)
router.put(
  '/:id',
  validate([param('id').isMongoId().withMessage('Invalid expense id.'), ...expenseRules(true)]),
  asyncHandler(async (req, res) => {
    const expense = await findOwned(req.user._id, req.params.id);
    const b = req.body;

    if (b.categoryId !== undefined) {
      await assertOwnCategory(req.user._id, b.categoryId);
      expense.categoryId = b.categoryId;
    }
    for (const f of ['description', 'paymentMethod', 'notes']) if (b[f] !== undefined) expense[f] = b[f];

    // Re-convert if anything that affects the home-currency amount changed.
    const moneyChanged = b.amount !== undefined || b.currency !== undefined || b.date !== undefined || b.exchangeRate !== undefined;
    if (b.amount !== undefined) expense.amount = round2(b.amount);
    if (b.currency !== undefined) expense.currency = b.currency;
    if (b.date !== undefined) expense.date = toUtcDate(b.date);
    if (moneyChanged) {
      const conv = await convert(req.user, {
        amount: expense.amount,
        currency: expense.currency,
        date: expense.date,
        exchangeRate: b.exchangeRate,
      });
      Object.assign(expense, conv);
    }

    await expense.save();
    await expense.populate('categoryId', 'name color');
    res.json({ expense: serialize(expense) });
  })
);

// DELETE /api/expenses/:id
router.delete(
  '/:id',
  validate([param('id').isMongoId().withMessage('Invalid expense id.')]),
  asyncHandler(async (req, res) => {
    const expense = await findOwned(req.user._id, req.params.id);
    await expense.deleteOne();
    res.json({ message: 'Expense deleted.' });
  })
);

module.exports = router;
