const mongoose = require('mongoose');

mongoose.set('strictQuery', true);

/** Connects to MongoDB (Atlas in production). Throws if the URI is missing or wrong. */
async function connectDB(uri) {
  if (!uri) throw new Error('MONGODB_URI is not set. Copy server/.env.example to server/.env and fill it in.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  console.log(`MongoDB connected (database: ${mongoose.connection.name})`);
  return mongoose.connection;
}

module.exports = { connectDB };
