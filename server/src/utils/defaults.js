// Default categories created for every new account.
const DEFAULT_CATEGORIES = [
  { name: 'Housing', color: '#00853E' },
  { name: 'Food & Dining', color: '#E67E22' },
  { name: 'Groceries', color: '#27AE60' },
  { name: 'Transportation', color: '#2980B9' },
  { name: 'Subscriptions', color: '#8E44AD' },
  { name: 'Entertainment', color: '#E84393' },
  { name: 'Shopping', color: '#D35400' },
  { name: 'Education', color: '#16A085' },
  { name: 'Health', color: '#C0392B' },
  { name: 'Utilities', color: '#7F8C8D' },
  { name: 'Uncategorized', color: '#95A5A6' },
];

const UNCATEGORIZED = 'Uncategorized';

const PAYMENT_METHODS = ['Cash', 'Debit card', 'Credit card', 'Bank transfer', 'Mobile payment', 'Other'];

module.exports = { DEFAULT_CATEGORIES, UNCATEGORIZED, PAYMENT_METHODS };
