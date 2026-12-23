const express = require('express');
const {
  listAdminNotifications,
  markNotificationRead,
} = require('../controllers/notificationController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/', listAdminNotifications);
router.patch('/:id/read', markNotificationRead);

module.exports = router;
