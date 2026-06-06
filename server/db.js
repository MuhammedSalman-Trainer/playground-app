const mongoose = require('mongoose');

let connecting = null;

/**
 * Connects to MongoDB once and reuses the connection. Returns the mongoose
 * instance. Throws if MONGODB_URI is missing.
 */
function connectDB() {
  if (connecting) return connecting;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Add it to server/.env');
  }

  mongoose.set('strictQuery', true);
  connecting = mongoose
    .connect(uri, { serverSelectionTimeoutMS: 15000 })
    .then((m) => {
      console.log('Connected to MongoDB');
      return m;
    })
    .catch((err) => {
      connecting = null;
      throw err;
    });

  return connecting;
}

module.exports = { connectDB };
