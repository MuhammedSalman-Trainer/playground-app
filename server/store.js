/**
 * Tiny file-based JSON store - zero native dependencies so it installs and
 * deploys anywhere. Swap this module for a real database later if needed
 * (the exported function signatures are all you have to keep).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'projects.json');

function ensureFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]', 'utf8');
}

function readAll() {
  ensureFile();
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) || [];
  } catch {
    return [];
  }
}

function writeAll(projects) {
  ensureFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(projects, null, 2), 'utf8');
}

function generateId() {
  return crypto.randomBytes(8).toString('hex');
}

function generateShareId() {
  return crypto.randomBytes(9).toString('base64url'); // ~12 url-safe chars
}

const store = {
  /** List a single owner's projects (lightweight), newest first, optional search. */
  list(ownerKey, search) {
    const term = (search || '').toLowerCase();
    return readAll()
      .filter((p) => p.ownerKey === ownerKey)
      .filter((p) => (term ? (p.title || '').toLowerCase().includes(term) : true))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .map((p) => ({
        id: p.id,
        shareId: p.shareId,
        title: p.title,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }));
  },

  /** Get an owner's full project by id. */
  getOwned(id, ownerKey) {
    return readAll().find((p) => p.id === id && p.ownerKey === ownerKey) || null;
  },

  /** Get a project publicly by its share id (no owner data exposed by caller). */
  getByShareId(shareId) {
    return readAll().find((p) => p.shareId === shareId) || null;
  },

  /** Create a new project. */
  create({ title, html, css, js, ownerKey }) {
    const projects = readAll();
    const now = new Date().toISOString();
    const project = {
      id: generateId(),
      shareId: generateShareId(),
      ownerKey,
      title: title || 'Untitled',
      html: html || '',
      css: css || '',
      js: js || '',
      createdAt: now,
      updatedAt: now,
    };
    projects.push(project);
    writeAll(projects);
    return project;
  },

  /** Update an owner's project. Returns the updated project or null. */
  update(id, ownerKey, { title, html, css, js }) {
    const projects = readAll();
    const idx = projects.findIndex((p) => p.id === id && p.ownerKey === ownerKey);
    if (idx === -1) return null;
    const p = projects[idx];
    if (title !== undefined) p.title = title;
    if (html !== undefined) p.html = html;
    if (css !== undefined) p.css = css;
    if (js !== undefined) p.js = js;
    p.updatedAt = new Date().toISOString();
    projects[idx] = p;
    writeAll(projects);
    return p;
  },

  /** Delete an owner's project. Returns true if deleted. */
  remove(id, ownerKey) {
    const projects = readAll();
    const next = projects.filter((p) => !(p.id === id && p.ownerKey === ownerKey));
    if (next.length === projects.length) return false;
    writeAll(next);
    return true;
  },
};

module.exports = store;
