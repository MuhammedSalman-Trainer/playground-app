require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const store = require('./store');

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

/**
 * Anonymous ownership: the client generates a random owner key (stored in its
 * localStorage) and sends it as `x-owner-key`. Projects are scoped to that key,
 * giving each browser its own private history without a login system.
 */
function requireOwner(req, res, next) {
  const ownerKey = req.header('x-owner-key');
  if (!ownerKey) {
    return res.status(401).json({ error: 'Missing owner key' });
  }
  req.ownerKey = ownerKey;
  next();
}

// ----- Public (no owner key) -----
app.get('/api/public/:shareId', (req, res) => {
  const project = store.getByShareId(req.params.shareId);
  if (!project) return res.status(404).json({ error: 'Shared playground not found' });
  // Only expose code - never the owner key.
  res.json({
    project: {
      shareId: project.shareId,
      title: project.title,
      html: project.html,
      css: project.css,
      js: project.js,
    },
  });
});

// ----- Owner-scoped CRUD -----
app.get('/api/projects', requireOwner, (req, res) => {
  res.json({ projects: store.list(req.ownerKey, req.query.search) });
});

app.post('/api/projects', requireOwner, (req, res) => {
  const { title, html, css, js } = req.body || {};
  const project = store.create({ title, html, css, js, ownerKey: req.ownerKey });
  res.status(201).json({ id: project.id, shareId: project.shareId });
});

app.get('/api/projects/:id', requireOwner, (req, res) => {
  const project = store.getOwned(req.params.id, req.ownerKey);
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
});

app.put('/api/projects/:id', requireOwner, (req, res) => {
  const { title, html, css, js } = req.body || {};
  const updated = store.update(req.params.id, req.ownerKey, { title, html, css, js });
  if (!updated) return res.status(404).json({ error: 'Project not found' });
  res.json({ success: true });
});

app.delete('/api/projects/:id', requireOwner, (req, res) => {
  const ok = store.remove(req.params.id, req.ownerKey);
  if (!ok) return res.status(404).json({ error: 'Project not found' });
  res.json({ success: true });
});

app.get('/health', (req, res) => res.json({ status: 'OK' }));

// Optionally serve the built client (single-service deploy).
// Set SERVE_CLIENT=true and build the client into ../client/dist.
if (process.env.SERVE_CLIENT === 'true') {
  const clientDist = path.join(__dirname, '..', 'client', 'dist');
  app.use(express.static(clientDist));
  app.get('*', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`Playground server listening on http://localhost:${PORT}`);
});
