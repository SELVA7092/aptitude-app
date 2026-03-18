require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const geoip = require('geoip-lite');
const cookieParser = require('cookie-parser');
const path = require('path');

const Activity = require('./models/Activity');
const Test = require('./models/Test');
const Admin = require('./models/Admin');

const verifyApiKey = require('./middleware/verifyApiKey');
const adminAuth = require('./middleware/auth');
const getDateFilter = require('./utils/dateFilter');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ----------------- MongoDB -----------------
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch(err => console.error(err));

// Ensure admin exists
async function ensureAdmin() {
  const admin = await Admin.findOne({ email: process.env.ADMIN_EMAIL });
  if (!admin) {
    const hashed1 = await bcrypt.hash(process.env.ADMIN_PASSWORD1, 10);
    const hashed2 = await bcrypt.hash(process.env.ADMIN_PASSWORD2, 10);
    await Admin.create({ email: process.env.ADMIN_EMAIL, password1: hashed1, password2: hashed2 });
    console.log("Admin account created");
  }
}
ensureAdmin();

// ----------------- APIs -----------------

// Track user activity
app.post('/api/user/activity', verifyApiKey, async (req, res) => {
  const { username } = req.body;
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
  const geo = geoip.lookup(ip);
  const country = geo ? geo.country : 'Unknown';

  // Each device/activity is separate → create a new document
  await Activity.create({
    username,
    country,
    lastActive: new Date()
  });

  res.json({ message: "Activity tracked" });
});

// Record test completion
app.post('/api/test/complete', verifyApiKey, async (req, res) => {
  const { username, testName } = req.body;
  await Test.create({ username, testName });
  res.json({ message: "Test recorded" });
});

// ----------------- Admin Login -----------------
app.get('/login', (req, res) => res.render('login', { error: null }));

app.post('/login', async (req, res) => {
  const { email, password1, password2 } = req.body;
  const admin = await Admin.findOne({ email });
  if (!admin) return res.render('login', { error: "Invalid login" });

  const p1 = await bcrypt.compare(password1, admin.password1);
  const p2 = await bcrypt.compare(password2, admin.password2);
  if (!p1 || !p2) return res.render('login', { error: "Invalid login" });

  const token = jwt.sign({ id: admin._id, isAdmin: true }, process.env.JWT_SECRET);
  res.cookie('token', token, { httpOnly: true, secure: false, sameSite: 'strict' });
  res.redirect('/dashboard');
});

// ----------------- Dashboard -----------------
app.get('/dashboard', adminAuth, async (req, res) => {
  try {
    const { start, end, range } = req.query;
    let filter = {};

    // Date range filter
    if (start && end) {
      filter.lastActive = { $gte: new Date(start), $lte: new Date(end) };
    } else {
      filter = getDateFilter(range) || {};
      if (!filter.lastActive) {
        const today = new Date();
        today.setHours(0,0,0,0);
        filter.lastActive = { $gte: today };
      }
    }

    const users = await Activity.find(filter).sort({ lastActive: -1 }).lean();

    // Live users in last 2 minutes (count all entries)
    const now = new Date();
    const liveUsers = users.filter(u => (now - new Date(u.lastActive)) / 1000 / 60 <= 2).length;

    // Daily usage aggregation
    const dailyUsage = await Activity.aggregate([
      { $match: filter },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$lastActive" } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]);

    // Users by country aggregation
    const countries = await Activity.aggregate([
      { $match: filter },
      { $group: { _id: "$country", count: { $sum: 1 } } }
    ]);

    res.render('dashboard', {
      users,
      liveUsers,
      dailyUsage,
      countries,
      start: start || '',
      end: end || '',
      range: range || 'today'
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// ----------------- Test Completions Dashboard -----------------
app.get('/dashboard/tests', adminAuth, async (req, res) => {
  try {
    const tests = await Test.find().sort({ createdAt: -1 }).lean();

    const dailyTests = await Test.aggregate([
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]);

    const testsByType = await Test.aggregate([
      { $group: { _id: "$testName", count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    res.render('testsDashboard', {
      tests,
      dailyTests,
      testsByType,
      range: req.query.range || 'all'
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// ----------------- Logout -----------------
app.get('/logout', (req, res) => {
  res.clearCookie('token');
  res.redirect('/login');
});

// ----------------- Start Server -----------------
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

// ---------------- Delete Data ----------------
app.post('/dashboard/delete', adminAuth, async (req, res) => {
  try {
    const { type, range } = req.body;

    if (!['activity','test'].includes(type)) 
        return res.status(400).send("Invalid type");

    // Pass type to getDateFilter so it picks correct field
    const filter = getDateFilter(range, type);

    let result;
    if (type === 'activity') result = await Activity.deleteMany(filter);
    else if (type === 'test') result = await Test.deleteMany(filter);


    // Redirect back to the same dashboard page
    if (type === 'activity') res.redirect('/dashboard');
    else if (type === 'test') res.redirect('/dashboard/tests');

  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});