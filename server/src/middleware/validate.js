const { validationResult } = require('express-validator');

/**
 * Runs a list of express-validator rules, then either continues or
 * responds 400 with a list of { field, message } the frontend can show next to inputs.
 */
const validate = (rules) => async (req, res, next) => {
  for (const rule of rules) await rule.run(req);
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const errors = result.array({ onlyFirstError: true }).map((e) => ({ field: e.path, message: e.msg }));
  return res.status(400).json({ message: errors[0].message, errors });
};

module.exports = { validate };
