// Small shared helpers used across the API.

/** An error with an HTTP status code. Thrown in routes, handled in errorHandler. */
class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Wraps an async route so rejected promises reach the error handler (Express 4). */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Round money to 2 decimals without floating-point surprises (1.005 -> 1.01). */
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Escape user text so it can be used safely inside a RegExp (prevents regex injection). */
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Dates are stored as UTC midnight of the calendar day the user picked,
 * so "2026-11-18" is the same day for every user regardless of time zone.
 */
const toUtcDate = (yyyyMmDd) => new Date(`${String(yyyyMmDd).slice(0, 10)}T00:00:00.000Z`);
const toDateString = (date) => new Date(date).toISOString().slice(0, 10);

/** Returns [start, endExclusive) for a "YYYY-MM" month in UTC. */
function monthRange(yyyyMm) {
  const [y, m] = yyyyMm.split('-').map(Number);
  return [new Date(Date.UTC(y, m - 1, 1)), new Date(Date.UTC(y, m, 1))];
}

/** "YYYY-MM" for a date, optionally shifted by a number of months. */
function monthKey(date = new Date(), shift = 0) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + shift, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

module.exports = { ApiError, asyncHandler, round2, escapeRegex, toUtcDate, toDateString, monthRange, monthKey };
