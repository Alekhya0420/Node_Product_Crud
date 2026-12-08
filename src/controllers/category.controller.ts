
import { Request, Response } from "express";
import mongoose from "mongoose";
import { CategoryModel } from "../models/category.model";
import { redisClient } from "../redis/client";

const CATEGORY_CACHE_KEY = "ecommerce:categories";
const CATEGORY_CACHE_SECONDS = 300;

// Clear all cached pages/searches after a successful category change.
async function clearCategoryCache() {
  if (!redisClient.isReady) return;
  try {
    await redisClient.del(CATEGORY_CACHE_KEY);
  } catch {
    console.warn("Could not clear category cache; it will expire automatically.");
  }
}

// CREATE CATEGORY
export const createCategory = async (
  req: Request,
  res: Response,
) => {
  try {
    const { name, description } = req.body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        message: "Category name is required",
      });
    }

    const normalizedName = name.trim().toLowerCase();

    const existingCategory = await CategoryModel.findOne({
      name: normalizedName,
    });

    if (existingCategory) {
      return res.status(409).json({
        message: "Category already exists",
      });
    }

    const category = await CategoryModel.create({
      name: normalizedName,
      description,
    });

    await clearCategoryCache();

    return res.status(201).json({
      message: "Category created successfully",
      data: category,
    });
  } catch (error: any) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Category already exists",
      });
    }

    return res.status(500).json({
      message: "Failed to create category",
      error: error.message,
    });
  }
};

// GET ALL CATEGORIES
export const getCategories = async (
  req: Request,
  res: Response,
) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);

    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      100,
    );

    const skip = (page - 1) * limit;

    const { search, status } = req.query;

    const filter: any = {};

    // Search category by name
    if (search && typeof search === "string") {
      filter.name = {
        $regex: search.trim(),
        $options: "i",
      };
    }

    // Filter by status
    if (status === "active" || status === "inactive") {
      filter.status = status;
    }

    // Different pages, limits, and filters need separate cached responses.
    const cacheField = JSON.stringify({ page, limit, filter });
    if (redisClient.isReady) {
      try {
        const cached = await redisClient.hGet(CATEGORY_CACHE_KEY, cacheField);
        if (cached) return res.status(200).json(JSON.parse(cached));
      } catch {
        // Redis is optional. Continue with MongoDB on cache errors.
      }
    }

    const [categories, totalData] = await Promise.all([
      CategoryModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      CategoryModel.countDocuments(filter),
    ]);

    const response = {
      message: "Categories fetched successfully",
      page,
      limit,
      totalData,
      totalPages: Math.ceil(totalData / limit),
      data: categories,
    };

    if (redisClient.isReady) {
      try {
        await redisClient.multi()
          .hSet(CATEGORY_CACHE_KEY, cacheField, JSON.stringify(response))
          .expire(CATEGORY_CACHE_KEY, CATEGORY_CACHE_SECONDS, "NX")
          .exec();
      } catch {
        // Still return MongoDB data if Redis cannot store it.
      }
    }
    return res.status(200).json(response);
  } catch (error: any) {
    return res.status(500).json({
      message: "Failed to fetch categories",
      error: error.message,
    });
  }
};

// GET SINGLE CATEGORY
export const getCategoryById = async (
  req: Request,
  res: Response,
) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid category ID",
      });
    }

    const category = await CategoryModel.findById(id);

    if (!category) {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    return res.status(200).json({
      message: "Category fetched successfully",
      data: category,
    });
  } catch (error: any) {
    return res.status(500).json({
      message: "Failed to fetch category",
      error: error.message,
    });
  }
};

// UPDATE CATEGORY
export const updateCategory = async (
  req: Request,
  res: Response,
) => {
  try {
    const { id } = req.params;
    const { name, description, status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid category ID",
      });
    }

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        message: "Category name is required",
      });
    }

    if (
      status !== undefined &&
      !["active", "inactive"].includes(status)
    ) {
      return res.status(400).json({
        message: "Invalid category status",
      });
    }

    const categoryExists = await CategoryModel.findById(id);

    if (!categoryExists) {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    const normalizedName = name.trim().toLowerCase();

    const duplicateCategory = await CategoryModel.findOne({
      name: normalizedName,
      _id: { $ne: id },
    });

    if (duplicateCategory) {
      return res.status(409).json({
        message: "Category name already exists",
      });
    }

    const updatedCategory = await CategoryModel.findByIdAndUpdate(
      id,
      {
        name: normalizedName,
        description,
        status,
      },
      {
        new: true,
        runValidators: true,
      },
    );

    await clearCategoryCache();

    return res.status(200).json({
      message: "Category updated successfully",
      data: updatedCategory,
    });
  } catch (error: any) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Category name already exists",
      });
    }

    return res.status(500).json({
      message: "Failed to update category",
      error: error.message,
    });
  }
};

// DELETE CATEGORY
export const deleteCategory = async (
  req: Request,
  res: Response,
) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid category ID",
      });
    }

    const category = await CategoryModel.findByIdAndDelete(id);

    if (!category) {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    await clearCategoryCache();

    return res.status(200).json({
      message: "Category deleted successfully",
    });
  } catch (error: any) {
    return res.status(500).json({
      message: "Failed to delete category",
      error: error.message,
    });
  }
};

// BULK DELETE CATEGORIES
export const bulkDeleteCategory = async (
  req: Request,
  res: Response,
) => {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        message: "IDs array is required",
      });
    }

    const invalidIds = ids.filter(
      (id: string) => !mongoose.Types.ObjectId.isValid(id),
    );

    if (invalidIds.length > 0) {
      return res.status(400).json({
        message: "One or more category IDs are invalid",
        invalidIds,
      });
    }

    const result = await CategoryModel.deleteMany({
      _id: { $in: ids },
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        message: "No categories found to delete",
      });
    }

    await clearCategoryCache();

    return res.status(200).json({
      message: "Categories deleted successfully",
      deletedCount: result.deletedCount,
    });
  } catch (error: any) {
    return res.status(500).json({
      message: "Failed to delete categories",
      error: error.message,
    });
  }
};
