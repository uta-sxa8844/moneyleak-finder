// Creates a demo account with ~6 months of realistic expenses for the demo video and TA testing.
// Run:  npm run seed      (safe to run again: it deletes and recreates only the demo account)
//
//   Email:    demo@moneyleak.app
//   Password: Demo1234
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const User = require('./models/User');
const Category = require('./models/Category');
const Expense = require('./models/Expense');
const { DEFAULT_CATEGORIES } = require('./utils/defaults');
const { round2 } = require('./utils/helpers');

const DEMO_EMAIL = 'demo@moneyleak.app';
const DEMO_PASSWORD = 'Demo1234';

// Small deterministic random generator so the demo data is the same every time.
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const between = (min, max) => round2(min + rand() * (max - min));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

// Realistic budgets: most categories stay under, Food & Dining (the "leak") tends to go over.
const BUDGETS = {
  Housing: 700,
  'Food & Dining': 220,
  Groceries: 350,
  Transportation: 220,
  Subscriptions: 60,
  Entertainment: 100,
  Shopping: 150,
  Utilities: 140,
};

async function run() {
  await connectDB(process.env.MONGODB_URI);

  const old = await User.findOne({ email: DEMO_EMAIL });
  if (old) {
    await Promise.all([Expense.deleteMany({ userId: old._id }), Category.deleteMany({ userId: old._id })]);
    await old.deleteOne();
  }

  const user = await User.create({
    name: 'Demo Student',
    email: DEMO_EMAIL,
    passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10),
    homeCurrency: 'USD',
  });
  const cats = await Category.insertMany(
    DEFAULT_CATEGORIES.map((c) => ({ ...c, userId: user._id, monthlyBudget: BUDGETS[c.name] ?? null }))
  );
  const cat = Object.fromEntries(cats.map((c) => [c.name, c._id]));

  const expenses = [];
  const add = (date, categoryName, description, amount, paymentMethod = 'Debit card', extra = {}) => {
    expenses.push({
      userId: user._id,
      categoryId: cat[categoryName],
      date,
      description,
      amount: round2(amount),
      currency: 'USD',
      exchangeRate: 1,
      amountHome: round2(amount),
      paymentMethod,
      notes: '',
      ...extra,
    });
  };

  // Use the computer's local date so no demo expense lands "tomorrow" in the evening (UTC is ahead of US time).
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const start = new Date(Date.UTC(today.getFullYear(), today.getMonth() - 5, 1));

  for (let t = start.getTime(); t <= todayUtc; t += 24 * 60 * 60 * 1000) {
    const d = new Date(t);
    const day = d.getUTCDate();
    const dow = d.getUTCDay(); // 0 = Sunday
    const monthIndex = d.getUTCMonth() - start.getUTCMonth() + 12 * (d.getUTCFullYear() - start.getUTCFullYear());

    // Fixed monthly bills
    if (day === 1) add(d, 'Housing', 'Rent', 650, 'Bank transfer');
    if (day === 3) add(d, 'Subscriptions', 'Netflix', 15.49, 'Credit card');
    if (day === 5) add(d, 'Subscriptions', 'Spotify', 11.99, 'Credit card');
    if (day === 7) add(d, 'Health', 'Gym membership', 24.99, 'Debit card');
    if (day === 10) add(d, 'Utilities', 'Phone bill', between(38, 45), 'Credit card');
    if (day === 12) add(d, 'Utilities', 'Electricity', between(48, 85), 'Bank transfer');
    if (day === 15) add(d, 'Transportation', 'DCTA bus pass', 30, 'Debit card');
    if (day === 18 && monthIndex >= 3) add(d, 'Subscriptions', 'ChatGPT Plus', 20, 'Credit card'); // a new subscription "leak"

    // Groceries about once a week
    if (dow === 6) add(d, 'Groceries', pick(['Kroger', 'Walmart groceries', 'Aldi']), between(35, 95));

    // The leaks: coffee, food delivery and rides add up quietly (and grow over time)
    if ([1, 2, 3, 4, 5].includes(dow) && rand() < 0.45 + monthIndex * 0.04) add(d, 'Food & Dining', 'Starbucks', between(4.5, 7.25), 'Mobile payment');
    if ((dow === 5 || dow === 6 || dow === 0) && rand() < 0.4 + monthIndex * 0.05) add(d, 'Food & Dining', 'DoorDash', between(18, 34), 'Credit card');
    if (rand() < 0.12 + monthIndex * 0.02) add(d, 'Transportation', 'Uber', between(9, 24), 'Credit card');
    if (dow === 3 && rand() < 0.5) add(d, 'Food & Dining', 'Chipotle', between(10.5, 14), 'Debit card');

    // Occasional spending
    if (rand() < 0.05) add(d, 'Shopping', pick(['Amazon', 'Target', 'Best Buy', 'Old Navy']), between(15, 80), 'Credit card');
    if (rand() < 0.04) add(d, 'Entertainment', pick(['Movie tickets', 'Concert', 'Steam game', 'Bowling']), between(12, 45), 'Credit card');
    if (rand() < 0.03) add(d, 'Transportation', 'Gas', between(30, 48));
    if (day === 20 && monthIndex === 2) add(d, 'Education', 'Textbook - CSCE 3420', 89.99, 'Credit card');
    if (day === 25 && monthIndex === 4) add(d, 'Health', 'Pharmacy', 18.45);
  }

  // A foreign-currency expense to show the conversion feature (rate stored with the expense)
  const trip = new Date(Date.UTC(today.getFullYear(), today.getMonth() - 2, 14));
  add(trip, 'Food & Dining', 'Dinner in Paris', 42.5 * 1.08, 'Credit card', {
    amount: 42.5,
    currency: 'EUR',
    exchangeRate: 1.08,
    amountHome: round2(42.5 * 1.08),
    notes: 'Example of a foreign-currency expense',
  });

  await Expense.insertMany(expenses);
  console.log(`Demo account ready: ${DEMO_EMAIL} / ${DEMO_PASSWORD}  (${expenses.length} expenses)`);
}

run()
  .catch((err) => {
    console.error('Seeding failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
