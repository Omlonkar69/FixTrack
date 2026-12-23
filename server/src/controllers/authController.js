const User = require('../models/User');
const { getGoogleClientId, verifyGoogleIdToken } = require('../config/googleAuth');
const { getAllowlistedRole, signToken, serializeUser } = require('../utils/auth');
const ApiError = require('../utils/apiError');
const { loginSchema, googleLoginSchema } = require('../validators/authValidators');

const login = async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const normalizedEmail = email.toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select('+password');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (user.isActive === false) {
    throw new ApiError(403, 'This account has been deactivated. Please contact a shop admin.');
  }

  if (!user.password) {
    throw new ApiError(401, 'This account uses Google Sign-In. Please continue with Google.');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const token = signToken(user);
  return res.status(200).json({
    success: true,
    data: {
      token,
      user: serializeUser(user),
    },
  });
};

const googleLogin = async (req, res) => {
  if (!getGoogleClientId()) {
    throw new ApiError(503, 'Google Sign-In is not configured on this server.');
  }

  const { credential } = googleLoginSchema.parse(req.body);

  let payload;
  try {
    payload = await verifyGoogleIdToken(credential);
  } catch {
    throw new ApiError(401, 'Invalid or expired Google sign-in token.');
  }

  if (!payload) {
    throw new ApiError(401, 'Invalid or expired Google sign-in token.');
  }

  const { sub, email, email_verified: emailVerified, name, picture } = payload;

  if (!sub || !email || emailVerified !== true) {
    throw new ApiError(403, 'A verified Google email address is required.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  let user = await User.findOne({
    $or: [{ googleId: sub }, { email: normalizedEmail }],
  });

  if (user) {
    if (user.isActive === false) {
      throw new ApiError(403, 'This account has been deactivated. Please contact a shop admin.');
    }

    if (user.googleId && user.googleId !== sub) {
      throw new ApiError(403, 'This account is already linked to a different Google account.');
    }

    if (!user.googleId) {
      user.googleId = sub;
      user.authProvider = user.authProvider === 'local' ? 'both' : user.authProvider;
      if (!user.avatarUrl && picture) {
        user.avatarUrl = picture;
      }
      await user.save();
    }
  } else {
    const role = getAllowlistedRole(normalizedEmail);
    if (!role) {
      throw new ApiError(
        403,
        'This Google account is not authorized to access FixTrack. Please contact a shop admin.'
      );
    }

    const displayName = (typeof name === 'string' && name.trim()) || normalizedEmail.split('@')[0];
    user = await User.create({
      name: displayName,
      email: normalizedEmail,
      googleId: sub,
      avatarUrl: picture || null,
      authProvider: 'google',
      role,
      isActive: true,
    });
  }

  const token = signToken(user);
  return res.status(200).json({
    success: true,
    data: {
      token,
      user: serializeUser(user),
    },
  });
};

const getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    data: serializeUser(req.user),
  });
};

module.exports = {
  login,
  googleLogin,
  getMe,
};
