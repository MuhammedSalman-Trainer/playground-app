const mongoose = require('mongoose');
const crypto = require('crypto');

function generateId() {
  return crypto.randomBytes(8).toString('hex');
}

function generateShareId() {
  return crypto.randomBytes(9).toString('base64url'); // ~12 url-safe chars
}

const projectSchema = new mongoose.Schema(
  {
    // Custom public id (kept separate from _id for API/client compatibility).
    id: { type: String, default: generateId, unique: true, index: true },
    shareId: { type: String, default: generateShareId, unique: true, index: true },
    // Owner identity: "u:<userId>" for signed-in users, or the anonymous
    // browser owner key for logged-out visitors.
    ownerKey: { type: String, required: true, index: true },
    title: { type: String, default: 'Untitled' },
    html: { type: String, default: '' },
    css: { type: String, default: '' },
    js: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Project', projectSchema);
