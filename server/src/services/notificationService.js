const nodemailer = require('nodemailer');
const RepairJob = require('../models/RepairJob');
const Notification = require('../models/Notification');

const DAY_MS = 24 * 60 * 60 * 1000;

let cachedSmtpKey = null;
let cachedTransporter = null;

const getSmtpConfig = () => {
  const host = (process.env.SMTP_HOST || '').trim();
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();

  if (!host || !user || !pass) {
    return null;
  }

  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = port === 465;
  return { host, port, secure, user, pass };
};

const getTransporter = () => {
  const cfg = getSmtpConfig();
  if (!cfg) {
    return null;
  }

  const key = `${cfg.host}:${cfg.port}:${cfg.user}:${cfg.pass}`;
  if (!cachedTransporter || cachedSmtpKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
    });
    cachedSmtpKey = key;
  }

  return { transporter: cachedTransporter, from: cfg.user };
};

const isSameCalendarDay = (dateA, dateB) => {
  if (!dateA || !dateB) {
    return false;
  }

  const a = new Date(dateA);
  const b = new Date(dateB);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
    return false;
  }

  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
};

const resolveAdminEmails = (fallbackUser) => {
  const fromEnv = (process.env.ALLOWED_ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  if (fromEnv.length > 0) {
    return fromEnv.join(', ');
  }

  return fallbackUser || null;
};

const sendNotification = async ({
  jobId,
  ticketId,
  recipientRole,
  recipientPhone,
  recipientEmail,
  message,
  type = 'PICKUP_REMINDER',
}) => {
  const notification = await Notification.create({
    jobId,
    ticketId,
    recipientRole,
    recipientPhone,
    message,
    type,
  });

  const smtp = getTransporter();
  if (smtp) {
    const to =
      recipientEmail ||
      (recipientRole === 'ADMIN' ? resolveAdminEmails(smtp.from) : null);

    if (to) {
      try {
        await smtp.transporter.sendMail({
          from: smtp.from,
          to,
          subject: `FixTrack Alert — Ticket #${ticketId || 'Update'}`,
          text: message,
        });
      } catch (err) {
        console.warn(
          `[Notification][SMTP failed] ${recipientRole} ${ticketId || ''}: ${err.message}`
        );
      }
    } else {
      console.log(`[Notification][${recipientRole}] ${ticketId || ''}: ${message}`);
    }
  } else {
    console.log(`[Notification][${recipientRole}] ${ticketId || ''}: ${message}`);
  }

  return notification;
};

const runDailyReminders = async ({ force = false } = {}) => {
  const now = new Date();
  let customerRemindersSent = 0;
  let policyExpiredCount = 0;
  let adminUntouchedAlertsSent = 0;

  // Job A — Customer Pickup Reminders & 30-day policy expiration
  const pickupJobs = await RepairJob.find({
    status: 'PICKUP',
    isPolicyExpired: false,
  });

  for (const job of pickupJobs) {
    if (!job.pickupDeadline) {
      continue;
    }

    if (!force && isSameCalendarDay(job.lastReminderSentAt, now)) {
      continue;
    }

    const daysRemaining = Math.ceil(
      (new Date(job.pickupDeadline).getTime() - now.getTime()) / DAY_MS
    );

    if (daysRemaining > 0) {
      const message = `Reminder: Your ${job.deviceName} (Ticket #${job.ticketId}) is ready for pickup. You have ${daysRemaining} day(s) left before our 30-day shop responsibility policy expires.`;
      await sendNotification({
        jobId: job._id,
        ticketId: job.ticketId,
        recipientRole: 'CUSTOMER',
        recipientPhone: job.customerPhone,
        message,
        type: 'PICKUP_REMINDER',
      });

      job.lastReminderSentAt = now;
      await job.save();
      customerRemindersSent += 1;
    } else {
      const message = `Final Notice: The 30-day pickup window for your ${job.deviceName} (Ticket #${job.ticketId}) has expired. Our shop responsibility policy has ended; please contact the shop regarding your device.`;

      job.isPolicyExpired = true;
      job.lastReminderSentAt = now;
      await job.save();

      await sendNotification({
        jobId: job._id,
        ticketId: job.ticketId,
        recipientRole: 'CUSTOMER',
        recipientPhone: job.customerPhone,
        message,
        type: 'POLICY_EXPIRED',
      });

      policyExpiredCount += 1;
    }
  }

  // Job B — Shopkeeper Untouched Device Reminders (> 24 hours in COLLECTION)
  const twentyFourHoursAgo = new Date(now.getTime() - DAY_MS);
  const untouchedJobs = await RepairJob.find({
    status: 'COLLECTION',
    createdAt: { $lt: twentyFourHoursAgo },
  });

  for (const job of untouchedJobs) {
    const formattedDate = new Date(job.createdAt).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

    const message = `Action Required: ${job.deviceName} (Ticket #${job.ticketId}) has been sitting untouched in Collection since ${formattedDate}. Please inspect and update its status.`;

    await sendNotification({
      jobId: job._id,
      ticketId: job.ticketId,
      recipientRole: 'ADMIN',
      message,
      type: 'UNTOUCHED_ALERT',
    });

    adminUntouchedAlertsSent += 1;
  }

  return {
    customerRemindersSent,
    policyExpiredCount,
    adminUntouchedAlertsSent,
  };
};

module.exports = {
  sendNotification,
  runDailyReminders,
};
