const express = require('express');
const { query } = require('express-validator');
const Expense = require('../models/Expense');
const Category = require('../models/Category');
const { validate } = require('../middleware/validate');
const { asyncHandler, round2, monthRange, monthKey, toUtcDate, toDateString } = require('../utils/helpers');

const router = express.Router();

const SMALL_PURCHASE_LIMIT = 20; // purchases under this (home currency) count as "small"

/** Total spent per category in a date range: [{ categoryId, total, count }]. */
function byCategory(userId, start, end) {
  return Expense.aggregate([
    { $match: { userId, date: { $gte: start, $lt: end } } },
    { $group: { _id: '$categoryId', total: { $sum: '$amountHome' }, count: { $sum: 1 } } },
  ]);
}

/** Monthly totals for `months` months ending with `endMonth` (YYYY-MM), oldest first, gaps filled with 0. */
async function monthlyTrend(userId, endMonth, months) {
  const [endStart, endEnd] = monthRange(endMonth);
  const firstMonth = monthKey(endStart, -(months - 1));
  const [start] = monthRange(firstMonth);
  const rows = await Expense.aggregate([
    { $match: { userId, date: { $gte: start, $lt: endEnd } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, total: { $sum: '$amountHome' } } },
  ]);
  const map = new Map(rows.map((r) => [r._id, r.total]));
  return Array.from({ length: months }, (_, i) => {
    const m = monthKey(start, i);
    return { month: m, total: round2(map.get(m) || 0) };
  });
}

/**
 * "Money leaks": spending that is easy to miss because each purchase is small or routine.
 *  - repeated: the same description bought 3+ times in the month (coffee, food delivery, rides…)
 *  - small purchases: everything under SMALL_PURCHASE_LIMIT added together
 */
async function findLeaks(userId, start, end) {
  const [repeated, small] = await Promise.all([
    Expense.aggregate([
      { $match: { userId, date: { $gte: start, $lt: end }, description: { $ne: '' } } },
      {
        $group: {
          _id: { $toLower: { $trim: { input: '$description' } } },
          label: { $first: '$description' },
          count: { $sum: 1 },
          total: { $sum: '$amountHome' },
          categoryId: { $first: '$categoryId' },
        },
      },
      { $match: { count: { $gte: 3 } } },
      { $sort: { total: -1 } },
      { $limit: 5 },
    ]),
    Expense.aggregate([
      { $match: { userId, date: { $gte: start, $lt: end }, amountHome: { $lt: SMALL_PURCHASE_LIMIT } } },
      { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$amountHome' } } },
    ]),
  ]);
  return {
    repeated: repeated.map((r) => ({
      label: r.label,
      count: r.count,
      total: round2(r.total),
      average: round2(r.total / r.count),
      categoryId: r.categoryId,
    })),
    smallPurchases: { limit: SMALL_PURCHASE_LIMIT, count: small[0]?.count || 0, total: round2(small[0]?.total || 0) },
  };
}

// GET /api/reports/summary?month=YYYY-MM   -> everything the dashboard needs in one request
router.get(
  '/summary',
  validate([query('month').optional().matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('Month must look like 2026-11.')]),
  asyncHandler(async (req, res) => {
    const userId = req.user._id;
    const month = req.query.month || monthKey(new Date());
    const [start, end] = monthRange(month);
    const prevMonth = monthKey(start, -1);
    const [prevStart, prevEnd] = monthRange(prevMonth);

    const [categories, current, previous, trend, recent, leaks, count] = await Promise.all([
      Category.find({ userId }).lean(),
      byCategory(userId, start, end),
      byCategory(userId, prevStart, prevEnd),
      monthlyTrend(userId, month, 6),
      Expense.find({ userId, date: { $gte: start, $lt: end } })
        .sort({ date: -1, createdAt: -1 })
        .limit(5)
        .populate('categoryId', 'name color')
        .lean(),
      findLeaks(userId, start, end),
      Expense.countDocuments({ userId, date: { $gte: start, $lt: end } }),
    ]);

    const curMap = new Map(current.map((c) => [String(c._id), c]));
    const prevMap = new Map(previous.map((c) => [String(c._id), c.total]));
    const catMap = new Map(categories.map((c) => [String(c._id), c]));

    // One row per category that has spending OR a budget this month.
    const rows = categories
      .map((c) => {
        const cur = curMap.get(String(c._id));
        const total = round2(cur?.total || 0);
        const budget = c.monthlyBudget ?? null;
        return {
          categoryId: c._id,
          name: c.name,
          color: c.color,
          total,
          count: cur?.count || 0,
          previousTotal: round2(prevMap.get(String(c._id)) || 0),
          budget,
          percentOfBudget: budget ? Math.round((total / budget) * 100) : null,
          status: !budget ? 'none' : total > budget ? 'over' : total >= budget * 0.9 ? 'warning' : 'ok',
        };
      })
      .filter((r) => r.total > 0 || r.budget)
      .sort((a, b) => b.total - a.total);

    const total = round2(current.reduce((s, c) => s + c.total, 0));
    const previousTotal = round2(previous.reduce((s, c) => s + c.total, 0));
    const budgetTotal = round2(categories.reduce((s, c) => s + (c.monthlyBudget || 0), 0));
    const [y, m] = month.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const isCurrentMonth = month === monthKey(new Date());
    const daysElapsed = isCurrentMonth ? new Date().getUTCDate() : daysInMonth;

    res.json({
      month,
      homeCurrency: req.user.homeCurrency,
      total,
      previousTotal,
      changePercent: previousTotal > 0 ? Math.round(((total - previousTotal) / previousTotal) * 100) : null,
      budgetTotal: budgetTotal || null,
      remaining: budgetTotal ? round2(budgetTotal - total) : null,
      count,
      dailyAverage: round2(total / Math.max(1, daysElapsed)),
      byCategory: rows,
      overBudget: rows.filter((r) => r.status === 'over').map((r) => r.name),
      trend,
      recent: recent.map((e) => ({
        id: e._id,
        date: toDateString(e.date),
        description: e.description,
        amountHome: e.amountHome,
        amount: e.amount,
        currency: e.currency,
        category: e.categoryId ? { id: e.categoryId._id, name: e.categoryId.name, color: e.categoryId.color } : null,
      })),
      leaks: {
        ...leaks,
        repeated: leaks.repeated.map((r) => ({ ...r, category: catMap.get(String(r.categoryId))?.name || null })),
      },
    });
  })
);

// GET /api/reports/range?from=YYYY-MM-DD&to=YYYY-MM-DD  -> Reports page (any period)
router.get(
  '/range',
  validate([
    query('from').isISO8601().withMessage('Choose a start date.'),
    query('to')
      .isISO8601()
      .withMessage('Choose an end date.')
      .custom((to, { req }) => {
        if (String(to) < String(req.query.from)) throw new Error('End date must be after start date.');
        return true;
      }),
  ]),
  asyncHandler(async (req, res) => {
    const userId = req.user._id;
    const start = toUtcDate(req.query.from);
    const end = new Date(toUtcDate(req.query.to).getTime() + 24 * 60 * 60 * 1000); // include the end day

    const [categories, cats, months, payments, largest] = await Promise.all([
      Category.find({ userId }).lean(),
      byCategory(userId, start, end),
      Expense.aggregate([
        { $match: { userId, date: { $gte: start, $lt: end } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, total: { $sum: '$amountHome' }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Expense.aggregate([
        { $match: { userId, date: { $gte: start, $lt: end } } },
        { $group: { _id: '$paymentMethod', total: { $sum: '$amountHome' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),
      Expense.find({ userId, date: { $gte: start, $lt: end } }).sort({ amountHome: -1 }).limit(5).populate('categoryId', 'name color').lean(),
    ]);

    const catMap = new Map(categories.map((c) => [String(c._id), c]));
    const total = round2(cats.reduce((s, c) => s + c.total, 0));
    const count = cats.reduce((s, c) => s + c.count, 0);

    res.json({
      from: toDateString(start),
      to: req.query.to.slice(0, 10),
      homeCurrency: req.user.homeCurrency,
      total,
      count,
      average: count ? round2(total / count) : 0,
      byCategory: cats
        .map((c) => {
          const cat = catMap.get(String(c._id));
          return {
            categoryId: c._id,
            name: cat?.name || 'Deleted',
            color: cat?.color || '#999999',
            total: round2(c.total),
            count: c.count,
            percent: total ? Math.round((c.total / total) * 1000) / 10 : 0,
          };
        })
        .sort((a, b) => b.total - a.total),
      byMonth: months.map((m) => ({ month: m._id, total: round2(m.total), count: m.count })),
      byPaymentMethod: payments.map((p) => ({ method: p._id, total: round2(p.total), count: p.count })),
      largest: largest.map((e) => ({
        id: e._id,
        date: toDateString(e.date),
        description: e.description,
        amountHome: e.amountHome,
        category: e.categoryId?.name || null,
      })),
    });
  })
);

module.exports = router;
