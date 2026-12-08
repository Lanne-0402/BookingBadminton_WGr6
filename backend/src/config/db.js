const mongoose = require("mongoose");
const { getMongoUri } = require("./env");

const connectDB = async () => {
  const uri = getMongoUri();
  if (!uri) {
    throw new Error("Thiếu biến môi trường MONGODB_URI (hoặc MONGO_URI) trong file .env");
  }

  const conn = await mongoose.connect(uri);
  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
};

const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log("MongoDB disconnected");
  }
};

module.exports = { connectDB, disconnectDB };
