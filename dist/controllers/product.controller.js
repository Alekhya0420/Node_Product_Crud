"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.bulkDeleteProduct = exports.deleteProduct = exports.updateProduct = exports.getOneProduct = exports.getAllProducts = exports.createProduct = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const product_model_1 = require("../models/product.model");
// CREATE PRODUCT
const createProduct = async (req, res) => {
    try {
        const { name, sku, description, brand, costPrice, sellingPrice, unit, } = req.body;
        // Required field validation
        if (!name ||
            typeof name !== "string" ||
            !name.trim()) {
            return res.status(400).json({
                message: "Product name is required",
            });
        }
        if (!sku ||
            typeof sku !== "string" ||
            !sku.trim()) {
            return res.status(400).json({
                message: "SKU is required",
            });
        }
        if (costPrice === undefined ||
            sellingPrice === undefined ||
            !Number.isFinite(Number(costPrice)) ||
            !Number.isFinite(Number(sellingPrice)) ||
            Number(costPrice) < 0 ||
            Number(sellingPrice) < 0) {
            return res.status(400).json({
                message: "Valid costPrice and sellingPrice are required",
            });
        }
        // Normalize SKU
        const normalizedSKU = sku.trim().toUpperCase();
        // Check duplicate SKU
        const existingProduct = await product_model_1.ProductModel.findOne({
            sku: normalizedSKU,
        });
        if (existingProduct) {
            return res.status(409).json({
                message: "Product with this SKU already exists",
            });
        }
        const product = await product_model_1.ProductModel.create({
            name: name.trim(),
            sku: normalizedSKU,
            description,
            brand,
            costPrice: Number(costPrice),
            sellingPrice: Number(sellingPrice),
            unit: unit || "pcs",
        });
        return res.status(201).json({
            message: "Product created successfully",
            data: product,
        });
    }
    catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: "SKU already exists",
            });
        }
        return res.status(500).json({
            message: "Failed to create product",
            error: error.message,
        });
    }
};
exports.createProduct = createProduct;
// GET ALL PRODUCTS
const getAllProducts = async (req, res) => {
    try {
        const page = Math.max(Number(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
        const skip = (page - 1) * limit;
        const { search, status, minPrice, maxPrice } = req.query;
        const filter = {};
        // Search by name, SKU or brand
        if (search && typeof search === "string") {
            const searchValue = search.trim();
            filter.$or = [
                { name: { $regex: searchValue, $options: "i" } },
                { sku: { $regex: searchValue, $options: "i" } },
                { brand: { $regex: searchValue, $options: "i" } },
            ];
        }
        // Filter by status
        if (status === "active" || status === "inactive") {
            filter.status = status;
        }
        // Filter by minimum price
        if (minPrice !== undefined) {
            const min = Number(minPrice);
            if (!Number.isFinite(min) || min < 0) {
                return res.status(400).json({
                    message: "Invalid minimum price",
                });
            }
            filter.sellingPrice = {
                ...filter.sellingPrice,
                $gte: min,
            };
        }
        // Filter by maximum price
        if (maxPrice !== undefined) {
            const max = Number(maxPrice);
            if (!Number.isFinite(max) || max < 0) {
                return res.status(400).json({
                    message: "Invalid maximum price",
                });
            }
            filter.sellingPrice = {
                ...filter.sellingPrice,
                $lte: max,
            };
        }
        // Check minPrice is not greater than maxPrice
        if (minPrice !== undefined &&
            maxPrice !== undefined &&
            Number(minPrice) > Number(maxPrice)) {
            return res.status(400).json({
                message: "minPrice cannot be greater than maxPrice",
            });
        }
        const [products, totalData] = await Promise.all([
            product_model_1.ProductModel.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            product_model_1.ProductModel.countDocuments(filter),
        ]);
        return res.status(200).json({
            message: "Products fetched successfully",
            page,
            limit,
            totalData,
            totalPages: Math.ceil(totalData / limit),
            data: products,
        });
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to fetch products",
            error: error.message,
        });
    }
};
exports.getAllProducts = getAllProducts;
// GET SINGLE PRODUCT
const getOneProduct = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose_1.default.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }
        const product = await product_model_1.ProductModel.findById(id);
        if (!product) {
            return res.status(404).json({
                message: "Product not found",
            });
        }
        return res.status(200).json({
            message: "Product fetched successfully",
            data: product,
        });
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to fetch product",
            error: error.message,
        });
    }
};
exports.getOneProduct = getOneProduct;
// UPDATE PRODUCT
const updateProduct = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, sku, description, brand, costPrice, sellingPrice, unit, status, } = req.body;
        if (!mongoose_1.default.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }
        // Check product existence
        const productExists = await product_model_1.ProductModel.findById(id);
        if (!productExists === null) {
            return res.status(404).json({
                message: "Product not found",
            });
        }
        // Validate name if provided
        if (name !== undefined &&
            (typeof name !== "string" || !name.trim())) {
            return res.status(400).json({
                message: "Product name cannot be empty",
            });
        }
        // Validate SKU if provided
        if (sku !== undefined &&
            (typeof sku !== "string" || !sku.trim())) {
            return res.status(400).json({
                message: "SKU cannot be empty",
            });
        }
        // Validate prices if provided
        if (costPrice !== undefined) {
            if (!Number.isFinite(Number(costPrice)) ||
                Number(costPrice) < 0) {
                return res.status(400).json({
                    message: "Invalid costPrice",
                });
            }
        }
        if (sellingPrice !== undefined) {
            if (!Number.isFinite(Number(sellingPrice)) ||
                Number(sellingPrice) < 0) {
                return res.status(400).json({
                    message: "Invalid sellingPrice",
                });
            }
        }
        // Validate status
        if (status !== undefined &&
            !["active", "inactive"].includes(status)) {
            return res.status(400).json({
                message: "Invalid product status",
            });
        }
        // Normalize SKU if provided
        const normalizedSKU = sku !== undefined ? sku.trim().toUpperCase() : undefined;
        // Check duplicate SKU excluding current product
        if (normalizedSKU) {
            const duplicateSKU = await product_model_1.ProductModel.findOne({
                sku: normalizedSKU,
                _id: { $ne: id },
            });
            if (duplicateSKU) {
                return res.status(409).json({
                    message: "SKU already exists",
                });
            }
        }
        // Prepare update object
        const updateData = {};
        if (name !== undefined)
            updateData.name = name.trim();
        if (sku !== undefined)
            updateData.sku = normalizedSKU;
        if (description !== undefined)
            updateData.description = description;
        if (brand !== undefined)
            updateData.brand = brand;
        if (costPrice !== undefined)
            updateData.costPrice = Number(costPrice);
        if (sellingPrice !== undefined)
            updateData.sellingPrice = Number(sellingPrice);
        if (unit !== undefined)
            updateData.unit = unit;
        if (status !== undefined)
            updateData.status = status;
        const updatedProduct = await product_model_1.ProductModel.findByIdAndUpdate(id, updateData, {
            new: true,
            runValidators: true,
        });
        return res.status(200).json({
            message: "Product updated successfully",
            data: updatedProduct,
        });
    }
    catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: "SKU already exists",
            });
        }
        return res.status(500).json({
            message: "Failed to update product",
            error: error.message,
        });
    }
};
exports.updateProduct = updateProduct;
// DELETE PRODUCT
const deleteProduct = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose_1.default.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }
        const product = await product_model_1.ProductModel.findByIdAndDelete(id);
        if (!product) {
            return res.status(404).json({
                message: "Product not found",
            });
        }
        return res.status(200).json({
            message: "Product deleted successfully",
        });
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to delete product",
            error: error.message,
        });
    }
};
exports.deleteProduct = deleteProduct;
// BULK DELETE PRODUCTS
const bulkDeleteProduct = async (req, res) => {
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
                message: "One or more product IDs are invalid",
                invalidIds,
            });
        }
        const result = await product_model_1.ProductModel.deleteMany({
            _id: { $in: ids },
        });
        if (result.deletedCount === 0) {
            return res.status(404).json({
                message: "No products found to delete",
            });
        }
        return res.status(200).json({
            message: "Products deleted successfully",
            deletedCount: result.deletedCount,
        });
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to delete products",
            error: error.message,
        });
    }
};
exports.bulkDeleteProduct = bulkDeleteProduct;
//# sourceMappingURL=product.controller.js.map