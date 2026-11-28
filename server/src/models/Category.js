const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 30 },
    color: { type: String, default: '#00853E', match: /^#[0-9A-Fa-f]{6}$/ },
    // Optional monthly spending limit in the user's home currency. null = no budget.
    monthlyBudget: { type: Number, min: 0, default: null },
  },
  { timestamps: true }
);

// A user cannot have two categories with the same name (case-insensitive).
categorySchema.index({ userId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

categorySchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Category', categorySchema);
