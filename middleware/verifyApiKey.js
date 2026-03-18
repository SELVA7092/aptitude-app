// middleware/verifyApiKey.js
require('dotenv').config();

module.exports = function(req, res, next) {
  const secKey = req.body.sec_key || req.headers['x-api-key'];
  if (!secKey || secKey !== process.env.API_SECRET) {
    return res.status(401).json({ message: 'Unauthorized: Invalid sec_key' });
  }
  next();
};