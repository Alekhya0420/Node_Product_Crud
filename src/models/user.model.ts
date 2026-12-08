import { Schema, model, Document } from "mongoose";

export interface UserDocument extends Document {
  name: string;
  email: string;
  password: string;
  role: "admin" | "user";  
  refreshTokenHash?: string;
  tokenVersion: number;
  resetPasswordToken?: string;
  resetPasswordExpiry?: Date;
  otpVerified?: boolean;
  otp?: string;
  otpExpiry?: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true
    },

    password: {
      type: String,
      required: true
    },

    role: {                        
      type: String,
      enum: ["admin", "user"],
      default: "user",
    },

    refreshTokenHash: { type: String, select: false },
    tokenVersion: { type: Number, default: 0 },
    resetPasswordToken: String,
    resetPasswordExpiry: Date,
    otp: String,
    otpExpiry: Date,
    otpVerified: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const UserModel = model<UserDocument>("User", userSchema);

