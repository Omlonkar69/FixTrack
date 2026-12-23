const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/apiError');

const protect = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Authentication required.');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(401, 'Authentication required.');
    }

    const secret = process.env.JWT_SECRET;
    if (!secret || !secret.trim()) {
      throw new ApiError(500, 'Authentication service is not configured.');
    }

    const decoded = jwt.verify(token, secret);
    if (!decoded || !decoded.id) {
      throw new ApiError(401, 'Invalid authentication token.');
    }

    const user = await User.findById(decoded.id).select(
      'name email role avatarUrl authProvider isActive'
    );

    if (!user) {
      throw new ApiError(401, 'User account no longer exists.');
    }

    if (user.isActive === false) {
      throw new ApiError(403, 'This account has been deactivated.');
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
};

const authorize = (...roles) => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.'));
  }

  if (!roles.includes(req.user.role)) {
    return next(new ApiError(403, 'You do not have permission to perform this action.'));
  }

  return next();
};

module.exports = {
  protect,
  authorize,
};
