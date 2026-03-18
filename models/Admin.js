const mongoose = require('mongoose');

const adminSchema = new mongoose.Schema({
  email: String,
  password1: String,
  password2: String,
  failedAttempts: { type: Number, default: 0 },
  lockUntil: Date,
});

module.exports = mongoose.model('Admin', adminSchema);