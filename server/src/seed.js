const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const connectDB = require('./config/db');
const Counter = require('./models/Counter');
const User = require('./models/User');
const RepairJob = require('./models/RepairJob');

const DAY_MS = 24 * 60 * 60 * 1000;

const ensureUser = async ({ name, email, password, role }) => {
  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });

  if (existing) {
    console.log(`User already exists (preserved): ${normalizedEmail}`);
    return existing;
  }

  const user = new User({
    name,
    email: normalizedEmail,
    password,
    authProvider: 'local',
    role,
    isActive: true,
  });

  await user.save();
  console.log(`Seeded user: ${normalizedEmail} (${role})`);
  return user;
};

const ensureRepairJob = async (jobData, timestampOverride) => {
  const existing = await RepairJob.findOne({ ticketId: jobData.ticketId });

  if (existing) {
    console.log(`RepairJob already exists (preserved): ${jobData.ticketId}`);
    return existing;
  }

  const job = new RepairJob(jobData);
  await job.save();

  if (timestampOverride) {
    await RepairJob.updateOne(
      { _id: job._id },
      { $set: timestampOverride },
      { timestamps: false, overwriteImmutable: true }
    );
  }

  console.log(`Seeded RepairJob: ${jobData.ticketId} (${jobData.status})`);
  return job;
};

const seed = async () => {
  const now = Date.now();
  const twoDaysAgo = new Date(now - 2 * DAY_MS);
  const threeDaysAgo = new Date(now - 3 * DAY_MS);
  const fourDaysAgo = new Date(now - 4 * DAY_MS);
  const fiveDaysAgo = new Date(now - 5 * DAY_MS);
  const eightDaysAgo = new Date(now - 8 * DAY_MS);
  const fourDaysAhead = new Date(now + 4 * DAY_MS);
  const pickupDeadline = new Date(fiveDaysAgo.getTime() + 30 * DAY_MS);
  const daysAgo = (n) => new Date(now - n * DAY_MS);

  await connectDB();

  try {
    const adminUser = await ensureUser({
      name: 'Shop Admin',
      email: 'admin@fixtrack.com',
      password: 'Admin@123',
      role: 'admin',
    });

    const staffUser = await ensureUser({
      name: 'Shop Helper',
      email: 'staff@fixtrack.com',
      password: 'Staff@123',
      role: 'staff',
    });

    const sampleJobs = [
      {
        data: {
          ticketId: 'FIX-101',
          devicePhotoUrl: '/uploads/sample-fix-101.jpg',
          customerName: 'Aarav Mehta',
          customerPhone: '9876543210',
          deviceName: 'Sony Bravia 43" LED TV',
          deviceCategory: 'TV / Monitor',
          reportedIssue: 'Power light blinks red, no display output',
          accessoriesLeft: ['Power Cable', 'Remote'],
          registeredBy: staffUser._id,
          isAcknowledgedByAdmin: false,
          status: 'COLLECTION',
          repairOutcome: 'PENDING',
          partCost: 0,
          laborCost: 0,
          paymentStatus: 'UNPAID',
          statusHistory: [
            {
              status: 'COLLECTION',
              note: 'Device dropped off at front counter by helper.',
              updatedBy: staffUser._id,
              updatedAt: twoDaysAgo,
            },
          ],
        },
        timestamps: { createdAt: twoDaysAgo, updatedAt: twoDaysAgo },
      },
      {
        data: {
          ticketId: 'FIX-102',
          devicePhotoUrl: '/uploads/sample-fix-102.jpg',
          customerName: 'Priya Nair',
          customerPhone: '9876501234',
          deviceName: 'Dell Inspiron 15 Laptop',
          deviceCategory: 'Laptop',
          reportedIssue: 'Battery drains rapidly and laptop overheats',
          accessoriesLeft: ['Charger'],
          registeredBy: staffUser._id,
          isAcknowledgedByAdmin: true,
          status: 'CHECKUP',
          repairOutcome: 'PENDING',
          diagnosedIssue: 'Swollen battery cell and clogged cooling fan',
          partCost: 1800,
          laborCost: 600,
          paymentStatus: 'UNPAID',
          statusHistory: [
            {
              status: 'COLLECTION',
              note: 'Received at counter.',
              updatedBy: staffUser._id,
              updatedAt: threeDaysAgo,
            },
            {
              status: 'CHECKUP',
              note: 'Diagnostic complete; awaiting customer quote approval.',
              updatedBy: adminUser._id,
              updatedAt: twoDaysAgo,
            },
          ],
        },
        timestamps: { createdAt: threeDaysAgo, updatedAt: twoDaysAgo },
      },
      {
        data: {
          ticketId: 'FIX-103',
          devicePhotoUrl: '/uploads/sample-fix-103.jpg',
          customerName: 'Rohan Kulkarni',
          customerPhone: '9812345678',
          deviceName: 'Samsung Galaxy Tab S8',
          deviceCategory: 'Tablet',
          reportedIssue: 'Cracked screen and unresponsive touch strip',
          accessoriesLeft: ['S-Pen', 'Cover Case'],
          registeredBy: adminUser._id,
          isAcknowledgedByAdmin: true,
          status: 'REPAIRING',
          repairOutcome: 'PENDING',
          diagnosedIssue: 'Damaged digitizer assembly and flex connector',
          waitingForParts: true,
          partNeeded: 'OEM Display Flex Cable',
          estimatedCompletionDate: fourDaysAhead,
          partCost: 3200,
          laborCost: 900,
          paymentStatus: 'UNPAID',
          statusHistory: [
            {
              status: 'COLLECTION',
              note: 'Device checked in by admin.',
              updatedBy: adminUser._id,
              updatedAt: fourDaysAgo,
            },
            {
              status: 'CHECKUP',
              note: 'Screen replacement quote shared with customer.',
              updatedBy: adminUser._id,
              updatedAt: threeDaysAgo,
            },
            {
              status: 'REPAIRING',
              note: 'Customer approved repair; waiting for OEM Display Flex Cable.',
              updatedBy: adminUser._id,
              updatedAt: twoDaysAgo,
            },
          ],
        },
        timestamps: { createdAt: fourDaysAgo, updatedAt: twoDaysAgo },
      },
      {
        data: {
          ticketId: 'FIX-104',
          devicePhotoUrl: '/uploads/sample-fix-104.jpg',
          customerName: 'Sneha Verma',
          customerPhone: '9988776655',
          deviceName: 'LG 28L Convection Microwave',
          deviceCategory: 'Kitchen Appliance',
          reportedIssue: 'Heating stopped while turntable keeps spinning',
          accessoriesLeft: ['Glass Turntable'],
          registeredBy: adminUser._id,
          isAcknowledgedByAdmin: true,
          status: 'PICKUP',
          repairOutcome: 'REPAIRED',
          diagnosedIssue: 'Faulty high-voltage diode and blown thermal fuse',
          waitingForParts: false,
          partCost: 750,
          laborCost: 500,
          paymentStatus: 'UNPAID',
          readyAt: fiveDaysAgo,
          pickupDeadline,
          isPolicyExpired: false,
          statusHistory: [
            {
              status: 'COLLECTION',
              note: 'Microwave dropped off for heating check.',
              updatedBy: adminUser._id,
              updatedAt: eightDaysAgo,
            },
            {
              status: 'CHECKUP',
              note: 'High-voltage diode failure confirmed.',
              updatedBy: adminUser._id,
              updatedAt: new Date(now - 7 * DAY_MS),
            },
            {
              status: 'REPAIRING',
              note: 'Customer approved quote; parts replaced.',
              updatedBy: adminUser._id,
              updatedAt: new Date(now - 6 * DAY_MS),
            },
            {
              status: 'PICKUP',
              note: 'Tested and ready for pickup. 30-day pickup window started.',
              updatedBy: adminUser._id,
              updatedAt: fiveDaysAgo,
            },
          ],
        },
        timestamps: { createdAt: eightDaysAgo, updatedAt: fiveDaysAgo },
      },
      {
        data: {
          ticketId: 'FIX-105',
          devicePhotoUrl: '/uploads/sample-fix-105.jpg',
          customerName: 'Vikram Deshmukh',
          customerPhone: '9822334455',
          deviceName: 'iPhone 13 Pro',
          deviceCategory: 'Smartphone',
          reportedIssue: 'Charging port loose and battery draining fast',
          accessoriesLeft: ['Case'],
          registeredBy: staffUser._id,
          isAcknowledgedByAdmin: true,
          status: 'DELIVERED',
          repairOutcome: 'REPAIRED',
          diagnosedIssue: 'Oxidized lightning port flex and degraded battery',
          partCost: 2600,
          laborCost: 900,
          paymentStatus: 'PAID',
          paymentMethod: 'UPI',
          paidAt: daysAgo(12),
          readyAt: daysAgo(13),
          pickupDeadline: new Date(daysAgo(13).getTime() + 30 * DAY_MS),
          customerApproval: {
            decision: 'APPROVED',
            note: 'Please replace both battery and port.',
            source: 'ONLINE',
            respondedAt: daysAgo(15),
          },
          feedback: {
            rating: 5,
            comment: 'Super quick turnaround and transparent quote. Paid easily via UPI!',
            submittedAt: daysAgo(11),
          },
          statusHistory: [
            { status: 'COLLECTION', note: 'Received at counter.', updatedBy: staffUser._id, updatedAt: daysAgo(16) },
            { status: 'CHECKUP', note: 'Diagnosed port and battery issue.', updatedBy: adminUser._id, updatedAt: daysAgo(15) },
            { status: 'CHECKUP', note: 'Customer APPROVED the repair quotation (₹3,500) online.', updatedAt: daysAgo(15) },
            { status: 'REPAIRING', note: 'Battery and port replaced.', updatedBy: adminUser._id, updatedAt: daysAgo(14) },
            { status: 'PICKUP', note: 'Tested and ready.', updatedBy: adminUser._id, updatedAt: daysAgo(13) },
            { status: 'DELIVERED', note: 'Handed over — Payment received via UPI (₹3,500).', updatedBy: adminUser._id, updatedAt: daysAgo(12) },
          ],
        },
        timestamps: { createdAt: daysAgo(16), updatedAt: daysAgo(12) },
      },
      {
        data: {
          ticketId: 'FIX-106',
          devicePhotoUrl: '/uploads/sample-fix-106.jpg',
          customerName: 'Ananya Iyer',
          customerPhone: '9765432109',
          deviceName: 'OnePlus 11R',
          deviceCategory: 'Smartphone',
          reportedIssue: 'Display shows green vertical line after drop',
          accessoriesLeft: [],
          registeredBy: adminUser._id,
          isAcknowledgedByAdmin: true,
          status: 'DELIVERED',
          repairOutcome: 'REPAIRED',
          diagnosedIssue: 'Cracked AMOLED panel connector',
          partCost: 4200,
          laborCost: 800,
          paymentStatus: 'PAID',
          paymentMethod: 'UPI',
          paidAt: daysAgo(24),
          readyAt: daysAgo(25),
          pickupDeadline: new Date(daysAgo(25).getTime() + 30 * DAY_MS),
          customerApproval: {
            decision: 'APPROVED',
            note: 'Go ahead with OEM display.',
            source: 'ONLINE',
            respondedAt: daysAgo(27),
          },
          feedback: {
            rating: 5,
            comment: 'Screen looks brand new and live tracking kept me updated!',
            submittedAt: daysAgo(23),
          },
          statusHistory: [
            { status: 'COLLECTION', note: 'Checked in by admin.', updatedBy: adminUser._id, updatedAt: daysAgo(28) },
            { status: 'CHECKUP', note: 'AMOLED replacement required.', updatedBy: adminUser._id, updatedAt: daysAgo(27) },
            { status: 'REPAIRING', note: 'Replaced display assembly.', updatedBy: adminUser._id, updatedAt: daysAgo(26) },
            { status: 'PICKUP', note: 'Ready for pickup.', updatedBy: adminUser._id, updatedAt: daysAgo(25) },
            { status: 'DELIVERED', note: 'Handed over — Payment received via UPI (₹5,000).', updatedBy: adminUser._id, updatedAt: daysAgo(24) },
          ],
        },
        timestamps: { createdAt: daysAgo(28), updatedAt: daysAgo(24) },
      },
      {
        data: {
          ticketId: 'FIX-107',
          devicePhotoUrl: '/uploads/sample-fix-107.jpg',
          customerName: 'Karan Joshi',
          customerPhone: '9890123456',
          deviceName: 'HP Pavilion 14 Laptop',
          deviceCategory: 'Laptop',
          reportedIssue: 'Keyboard keys unresponsive after liquid spill',
          accessoriesLeft: ['Charger', 'Sleeve'],
          registeredBy: staffUser._id,
          isAcknowledgedByAdmin: true,
          status: 'DELIVERED',
          repairOutcome: 'REPAIRED',
          diagnosedIssue: 'Shorted keyboard membrane; motherboard clean',
          partCost: 1500,
          laborCost: 700,
          paymentStatus: 'PAID',
          paymentMethod: 'CASH',
          paidAt: daysAgo(45),
          readyAt: daysAgo(46),
          pickupDeadline: new Date(daysAgo(46).getTime() + 30 * DAY_MS),
          customerApproval: {
            decision: 'APPROVED',
            note: 'Approved over phone.',
            source: 'SHOP_RECORDED',
            respondedAt: daysAgo(48),
          },
          feedback: {
            rating: 4,
            comment: 'Good work and fair pricing. Took one extra day for keyboard stock.',
            submittedAt: daysAgo(44),
          },
          statusHistory: [
            { status: 'COLLECTION', note: 'Received at counter.', updatedBy: staffUser._id, updatedAt: daysAgo(49) },
            { status: 'CHECKUP', note: 'Checked spill damage.', updatedBy: adminUser._id, updatedAt: daysAgo(48) },
            { status: 'REPAIRING', note: 'Installed new keyboard unit.', updatedBy: adminUser._id, updatedAt: daysAgo(47) },
            { status: 'PICKUP', note: 'Ready for pickup.', updatedBy: adminUser._id, updatedAt: daysAgo(46) },
            { status: 'DELIVERED', note: 'Handed over — Payment received via Cash (₹2,200).', updatedBy: adminUser._id, updatedAt: daysAgo(45) },
          ],
        },
        timestamps: { createdAt: daysAgo(49), updatedAt: daysAgo(45) },
      },
      {
        data: {
          ticketId: 'FIX-108',
          devicePhotoUrl: '/uploads/sample-fix-108.jpg',
          customerName: 'Meera Patel',
          customerPhone: '9871122334',
          deviceName: 'JBL Bar 5.1 Soundbar',
          deviceCategory: 'Audio / Speaker',
          reportedIssue: 'No sound over HDMI ARC',
          accessoriesLeft: ['Remote', 'Power Cable'],
          registeredBy: adminUser._id,
          isAcknowledgedByAdmin: true,
          status: 'DELIVERED',
          repairOutcome: 'REPAIRED',
          diagnosedIssue: 'Faulty HDMI board capacitor',
          partCost: 1100,
          laborCost: 650,
          paymentStatus: 'PAID',
          paymentMethod: 'CARD',
          paidAt: daysAgo(72),
          readyAt: daysAgo(73),
          pickupDeadline: new Date(daysAgo(73).getTime() + 30 * DAY_MS),
          customerApproval: {
            decision: 'APPROVED',
            note: 'Proceed please.',
            source: 'ONLINE',
            respondedAt: daysAgo(75),
          },
          feedback: {
            rating: 5,
            comment: 'Sounds crystal clear again. Friendly staff!',
            submittedAt: daysAgo(71),
          },
          statusHistory: [
            { status: 'COLLECTION', note: 'Dropped off.', updatedBy: adminUser._id, updatedAt: daysAgo(76) },
            { status: 'CHECKUP', note: 'Board capacitor fault confirmed.', updatedBy: adminUser._id, updatedAt: daysAgo(75) },
            { status: 'REPAIRING', note: 'Replaced capacitor.', updatedBy: adminUser._id, updatedAt: daysAgo(74) },
            { status: 'PICKUP', note: 'Ready for collection.', updatedBy: adminUser._id, updatedAt: daysAgo(73) },
            { status: 'DELIVERED', note: 'Handed over — Payment received via Card (₹1,750).', updatedBy: adminUser._id, updatedAt: daysAgo(72) },
          ],
        },
        timestamps: { createdAt: daysAgo(76), updatedAt: daysAgo(72) },
      },
      {
        data: {
          ticketId: 'FIX-109',
          devicePhotoUrl: '/uploads/sample-fix-109.jpg',
          customerName: 'Siddharth Rao',
          customerPhone: '9845012345',
          deviceName: 'LG 55" Smart TV',
          deviceCategory: 'TV / Monitor',
          reportedIssue: 'Backlight dims on left half',
          accessoriesLeft: ['Remote'],
          registeredBy: staffUser._id,
          isAcknowledgedByAdmin: true,
          status: 'DELIVERED',
          repairOutcome: 'DECLINED',
          diagnosedIssue: 'Backlight array and diffuser panel need replacement (inspection fee only)',
          partCost: 0,
          laborCost: 300,
          paymentStatus: 'PAID',
          paymentMethod: 'CASH',
          paidAt: daysAgo(100),
          readyAt: daysAgo(101),
          pickupDeadline: new Date(daysAgo(101).getTime() + 30 * DAY_MS),
          customerApproval: {
            decision: 'DECLINED',
            note: 'Quote of ₹8,000 is close to buying a new TV.',
            source: 'ONLINE',
            respondedAt: daysAgo(102),
          },
          feedback: {
            rating: 4,
            comment: 'Honest diagnosis, paid inspection fee in cash and got the TV back quickly.',
            submittedAt: daysAgo(99),
          },
          statusHistory: [
            { status: 'COLLECTION', note: 'Received at counter.', updatedBy: staffUser._id, updatedAt: daysAgo(103) },
            { status: 'CHECKUP', note: 'Diagnosed backlight failure (₹8,000 repair estimate).', updatedBy: adminUser._id, updatedAt: daysAgo(102) },
            { status: 'PICKUP', note: 'Customer declined repair quote.', updatedBy: adminUser._id, updatedAt: daysAgo(101) },
            { status: 'DELIVERED', note: 'Returned — Inspection fee received via Cash (₹300).', updatedBy: adminUser._id, updatedAt: daysAgo(100) },
          ],
        },
        timestamps: { createdAt: daysAgo(103), updatedAt: daysAgo(100) },
      },
    ];

    for (const { data, timestamps } of sampleJobs) {
      await ensureRepairJob(data, timestamps);
    }

    const counter = await Counter.findOneAndUpdate(
      { _id: 'ticketId' },
      { $max: { seq: 109 } },
      { upsert: true, returnDocument: 'after' }
    );
    console.log(`Counter 'ticketId' seq ensured at ${counter.seq} (next ticket: FIX-${counter.seq + 1})`);
  } finally {
    await mongoose.disconnect();
    console.log('MongoDB disconnected.');
  }
};

seed()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
