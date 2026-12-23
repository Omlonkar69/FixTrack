const RepairJob = require('../models/RepairJob');
const { analyticsQuerySchema } = require('../validators/jobValidators');
const {
  JOB_STATUSES,
  STATUS_LABELS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  getPaymentChannel,
  inferDeviceCategory,
} = require('../utils/constants');

const DAY_MS = 24 * 60 * 60 * 1000;

const getRangeStartDate = (range) => {
  const now = Date.now();
  if (range === '30d') return new Date(now - 30 * DAY_MS);
  if (range === '90d') return new Date(now - 90 * DAY_MS);
  if (range === '12m') return new Date(now - 365 * DAY_MS);
  return null;
};

const monthKey = (date) => {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const monthLabel = (date) =>
  new Date(date).toLocaleDateString('en-IN', {
    month: 'short',
    year: '2-digit',
  });

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

const getAnalytics = async (req, res) => {
  const { range = 'all' } = analyticsQuerySchema.parse(req.query);
  const rangeStart = getRangeStartDate(range);

  const allJobs = await RepairJob.find({}).sort({ createdAt: -1 });
  const jobs = rangeStart
    ? allJobs.filter((job) => job.createdAt && new Date(job.createdAt) >= rangeStart)
    : allJobs;

  const categoryMap = new Map();
  const paymentMap = new Map();
  for (const method of PAYMENT_METHODS) {
    paymentMap.set(method, {
      method,
      label: PAYMENT_METHOD_LABELS[method] || method,
      type: getPaymentChannel(method),
      count: 0,
      revenue: 0,
    });
  }

  const paymentChannelSplit = {
    online: { count: 0, revenue: 0 },
    cash: { count: 0, revenue: 0 },
    unspecified: { count: 0, revenue: 0 },
  };

  const statusCounts = Object.fromEntries(JOB_STATUSES.map((s) => [s, 0]));
  const approvalBreakdown = { pending: 0, approved: 0, declined: 0 };
  const ratingCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const feedbackItems = [];

  let repairedCount = 0;
  let declinedCount = 0;
  let deliveredCount = 0;
  let activeCount = 0;
  let totalRevenue = 0;
  let paidJobsCount = 0;
  let ratingSum = 0;

  // Build 6-month trend buckets ending in current month
  const now = new Date();
  const monthBuckets = [];
  const monthBucketMap = new Map();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = monthKey(d);
    const bucket = {
      month: key,
      label: monthLabel(d),
      jobsCreated: 0,
      repaired: 0,
      delivered: 0,
      revenue: 0,
    };
    monthBuckets.push(bucket);
    monthBucketMap.set(key, bucket);
  }

  for (const job of jobs) {
    const category = job.deviceCategory && job.deviceCategory !== 'Other'
      ? job.deviceCategory
      : inferDeviceCategory(job.deviceName);
    const quote = Number(job.totalQuote) || 0;
    const isPaid = job.paymentStatus === 'PAID';
    const isRepaired = job.repairOutcome === 'REPAIRED';
    const isDeclined = job.repairOutcome === 'DECLINED';
    const isDelivered = job.status === 'DELIVERED';

    if (statusCounts[job.status] !== undefined) {
      statusCounts[job.status] += 1;
    }

    if (isRepaired) repairedCount += 1;
    if (isDeclined) declinedCount += 1;
    if (isDelivered) deliveredCount += 1;
    else activeCount += 1;

    // Category aggregation
    if (!categoryMap.has(category)) {
      categoryMap.set(category, {
        category,
        totalCount: 0,
        repairedCount: 0,
        declinedCount: 0,
        activeCount: 0,
        revenue: 0,
      });
    }
    const cat = categoryMap.get(category);
    cat.totalCount += 1;
    if (isRepaired) cat.repairedCount += 1;
    if (isDeclined) cat.declinedCount += 1;
    if (!isDelivered) cat.activeCount += 1;
    if (isPaid) cat.revenue = roundMoney(cat.revenue + quote);

    // Payment aggregation
    if (isPaid) {
      paidJobsCount += 1;
      totalRevenue = roundMoney(totalRevenue + quote);
      const method = job.paymentMethod;
      if (method && paymentMap.has(method)) {
        const entry = paymentMap.get(method);
        entry.count += 1;
        entry.revenue = roundMoney(entry.revenue + quote);
        if (entry.type === 'CASH') {
          paymentChannelSplit.cash.count += 1;
          paymentChannelSplit.cash.revenue = roundMoney(paymentChannelSplit.cash.revenue + quote);
        } else {
          paymentChannelSplit.online.count += 1;
          paymentChannelSplit.online.revenue = roundMoney(paymentChannelSplit.online.revenue + quote);
        }
      } else {
        paymentChannelSplit.unspecified.count += 1;
        paymentChannelSplit.unspecified.revenue = roundMoney(
          paymentChannelSplit.unspecified.revenue + quote
        );
      }
    }

    // Customer approval aggregation
    const decision = job.customerApproval?.decision || 'PENDING';
    if (decision === 'APPROVED') approvalBreakdown.approved += 1;
    else if (decision === 'DECLINED') approvalBreakdown.declined += 1;
    else approvalBreakdown.pending += 1;

    // Feedback aggregation
    if (job.feedback && Number(job.feedback.rating) >= 1 && Number(job.feedback.rating) <= 5) {
      const r = Math.round(Number(job.feedback.rating));
      ratingCounts[r] += 1;
      ratingSum += r;
      feedbackItems.push({
        jobId: String(job._id),
        ticketId: job.ticketId,
        deviceName: job.deviceName,
        deviceCategory: category,
        customerName: job.customerName,
        rating: r,
        comment: job.feedback.comment || '',
        submittedAt: job.feedback.submittedAt || job.updatedAt,
      });
    }

    // Monthly trend
    const createdBucket = job.createdAt ? monthBucketMap.get(monthKey(job.createdAt)) : null;
    if (createdBucket) {
      createdBucket.jobsCreated += 1;
      if (isRepaired) createdBucket.repaired += 1;
      if (isDelivered) createdBucket.delivered += 1;
    }
    if (isPaid) {
      const revenueDate = job.paidAt || job.updatedAt || job.createdAt;
      const revBucket = revenueDate ? monthBucketMap.get(monthKey(revenueDate)) : null;
      if (revBucket) {
        revBucket.revenue = roundMoney(revBucket.revenue + quote);
      }
    }
  }

  const categoryStats = Array.from(categoryMap.values()).sort(
    (a, b) => b.repairedCount - a.repairedCount || b.totalCount - a.totalCount || b.revenue - a.revenue
  );

  const topRepairedCandidate = categoryStats.find((c) => c.repairedCount > 0) || null;
  const topRepairedCategory = topRepairedCandidate
    ? { category: topRepairedCandidate.category, count: topRepairedCandidate.repairedCount }
    : null;

  const paymentStats = Array.from(paymentMap.values()).sort(
    (a, b) => b.count - a.count || b.revenue - a.revenue
  );

  const decidedApprovals = approvalBreakdown.approved + approvalBreakdown.declined;
  const approvalRate = decidedApprovals > 0
    ? Math.round((approvalBreakdown.approved / decidedApprovals) * 100)
    : null;

  const feedbackCount = feedbackItems.length;
  const averageRating = feedbackCount > 0 ? Math.round((ratingSum / feedbackCount) * 10) / 10 : null;
  const averageTicketValue = paidJobsCount > 0 ? roundMoney(totalRevenue / paidJobsCount) : 0;

  feedbackItems.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

  return res.status(200).json({
    success: true,
    data: {
      range,
      summary: {
        totalJobs: jobs.length,
        repairedCount,
        declinedCount,
        deliveredCount,
        activeCount,
        paidJobsCount,
        totalRevenue,
        averageTicketValue,
        approvalRate,
        averageRating,
        feedbackCount,
      },
      topRepairedCategory,
      categoryStats,
      paymentStats,
      paymentChannelSplit,
      statusBreakdown: JOB_STATUSES.map((status) => ({
        status,
        label: STATUS_LABELS[status],
        count: statusCounts[status],
      })),
      approvalBreakdown,
      monthlyTrend: monthBuckets,
      feedbackSummary: {
        averageRating,
        totalFeedback: feedbackCount,
        ratingDistribution: [5, 4, 3, 2, 1].map((rating) => ({
          rating,
          count: ratingCounts[rating],
        })),
        recentFeedback: feedbackItems.slice(0, 10),
      },
    },
  });
};

module.exports = {
  getAnalytics,
};
