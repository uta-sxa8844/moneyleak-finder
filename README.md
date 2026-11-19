# MoneyLeak Finder

**A personal expense tracker that helps you find where your money is leaking.**

CSCE 3420 – Internet Programming · University of North Texas · Fall 2026
Instructor: Sayed Khushal Shah

## About

MoneyLeak Finder is a dynamic web application for tracking personal expenses. Users can create an account, add, edit and delete expenses, organize them into categories with monthly budgets, search and filter their spending, and see dashboards with charts that show where their money goes. Expenses entered in a foreign currency are converted to the user's home currency with the Frankfurter exchange-rate API.

## Core Features

- User registration and login 
- Expense CRUD with client- and server-side validation
- Categories and monthly budgets with over-budget warnings
- Search, filter, sort and pagination
- Dashboard and reports with charts
- Multi-currency entry via the Frankfurter API

## Tech Stack

| Layer      | Technology                                |
|------------|-------------------------------------------|
| Frontend   | React (Vite), React Router, Chart.js      |
| Backend    | Node.js, Express.js                       |
| Database   | MongoDB Atlas with Mongoose               |
| External API | Frankfurter (exchange rates)            |
| Hosting    | Render                                    |
| Testing    | Jest, Supertest, Postman                  |

## Planned Project Structure

```
moneyleak-finder/
├── client/   # React front end
├── server/   # Express REST API (models, routes, middleware, tests)
├── docs/     # Proposal, diagrams, final report
└── README.md
```

## Status

- [x] Project proposal
- [ ] Stage 1 – Setup and database
- [ ] Stage 2 – Authentication and core API
- [ ] Stage 3 – Front-end views
- [ ] Stage 4 – Dashboard, reports, currency API
- [ ] Stage 5 – Testing, deployment, documentation

## Setup

Setup instructions will be added once development begins.
