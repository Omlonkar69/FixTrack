const mongoose = require('mongoose');
const {
  JOB_STATUSES,
  PAYMENT_STATUSES,
  PAYMENT_METHODS,
  APPROVAL_DECISIONS,
  DEVICE_CATEGORIES,
  PHONE_REGEX,
} = require('../utils/constants');

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: JOB_STATUSES,
      required: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const customerApprovalSchema = new mongoose.Schema(
  {
    decision: {
      type: String,
      enum: APPROVAL_DECISIONS,
      default: 'PENDING',
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    source: {
      type: String,
      enum: ['ONLINE', 'SHOP_RECORDED'],
      default: 'ONLINE',
    },
    respondedAt: {
      type: Date,
    },
  },
  { _id: false }
);

const feedbackSchema = new mongoose.Schema(
  {
    rating: {
      type: Number,
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating cannot exceed 5'],
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    submittedAt: {
      type: Date,
    },
  },
  { _id: false }
);

const repairJobSchema = new mongoose.Schema(
  {
    ticketId: {
      type: String,
      required: [true, 'Ticket ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    devicePhotoUrl: {
      type: String,
      required: [true, 'Device photo URL is required'],
      trim: true,
    },
    customerName: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
    },
    customerPhone: {
      type: String,
      required: [true, 'Customer phone is required'],
      trim: true,
      match: [PHONE_REGEX, 'Mobile number must be strictly 10 digits'],
    },
    deviceName: {
      type: String,
      required: [true, 'Device name is required'],
      trim: true,
    },
    deviceCategory: {
      type: String,
      enum: DEVICE_CATEGORIES,
      default: 'Other',
    },
    reportedIssue: {
      type: String,
      required: [true, 'Reported issue is required'],
      trim: true,
    },
    accessoriesLeft: {
      type: [String],
      default: [],
    },
    registeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Registered by user is required'],
    },
    isAcknowledgedByAdmin: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['COLLECTION', 'CHECKUP', 'REPAIRING', 'PICKUP', 'DELIVERED'],
      default: 'COLLECTION',
    },
    repairOutcome: {
      type: String,
      enum: ['PENDING', 'REPAIRED', 'DECLINED'],
      default: 'PENDING',
    },
    diagnosedIssue: {
      type: String,
      trim: true,
    },
    waitingForParts: {
      type: Boolean,
      default: false,
    },
    partNeeded: {
      type: String,
      trim: true,
    },
    estimatedCompletionDate: {
      type: Date,
    },
    partCost: {
      type: Number,
      default: 0,
      min: [0, 'Part cost cannot be negative'],
    },
    laborCost: {
      type: Number,
      default: 0,
      min: [0, 'Labor cost cannot be negative'],
    },
    totalQuote: {
      type: Number,
      default: 0,
      min: [0, 'Total quote cannot be negative'],
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'UNPAID',
    },
    paymentMethod: {
      type: String,
      enum: [...PAYMENT_METHODS, null],
      default: null,
    },
    paidAt: {
      type: Date,
    },
    customerApproval: {
      type: customerApprovalSchema,
      default: () => ({ decision: 'PENDING', note: '', source: 'ONLINE' }),
    },
    feedback: {
      type: feedbackSchema,
    },
    readyAt: {
      type: Date,
    },
    pickupDeadline: {
      type: Date,
    },
    isPolicyExpired: {
      type: Boolean,
      default: false,
    },
    lastReminderSentAt: {
      type: Date,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

repairJobSchema.pre('save', function calculateTotalQuote() {
  const partCost = Number(this.partCost) || 0;
  const laborCost = Number(this.laborCost) || 0;
  this.totalQuote = Math.round((partCost + laborCost) * 100) / 100;
});

module.exports = mongoose.model('RepairJob', repairJobSchema);
