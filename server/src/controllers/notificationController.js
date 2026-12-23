const Notification = require('../models/Notification');
const ApiError = require('../utils/apiError');
const { runDailyReminders } = require('../services/notificationService');

const listAdminNotifications = async (_req, res) => {
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ recipientRole: 'ADMIN' })
      .sort({ sentAt: -1 })
      .limit(100),
    Notification.countDocuments({
      recipientRole: 'ADMIN',
      isRead: false,
    }),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      notifications,
      unreadCount,
    },
  });
};

const markNotificationRead = async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipientRole: 'ADMIN' },
    { isRead: true },
    { returnDocument: 'after' }
  );

  if (!notification) {
    throw new ApiError(404, 'Notification not found.');
  }

  return res.status(200).json({
    success: true,
    data: notification,
  });
};

const triggerDailyReminders = async (_req, res) => {
  const summary = await runDailyReminders({ force: true });
  return res.status(200).json({
    success: true,
    data: summary,
  });
};

module.exports = {
  listAdminNotifications,
  markNotificationRead,
  triggerDailyReminders,
};
