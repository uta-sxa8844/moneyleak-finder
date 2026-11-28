const express = require('express');
const { body, param } = require('express-validator');
const Category = require('../models/Category');
const Expense = require('../models/Expense');
const { validate } = require('../middleware/validate');
const { ApiError, asyncHandler } = require('../utils/helpers');
const { UNCATEGORIZED } = require('../utils/defaults');

const router = express.Router();

const idRule = param('id').isMongoId().withMessage('Invalid category id.');
const fieldRules = (optional) => {
  const maybe = (chain) => (optional ? chain.optional() : chain);
  return [
    maybe(body('name')).trim().notEmpty().withMessage('Category name is required.').isLength({ max: 30 }).withMessage('Name must be 30 characters or fewer.'),
    body('color').optional().matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Color must be a hex value like #00853E.'),
    body('monthlyBudget')
      .optional({ values: 'null' })
      .isFloat({ min: 0, max: 1e9 })
      .withMessage('Budget must be a positive number or empty.')
      .toFloat(),
  ];
};

/** Finds a category that belongs to the logged-in user, or 404. */
async function findOwned(userId, id) {
  const category = await Category.findOne({ _id: id, userId });
  if (!category) throw new ApiError(404, 'Category not found.');
  return category;
}

// GET /api/categories  -> all of the user's categories with how many expenses each has
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const [categories, counts] = await Promise.all([
      Category.find({ userId: req.user._id }).collation({ locale: 'en' }).sort({ name: 1 }),
      Expense.aggregate([{ $match: { userId: req.user._id } }, { $group: { _id: '$categoryId', count: { $sum: 1 } } }]),
    ]);
    const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
    res.json({ categories: categories.map((c) => ({ ...c.toJSON(), expenseCount: countMap.get(String(c._id)) || 0 })) });
  })
);

// POST /api/categories  { name, color?, monthlyBudget? }
router.post(
  '/',
  validate(fieldRules(false)),
  asyncHandler(async (req, res) => {
    const { name, color, monthlyBudget } = req.body;
    try {
      const category = await Category.create({ userId: req.user._id, name, color, monthlyBudget: monthlyBudget ?? null });
      res.status(201).json({ category });
    } catch (err) {
      if (err.code === 11000) throw new ApiError(409, `You already have a category named "${name}".`);
      throw err;
    }
  })
);

// PUT /api/categories/:id
router.put(
  '/:id',
  validate([idRule, ...fieldRules(true)]),
  asyncHandler(async (req, res) => {
    const category = await findOwned(req.user._id, req.params.id);
    const { name, color, monthlyBudget } = req.body;
    if (name !== undefined) {
      if (category.name === UNCATEGORIZED && name !== UNCATEGORIZED) throw new ApiError(400, 'The Uncategorized category cannot be renamed.');
      category.name = name;
    }
    if (color !== undefined) category.color = color;
    if (monthlyBudget !== undefined) category.monthlyBudget = monthlyBudget;
    try {
      await category.save();
    } catch (err) {
      if (err.code === 11000) throw new ApiError(409, `You already have a category named "${name}".`);
      throw err;
    }
    res.json({ category });
  })
);

// DELETE /api/categories/:id  -> its expenses move to "Uncategorized" (never deleted)
router.delete(
  '/:id',
  validate([idRule]),
  asyncHandler(async (req, res) => {
    const category = await findOwned(req.user._id, req.params.id);
    if (category.name === UNCATEGORIZED) throw new ApiError(400, 'The Uncategorized category cannot be deleted.');

    let fallback = await Category.findOne({ userId: req.user._id, name: UNCATEGORIZED });
    if (!fallback) fallback = await Category.create({ userId: req.user._id, name: UNCATEGORIZED, color: '#95A5A6' });

    const moved = await Expense.updateMany({ userId: req.user._id, categoryId: category._id }, { categoryId: fallback._id });
    await category.deleteOne();
    res.json({ message: 'Category deleted.', movedExpenses: moved.modifiedCount });
  })
);

module.exports = router;
