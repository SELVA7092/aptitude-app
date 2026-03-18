const mongoose = require('mongoose');

const testSchema = new mongoose.Schema({
  username: String,
  testName: String,
  date: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Test', testSchema);