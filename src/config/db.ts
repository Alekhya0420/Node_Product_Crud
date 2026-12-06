import mongoose from "mongoose";
const MONGO_URI="mongodb+srv://Alekhya:xjqzKfIChqPTPooi@cluster0.jojzp.mongodb.net/ecommerce"
export const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI as string);
    console.info("✅ MongoDB connected");
    console.info("DB NAME:", mongoose.connection.name);
  } catch (error) {
    console.error("❌ MongoDB connection failed:", error);
    process.exit(1);
  }
};
