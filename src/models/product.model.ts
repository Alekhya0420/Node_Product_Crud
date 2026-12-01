
import { Schema, model, Document } from "mongoose";

export interface productDocument extends Document {
  name: string;
  sku: string;
  description?: string;
  brand?: string;
  costPrice: number;
  sellingPrice: number;
  unit: string;
  status: "active" | "inactive";
}

const productSchema = new Schema<productDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
    },

    description: {
      type: String,
      trim: true,
    },

    brand: {
      type: String,
      trim: true,
    },

    costPrice: {
      type: Number,
      required: true,
      min: 0,
    },

    sellingPrice: {
      type: Number,
      required: true,
      min: 0,
    },

    unit: {
      type: String,
      required: true,
      trim: true,
      default: "pcs",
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

export const ProductModel = model<productDocument>(
  "Product",
  productSchema,
);

