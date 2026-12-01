
import { Schema, model, Document } from "mongoose";

export interface categoryDocument extends Document {
  name: string;
  description?: string;
  status: "active" | "inactive";
}

const categorySchema = new Schema<categoryDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },

    description: {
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

export const CategoryModel = model<categoryDocument>(
  "Category",
  categorySchema,
);
