const cron = require('node-cron');
const { runDailyReminders } = require('../services/notificationService');

let scheduledTask = null;

const startReminderCron = () => {
  if (process.env.NODE_ENV === 'test') {
    return null;
  }

  if (scheduledTask) {
    return scheduledTask;
  }

  scheduledTask = cron.schedule('0 9 * * *', async () => {
    try {
      const summary = await runDailyReminders();
      console.log('Daily reminders completed:', summary);
    } catch (err) {
      console.error('Daily reminders cron failed:', err);
    }
  });

  console.log('Daily reminder cron scheduled (0 9 * * *).');
  return scheduledTask;
};

const stopReminderCron = () => {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
};

module.exports = {
  startReminderCron,
  stopReminderCron,
};
