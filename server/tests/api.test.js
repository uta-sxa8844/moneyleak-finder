// Automated API tests (Jest + Supertest) against a separate test database.
// Run:  npm test      (needs MONGODB_URI_TEST in server/.env)
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

// The currency API is replaced with a fake so tests don't depend on the internet.
jest.mock('../src/services/rates', () => ({
  getRate: jest.fn(async (from, to) => {
    if (from === to) return 1;
    if (from === 'EUR' && to === 'USD') return 1.1;
    const { ApiError } = require('../src/utils/helpers');
    throw new ApiError(502, 'Could not get the exchange rate right now.');
  }),
}));

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const { toDateString } = require('../src/utils/helpers');

const TEST_URI = process.env.MONGODB_URI_TEST;
const d = TEST_URI ? describe : describe.skip;
if (!TEST_URI) console.warn('MONGODB_URI_TEST is not set - skipping API tests.');

const today = toDateString(new Date());
const thisMonth = today.slice(0, 7);

d('MoneyLeak Finder API', () => {
  let tokenA;
  let tokenB;
  let foodId;
  let expenseId;

  beforeAll(async () => {
    await mongoose.connect(TEST_URI);
    await mongoose.connection.db.dropDatabase();
  });

  afterAll(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  const auth = (t) => ({ Authorization: `Bearer ${t}` });

  // ---------- Authentication ----------
  test('register rejects a weak password', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'a@test.com', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('password');
  });

  test('register rejects an invalid email', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'not-an-email', password: 'Password1' });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('email');
  });

  test('register creates an account with default categories', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Alice', email: 'alice@test.com', password: 'Password1' });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.passwordHash).toBeUndefined();
    tokenA = res.body.token;

    const cats = await request(app).get('/api/categories').set(auth(tokenA));
    expect(cats.status).toBe(200);
    expect(cats.body.categories.length).toBeGreaterThanOrEqual(10);
    foodId = cats.body.categories.find((c) => c.name === 'Food & Dining').id;
  });

  test('register rejects a duplicate email', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Alice2', email: 'ALICE@test.com', password: 'Password1' });
    expect(res.status).toBe(409);
  });

  test('login fails with the wrong password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'alice@test.com', password: 'Wrong1234' });
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/invalid email or password/i);
  });

  test('login succeeds with the right password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'alice@test.com', password: 'Password1' });
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe('Alice');
  });

  test('protected routes require a token', async () => {
    expect((await request(app).get('/api/expenses')).status).toBe(401);
    expect((await request(app).get('/api/expenses').set(auth('bad.token.value'))).status).toBe(401);
  });

  // ---------- Expenses ----------
  test('create expense rejects a negative amount', async () => {
    const res = await request(app).post('/api/expenses').set(auth(tokenA)).send({ amount: -5, date: today, categoryId: foodId });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('amount');
  });

  test('create expense rejects a future date', async () => {
    const res = await request(app).post('/api/expenses').set(auth(tokenA)).send({ amount: 5, date: '2099-01-01', categoryId: foodId });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('date');
  });

  test('create expense works with valid input', async () => {
    const res = await request(app)
      .post('/api/expenses')
      .set(auth(tokenA))
      .send({ amount: 12.5, date: today, categoryId: foodId, description: 'Starbucks', paymentMethod: 'Debit card' });
    expect(res.status).toBe(201);
    expect(res.body.expense.amountHome).toBe(12.5);
    expect(res.body.expense.category.name).toBe('Food & Dining');
    expenseId = res.body.expense.id;
  });

  test('foreign currency is converted to the home currency', async () => {
    const res = await request(app)
      .post('/api/expenses')
      .set(auth(tokenA))
      .send({ amount: 100, currency: 'EUR', date: today, categoryId: foodId, description: 'Dinner in Paris' });
    expect(res.status).toBe(201);
    expect(res.body.expense.exchangeRate).toBe(1.1);
    expect(res.body.expense.amountHome).toBe(110);
  });

  test('a failed rate lookup returns a clear 502 error', async () => {
    const res = await request(app).post('/api/expenses').set(auth(tokenA)).send({ amount: 10, currency: 'JPY', date: today, categoryId: foodId });
    expect(res.status).toBe(502);
    expect(res.body.message).toMatch(/exchange rate/i);
  });

  test('a manually entered rate is used when given', async () => {
    const res = await request(app)
      .post('/api/expenses')
      .set(auth(tokenA))
      .send({ amount: 1000, currency: 'JPY', exchangeRate: 0.0066, date: today, categoryId: foodId, description: 'Ramen' });
    expect(res.status).toBe(201);
    expect(res.body.expense.amountHome).toBe(6.6);
  });

  test('list supports search and returns the filtered total', async () => {
    const res = await request(app).get('/api/expenses?q=starbucks').set(auth(tokenA));
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.totalAmount).toBe(12.5);
  });

  test('list supports amount filter and sorting', async () => {
    const res = await request(app).get('/api/expenses?min=10&sort=amount_desc').set(auth(tokenA));
    expect(res.status).toBe(200);
    expect(res.body.items.map((e) => e.amountHome)).toEqual([110, 12.5]);
  });

  test('update expense changes the amount', async () => {
    const res = await request(app).put(`/api/expenses/${expenseId}`).set(auth(tokenA)).send({ amount: 6.75 });
    expect(res.status).toBe(200);
    expect(res.body.expense.amountHome).toBe(6.75);
  });

  // ---------- Privacy between users ----------
  test("a user cannot see or change another user's expense", async () => {
    const reg = await request(app).post('/api/auth/register').send({ name: 'Bob', email: 'bob@test.com', password: 'Password1' });
    tokenB = reg.body.token;
    expect((await request(app).get(`/api/expenses/${expenseId}`).set(auth(tokenB))).status).toBe(404);
    expect((await request(app).delete(`/api/expenses/${expenseId}`).set(auth(tokenB))).status).toBe(404);
    const list = await request(app).get('/api/expenses').set(auth(tokenB));
    expect(list.body.total).toBe(0);
  });

  test("a user cannot file an expense under another user's category", async () => {
    const res = await request(app).post('/api/expenses').set(auth(tokenB)).send({ amount: 5, date: today, categoryId: foodId });
    expect(res.status).toBe(400);
  });

  // ---------- Categories & budgets ----------
  test('category budget is saved and reported with status', async () => {
    const put = await request(app).put(`/api/categories/${foodId}`).set(auth(tokenA)).send({ monthlyBudget: 100 });
    expect(put.status).toBe(200);
    const sum = await request(app).get(`/api/reports/summary?month=${thisMonth}`).set(auth(tokenA));
    expect(sum.status).toBe(200);
    const food = sum.body.byCategory.find((c) => c.name === 'Food & Dining');
    expect(food.total).toBeCloseTo(6.75 + 110 + 6.6, 2);
    expect(food.status).toBe('over');
    expect(sum.body.overBudget).toContain('Food & Dining');
  });

  test('duplicate category names are rejected', async () => {
    const res = await request(app).post('/api/categories').set(auth(tokenA)).send({ name: 'food & dining' });
    expect(res.status).toBe(409);
  });

  test('deleting a category moves its expenses to Uncategorized', async () => {
    const res = await request(app).delete(`/api/categories/${foodId}`).set(auth(tokenA));
    expect(res.status).toBe(200);
    expect(res.body.movedExpenses).toBe(3);
    const e = await request(app).get(`/api/expenses/${expenseId}`).set(auth(tokenA));
    expect(e.body.expense.category.name).toBe('Uncategorized');
  });

  test('delete expense removes it', async () => {
    expect((await request(app).delete(`/api/expenses/${expenseId}`).set(auth(tokenA))).status).toBe(200);
    expect((await request(app).get(`/api/expenses/${expenseId}`).set(auth(tokenA))).status).toBe(404);
  });

  test('invalid ids and unknown routes return clean errors', async () => {
    expect((await request(app).get('/api/expenses/not-an-id').set(auth(tokenA))).status).toBe(400);
    expect((await request(app).get('/api/nothing-here')).status).toBe(404);
  });
});
