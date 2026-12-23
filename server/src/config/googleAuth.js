const { OAuth2Client } = require('google-auth-library');

let cachedClientId = null;
let cachedClient = null;

const getGoogleClientId = () => {
  const value = process.env.GOOGLE_CLIENT_ID;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
};

const getGoogleClient = () => {
  const clientId = getGoogleClientId();
  if (!clientId) {
    return null;
  }

  if (!cachedClient || cachedClientId !== clientId) {
    cachedClient = new OAuth2Client(clientId);
    cachedClientId = clientId;
  }

  return cachedClient;
};

const verifyGoogleIdToken = async (idToken) => {
  const clientId = getGoogleClientId();
  const client = getGoogleClient();

  if (!client || !clientId) {
    return null;
  }

  const ticket = await client.verifyIdToken({
    idToken,
    audience: clientId,
  });

  return ticket.getPayload();
};

module.exports = {
  getGoogleClientId,
  getGoogleClient,
  verifyGoogleIdToken,
};
