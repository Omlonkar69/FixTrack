const jwt = require('jsonwebtoken');

const parseEmailList = (rawValue) => {
  if (!rawValue || typeof rawValue !== 'string') {
    return [];
  }

  return rawValue
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
};

const getAllowlistedRole = (email) => {
  if (!email || typeof email !== 'string') {
    return null;
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) {
    return null;
  }

  const adminEmails = parseEmailList(process.env.ALLOWED_ADMIN_EMAILS);
  if (adminEmails.includes(normalizedEmail)) {
    return 'admin';
  }

  const staffEmails = parseEmailList(process.env.ALLOWED_STAFF_EMAILS);
  if (staffEmails.includes(normalizedEmail)) {
    return 'staff';
  }

  return null;
};

const signToken = (user) => {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error('JWT_SECRET is not configured.');
  }

  const payload = {
    id: user._id ? user._id.toString() : String(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
  };

  return jwt.sign(payload, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

const serializeUser = (user) => ({
  id: user._id ? user._id.toString() : String(user.id),
  name: user.name,
  email: user.email,
  role: user.role,
  avatarUrl: user.avatarUrl ?? null,
  authProvider: user.authProvider,
});

module.exports = {
  getAllowlistedRole,
  signToken,
  serializeUser,
};
