const { z } = require('zod');

const emailField = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim() : value),
  z.email('Please provide a valid email address.')
);

const loginSchema = z.object({
  email: emailField,
  password: z.string({ error: 'Password is required.' }).min(1, 'Password is required.'),
});

const googleLoginSchema = z.object({
  credential: z
    .string({ error: 'Google credential token is required.' })
    .trim()
    .min(1, 'Google credential token is required.'),
});

module.exports = {
  loginSchema,
  googleLoginSchema,
};
