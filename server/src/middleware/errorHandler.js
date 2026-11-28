const { ApiError } = require('../utils/helpers');

/** Unknown /api routes. */
function notFound(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Central error handler: turns every error into a JSON response with a clear message.
 * Internal details are logged on the server but never sent to the browser.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong.';
  let errors = err.details;

  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON.';
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid id.';
  } else if (err.name === 'ValidationError') {
    status = 400;
    errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    message = errors[0]?.message || 'Validation failed.';
  } else if (err.code === 11000) {
    status = 409;
    message = 'That item already exists.';
  }

  if (status >= 500) {
    if (process.env.NODE_ENV !== 'test') console.error(err); // keep test output clean
    if (!(err instanceof ApiError)) message = 'Something went wrong on the server. Please try again.';
  }

  res.status(status).json({ message, ...(errors ? { errors } : {}) });
}

module.exports = { notFound, errorHandler };
