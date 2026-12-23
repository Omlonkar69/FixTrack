const express = require('express');
const { triggerDailyReminders } = require('../controllers/notificationController');
const { getAnalytics } = require('../controllers/analyticsController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/analytics', getAnalytics);
router.post('/run-reminders', triggerDailyReminders);

module.exports = router;
