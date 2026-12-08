"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.bulkDeleteCategory = exports.deleteCategory = exports.updateCategory = exports.getCategoryById = exports.getCategories = exports.createCategory = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const category_model_1 = require("../models/category.model");
const client_1 = require("../redis/client");
const CATEGORY_CACHE_KEY = "ecommerce:categories";
const CATEGORY_CACHE_SECONDS = 300;
// Clear all cached pages/searches after a successful category change.
async function clearCategoryCache() {
    if (!client_1.redisClient.isReady)
        return;
    try {
        await client_1.redisClient.del(CATEGORY_CACHE_KEY);
    }
    catch {
        console.warn("Could not clear category cache; it will expire automatically.");
    }
}
// CREATE CATEGORY
const createCategory = async (req, res) => {
    try {
        const { name, description } = req.body;
        if (!name || typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                message: "Category name is required",
            });
        }
        const normalizedName = name.trim().toLowerCase();
        const existingCategory = await category_model_1.CategoryModel.findOne({
            name: normalizedName,
        });
        if (existingCategory) {
            return res.status(409).json({
                message: "Category already exists",
            });
        }
        const category = await category_model_1.CategoryModel.create({
            name: normalizedName,
            description,
        });
        await clearCategoryCache();
        return res.status(201).json({
            message: "Category created successfully",
            data: category,
        });
    }
    catch (error) {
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
exports.createCategory = createCategory;
// GET ALL CATEGORIES
const getCategories = async (req, res) => {
    try {
        const page = Math.max(Number(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
        const skip = (page - 1) * limit;
        const { search, status } = req.query;
        const filter = {};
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
        if (client_1.redisClient.isReady) {
            try {
                const cached = await client_1.redisClient.hGet(CATEGORY_CACHE_KEY, cacheField);
                if (cached)
                    return res.status(200).json(JSON.parse(cached));
            }
            catch {
                // Redis is optional. Continue with MongoDB on cache errors.
            }
        }
        const [categories, totalData] = await Promise.all([
            category_model_1.CategoryModel.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            category_model_1.CategoryModel.countDocuments(filter),
        ]);
        const response = {
            message: "Categories fetched successfully",
            page,
            limit,
            totalData,
            totalPages: Math.ceil(totalData / limit),
            data: categories,
        };
        if (client_1.redisClient.isReady) {
            try {
                await client_1.redisClient.multi()
                    .hSet(CATEGORY_CACHE_KEY, cacheField, JSON.stringify(response))
                    .expire(CATEGORY_CACHE_KEY, CATEGORY_CACHE_SECONDS, "NX")
                    .exec();
            }
            catch {
                // Still return MongoDB data if Redis cannot store it.
            }
        }
        return res.status(200).json(response);
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to fetch categories",
            error: error.message,
        });
    }
};
exports.getCategories = getCategories;
// GET SINGLE CATEGORY
const getCategoryById = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose_1.default.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid category ID",
            });
        }
        const category = await category_model_1.CategoryModel.findById(id);
        if (!category) {
            return res.status(404).json({
                message: "Category not found",
            });
        }
        return res.status(200).json({
            message: "Category fetched successfully",
            data: category,
        });
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to fetch category",
            error: error.message,
        });
    }
};
exports.getCategoryById = getCategoryById;
// UPDATE CATEGORY
const updateCategory = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, description, status } = req.body;
        if (!mongoose_1.default.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid category ID",
            });
        }
        if (!name || typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                message: "Category name is required",
            });
        }
        if (status !== undefined &&
            !["active", "inactive"].includes(status)) {
            return res.status(400).json({
                message: "Invalid category status",
            });
        }
        const categoryExists = await category_model_1.CategoryModel.findById(id);
        if (!categoryExists) {
            return res.status(404).json({
                message: "Category not found",
            });
        }
        const normalizedName = name.trim().toLowerCase();
        const duplicateCategory = await category_model_1.CategoryModel.findOne({
            name: normalizedName,
            _id: { $ne: id },
        });
        if (duplicateCategory) {
            return res.status(409).json({
                message: "Category name already exists",
            });
        }
        const updatedCategory = await category_model_1.CategoryModel.findByIdAndUpdate(id, {
            name: normalizedName,
            description,
            status,
        }, {
            new: true,
            runValidators: true,
        });
        await clearCategoryCache();
        return res.status(200).json({
            message: "Category updated successfully",
            data: updatedCategory,
        });
    }
    catch (error) {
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
exports.updateCategory = updateCategory;
// DELETE CATEGORY
const deleteCategory = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose_1.default.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid category ID",
            });
        }
        const category = await category_model_1.CategoryModel.findByIdAndDelete(id);
        if (!category) {
            return res.status(404).json({
                message: "Category not found",
            });
        }
        await clearCategoryCache();
        return res.status(200).json({
            message: "Category deleted successfully",
        });
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to delete category",
            error: error.message,
        });
    }
};
exports.deleteCategory = deleteCategory;
// BULK DELETE CATEGORIES
const bulkDeleteCategory = async (req, res) => {
    try {
        const { ids } = req.body;
        if (!Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({
                message: "IDs array is required",
            });
        }
        const invalidIds = ids.filter((id) => !mongoose_1.default.Types.ObjectId.isValid(id));
        if (invalidIds.length > 0) {
            return res.status(400).json({
                message: "One or more category IDs are invalid",
                invalidIds,
            });
        }
        const result = await category_model_1.CategoryModel.deleteMany({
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
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to delete categories",
            error: error.message,
        });
    }
};
exports.bulkDeleteCategory = bulkDeleteCategory;
//# sourceMappingURL=category.controller.js.map