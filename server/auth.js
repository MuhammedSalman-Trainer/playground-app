const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const User = require('./models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-insecure-secret';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '30d';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const GOOGLE_REDIRECT_URI =
  process.env.GOOGLE_REDIRECT_URI ||
  `${process.env.SERVER_URL || 'http://localhost:4000'}/api/auth/google/callback`;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5180';

function googleClient() {
  return new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI);
}

function signToken(user) {
  return jwt.sign({ sub: user._id.toString() }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

/**
 * Populates req.user when a valid Bearer token is present; otherwise leaves it
 * undefined. Never rejects the request — callers decide what requires auth.
 */
async function authOptional(req, res, next) {
  try {
    const header = req.header('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (token) {
      const payload = jwt.verify(token, JWT_SECRET);
      const user = await User.findById(payload.sub);
      if (user) req.user = user;
    }
  } catch {
    // Invalid/expired token: treat as anonymous.
  }
  next();
}

/** Requires a valid token; responds 401 otherwise. */
function authRequired(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  next();
}

/** Requires an authenticated admin; responds 401/403 otherwise. */
function adminRequired(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
}

const router = express.Router();

router.post('/signup', async (req, res) => {
  try {
    const { email, password, name } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    const normalized = String(email).toLowerCase().trim();
    const existing = await User.findOne({ email: normalized });
    if (existing) {
      return res.status(409).json({ error: 'An account with that email already exists' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      email: normalized,
      name: name || normalized.split('@')[0],
      passwordHash,
      provider: 'local',
    });
    res.status(201).json({ token: signToken(user), user: user.toPublicJSON() });
  } catch (err) {
    console.error('signup error:', err);
    res.status(500).json({ error: 'Failed to create account' });
  }
});

router.post('/signin', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    res.json({ token: signToken(user), user: user.toPublicJSON() });
  } catch (err) {
    console.error('signin error:', err);
    res.status(500).json({ error: 'Failed to sign in' });
  }
});

router.get('/me', authOptional, (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  res.json({ user: req.user.toPublicJSON() });
});

// ----- Google OAuth (authorization code flow) -----

// Step 1: redirect the browser to Google's consent screen.
router.get('/google', (req, res) => {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    return res.status(500).json({ error: 'Google OAuth is not configured' });
  }
  const url = googleClient().generateAuthUrl({
    access_type: 'offline',
    scope: ['openid', 'email', 'profile'],
    prompt: 'select_account',
  });
  res.redirect(url);
});

// Step 2: Google redirects back here with a code; exchange it, upsert the user,
// then bounce back to the client with a token in the URL fragment.
router.get('/google/callback', async (req, res) => {
  try {
    const { code, error } = req.query;
    if (error) return res.redirect(`${CLIENT_URL}/?auth_error=${encodeURIComponent(error)}`);
    if (!code) return res.redirect(`${CLIENT_URL}/?auth_error=missing_code`);

    const client = googleClient();
    const { tokens } = await client.getToken(code);
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    const googleId = payload.sub;
    const email = (payload.email || '').toLowerCase();

    let user = await User.findOne({ $or: [{ googleId }, { email }] });
    if (user) {
      // Link the Google id to an existing (possibly email/password) account.
      if (!user.googleId) user.googleId = googleId;
      if (!user.avatar && payload.picture) user.avatar = payload.picture;
      if (!user.name && payload.name) user.name = payload.name;
      await user.save();
    } else {
      user = await User.create({
        email,
        name: payload.name || email.split('@')[0],
        avatar: payload.picture || '',
        googleId,
        provider: 'google',
      });
    }

    const token = signToken(user);
    res.redirect(`${CLIENT_URL}/#token=${encodeURIComponent(token)}`);
  } catch (err) {
    console.error('google callback error:', err);
    res.redirect(`${CLIENT_URL}/?auth_error=google_failed`);
  }
});

module.exports = { router, authOptional, authRequired, adminRequired, signToken };
