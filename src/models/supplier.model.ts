import { Schema, model, Document } from "mongoose";

export interface supplierDocument extends Document {
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  status: "active" | "inactive";
}

const supplierSchema = new Schema<supplierDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
    },

    phone: {
      type: String,
      trim: true,
    },

    address: {
      type: String,
      trim: true,
    },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
    },
  },
  {
    timestamps: true,
  },
);

export const SupplierModel = model<supplierDocument>(
  "Supplier",
  supplierSchema,
);