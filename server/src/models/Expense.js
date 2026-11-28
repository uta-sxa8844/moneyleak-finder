const mongoose = require('mongoose');
const { PAYMENT_METHODS } = require('../utils/defaults');

const expenseSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    // What the user actually paid, in the currency they paid in.
    amount: { type: Number, required: true, min: 0.01 },
    currency: { type: String, required: true, uppercase: true, match: /^[A-Z]{3}$/ },
    // Rate used to convert to the user's home currency on the expense date (1 if same currency).
    exchangeRate: { type: Number, required: true, min: 0, default: 1 },
    // amount * exchangeRate, stored so totals never change when rates move later.
    amountHome: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true },
    description: { type: String, trim: true, maxlength: 100, default: '' },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, default: 'Debit card' },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true }
);

// Most queries are "this user's expenses, newest first", optionally by category.
expenseSchema.index({ userId: 1, date: -1 });
expenseSchema.index({ userId: 1, categoryId: 1, date: -1 });

expenseSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Expense', expenseSchema);
