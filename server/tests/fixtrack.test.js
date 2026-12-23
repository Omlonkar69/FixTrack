const fs = require('fs');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'fixtrack-test-jwt-secret-key';
process.env.JWT_EXPIRES_IN = '1d';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.ALLOWED_ADMIN_EMAILS = 'owner@gmail.com,father@gmail.com';
process.env.ALLOWED_STAFF_EMAILS = 'helper@gmail.com';
delete process.env.GOOGLE_CLIENT_ID;
delete process.env.SMTP_HOST;
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;

const app = require('../src/app');
const User = require('../src/models/User');
const Counter = require('../src/models/Counter');
const RepairJob = require('../src/models/RepairJob');
const Notification = require('../src/models/Notification');
const { runDailyReminders } = require('../src/services/notificationService');
const { uploadsDir } = require('../src/middleware/upload');

const DAY_MS = 24 * 60 * 60 * 1000;
const TINY_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
  0x00, 0x48, 0x00, 0x00, 0xff, 0xd9,
]);

// Lightweight query matcher so integration tests run deterministically
// through the real Express stack, middleware, Zod validators, JWT/bcrypt,
// and Mongoose models without requiring a running MongoDB daemon.
const matchesCondition = (doc, filter = {}) => {
  for (const [key, expected] of Object.entries(filter)) {
    if (key === '$and') {
      if (!expected.every((sub) => matchesCondition(doc, sub))) return false;
      continue;
    }
    if (key === '$or') {
      if (!expected.some((sub) => matchesCondition(doc, sub))) return false;
      continue;
    }

    const actual = doc[key];
    if (expected instanceof RegExp) {
      if (!expected.test(String(actual || ''))) return false;
      continue;
    }
    if (expected && typeof expected === 'object' && !(expected instanceof Date) && !(expected instanceof mongoose.Types.ObjectId)) {
      if ('$lt' in expected && !(actual && new Date(actual).getTime() < new Date(expected.$lt).getTime())) return false;
      if ('$nin' in expected && expected.$nin.includes(actual)) return false;
      if ('$ne' in expected && actual === expected.$ne) return false;
      continue;
    }
    if (expected instanceof mongoose.Types.ObjectId || actual instanceof mongoose.Types.ObjectId) {
      if (String(actual) !== String(expected)) return false;
      continue;
    }
    if (actual !== expected) return false;
  }
  return true;
};

const buildQuery = (resolver) => {
  let sortSpec = null;
  let limitCount = null;
  let isLean = false;

  const exec = async () => {
    let result = await resolver();
    if (Array.isArray(result)) {
      result = [...result];
      if (sortSpec) {
        const [[field, dir]] = Object.entries(sortSpec);
        result.sort((a, b) => {
          const av = a[field] instanceof Date ? a[field].getTime() : a[field];
          const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
          if (av === bv) return 0;
          return dir === -1 ? (av < bv ? 1 : -1) : av < bv ? -1 : 1;
        });
      }
      if (typeof limitCount === 'number') {
        result = result.slice(0, limitCount);
      }
      if (isLean) {
        return result.map((doc) => (doc && typeof doc.toObject === 'function' ? doc.toObject({ virtuals: false }) : { ...doc }));
      }
    } else if (isLean && result && typeof result.toObject === 'function') {
      return result.toObject({ virtuals: false });
    }
    return result;
  };

  const chain = {
    select() { return chain; },
    populate() { return chain; },
    sort(spec) { sortSpec = spec; return chain; },
    limit(n) { limitCount = n; return chain; },
    lean() { isLean = true; return exec(); },
    then(resolve, reject) { return exec().then(resolve, reject); },
    catch(reject) { return exec().catch(reject); },
  };
  return chain;
};

describe('FixTrack API Integration Tests', () => {
  const store = {
    users: [],
    jobs: [],
    notifications: [],
    seq: 104,
  };
  const createdFiles = [];
  const orig = {};

  let adminUser;
  let staffUser;
  let adminToken;
  let staffToken;

  const createSeededJob = async (overrides) => {
    const now = new Date();
    const job = new RepairJob({
      ticketId: 'FIX-199',
      devicePhotoUrl: '/uploads/sample.jpg',
      customerName: 'Default Customer',
      customerPhone: '9876543210',
      deviceName: 'Sample Device',
      reportedIssue: 'Does not turn on',
      accessoriesLeft: ['Charger'],
      registeredBy: staffUser._id,
      isAcknowledgedByAdmin: false,
      status: 'COLLECTION',
      repairOutcome: 'PENDING',
      partCost: 0,
      laborCost: 0,
      statusHistory: [
        {
          status: 'COLLECTION',
          note: 'Initial intake.',
          updatedBy: staffUser._id,
          updatedAt: overrides.createdAt || now,
        },
      ],
      ...overrides,
    });
    job.totalQuote = Math.round(((Number(job.partCost) || 0) + (Number(job.laborCost) || 0)) * 100) / 100;
    if (!job.createdAt) job.createdAt = now;
    if (!job.updatedAt) job.updatedAt = now;
    store.jobs.push(job);
    return job;
  };

  beforeAll(() => {
    orig.userFindOne = User.findOne;
    orig.userFindById = User.findById;
    orig.userCreate = User.create;
    orig.userSave = User.prototype.save;
    orig.jobFind = RepairJob.find;
    orig.jobFindOne = RepairJob.findOne;
    orig.jobFindById = RepairJob.findById;
    orig.jobSave = RepairJob.prototype.save;
    orig.jobPopulate = RepairJob.prototype.populate;
    orig.notifCreate = Notification.create;
    orig.notifFind = Notification.find;
    orig.notifCount = Notification.countDocuments;
    orig.notifFindOneAndUpdate = Notification.findOneAndUpdate;
    orig.counterGetNext = Counter.getNextSequence;
    orig.googleVerify = OAuth2Client.prototype.verifyIdToken;

    User.findOne = (filter) => buildQuery(() => store.users.find((u) => matchesCondition(u, filter)) || null);
    User.findById = (id) => buildQuery(() => store.users.find((u) => String(u._id) === String(id)) || null);
    User.create = async (data) => {
      const user = new User(data);
      await user.validate();
      await user.save();
      return user;
    };
    User.prototype.save = async function () {
      if (this.isModified('password') && this.password && !this.password.startsWith('$2')) {
        const bcrypt = require('bcryptjs');
        this.password = await bcrypt.hash(this.password, 10);
      }
      const idx = store.users.findIndex((u) => String(u._id) === String(this._id));
      if (idx === -1) store.users.push(this);
      else store.users[idx] = this;
      return this;
    };

    RepairJob.find = (filter = {}) => buildQuery(() => store.jobs.filter((j) => matchesCondition(j, filter)));
    RepairJob.findOne = (filter = {}) => buildQuery(() => store.jobs.find((j) => matchesCondition(j, filter)) || null);
    RepairJob.findById = (id) => {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        const err = new Error('Cast to ObjectId failed');
        err.name = 'CastError';
        err.path = '_id';
        return Promise.reject(err);
      }
      return buildQuery(() => store.jobs.find((j) => String(j._id) === String(id)) || null);
    };
    RepairJob.prototype.save = async function () {
      const now = new Date();
      this.totalQuote = Math.round(((Number(this.partCost) || 0) + (Number(this.laborCost) || 0)) * 100) / 100;
      if (!this.createdAt) this.createdAt = now;
      this.updatedAt = now;
      const idx = store.jobs.findIndex((j) => String(j._id) === String(this._id));
      if (idx === -1) store.jobs.push(this);
      else store.jobs[idx] = this;
      return this;
    };
    RepairJob.prototype.populate = async function (field) {
      if (field === 'registeredBy' && this.registeredBy && !this.registeredBy.name) {
        const found = store.users.find((u) => String(u._id) === String(this.registeredBy));
        if (found) {
          this._populatedReg = { _id: found._id, name: found.name, email: found.email, role: found.role };
        }
      }
      return this;
    };

    Notification.create = async (data) => {
      const notif = new Notification(data);
      await notif.validate();
      store.notifications.push(notif);
      return notif;
    };
    Notification.find = (filter = {}) =>
      buildQuery(() => store.notifications.filter((n) => matchesCondition(n, filter)));
    Notification.countDocuments = async (filter = {}) =>
      store.notifications.filter((n) => matchesCondition(n, filter)).length;
    Notification.findOneAndUpdate = async (filter, update) => {
      const notif = store.notifications.find((n) => matchesCondition(n, filter));
      if (!notif) return null;
      Object.assign(notif, update);
      return notif;
    };

    Counter.getNextSequence = async () => {
      store.seq += 1;
      return store.seq;
    };
  });

  beforeEach(async () => {
    store.users = [];
    store.jobs = [];
    store.notifications = [];
    store.seq = 104;
    delete process.env.GOOGLE_CLIENT_ID;
    OAuth2Client.prototype.verifyIdToken = orig.googleVerify;

    adminUser = await User.create({
      name: 'Shop Admin',
      email: 'admin@fixtrack.com',
      password: 'Admin@123',
      authProvider: 'local',
      role: 'admin',
      isActive: true,
    });
    staffUser = await User.create({
      name: 'Shop Helper',
      email: 'staff@fixtrack.com',
      password: 'Staff@123',
      authProvider: 'local',
      role: 'staff',
      isActive: true,
    });

    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@fixtrack.com', password: 'Admin@123' });
    adminToken = adminRes.body.data.token;

    const staffRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff@fixtrack.com', password: 'Staff@123' });
    staffToken = staffRes.body.data.token;
  });

  afterAll(() => {
    for (const filePath of createdFiles) {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
    User.findOne = orig.userFindOne;
    User.findById = orig.userFindById;
    User.create = orig.userCreate;
    User.prototype.save = orig.userSave;
    RepairJob.find = orig.jobFind;
    RepairJob.findOne = orig.jobFindOne;
    RepairJob.findById = orig.jobFindById;
    RepairJob.prototype.save = orig.jobSave;
    RepairJob.prototype.populate = orig.jobPopulate;
    Notification.create = orig.notifCreate;
    Notification.find = orig.notifFind;
    Notification.countDocuments = orig.notifCount;
    Notification.findOneAndUpdate = orig.notifFindOneAndUpdate;
    Counter.getNextSequence = orig.counterGetNext;
    OAuth2Client.prototype.verifyIdToken = orig.googleVerify;
  });

  test('logs in Admin and Staff without leaking secrets, and blocks Staff from Admin-only routes (403)', async () => {
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@fixtrack.com', password: 'Admin@123' });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.success).toBe(true);
    expect(adminLogin.body.data.user.role).toBe('admin');
    expect(adminLogin.body.data.user.password).toBeUndefined();
    expect(adminLogin.body.data.user.googleId).toBeUndefined();

    const staffLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff@fixtrack.com', password: 'Staff@123' });
    expect(staffLogin.status).toBe(200);
    expect(staffLogin.body.data.user.role).toBe('staff');
    expect(staffLogin.body.data.user.password).toBeUndefined();

    // Closed signup — no /api/auth/register endpoint
    const registerRes = await request(app).post('/api/auth/register').send({});
    expect(registerRes.status).toBe(404);

    // Staff denied on Admin-only endpoints
    const staffJobs = await request(app)
      .get('/api/jobs')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffJobs.status).toBe(403);

    const staffParts = await request(app)
      .get('/api/jobs/parts-list')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffParts.status).toBe(403);

    const staffReminders = await request(app)
      .post('/api/admin/run-reminders')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffReminders.status).toBe(403);

    const staffNotifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffNotifs.status).toBe(403);

    const staffAnalytics = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffAnalytics.status).toBe(403);
  });

  test('enforces optional config and allowlist restrictions on Google Sign-In', async () => {
    const disabledRes = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'any-token' });
    expect(disabledRes.status).toBe(503);

    process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: 'google-stranger-1',
        email: 'stranger@gmail.com',
        email_verified: true,
        name: 'Stranger',
      }),
    });
    const deniedRes = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'valid-token-stranger', role: 'admin' });
    expect(deniedRes.status).toBe(403);

    OAuth2Client.prototype.verifyIdToken = async () => ({
      getPayload: () => ({
        sub: 'google-owner-1',
        email: 'owner@gmail.com',
        email_verified: true,
        name: 'Shop Owner',
        picture: 'https://example.com/owner.png',
      }),
    });
    const allowedRes = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'valid-token-owner' });
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.body.data.user.role).toBe('admin');
    expect(allowedRes.body.data.user.authProvider).toBe('google');
    expect(allowedRes.body.data.user.googleId).toBeUndefined();

    // Password login attempt on Google-only account returns clear 401 message
    const pwOnGoogle = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner@gmail.com', password: 'SomePassword@1' });
    expect(pwOnGoogle.status).toBe(401);
    expect(pwOnGoogle.body.message).toMatch(/Google Sign-In/i);
  });

  test('creates repair jobs via POST /api/jobs with photo upload, sequential FIX-xxx IDs, and registeredBy tracking', async () => {
    const staffIntake = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${staffToken}`)
      .field('customerName', 'Aarav Mehta')
      .field('customerPhone', '9876543210')
      .field('deviceName', 'Sony Bravia TV')
      .field('reportedIssue', 'No display output')
      .field('accessoriesLeft', JSON.stringify(['Remote', 'Power Cable']))
      .attach('devicePhoto', TINY_JPEG, { filename: 'sony.jpg', contentType: 'image/jpeg' });

    expect(staffIntake.status).toBe(201);
    expect(staffIntake.body.success).toBe(true);
    expect(staffIntake.body.data.ticketId).toBe('FIX-105');
    expect(staffIntake.body.data.deviceCategory).toBe('TV / Monitor');
    expect(staffIntake.body.data.isAcknowledgedByAdmin).toBe(false);
    expect(String(staffIntake.body.data.registeredBy)).toBe(String(staffUser._id));
    expect(staffIntake.body.data.accessoriesLeft).toEqual(['Remote', 'Power Cable']);
    expect(staffIntake.body.data.statusHistory).toHaveLength(1);
    expect(staffIntake.body.data.statusHistory[0].status).toBe('COLLECTION');

    // Immediate customer notification sent on intake
    const intakeNotif = store.notifications.find(
      (n) => n.ticketId === 'FIX-105' && n.recipientRole === 'CUSTOMER'
    );
    expect(intakeNotif).toBeDefined();
    expect(intakeNotif.type).toBe('STATUS_UPDATE');
    expect(intakeNotif.message).toMatch(/Device Received/i);

    const uploadedFile = path.join(uploadsDir, path.basename(staffIntake.body.data.devicePhotoUrl));
    createdFiles.push(uploadedFile);
    expect(fs.existsSync(uploadedFile)).toBe(true);

    const adminIntake = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('customerName', 'Priya Nair')
      .field('customerPhone', '9123456789')
      .field('deviceName', 'Dell Laptop')
      .field('deviceCategory', 'Laptop')
      .field('reportedIssue', 'Battery swelling')
      .attach('devicePhoto', TINY_JPEG, { filename: 'dell.jpg', contentType: 'image/jpeg' });

    expect(adminIntake.status).toBe(201);
    expect(adminIntake.body.data.ticketId).toBe('FIX-106');
    expect(adminIntake.body.data.deviceCategory).toBe('Laptop');
    expect(adminIntake.body.data.isAcknowledgedByAdmin).toBe(true);
    expect(String(adminIntake.body.data.registeredBy)).toBe(String(adminUser._id));
    createdFiles.push(path.join(uploadsDir, path.basename(adminIntake.body.data.devicePhotoUrl)));

    // Reject non-image uploads
    const badUpload = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${staffToken}`)
      .field('customerName', 'Bad Upload')
      .field('customerPhone', '9000000000')
      .field('deviceName', 'Radio')
      .field('reportedIssue', 'Static')
      .attach('devicePhoto', Buffer.from('not-an-image'), { filename: 'note.txt', contentType: 'text/plain' });
    expect(badUpload.status).toBe(400);
  });

  test('strictly enforces 10-digit integer mobile numbers on intake and tracking', async () => {
    const invalidPhones = ['98765', '98765432101', '+919876543210', '98765 43210', '98765-43210', '98765abcde', '987654321.5'];

    for (const badPhone of invalidPhones) {
      const res = await request(app)
        .post('/api/jobs')
        .set('Authorization', `Bearer ${staffToken}`)
        .field('customerName', 'Phone Test')
        .field('customerPhone', badPhone)
        .field('deviceName', 'iPhone 14')
        .field('reportedIssue', 'Screen crack')
        .attach('devicePhoto', TINY_JPEG, { filename: 'phone.jpg', contentType: 'image/jpeg' });
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    }

    await createSeededJob({ ticketId: 'FIX-120', customerPhone: '9876543210', status: 'CHECKUP' });

    for (const badPhone of ['98765', '+919876543210', '98765-43210', '98765abcde']) {
      const trackRes = await request(app)
        .get('/api/track/FIX-120')
        .query({ phone: badPhone });
      expect(trackRes.status).toBe(400);
    }

    const numericApproval = await request(app)
      .post('/api/track/FIX-120/approval')
      .send({ phone: 987654321.5, decision: 'APPROVED' });
    expect(numericApproval.status).toBe(400);
  });

  test('enforces the 4-stage state machine, customer permission, immediate notifications, and payment method', async () => {
    const job = await createSeededJob({ ticketId: 'FIX-105', status: 'COLLECTION', deviceCategory: 'Laptop' });

    // Invalid jump: COLLECTION -> PICKUP must fail with 400
    const badJump = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PICKUP' });
    expect(badJump.status).toBe(400);

    // Valid: COLLECTION -> CHECKUP notifies customer immediately
    const toCheckup = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CHECKUP', note: 'Opened for diagnostics.' });
    expect(toCheckup.status).toBe(200);
    expect(toCheckup.body.data.status).toBe('CHECKUP');
    expect(toCheckup.body.data.isAcknowledgedByAdmin).toBe(true);
    expect(
      store.notifications.some(
        (n) => n.ticketId === 'FIX-105' && n.recipientRole === 'CUSTOMER' && /Checkup/i.test(n.message)
      )
    ).toBe(true);

    // Set quote -> customer gets QUOTE_READY notification (no partCost/laborCost leaked)
    const quoteRes = await request(app)
      .patch(`/api/jobs/${job._id}/quote`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ diagnosedIssue: 'Faulty motherboard IC', partCost: 2500, laborCost: 1000 });
    expect(quoteRes.status).toBe(200);
    const quoteNotif = store.notifications.find(
      (n) => n.ticketId === 'FIX-105' && n.type === 'QUOTE_READY' && n.recipientRole === 'CUSTOMER'
    );
    expect(quoteNotif).toBeDefined();
    expect(quoteNotif.message).not.toMatch(/2500|1000/);

    // Invalid jump: CHECKUP -> DELIVERED must fail with 400
    const badJump2 = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'DELIVERED' });
    expect(badJump2.status).toBe(400);

    // Moving out of CHECKUP without customer permission fails with 400
    const unapprovedRepair = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'REPAIRING' });
    expect(unapprovedRepair.status).toBe(400);

    const unapprovedDecline = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PICKUP' });
    expect(unapprovedDecline.status).toBe(400);

    // Customer declines repair quote online on /api/track/FIX-105/approval
    const declineRes = await request(app)
      .post('/api/track/FIX-105/approval')
      .send({ phone: '9876543210', decision: 'DECLINED', note: 'Too costly right now.' });
    expect(declineRes.status).toBe(200);
    expect(declineRes.body.data.customerApproval.decision).toBe('DECLINED');
    expect(declineRes.body.data.customerApproval.source).toBe('ONLINE');

    // Duplicate decision is blocked with 409
    const dupRes = await request(app)
      .post('/api/track/FIX-105/approval')
      .send({ phone: '9876543210', decision: 'APPROVED' });
    expect(dupRes.status).toBe(409);

    // Admin notified of customer decision
    expect(
      store.notifications.some(
        (n) => n.ticketId === 'FIX-105' && n.recipientRole === 'ADMIN' && n.type === 'CUSTOMER_APPROVAL'
      )
    ).toBe(true);

    // Admin cannot start repairing after customer declined
    const blockedRepair = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'REPAIRING' });
    expect(blockedRepair.status).toBe(400);

    // Valid: CHECKUP -> PICKUP (quote rejected) sets DECLINED and +30 days deadline
    const toPickupDeclined = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PICKUP', note: 'Customer declined repair quote.' });
    expect(toPickupDeclined.status).toBe(200);
    expect(toPickupDeclined.body.data.status).toBe('PICKUP');
    expect(toPickupDeclined.body.data.repairOutcome).toBe('DECLINED');
    const diffDays = Math.round(
      (new Date(toPickupDeclined.body.data.pickupDeadline).getTime() -
        new Date(toPickupDeclined.body.data.readyAt).getTime()) /
        DAY_MS
    );
    expect(diffDays).toBe(30);

    // DELIVERED with PAID requires paymentMethod
    const missingMethod = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'DELIVERED', paymentStatus: 'PAID' });
    expect(missingMethod.status).toBe(400);

    // Valid: PICKUP -> DELIVERED with PAID + CASH
    const delivered = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'DELIVERED',
        paymentStatus: 'PAID',
        paymentMethod: 'CASH',
        note: 'Handed back to customer.',
      });
    expect(delivered.status).toBe(200);
    expect(delivered.body.data.status).toBe('DELIVERED');
    expect(delivered.body.data.paymentStatus).toBe('PAID');
    expect(delivered.body.data.paymentMethod).toBe('CASH');
    expect(delivered.body.data.paidAt).toBeDefined();

    // Update payment method post-delivery via PATCH /api/jobs/:id/payment
    const updatedPayment = await request(app)
      .patch(`/api/jobs/${job._id}/payment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentMethod: 'UPI', note: 'Customer switched to UPI QR.' });
    expect(updatedPayment.status).toBe(200);
    expect(updatedPayment.body.data.paymentMethod).toBe('UPI');

    // Customer delivered notification sent immediately
    expect(
      store.notifications.some(
        (n) => n.ticketId === 'FIX-105' && n.recipientRole === 'CUSTOMER' && /Delivered/i.test(n.message)
      )
    ).toBe(true);
  });

  test('supports customer approval leading to REPAIRING, quote revision reset, and post-delivery feedback', async () => {
    const job = await createSeededJob({
      ticketId: 'FIX-130',
      customerPhone: '9112233445',
      deviceName: 'iPhone 15',
      deviceCategory: 'Smartphone',
      status: 'CHECKUP',
      diagnosedIssue: 'Cracked display',
      partCost: 4000,
      laborCost: 1000,
    });

    // Customer approves online
    const approveRes = await request(app)
      .post('/api/track/FIX-130/approval')
      .send({ phone: '9112233445', decision: 'APPROVED', note: 'Go ahead!' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.customerApproval.decision).toBe('APPROVED');

    // Admin cannot mark declined after customer approved
    const blockDecline = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PICKUP' });
    expect(blockDecline.status).toBe(400);

    // Revising quote resets customerApproval to PENDING
    const reviseRes = await request(app)
      .patch(`/api/jobs/${job._id}/quote`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ partCost: 4500, laborCost: 1000 });
    expect(reviseRes.status).toBe(200);
    expect(reviseRes.body.data.customerApproval.decision).toBe('PENDING');

    // Feedback rejected before delivery
    const earlyFeedback = await request(app)
      .post('/api/track/FIX-130/feedback')
      .send({ phone: '9112233445', rating: 5, comment: 'Too early' });
    expect(earlyFeedback.status).toBe(400);

    // Move CHECKUP -> REPAIRING with verbal confirmation -> PICKUP -> DELIVERED (UPI)
    const toRepair = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'REPAIRING', customerPermissionConfirmed: true, note: 'Approved revised quote on call.' });
    expect(toRepair.status).toBe(200);
    expect(toRepair.body.data.customerApproval.source).toBe('SHOP_RECORDED');

    const toPickup = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PICKUP' });
    expect(toPickup.status).toBe(200);
    expect(toPickup.body.data.repairOutcome).toBe('REPAIRED');

    const toDelivered = await request(app)
      .patch(`/api/jobs/${job._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'DELIVERED', paymentStatus: 'PAID', paymentMethod: 'UPI' });
    expect(toDelivered.status).toBe(200);

    // Submit feedback
    const fbRes = await request(app)
      .post('/api/track/FIX-130/feedback')
      .send({ phone: '9112233445', rating: 5, comment: 'Fast and clean display replacement!' });
    expect(fbRes.status).toBe(201);
    expect(fbRes.body.data.feedback.rating).toBe(5);

    // Duplicate feedback rejected
    const dupFb = await request(app)
      .post('/api/track/FIX-130/feedback')
      .send({ phone: '9112233445', rating: 4 });
    expect(dupFb.status).toBe(409);

    // Admin notified and public track exposes feedback + paymentMethod without internal costs
    expect(
      store.notifications.some(
        (n) => n.ticketId === 'FIX-130' && n.recipientRole === 'ADMIN' && n.type === 'FEEDBACK'
      )
    ).toBe(true);

    const trackRes = await request(app).get('/api/track/FIX-130').query({ phone: '9112233445' });
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.data.paymentMethod).toBe('UPI');
    expect(trackRes.body.data.feedback.rating).toBe(5);
    expect(trackRes.body.data.partCost).toBeUndefined();
    expect(trackRes.body.data.laborCost).toBeUndefined();
  });

  test('computes accurate analytics for top repaired category, payment methods, online vs cash, and feedback', async () => {
    await createSeededJob({
      ticketId: 'FIX-201',
      deviceName: 'iPhone 13',
      deviceCategory: 'Smartphone',
      status: 'DELIVERED',
      repairOutcome: 'REPAIRED',
      partCost: 2000,
      laborCost: 1000,
      paymentStatus: 'PAID',
      paymentMethod: 'UPI',
      paidAt: new Date(),
      customerApproval: { decision: 'APPROVED', source: 'ONLINE', respondedAt: new Date() },
      feedback: { rating: 5, comment: 'Awesome!', submittedAt: new Date() },
    });
    await createSeededJob({
      ticketId: 'FIX-202',
      deviceName: 'OnePlus Nord',
      // No explicit deviceCategory — tests legacy inference fallback
      status: 'DELIVERED',
      repairOutcome: 'REPAIRED',
      partCost: 1500,
      laborCost: 500,
      paymentStatus: 'PAID',
      paymentMethod: 'CARD',
      paidAt: new Date(),
      customerApproval: { decision: 'APPROVED', source: 'ONLINE', respondedAt: new Date() },
      feedback: { rating: 4, comment: 'Great service', submittedAt: new Date() },
    });
    await createSeededJob({
      ticketId: 'FIX-203',
      deviceName: 'Dell XPS 13',
      deviceCategory: 'Laptop',
      status: 'DELIVERED',
      repairOutcome: 'REPAIRED',
      partCost: 3000,
      laborCost: 1000,
      paymentStatus: 'PAID',
      paymentMethod: 'CASH',
      paidAt: new Date(),
      customerApproval: { decision: 'DECLINED', source: 'ONLINE', respondedAt: new Date() },
    });

    const res = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const { summary, topRepairedCategory, paymentChannelSplit, feedbackSummary } = res.body.data;
    expect(summary.totalJobs).toBe(3);
    expect(summary.repairedCount).toBe(3);
    expect(summary.totalRevenue).toBe(9000);
    expect(summary.averageRating).toBe(4.5);
    expect(summary.feedbackCount).toBe(2);
    expect(topRepairedCategory).toEqual({ category: 'Smartphone', count: 2 });
    expect(paymentChannelSplit.online).toEqual({ count: 2, revenue: 5000 });
    expect(paymentChannelSplit.cash).toEqual({ count: 1, revenue: 4000 });
    expect(feedbackSummary.recentFeedback).toHaveLength(2);
  });

  test('enforces pricing privacy on GET /api/track/:ticketId and exposes totalQuote only', async () => {
    const job = await createSeededJob({
      ticketId: 'FIX-107',
      customerPhone: '9876501234',
      status: 'CHECKUP',
      diagnosedIssue: 'Faulty HDMI controller IC',
      partCost: 1450,
      laborCost: 550,
    });
    expect(job.totalQuote).toBe(2000);

    const res = await request(app)
      .get('/api/track/FIX-107')
      .query({ phone: '9876501234' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.ticketId).toBe('FIX-107');
    expect(res.body.data.totalQuote).toBe(2000);
    expect(res.body.data.diagnosedIssue).toBe('Faulty HDMI controller IC');
    // Sensitive internal fields must never appear
    expect(res.body.data.partCost).toBeUndefined();
    expect(res.body.data.laborCost).toBeUndefined();
    expect(res.body.data.registeredBy).toBeUndefined();
    expect(res.body.data.customerPhone).toBeUndefined();
    expect(res.body.data.statusHistory[0].updatedBy).toBeUndefined();
  });

  test('returns 404 for wrong phone number or unknown ticket, and 400 when phone is missing on /api/track/:ticketId', async () => {
    await createSeededJob({ ticketId: 'FIX-108', customerPhone: '9988776655', status: 'CHECKUP' });

    const wrongPhone = await request(app)
      .get('/api/track/FIX-108')
      .query({ phone: '1111111111' });
    expect(wrongPhone.status).toBe(404);
    expect(wrongPhone.body.success).toBe(false);

    const missingPhone = await request(app).get('/api/track/FIX-108');
    expect(missingPhone.status).toBe(400);

    const unknownTicket = await request(app)
      .get('/api/track/FIX-999')
      .query({ phone: '9988776655' });
    expect(unknownTicket.status).toBe(404);
  });

  test('updates quote totals and lists waiting-for-parts jobs in GET /api/jobs/parts-list', async () => {
    const job = await createSeededJob({ ticketId: 'FIX-109', status: 'REPAIRING' });

    const quoteRes = await request(app)
      .patch(`/api/jobs/${job._id}/quote`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        diagnosedIssue: 'Blown backlight driver',
        partCost: 2200,
        laborCost: 800,
        waitingForParts: true,
        partNeeded: 'LED Driver Board v2',
      });
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.data.totalQuote).toBe(3000);
    expect(quoteRes.body.data.waitingForParts).toBe(true);

    const partsRes = await request(app)
      .get('/api/jobs/parts-list')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(partsRes.status).toBe(200);
    expect(partsRes.body.data).toHaveLength(1);
    expect(partsRes.body.data[0].partNeeded).toBe('LED Driver Board v2');
  });

  test('runDailyReminders() logs customer pickup reminder, expires overdue pickup policy, and alerts admin on untouched COLLECTION jobs', async () => {
    const now = Date.now();
    await createSeededJob({
      ticketId: 'FIX-110',
      deviceName: 'LG Microwave',
      customerPhone: '9988776655',
      status: 'PICKUP',
      repairOutcome: 'REPAIRED',
      readyAt: new Date(now - 5 * DAY_MS),
      pickupDeadline: new Date(now + 25 * DAY_MS),
      isPolicyExpired: false,
    });

    const expiredJob = await createSeededJob({
      ticketId: 'FIX-111',
      deviceName: 'Old Amplifier',
      customerPhone: '9900001111',
      status: 'PICKUP',
      repairOutcome: 'REPAIRED',
      readyAt: new Date(now - 31 * DAY_MS),
      pickupDeadline: new Date(now - 1 * DAY_MS),
      isPolicyExpired: false,
    });

    const untouchedTime = new Date(now - 2 * DAY_MS);
    const untouchedJob = await createSeededJob({
      ticketId: 'FIX-112',
      deviceName: 'Samsung Monitor',
      status: 'COLLECTION',
      createdAt: untouchedTime,
      updatedAt: untouchedTime,
    });

    const summary = await runDailyReminders();
    expect(summary).toEqual({
      customerRemindersSent: 1,
      policyExpiredCount: 1,
      adminUntouchedAlertsSent: 1,
    });

    const customerActive = store.notifications.find(
      (n) => n.ticketId === 'FIX-110' && n.recipientRole === 'CUSTOMER'
    );
    expect(customerActive).toBeDefined();
    expect(customerActive.message).toMatch(/25 day\(s\) left/);

    const customerExpired = store.notifications.find(
      (n) => n.ticketId === 'FIX-111' && n.recipientRole === 'CUSTOMER'
    );
    expect(customerExpired).toBeDefined();
    expect(customerExpired.message).toMatch(/expired/i);
    expect(expiredJob.isPolicyExpired).toBe(true);

    const adminAlert = store.notifications.find(
      (n) => n.ticketId === 'FIX-112' && n.recipientRole === 'ADMIN'
    );
    expect(adminAlert).toBeDefined();
    expect(adminAlert.message).toMatch(/Action Required: Samsung Monitor \(Ticket #FIX-112\)/);
    // Untouched COLLECTION job timestamp must remain unchanged
    expect(untouchedJob.updatedAt.getTime()).toBe(untouchedTime.getTime());

    // Running again same day without force skips already-reminded and expired PICKUP jobs
    const secondRun = await runDailyReminders();
    expect(secondRun.customerRemindersSent).toBe(0);
    expect(secondRun.policyExpiredCount).toBe(0);

    // Admin notification endpoints reflect unread count and mark-as-read scoping
    const notifList = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(notifList.status).toBe(200);
    expect(notifList.body.data.unreadCount).toBe(2);

    const markAdminRead = await request(app)
      .patch(`/api/notifications/${adminAlert._id}/read`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(markAdminRead.status).toBe(200);
    expect(markAdminRead.body.data.isRead).toBe(true);

    const markCustomerRead = await request(app)
      .patch(`/api/notifications/${customerActive._id}/read`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(markCustomerRead.status).toBe(404);
  });
});
