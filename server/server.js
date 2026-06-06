require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { connectDB } = require('./db');
const store = require('./store');
const { router: authRouter, authOptional } = require('./auth');

const app = express();
const PORT = process.env.PORT || 4000;

// CORS: allow all by default, or restrict with a comma-separated CORS_ORIGIN list.
const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length ? allowedOrigins : true,
  })
);
app.use(express.json({ limit: '5mb' }));

// Populate req.user from a Bearer token when present (does not require auth).
app.use(authOptional);

// Authentication (signup / signin / me / Google OAuth).
app.use('/api/auth', authRouter);

/**
 * Resolves the "owner" of a project. Signed-in users own their projects under a
 * stable "u:<userId>" key; anonymous visitors fall back to the random
 * `x-owner-key` their browser generates and stores in localStorage.
 */
function resolveOwner(req, res, next) {
  if (req.user) {
    req.ownerKey = `u:${req.user._id.toString()}`;
    return next();
  }
  const ownerKey = req.header('x-owner-key');
  if (!ownerKey) {
    return res.status(401).json({ error: 'Missing owner key' });
  }
  req.ownerKey = ownerKey;
  next();
}

// ----- Public (no owner key) -----
app.get('/api/public/:shareId', async (req, res, next) => {
  try {
    const project = await store.getByShareId(req.params.shareId);
    if (!project) return res.status(404).json({ error: 'Shared playground not found' });
    res.json({
      project: {
        shareId: project.shareId,
        title: project.title,
        html: project.html,
        css: project.css,
        js: project.js,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ----- Owner-scoped CRUD -----
app.get('/api/projects', resolveOwner, async (req, res, next) => {
  try {
    res.json({ projects: await store.list(req.ownerKey, req.query.search) });
  } catch (err) {
    next(err);
  }
});

app.post('/api/projects', resolveOwner, async (req, res, next) => {
  try {
    const { title, html, css, js } = req.body || {};
    const project = await store.create({ title, html, css, js, ownerKey: req.ownerKey });
    res.status(201).json({ id: project.id, shareId: project.shareId });
  } catch (err) {
    next(err);
  }
});

app.get('/api/projects/:id', resolveOwner, async (req, res, next) => {
  try {
    const project = await store.getOwned(req.params.id, req.ownerKey);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    res.json({
      project: {
        id: project.id,
        shareId: project.shareId,
        title: project.title,
        html: project.html,
        css: project.css,
        js: project.js,
        updatedAt: project.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

app.put('/api/projects/:id', resolveOwner, async (req, res, next) => {
  try {
    const { title, html, css, js } = req.body || {};
    const updated = await store.update(req.params.id, req.ownerKey, { title, html, css, js });
    if (!updated) return res.status(404).json({ error: 'Project not found' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/projects/:id', resolveOwner, async (req, res, next) => {
  try {
    const ok = await store.remove(req.params.id, req.ownerKey);
    if (!ok) return res.status(404).json({ error: 'Project not found' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

app.get('/health', (req, res) => res.json({ status: 'OK' }));

// Optionally serve the built client (single-service deploy).
if (process.env.SERVE_CLIENT === 'true') {
  const clientDist = path.join(__dirname, '..', 'client', 'dist');
  app.use(express.static(clientDist));
  app.get('*', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

// Centralized error handler.
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Playground server listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  });
