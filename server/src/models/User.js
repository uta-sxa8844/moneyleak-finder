const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 100 },
    passwordHash: { type: String, required: true },
    homeCurrency: { type: String, default: 'USD', uppercase: true, match: /^[A-Z]{3}$/ },
  },
  { timestamps: true }
);

// Never send the password hash to the client.
userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    delete ret.passwordHash;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
