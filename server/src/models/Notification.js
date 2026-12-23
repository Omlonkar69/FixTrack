const mongoose = require('mongoose');
const { NOTIFICATION_TYPES } = require('../utils/constants');

const notificationSchema = new mongoose.Schema({
  jobId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RepairJob',
  },
  ticketId: {
    type: String,
    trim: true,
  },
  recipientRole: {
    type: String,
    enum: ['CUSTOMER', 'ADMIN'],
    required: [true, 'Recipient role is required'],
  },
  recipientPhone: {
    type: String,
    trim: true,
  },
  message: {
    type: String,
    required: [true, 'Message is required'],
    trim: true,
  },
  type: {
    type: String,
    enum: NOTIFICATION_TYPES,
    default: 'PICKUP_REMINDER',
  },
  isRead: {
    type: Boolean,
    default: false,
  },
  sentAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Notification', notificationSchema);
