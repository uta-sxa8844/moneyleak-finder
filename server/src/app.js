// Builds the Express app (kept separate from server.js so tests can import it without starting a server).
const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');

const { requireAuth } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Security headers. "upgrade-insecure-requests" is turned off so the built app also works on http://localhost.
app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
if (process.env.CLIENT_ORIGIN) app.use(cors({ origin: process.env.CLIENT_ORIGIN }));
app.use(express.json({ limit: '100kb' }));

// ---- API ----
app.get('/api/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', requireAuth, require('./routes/users'));
app.use('/api/categories', requireAuth, require('./routes/categories'));
app.use('/api/expenses', requireAuth, require('./routes/expenses'));
app.use('/api/reports', requireAuth, require('./routes/reports'));
app.use('/api/rates', requireAuth, require('./routes/rates'));
app.use('/api', notFound);

// ---- React app (production build) ----
// After "npm run build", the same server also serves the frontend, so only one service is deployed.
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  // Any non-API URL (e.g. /dashboard) returns index.html and React Router shows the right page.
  app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use(errorHandler);

module.exports = app;
