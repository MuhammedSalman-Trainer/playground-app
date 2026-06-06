const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, trim: true, default: '' },
    avatar: { type: String, default: '' },
    // Present for email/password accounts; absent for Google-only accounts.
    passwordHash: { type: String, default: null },
    // Google account id (sub) when the user has linked Google.
    googleId: { type: String, default: null, index: true },
    provider: { type: String, enum: ['local', 'google'], default: 'local' },
  },
  { timestamps: true }
);

/** A safe representation to send to the client (never includes the hash). */
userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    email: this.email,
    name: this.name,
    avatar: this.avatar,
    provider: this.provider,
  };
};

module.exports = mongoose.model('User', userSchema);
