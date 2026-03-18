// utils/dateFilter.js

module.exports = function getDateFilter(range, type = 'activity') {
  const filter = {};
  if (!range) return filter;

  const now = new Date();
  let start, end;

  switch(range) {
    case 'today':
      start = new Date();
      start.setHours(0,0,0,0);
      end = new Date();
      end.setHours(23,59,59,999);
      break;

    case 'yesterday':
      start = new Date();
      start.setDate(start.getDate() - 1);
      start.setHours(0,0,0,0);
      end = new Date();
      end.setDate(end.getDate() - 1);
      end.setHours(23,59,59,999);
      break;

    case '7days':
      start = new Date();
      start.setDate(now.getDate() - 6);
      start.setHours(0,0,0,0);
      end = now;
      break;

    case '1month':
      start = new Date();
      start.setMonth(now.getMonth() - 1);
      start.setHours(0,0,0,0);
      end = now;
      break;

    case '1year':
      start = new Date();
      start.setFullYear(now.getFullYear() - 1);
      start.setHours(0,0,0,0);
      end = now;
      break;

    default:
      return filter;
  }

  // Assign correct field based on type
  const dateField = type === 'test' ? 'createdAt' : 'lastActive';
  filter[dateField] = { $gte: start, $lte: end };

  return filter;
};