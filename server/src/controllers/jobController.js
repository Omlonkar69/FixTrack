const Counter = require('../models/Counter');
const RepairJob = require('../models/RepairJob');
const Notification = require('../models/Notification');
const ApiError = require('../utils/apiError');
const { removeUploadedFile } = require('../middleware/upload');
const { sendNotification } = require('../services/notificationService');
const { emitTicketUpdate, subscribeTicketUpdates } = require('../utils/jobEvents');
const {
  PAYMENT_METHOD_LABELS,
  inferDeviceCategory,
  formatINR,
} = require('../utils/constants');
const {
  createJobSchema,
  updateQuoteSchema,
  updateStatusSchema,
  updatePaymentSchema,
  listJobsQuerySchema,
  trackQuerySchema,
  customerApprovalSchema,
  feedbackSchema,
} = require('../validators/jobValidators');

const DAY_MS = 24 * 60 * 60 * 1000;
const PICKUP_POLICY_DAYS = 30;

const ALLOWED_TRANSITIONS = {
  COLLECTION: ['CHECKUP'],
  CHECKUP: ['REPAIRING', 'PICKUP'],
  REPAIRING: ['PICKUP'],
  PICKUP: ['DELIVERED'],
  DELIVERED: [],
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const formatShortDate = (date) => {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const serializePublicJob = (job, notifications = []) => {
  const publicHistory = Array.isArray(job.statusHistory)
    ? job.statusHistory.map(({ status, note, updatedAt }) => ({
        status,
        note: note || '',
        updatedAt,
      }))
    : [];

  const approval = job.customerApproval || {};
  const publicApproval = {
    decision: approval.decision || 'PENDING',
    note: approval.note || '',
    source: approval.source || 'ONLINE',
    respondedAt: approval.respondedAt ?? null,
  };

  const publicFeedback =
    job.feedback && job.feedback.rating
      ? {
          rating: job.feedback.rating,
          comment: job.feedback.comment || '',
          submittedAt: job.feedback.submittedAt ?? null,
        }
      : null;

  return {
    ticketId: job.ticketId,
    deviceName: job.deviceName,
    deviceCategory: job.deviceCategory || inferDeviceCategory(job.deviceName),
    devicePhotoUrl: job.devicePhotoUrl,
    accessoriesLeft: job.accessoriesLeft || [],
    status: job.status,
    repairOutcome: job.repairOutcome,
    diagnosedIssue: job.diagnosedIssue ?? null,
    totalQuote: job.totalQuote ?? 0,
    estimatedCompletionDate: job.estimatedCompletionDate ?? null,
    readyAt: job.readyAt ?? null,
    pickupDeadline: job.pickupDeadline ?? null,
    isPolicyExpired: Boolean(job.isPolicyExpired),
    paymentStatus: job.paymentStatus || 'UNPAID',
    paymentMethod: job.paymentMethod ?? null,
    paidAt: job.paidAt ?? null,
    customerApproval: publicApproval,
    feedback: publicFeedback,
    statusHistory: publicHistory,
    notifications,
  };
};

const buildStatusNotificationMessage = (job, previousStatus, note) => {
  const deviceLabel = `${job.deviceName} (Ticket #${job.ticketId})`;
  const noteSuffix = note ? ` Note: ${note}` : '';

  if (job.status === 'CHECKUP') {
    return `Status Update: Your ${deviceLabel} has moved to Checkup for diagnosis and quotation.${noteSuffix}`;
  }

  if (job.status === 'REPAIRING') {
    const etaText = job.estimatedCompletionDate
      ? ` Estimated completion: ${formatShortDate(job.estimatedCompletionDate)}.`
      : '';
    return `Status Update: Repair has started on your ${deviceLabel}.${etaText}${noteSuffix}`;
  }

  if (job.status === 'PICKUP') {
    const deadlineText = job.pickupDeadline ? formatShortDate(job.pickupDeadline) : 'within 30 days';
    if (previousStatus === 'CHECKUP' || job.repairOutcome === 'DECLINED') {
      return `Status Update: Your ${deviceLabel} is Ready for Pickup (repair quote declined). Please collect it by ${deadlineText} (30-day shop pickup policy applies).${noteSuffix}`;
    }
    return `Status Update: Great news! Repair is complete and your ${deviceLabel} is Ready for Pickup. Please collect it by ${deadlineText} (30-day shop pickup policy applies).${noteSuffix}`;
  }

  if (job.status === 'DELIVERED') {
    let paymentText = '';
    if (job.paymentStatus === 'PAID') {
      const methodLabel = job.paymentMethod ? PAYMENT_METHOD_LABELS[job.paymentMethod] || job.paymentMethod : null;
      const amountText = job.totalQuote > 0 ? `${formatINR(job.totalQuote)} ` : '';
      paymentText = methodLabel
        ? ` Payment received: ${amountText}via ${methodLabel}.`
        : ` Payment marked as Paid.`;
    }
    return `Status Update: Your ${deviceLabel} has been Delivered.${paymentText} Thank you for choosing FixTrack — you can now rate your experience on the Track page!${noteSuffix}`;
  }

  return `Status Update: Your ${deviceLabel} status changed to ${job.status}.${noteSuffix}`;
};

const createJob = async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Device photo is required.');
  }

  let parsed;
  try {
    parsed = createJobSchema.parse(req.body);
  } catch (err) {
    removeUploadedFile(req.file);
    throw err;
  }

  try {
    const seq = await Counter.getNextSequence('ticketId');
    const ticketId = `FIX-${seq}`;
    const isAdmin = req.user.role === 'admin';
    const resolvedCategory = parsed.deviceCategory || inferDeviceCategory(parsed.deviceName);
    const now = new Date();

    const job = new RepairJob({
      ticketId,
      devicePhotoUrl: `/uploads/${req.file.filename}`,
      customerName: parsed.customerName,
      customerPhone: parsed.customerPhone,
      deviceName: parsed.deviceName,
      deviceCategory: resolvedCategory,
      reportedIssue: parsed.reportedIssue,
      accessoriesLeft: parsed.accessoriesLeft,
      registeredBy: req.user._id,
      isAcknowledgedByAdmin: isAdmin,
      status: 'COLLECTION',
      repairOutcome: 'PENDING',
      customerApproval: {
        decision: 'PENDING',
        note: '',
        source: 'ONLINE',
      },
      statusHistory: [
        {
          status: 'COLLECTION',
          note: 'Device received at intake.',
          updatedBy: req.user._id,
          updatedAt: now,
        },
      ],
    });

    await job.save();
    await job.populate('registeredBy', 'name email role');

    await sendNotification({
      jobId: job._id,
      ticketId: job.ticketId,
      recipientRole: 'CUSTOMER',
      recipientPhone: job.customerPhone,
      type: 'STATUS_UPDATE',
      message: `Device Received: Your ${job.deviceName} (Ticket #${job.ticketId}) has been logged at FixTrack and is currently in Collection. Track live status anytime using Ticket #${job.ticketId} and your 10-digit mobile number.`,
    });

    emitTicketUpdate(job.ticketId, { type: 'STATUS_UPDATE', status: job.status });

    return res.status(201).json({
      success: true,
      data: job,
    });
  } catch (err) {
    removeUploadedFile(req.file);
    throw err;
  }
};

const listJobs = async (req, res) => {
  const query = listJobsQuerySchema.parse(req.query);
  const conditions = [];
  const now = new Date();

  if (query.status) {
    conditions.push({ status: query.status });
  }

  if (query.unacknowledged === 'true') {
    conditions.push({ isAcknowledgedByAdmin: false });
  }

  if (query.overdue === 'true') {
    conditions.push({
      estimatedCompletionDate: { $lt: now },
      status: { $nin: ['PICKUP', 'DELIVERED'] },
    });
  }

  if (query.stale === 'true') {
    const threeDaysAgo = new Date(now.getTime() - 3 * DAY_MS);
    conditions.push({
      updatedAt: { $lt: threeDaysAgo },
      status: { $ne: 'DELIVERED' },
    });
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    conditions.push({
      $or: [
        { ticketId: pattern },
        { customerName: pattern },
        { customerPhone: pattern },
      ],
    });
  }

  const filter = conditions.length > 0 ? { $and: conditions } : {};
  const jobs = await RepairJob.find(filter)
    .populate('registeredBy', 'name email role')
    .sort({ createdAt: -1 });

  return res.status(200).json({
    success: true,
    data: jobs,
  });
};

const getPartsList = async (_req, res) => {
  const jobs = await RepairJob.find({
    status: 'REPAIRING',
    waitingForParts: true,
  })
    .populate('registeredBy', 'name email role')
    .sort({ updatedAt: -1 });

  return res.status(200).json({
    success: true,
    data: jobs,
  });
};

const getJobById = async (req, res) => {
  const job = await RepairJob.findById(req.params.id)
    .populate('registeredBy', 'name email role')
    .populate('statusHistory.updatedBy', 'name role');

  if (!job) {
    throw new ApiError(404, 'Repair job not found.');
  }

  const notifications = await Notification.find({ jobId: job._id }).sort({ sentAt: -1 });

  return res.status(200).json({
    success: true,
    data: {
      job,
      notifications,
    },
  });
};

const acknowledgeJob = async (req, res) => {
  const job = await RepairJob.findById(req.params.id);
  if (!job) {
    throw new ApiError(404, 'Repair job not found.');
  }

  job.isAcknowledgedByAdmin = true;
  await job.save();
  await job.populate('registeredBy', 'name email role');

  return res.status(200).json({
    success: true,
    data: job,
  });
};

const updateQuote = async (req, res) => {
  const updates = updateQuoteSchema.parse(req.body);
  const job = await RepairJob.findById(req.params.id);

  if (!job) {
    throw new ApiError(404, 'Repair job not found.');
  }

  if (job.status === 'DELIVERED') {
    throw new ApiError(400, 'Cannot modify quote for a delivered job.');
  }

  const previousTotalQuote = Number(job.totalQuote) || 0;
  const previousWaitingForParts = Boolean(job.waitingForParts);
  const previousDecision = job.customerApproval?.decision || 'PENDING';

  if (updates.diagnosedIssue !== undefined) {
    job.diagnosedIssue = updates.diagnosedIssue;
  }

  if (updates.deviceCategory !== undefined) {
    job.deviceCategory = updates.deviceCategory;
  }

  if (updates.partCost !== undefined) {
    job.partCost = updates.partCost;
  }

  if (updates.laborCost !== undefined) {
    job.laborCost = updates.laborCost;
  }

  if (updates.estimatedCompletionDate !== undefined) {
    job.estimatedCompletionDate =
      updates.estimatedCompletionDate === null
        ? undefined
        : new Date(updates.estimatedCompletionDate);
  }

  if (updates.waitingForParts !== undefined) {
    job.waitingForParts = updates.waitingForParts;
  }

  if (updates.partNeeded !== undefined) {
    job.partNeeded = updates.partNeeded === null ? undefined : updates.partNeeded;
  }

  const nextTotalQuote =
    Math.round(((Number(job.partCost) || 0) + (Number(job.laborCost) || 0)) * 100) / 100;
  const quoteChanged = nextTotalQuote !== previousTotalQuote;

  // If the shop updates the quote price during CHECKUP after a decision, ask customer again
  if (job.status === 'CHECKUP' && quoteChanged && previousDecision !== 'PENDING') {
    job.customerApproval = {
      decision: 'PENDING',
      note: '',
      source: 'ONLINE',
    };
    job.statusHistory.push({
      status: 'CHECKUP',
      note: `Quotation revised to ${formatINR(nextTotalQuote)}. Awaiting fresh customer permission.`,
      updatedBy: req.user._id,
      updatedAt: new Date(),
    });
  }

  await job.save();
  await job.populate('registeredBy', 'name email role');

  let notified = false;
  if (job.status === 'CHECKUP' && quoteChanged && job.totalQuote > 0) {
    const diagSnippet = job.diagnosedIssue ? ` Diagnosis: ${job.diagnosedIssue}.` : '';
    const revisedPrefix = previousDecision !== 'PENDING' ? 'Revised Quotation' : 'Quotation Ready';
    await sendNotification({
      jobId: job._id,
      ticketId: job.ticketId,
      recipientRole: 'CUSTOMER',
      recipientPhone: job.customerPhone,
      type: 'QUOTE_READY',
      message: `${revisedPrefix}: Your ${job.deviceName} (Ticket #${job.ticketId}) has a repair quote of ${formatINR(job.totalQuote)}.${diagSnippet} Please visit the Track page to approve or decline proceeding with the repair.`,
    });
    notified = true;
  } else if (job.status === 'REPAIRING' && !previousWaitingForParts && job.waitingForParts) {
    const partLabel = job.partNeeded ? ` (${job.partNeeded})` : '';
    await sendNotification({
      jobId: job._id,
      ticketId: job.ticketId,
      recipientRole: 'CUSTOMER',
      recipientPhone: job.customerPhone,
      type: 'STATUS_UPDATE',
      message: `Repair Update: Your ${job.deviceName} (Ticket #${job.ticketId}) is currently waiting for a replacement part${partLabel}. We will notify you as soon as work resumes.`,
    });
    notified = true;
  }

  if (notified || quoteChanged) {
    emitTicketUpdate(job.ticketId, { type: notified ? 'QUOTE_READY' : 'UPDATED', status: job.status });
  }

  return res.status(200).json({
    success: true,
    data: job,
  });
};

const updateStatus = async (req, res) => {
  const {
    status: nextStatus,
    note,
    paymentStatus,
    paymentMethod,
    customerPermissionConfirmed,
  } = updateStatusSchema.parse(req.body);
  const job = await RepairJob.findById(req.params.id);

  if (!job) {
    throw new ApiError(404, 'Repair job not found.');
  }

  const allowedNext = ALLOWED_TRANSITIONS[job.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new ApiError(
      400,
      `Invalid status transition from ${job.status} to ${nextStatus}.`
    );
  }

  const previousStatus = job.status;
  const now = new Date();
  const currentDecision = job.customerApproval?.decision || 'PENDING';

  // Enforce customer permission before leaving CHECKUP
  if (previousStatus === 'CHECKUP' && nextStatus === 'REPAIRING') {
    if (currentDecision === 'DECLINED') {
      throw new ApiError(
        400,
        'Cannot start repairing because the customer declined the quotation. Move to Pickup instead.'
      );
    }
    if (currentDecision === 'PENDING') {
      if (!customerPermissionConfirmed) {
        throw new ApiError(
          400,
          'Customer permission is required before proceeding to Repairing. Wait for the customer to approve on the Track page or confirm verbal/phone permission.'
        );
      }
      job.customerApproval = {
        decision: 'APPROVED',
        note: note || 'Approved verbally / by phone (recorded by shop).',
        source: 'SHOP_RECORDED',
        respondedAt: now,
      };
    }
  }

  if (previousStatus === 'CHECKUP' && nextStatus === 'PICKUP') {
    if (currentDecision === 'APPROVED') {
      throw new ApiError(
        400,
        'Cannot decline this repair because the customer already approved the quotation.'
      );
    }
    if (currentDecision === 'PENDING') {
      if (!customerPermissionConfirmed) {
        throw new ApiError(
          400,
          'Customer permission is required before declining the quote. Wait for the customer to respond on the Track page or confirm verbal/phone rejection.'
        );
      }
      job.customerApproval = {
        decision: 'DECLINED',
        note: note || 'Declined verbally / by phone (recorded by shop).',
        source: 'SHOP_RECORDED',
        respondedAt: now,
      };
    }
  }

  if (nextStatus === 'PICKUP') {
    job.readyAt = now;
    job.pickupDeadline = new Date(now.getTime() + PICKUP_POLICY_DAYS * DAY_MS);
    job.isPolicyExpired = false;
    job.repairOutcome = previousStatus === 'CHECKUP' ? 'DECLINED' : 'REPAIRED';
    job.waitingForParts = false;
  }

  if (nextStatus === 'DELIVERED') {
    const effectivePaymentStatus = paymentStatus || (paymentMethod ? 'PAID' : job.paymentStatus);
    if (effectivePaymentStatus === 'PAID') {
      if (!paymentMethod && !job.paymentMethod) {
        throw new ApiError(
          400,
          'Payment method is required when marking a job as Paid (UPI, Cash, Card, Bank Transfer, or Other Online).'
        );
      }
      job.paymentStatus = 'PAID';
      job.paymentMethod = paymentMethod || job.paymentMethod;
      job.paidAt = job.paidAt || now;
    } else if (paymentStatus === 'UNPAID') {
      job.paymentStatus = 'UNPAID';
      job.paymentMethod = null;
      job.paidAt = undefined;
    }
  }

  job.status = nextStatus;
  if (nextStatus !== 'COLLECTION') {
    job.isAcknowledgedByAdmin = true;
  }

  let historyNote = note || '';
  if (nextStatus === 'DELIVERED' && job.paymentStatus === 'PAID' && job.paymentMethod) {
    const methodLabel = PAYMENT_METHOD_LABELS[job.paymentMethod] || job.paymentMethod;
    const paySummary = `Payment received via ${methodLabel} (${formatINR(job.totalQuote)}).`;
    historyNote = historyNote ? `${historyNote} — ${paySummary}` : paySummary;
  }

  job.statusHistory.push({
    status: nextStatus,
    note: historyNote,
    updatedBy: req.user._id,
    updatedAt: now,
  });

  await job.save();
  await job.populate('registeredBy', 'name email role');

  const notificationMessage = buildStatusNotificationMessage(job, previousStatus, note);
  await sendNotification({
    jobId: job._id,
    ticketId: job.ticketId,
    recipientRole: 'CUSTOMER',
    recipientPhone: job.customerPhone,
    type: 'STATUS_UPDATE',
    message: notificationMessage,
  });

  emitTicketUpdate(job.ticketId, {
    type: 'STATUS_UPDATE',
    status: job.status,
    repairOutcome: job.repairOutcome,
  });

  return res.status(200).json({
    success: true,
    data: job,
  });
};

const updatePayment = async (req, res) => {
  const { paymentStatus, paymentMethod, note } = updatePaymentSchema.parse(req.body);
  const job = await RepairJob.findById(req.params.id);

  if (!job) {
    throw new ApiError(404, 'Repair job not found.');
  }

  if (job.status !== 'DELIVERED') {
    throw new ApiError(400, 'Payment method can be recorded or updated once the device is delivered.');
  }

  const now = new Date();
  const methodLabel = PAYMENT_METHOD_LABELS[paymentMethod] || paymentMethod;
  job.paymentStatus = paymentStatus || 'PAID';
  job.paymentMethod = paymentMethod;
  job.paidAt = job.paidAt || now;

  const entryNote = note
    ? `Payment recorded (${methodLabel}): ${note}`
    : `Payment method recorded: ${methodLabel} (${formatINR(job.totalQuote)}).`;

  job.statusHistory.push({
    status: job.status,
    note: entryNote,
    updatedBy: req.user._id,
    updatedAt: now,
  });

  await job.save();
  await job.populate('registeredBy', 'name email role');

  await sendNotification({
    jobId: job._id,
    ticketId: job.ticketId,
    recipientRole: 'CUSTOMER',
    recipientPhone: job.customerPhone,
    type: 'STATUS_UPDATE',
    message: `Payment Receipt: Payment of ${formatINR(job.totalQuote)} for your ${job.deviceName} (Ticket #${job.ticketId}) has been recorded via ${methodLabel}.`,
  });

  emitTicketUpdate(job.ticketId, {
    type: 'PAYMENT_UPDATED',
    status: job.status,
    paymentMethod: job.paymentMethod,
  });

  return res.status(200).json({
    success: true,
    data: job,
  });
};

const trackJob = async (req, res) => {
  const { phone } = trackQuerySchema.parse(req.query);
  const ticketId = String(req.params.ticketId || '').trim().toUpperCase();

  if (!ticketId) {
    throw new ApiError(400, 'Ticket ID is required.');
  }

  const job = await RepairJob.findOne({ ticketId })
    .select(
      'ticketId customerPhone deviceName deviceCategory devicePhotoUrl accessoriesLeft status repairOutcome diagnosedIssue totalQuote estimatedCompletionDate readyAt pickupDeadline isPolicyExpired paymentStatus paymentMethod paidAt customerApproval feedback statusHistory'
    )
    .lean();

  if (!job || String(job.customerPhone).trim() !== phone) {
    throw new ApiError(404, 'No repair job found matching that ticket ID and mobile number.');
  }

  const notifications = await Notification.find({
    jobId: job._id,
    recipientRole: 'CUSTOMER',
  })
    .select('ticketId message type isRead sentAt -_id')
    .sort({ sentAt: -1 })
    .lean();

  return res.status(200).json({
    success: true,
    data: serializePublicJob(job, notifications),
  });
};

const streamTicket = async (req, res) => {
  const { phone } = trackQuerySchema.parse(req.query);
  const ticketId = String(req.params.ticketId || '').trim().toUpperCase();

  if (!ticketId) {
    throw new ApiError(400, 'Ticket ID is required.');
  }

  const job = await RepairJob.findOne({ ticketId })
    .select('ticketId customerPhone status')
    .lean();

  if (!job || String(job.customerPhone).trim() !== phone) {
    throw new ApiError(404, 'No repair job found matching that ticket ID and mobile number.');
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  res.write(`event: connected\ndata: ${JSON.stringify({ ticketId, status: job.status })}\n\n`);

  const unsubscribe = subscribeTicketUpdates(ticketId, (payload) => {
    try {
      res.write(`event: update\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch {
      // Client disconnected
    }
  });

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);
  if (typeof heartbeat.unref === 'function') {
    heartbeat.unref();
  }

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
};

const submitCustomerApproval = async (req, res) => {
  const { phone, decision, note } = customerApprovalSchema.parse(req.body);
  const ticketId = String(req.params.ticketId || '').trim().toUpperCase();

  if (!ticketId) {
    throw new ApiError(400, 'Ticket ID is required.');
  }

  const job = await RepairJob.findOne({ ticketId });
  if (!job || String(job.customerPhone).trim() !== phone) {
    throw new ApiError(404, 'No repair job found matching that ticket ID and mobile number.');
  }

  if (job.status !== 'CHECKUP') {
    throw new ApiError(
      400,
      'Customer permission can only be submitted while the device is in the Checkup stage.'
    );
  }

  const hasQuote = (Number(job.totalQuote) || 0) > 0 || Boolean(job.diagnosedIssue && job.diagnosedIssue.trim());
  if (!hasQuote) {
    throw new ApiError(
      400,
      'Diagnosis and quotation are not ready yet. Please wait for the technician to update your quote.'
    );
  }

  const existingDecision = job.customerApproval?.decision || 'PENDING';
  if (existingDecision !== 'PENDING') {
    throw new ApiError(
      409,
      `Your decision (${existingDecision}) has already been recorded for this quotation. Please contact the shop if you wish to change it.`
    );
  }

  const now = new Date();
  const cleanNote = note || '';

  job.customerApproval = {
    decision,
    note: cleanNote,
    source: 'ONLINE',
    respondedAt: now,
  };

  const decisionText = decision === 'APPROVED' ? 'APPROVED' : 'DECLINED';
  const noteSuffix = cleanNote ? ` Customer note: "${cleanNote}"` : '';

  job.statusHistory.push({
    status: 'CHECKUP',
    note: `Customer ${decisionText} the repair quotation (${formatINR(job.totalQuote)}) online.${noteSuffix}`,
    updatedAt: now,
  });

  await job.save();

  await Promise.all([
    sendNotification({
      jobId: job._id,
      ticketId: job.ticketId,
      recipientRole: 'ADMIN',
      type: 'CUSTOMER_APPROVAL',
      message: `Customer Permission: ${job.customerName} ${decisionText} the ${formatINR(job.totalQuote)} quote for ${job.deviceName} (Ticket #${job.ticketId}).${noteSuffix}`,
    }),
    sendNotification({
      jobId: job._id,
      ticketId: job.ticketId,
      recipientRole: 'CUSTOMER',
      recipientPhone: job.customerPhone,
      type: 'CUSTOMER_APPROVAL',
      message:
        decision === 'APPROVED'
          ? `Permission Confirmed: You approved the repair quote (${formatINR(job.totalQuote)}) for your ${job.deviceName} (Ticket #${job.ticketId}). Our technician will begin repairs shortly.`
          : `Permission Confirmed: You declined the repair quote for your ${job.deviceName} (Ticket #${job.ticketId}). Our shop will prepare it for pickup and notify you once ready.`,
    }),
  ]);

  emitTicketUpdate(job.ticketId, {
    type: 'CUSTOMER_APPROVAL',
    status: job.status,
    decision,
  });

  return res.status(200).json({
    success: true,
    data: {
      customerApproval: {
        decision: job.customerApproval.decision,
        note: job.customerApproval.note,
        source: job.customerApproval.source,
        respondedAt: job.customerApproval.respondedAt,
      },
      status: job.status,
    },
  });
};

const submitFeedback = async (req, res) => {
  const { phone, rating, comment } = feedbackSchema.parse(req.body);
  const ticketId = String(req.params.ticketId || '').trim().toUpperCase();

  if (!ticketId) {
    throw new ApiError(400, 'Ticket ID is required.');
  }

  const job = await RepairJob.findOne({ ticketId });
  if (!job || String(job.customerPhone).trim() !== phone) {
    throw new ApiError(404, 'No repair job found matching that ticket ID and mobile number.');
  }

  if (job.status !== 'DELIVERED') {
    throw new ApiError(400, 'Feedback can only be submitted after your device has been delivered.');
  }

  if (job.feedback && job.feedback.rating) {
    throw new ApiError(409, 'Feedback has already been submitted for this ticket. Thank you!');
  }

  const now = new Date();
  const cleanComment = comment || '';

  job.feedback = {
    rating,
    comment: cleanComment,
    submittedAt: now,
  };

  await job.save();

  await sendNotification({
    jobId: job._id,
    ticketId: job.ticketId,
    recipientRole: 'ADMIN',
    type: 'FEEDBACK',
    message: `Customer Feedback: ${job.customerName} rated Ticket #${job.ticketId} (${job.deviceName}) ${rating}/5 stars.${cleanComment ? ` "${cleanComment}"` : ''}`,
  });

  emitTicketUpdate(job.ticketId, {
    type: 'FEEDBACK',
    status: job.status,
  });

  return res.status(201).json({
    success: true,
    data: {
      feedback: {
        rating: job.feedback.rating,
        comment: job.feedback.comment,
        submittedAt: job.feedback.submittedAt,
      },
    },
  });
};

module.exports = {
  ALLOWED_TRANSITIONS,
  createJob,
  listJobs,
  getPartsList,
  getJobById,
  acknowledgeJob,
  updateQuote,
  updateStatus,
  updatePayment,
  trackJob,
  streamTicket,
  submitCustomerApproval,
  submitFeedback,
};
