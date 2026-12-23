const { z } = require('zod');
const {
  JOB_STATUSES,
  PAYMENT_STATUSES,
  PAYMENT_METHODS,
  DEVICE_CATEGORIES,
  PHONE_REGEX,
} = require('../utils/constants');

const phoneSchema = z.preprocess((value) => {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) ? String(value) : value;
  }
  if (typeof value === 'string') {
    return value.trim();
  }
  return value;
}, z.string({ error: 'Mobile number is required.' }).regex(PHONE_REGEX, 'Mobile number must be strictly 10 digits (numbers only, no spaces or symbols).'));

const parseAccessories = (value) => {
  if (value === undefined || value === null || value === '') {
    return [];
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim() : String(item).trim()))
      .filter(Boolean);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return [];
    }

    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .map((item) => (typeof item === 'string' ? item.trim() : String(item).trim()))
            .filter(Boolean);
        }
      } catch {
        // Fall through to comma-separated parsing
      }
    }

    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return value;
};

const optionalDateField = z.preprocess((value) => {
  if (value === '' || value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  return value;
}, z.union([
  z.null(),
  z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'estimatedCompletionDate must be a valid date.',
  }),
  z.date(),
]).optional());

const createJobSchema = z.object({
  customerName: z.string({ error: 'Customer name is required.' }).trim().min(1, 'Customer name is required.').max(120),
  customerPhone: phoneSchema,
  deviceName: z.string({ error: 'Device name is required.' }).trim().min(1, 'Device name is required.').max(160),
  deviceCategory: z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? undefined : val),
    z.enum(DEVICE_CATEGORIES, {
      error: `Device category must be one of: ${DEVICE_CATEGORIES.join(', ')}.`,
    }).optional()
  ),
  reportedIssue: z.string({ error: 'Reported issue is required.' }).trim().min(1, 'Reported issue is required.').max(1000),
  accessoriesLeft: z.preprocess(parseAccessories, z.array(z.string().max(100)).default([])),
});

const updateQuoteSchema = z
  .object({
    diagnosedIssue: z.string().trim().max(1000).optional(),
    deviceCategory: z.enum(DEVICE_CATEGORIES).optional(),
    partCost: z.coerce.number().finite().min(0, 'Part cost cannot be negative.').optional(),
    laborCost: z.coerce.number().finite().min(0, 'Labor cost cannot be negative.').optional(),
    estimatedCompletionDate: optionalDateField,
    waitingForParts: z.boolean().optional(),
    partNeeded: z.union([z.string().trim().max(300), z.null()]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one quote field to update.',
  });

const updateStatusSchema = z.object({
  status: z.enum(JOB_STATUSES, {
    error: `Status must be one of: ${JOB_STATUSES.join(', ')}.`,
  }),
  note: z.string().trim().max(500).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS, {
    error: `Payment method must be one of: ${PAYMENT_METHODS.join(', ')}.`,
  }).optional(),
  customerPermissionConfirmed: z.boolean().optional(),
});

const updatePaymentSchema = z.object({
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS, {
    error: `Payment method must be one of: ${PAYMENT_METHODS.join(', ')}.`,
  }),
  note: z.string().trim().max(500).optional(),
});

const listJobsQuerySchema = z.object({
  status: z.enum(JOB_STATUSES).optional(),
  unacknowledged: z.enum(['true', 'false']).optional(),
  overdue: z.enum(['true', 'false']).optional(),
  stale: z.enum(['true', 'false']).optional(),
  search: z.string().trim().max(120).optional(),
});

const trackQuerySchema = z.object({
  phone: phoneSchema,
});

const customerApprovalSchema = z.object({
  phone: phoneSchema,
  decision: z.enum(['APPROVED', 'DECLINED'], {
    error: 'Decision must be APPROVED or DECLINED.',
  }),
  note: z.string().trim().max(500).optional(),
});

const feedbackSchema = z.object({
  phone: phoneSchema,
  rating: z.coerce
    .number({ error: 'Please select a rating between 1 and 5.' })
    .int('Rating must be a whole number between 1 and 5.')
    .min(1, 'Rating must be at least 1 star.')
    .max(5, 'Rating cannot exceed 5 stars.'),
  comment: z.string().trim().max(1000).optional(),
});

const analyticsQuerySchema = z.object({
  range: z.enum(['30d', '90d', '12m', 'all']).optional(),
});

module.exports = {
  JOB_STATUSES,
  PAYMENT_STATUSES,
  PAYMENT_METHODS,
  DEVICE_CATEGORIES,
  phoneSchema,
  createJobSchema,
  updateQuoteSchema,
  updateStatusSchema,
  updatePaymentSchema,
  listJobsQuerySchema,
  trackQuerySchema,
  customerApprovalSchema,
  feedbackSchema,
  analyticsQuerySchema,
};
