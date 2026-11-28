// Exchange rates from the free Frankfurter API (no API key needed).
// Called only from the server, with a timeout and an in-memory cache.
const { ApiError, toDateString } = require('../utils/helpers');

const V2 = process.env.FX_API_V2 || 'https://api.frankfurter.dev/v2';
const V1 = process.env.FX_API_V1 || 'https://api.frankfurter.dev/v1';
const TIMEOUT_MS = 6000;
const TODAY_TTL_MS = 6 * 60 * 60 * 1000; // today's rate can change, so refresh every 6 hours

const cache = new Map(); // key "EUR_USD_2026-11-18" -> { rate, fetchedAt }

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns how many `to` units one `from` unit was worth on `date` (YYYY-MM-DD).
 * Tries the v2 API first, then falls back to v1. Throws ApiError(502) if both fail.
 */
async function getRate(from, to, date) {
  from = String(from).toUpperCase();
  to = String(to).toUpperCase();
  if (from === to) return 1;

  const today = toDateString(new Date());
  const day = !date || date > today ? today : date;
  const key = `${from}_${to}_${day}`;
  const hit = cache.get(key);
  if (hit && (day !== today || Date.now() - hit.fetchedAt < TODAY_TTL_MS)) return hit.rate;

  let rate;
  try {
    const data = await fetchJson(`${V2}/rate/${from}/${to}?date=${day}`);
    rate = Number(data.rate);
  } catch {
    try {
      const path = day === today ? 'latest' : day;
      const data = await fetchJson(`${V1}/${path}?base=${from}&symbols=${to}`);
      rate = Number(data.rates && data.rates[to]);
    } catch {
      rate = NaN;
    }
  }

  if (!Number.isFinite(rate) || rate <= 0) {
    throw new ApiError(
      502,
      `Could not get the ${from} to ${to} exchange rate right now. Enter the rate manually or use your home currency.`
    );
  }
  cache.set(key, { rate, fetchedAt: Date.now() });
  return rate;
}

module.exports = { getRate };
