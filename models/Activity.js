const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema({
  username: String,
  country: String,
  lastActive: Date,
  date: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Activity', activitySchema);