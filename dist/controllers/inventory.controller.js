"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLowStockInventory = exports.deleteInventory = exports.updateInventory = exports.getInventoryById = exports.getInventories = exports.createInventory = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const inventory_model_1 = require("../models/inventory.model");
const product_model_1 = require("../models/product.model");
const calculate_inventory_1 = require("../helper/calculate.inventory");
// CREATE INVENTORY
const createInventory = async (req, res) => {
    try {
        const { productId, quantity, minThreshold } = req.body;
        // Required field validation
        if (productId === undefined || quantity === undefined) {
            return res.status(400).json({
                message: "productId and quantity are required",
            });
        }
        // Validate productId
        if (!mongoose_1.default.isValidObjectId(productId)) {
            return res.status(400).json({
                message: "Invalid productId",
            });
        }
        // Validate quantity
        if (!Number.isFinite(Number(quantity)) ||
            Number(quantity) < 0) {
            return res.status(400).json({
                message: "Quantity must be a valid non-negative number",
            });
        }
        // Validate minThreshold
        if (minThreshold !== undefined &&
            (!Number.isFinite(Number(minThreshold)) ||
                Number(minThreshold) < 0)) {
            return res.status(400).json({
                message: "minThreshold must be a valid non-negative number",
            });
        }
        // Check whether product exists
        const productExists = await product_model_1.ProductModel.findById(productId);
        if (!productExists) {
            return res.status(404).json({
                message: "Product not found",
            });
        }
        // Check duplicate inventory
        const inventoryExists = await inventory_model_1.InventoryModel.findOne({
            productId,
        });
        if (inventoryExists) {
            return res.status(409).json({
                message: "Inventory already exists for this product",
            });
        }
        // Convert values to numbers
        const numericQuantity = Number(quantity);
        const numericThreshold = minThreshold !== undefined ? Number(minThreshold) : 5;
        // Calculate inventory status
        const status = (0, calculate_inventory_1.calculateStatus)(numericQuantity, numericThreshold);
        // Create inventory
        const inventory = await inventory_model_1.InventoryModel.create({
            productId,
            quantity: numericQuantity,
            minThreshold: numericThreshold,
            status,
        });
        return res.status(201).json({
            message: "Inventory created successfully",
            data: inventory,
        });
    }
    catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: "Inventory already exists for this product",
            });
        }
        return res.status(500).json({
            message: "Failed to create inventory",
            error: error.message,
        });
    }
};
exports.createInventory = createInventory;
// GET ALL INVENTORIES
const getInventories = async (req, res) => {
    try {
        const inventories = await inventory_model_1.InventoryModel.find()
            .populate("productId", "name sku costPrice sellingPrice status")
            .sort({ createdAt: -1 });
        return res.status(200).json({
            message: "Inventories fetched successfully",
            data: inventories,
        });
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to fetch inventories",
            error: error.message,
        });
    }
};
exports.getInventories = getInventories;
// GET INVENTORY BY ID
const getInventoryById = async (req, res) => {
    try {
        const { id } = req.params;
        // Validate inventory ID
        if (!mongoose_1.default.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid inventory ID",
            });
        }
        const inventory = await inventory_model_1.InventoryModel.findById(id).populate("productId", "name sku costPrice sellingPrice status");
        if (!inventory) {
            return res.status(404).json({
                message: "Inventory not found",
            });
        }
        return res.status(200).json({
            message: "Inventory fetched successfully",
            data: inventory,
        });
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to fetch inventory",
            error: error.message,
        });
    }
};
exports.getInventoryById = getInventoryById;
// UPDATE INVENTORY
const updateInventory = async (req, res) => {
    try {
        const { id } = req.params;
        const { quantity, minThreshold } = req.body;
        // Validate inventory ID
        if (!mongoose_1.default.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid inventory ID",
            });
        }
        // Validate quantity if provided
        if (quantity !== undefined &&
            (!Number.isFinite(Number(quantity)) ||
                Number(quantity) < 0)) {
            return res.status(400).json({
                message: "Quantity must be a valid non-negative number",
            });
        }
        // Validate minThreshold if provided
        if (minThreshold !== undefined &&
            (!Number.isFinite(Number(minThreshold)) ||
                Number(minThreshold) < 0)) {
            return res.status(400).json({
                message: "minThreshold must be a valid non-negative number",
            });
        }
        // Find inventory
        const inventory = await inventory_model_1.InventoryModel.findById(id);
        if (!inventory) {
            return res.status(404).json({
                message: "Inventory not found",
            });
        }
        // Update quantity
        if (quantity !== undefined) {
            inventory.quantity = Number(quantity);
        }
        // Update threshold
        if (minThreshold !== undefined) {
            inventory.minThreshold = Number(minThreshold);
        }
        // Recalculate status
        inventory.status = (0, calculate_inventory_1.calculateStatus)(inventory.quantity, inventory.minThreshold);
        // Save changes
        await inventory.save();
        return res.status(200).json({
            message: "Inventory updated successfully",
            data: inventory,
        });
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to update inventory",
            error: error.message,
        });
    }
};
exports.updateInventory = updateInventory;
// DELETE INVENTORY
const deleteInventory = async (req, res) => {
    try {
        const { id } = req.params;
        // Validate inventory ID
        if (!mongoose_1.default.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid inventory ID",
            });
        }
        const inventory = await inventory_model_1.InventoryModel.findByIdAndDelete(id);
        if (!inventory) {
            return res.status(404).json({
                message: "Inventory not found",
            });
        }
        return res.status(200).json({
            message: "Inventory deleted successfully",
        });
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to delete inventory",
            error: error.message,
        });
    }
};
exports.deleteInventory = deleteInventory;
// GET LOW STOCK INVENTORY
const getLowStockInventory = async (req, res) => {
    try {
        const lowStock = await inventory_model_1.InventoryModel.find({
            $expr: {
                $lte: ["$quantity", "$minThreshold"],
            },
        }).populate("productId", "name sku costPrice sellingPrice status");
        return res.status(200).json({
            message: "Low stock inventory fetched successfully",
            data: lowStock,
        });
    }
    catch (error) {
        return res.status(500).json({
            message: "Failed to fetch low stock inventory",
            error: error.message,
        });
    }
};
exports.getLowStockInventory = getLowStockInventory;
//# sourceMappingURL=inventory.controller.js.map