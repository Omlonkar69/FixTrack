const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const connectDB = require('./config/db');
const app = require('./app');
const { startReminderCron } = require('./jobs/reminderCron');

const PORT = Number(process.env.PORT) || 5000;

const startServer = async () => {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`FixTrack server running on port ${PORT}`);
  });
  if (process.env.NODE_ENV !== 'test') {
    startReminderCron();
  }
};

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
