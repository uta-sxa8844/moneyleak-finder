# 💧 MoneyLeak Finder

**A personal expense tracker that helps you find where your money is leaking.**

CSCE 3420 – Internet Programming · University of North Texas · Fall 2026
Student: Sulav Adhikari (individual project, instructor approved) · Instructor: Sayed Khushal Shah

- **Live app:** _add Render URL here after deployment_
- **Demo account:** `demo@moneyleak.app` / `Demo1234`
- **Repository:** https://github.com/uta-sxa8844/moneyleak-finder

---

## What it does

MoneyLeak Finder is a full-stack web application where users record their spending, organize it into categories with monthly budgets, and see where their money goes.

| Feature | Details |
|---|---|
| Accounts | Register, log in, log out. Passwords hashed with bcrypt; sessions use JWT. Every query is scoped to the logged-in user. |
| Expenses (CRUD) | Add, view, edit, delete expenses (amount, currency, date, category, payment method, description, notes). Validated in the browser **and** on the server. |
| Categories & budgets | 11 default categories per user; add, rename, recolor, delete; optional monthly budget with green / amber (90 %) / red (over) progress bars. Deleting a category moves its expenses to "Uncategorized". |
| Search & filters | Keyword search, category, date range, amount range, payment method, 4 sort orders, pagination, filtered total. Filters are kept in the URL. |
| Dashboard | Month total, budget, remaining, change vs. last month, doughnut chart by category, 6-month bar chart, budget list, recent expenses, month switcher. |
| **Leak Finder** | Finds purchases repeated 3+ times in a month (coffee, delivery, rides…) with a yearly estimate, plus the total of all purchases under $20. |
| Multi-currency | Expenses can be entered in 30+ currencies. The server converts them with the **Frankfurter exchange-rate API** for the expense date and stores the rate, so totals never change later. If the API is down, the user can type the rate manually. |
| Reports | Any date range (with presets): totals, category doughnut + table, monthly bars, payment-method bars, largest expenses. |
| Export | Download the current (filtered) expense list as CSV. |
| Settings | Change name, home currency (before any expenses exist), password. |
| Responsive & accessible | Works on phones (slide-out menu, tables become cards), labelled inputs, keyboard focus styles, ARIA roles for dialogs/alerts/progress bars, skip link. |

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, React Router 6, Chart.js 4 (react-chartjs-2), Vite 5, plain CSS |
| Backend | Node.js 18+, Express 4, express-validator, bcryptjs, jsonwebtoken, helmet, cors |
| Database | MongoDB Atlas (free M0 cluster) with Mongoose 8 |
| External API | [Frankfurter](https://frankfurter.dev) exchange rates (free, no key) |
| Testing | Jest + Supertest (23 automated API tests) |
| Hosting | Render (one web service serves both the API and the built React app) |

## Project structure

```
moneyleak-finder/
├── package.json            # root scripts (dev, build, start, seed, test)
├── client/                 # React frontend (Vite)
│   ├── index.html
│   ├── vite.config.js      # dev proxy: /api -> http://localhost:4000
│   └── src/
│       ├── api.js          # fetch wrapper: token, errors, auto-logout on 401
│       ├── context/AuthContext.jsx
│       ├── components/     # Layout, ExpenseForm, charts, UI pieces
│       ├── pages/          # Auth, Dashboard, Expenses, ExpenseForm, Categories, Reports, Settings
│       └── utils/          # money/date formatting, constants
└── server/                 # Express REST API
    ├── .env.example        # copy to .env (never commit .env)
    ├── src/
    │   ├── app.js          # Express app, routes, static React build
    │   ├── server.js       # entry point: connect DB, listen
    │   ├── models/         # User, Category, Expense (Mongoose)
    │   ├── routes/         # auth, users, categories, expenses, reports, rates
    │   ├── middleware/     # requireAuth (JWT), validate, errorHandler
    │   ├── services/rates.js  # Frankfurter API client with timeout + cache
    │   └── seed.js         # creates the demo account with 6 months of data
    └── tests/api.test.js   # Jest + Supertest
```

---

## Running it locally

### 1. Prerequisites
- **Node.js 18.17 or newer** (`node -v`)
- A **MongoDB Atlas** account (free) – or any MongoDB connection string

### 2. Get the code
```bash
git clone https://github.com/uta-sxa8844/moneyleak-finder.git
cd moneyleak-finder
```

### 3. Configure the database
1. In MongoDB Atlas create a free cluster, a database user, and allow network access (`0.0.0.0/0` for testing).
2. Copy the example settings file and fill it in:
   ```bash
   cp server/.env.example server/.env
   ```
   | Variable | Value |
   |---|---|
   | `MONGODB_URI` | Atlas connection string with database name `moneyleak`, e.g. `mongodb+srv://USER:PASS@cluster.xxxxx.mongodb.net/moneyleak?retryWrites=true&w=majority` |
   | `MONGODB_URI_TEST` | Same, but database `moneyleak_test` (used only by tests, wiped each run) |
   | `JWT_SECRET` | Any long random string: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
   | `JWT_EXPIRES_IN` | `7d` |
   | `PORT` | `4000` (port 5000 is used by AirPlay on macOS) |

### 4. Install, seed, run
```bash
npm run install:all      # installs server and client packages
npm run seed             # creates demo@moneyleak.app / Demo1234 with ~6 months of expenses
```
Open **two terminals** in the project folder:
```bash
npm run dev:server       # API on http://localhost:4000
npm run dev:client       # React app on http://localhost:5173
```
Open **http://localhost:5173** and log in with the demo account, or create your own.

### 5. Run the tests
```bash
npm test
```
Expected: `Tests: 23 passed, 23 total`. The exchange-rate API is mocked in tests, so they don't need internet access to Frankfurter.

### 6. Production build (what Render runs)
```bash
npm run build    # installs everything and builds client/dist
npm start        # Express serves the API and the built React app on PORT
```
Then open http://localhost:4000.

---

## Deployment (Render)

One **Web Service** connected to this GitHub repo:

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Start command | `npm start` |
| Environment variables | `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`, `NODE_VERSION=20` |

Atlas network access must allow `0.0.0.0/0` because Render's outgoing IPs change. The free Render plan sleeps after inactivity, so the first request can take ~30–50 seconds.

---

## REST API

All routes are under `/api` and return JSON. Everything except `/auth/*` and `/health` requires the header `Authorization: Bearer <token>`.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/register` | `{ name, email, password, homeCurrency? }` → `{ token, user }` |
| POST | `/api/auth/login` | `{ email, password }` → `{ token, user }` |
| GET | `/api/users/me` | Current user |
| PUT | `/api/users/me` | `{ name?, homeCurrency? }` |
| PUT | `/api/users/me/password` | `{ currentPassword, newPassword }` |
| GET | `/api/categories` | User's categories with expense counts |
| POST | `/api/categories` | `{ name, color?, monthlyBudget? }` |
| PUT | `/api/categories/:id` | Update name / color / budget |
| DELETE | `/api/categories/:id` | Delete; expenses move to "Uncategorized" |
| GET | `/api/expenses` | Query: `q, category, from, to, min, max, payment, sort, page, limit` → `{ items, total, pages, totalAmount }` |
| GET | `/api/expenses/:id` | One expense |
| POST | `/api/expenses` | `{ amount, currency?, date, categoryId, description?, paymentMethod?, notes?, exchangeRate? }` |
| PUT | `/api/expenses/:id` | Any subset of the fields above |
| DELETE | `/api/expenses/:id` | Delete |
| GET | `/api/reports/summary?month=YYYY-MM` | Dashboard data: totals, by category with budget status, 6-month trend, recent, leaks |
| GET | `/api/reports/range?from=YYYY-MM-DD&to=YYYY-MM-DD` | Reports page data |
| GET | `/api/rates?from=EUR&to=USD&date=YYYY-MM-DD` | Exchange rate (server-side proxy to Frankfurter, cached) |

**Errors** always look like `{ "message": "...", "errors": [{ "field": "amount", "message": "..." }] }` with status 400 (validation), 401 (not logged in), 404 (not found or not yours), 409 (duplicate), 502 (exchange-rate API unavailable) or 500.

## Data model (MongoDB)

- **users** – `name, email (unique), passwordHash, homeCurrency, createdAt, updatedAt`
- **categories** – `userId → users, name (unique per user, case-insensitive), color, monthlyBudget|null`
- **expenses** – `userId → users, categoryId → categories, amount, currency, exchangeRate, amountHome, date, description, paymentMethod, notes, createdAt, updatedAt`
  Indexes: `{ userId, date }`, `{ userId, categoryId, date }`

## Security notes

- Passwords hashed with bcrypt (10 rounds); hashes are never returned by the API.
- JWT signed with a server secret, expires after 7 days; invalid/expired tokens log the user out.
- Every category/expense query includes `userId`, so users can never read or change another user's data (covered by tests).
- All input validated server-side with express-validator (and again by Mongoose schemas); search text is regex-escaped.
- `helmet` security headers, 100 kb JSON body limit, generic 500 messages (details only in server logs).
- Secrets live in `server/.env`, which is git-ignored. Only `.env.example` is committed.
- `npm audit` reports advisories in Vite's **development** server only; they do not affect the production build.

## Known limitations

- Home currency can only be changed before the first expense (stored totals are in the home currency).
- Free hosting tiers: Render cold starts; Atlas M0 has a 512 MB limit.
- No password-reset email (would need an email service).

## Acknowledgements

Built with open-source libraries: React, React Router, Chart.js, react-chartjs-2, Vite, Express, Mongoose, express-validator, bcryptjs, jsonwebtoken, helmet, cors, dotenv, Jest, Supertest. Exchange rates from the Frankfurter API (data from the European Central Bank and other central banks). Development was assisted by an AI coding assistant (Claude); all code was reviewed, run, and tested by the author.
