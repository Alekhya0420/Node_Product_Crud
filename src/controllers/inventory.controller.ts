
import { Request, Response } from "express";
import mongoose from "mongoose";
import { InventoryModel } from "../models/inventory.model";
import { ProductModel } from "../models/product.model";
import { calculateStatus } from "../helper/calculate.inventory";

// CREATE INVENTORY
export const createInventory = async (
  req: Request,
  res: Response,
) => {
  try {
    const { productId, quantity, minThreshold } = req.body;

    // Required field validation
    if (productId === undefined || quantity === undefined) {
      return res.status(400).json({
        message: "productId and quantity are required",
      });
    }

    // Validate productId
    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        message: "Invalid productId",
      });
    }

    // Validate quantity
    if (
      !Number.isFinite(Number(quantity)) ||
      Number(quantity) < 0
    ) {
      return res.status(400).json({
        message: "Quantity must be a valid non-negative number",
      });
    }

    // Validate minThreshold
    if (
      minThreshold !== undefined &&
      (
        !Number.isFinite(Number(minThreshold)) ||
        Number(minThreshold) < 0
      )
    ) {
      return res.status(400).json({
        message: "minThreshold must be a valid non-negative number",
      });
    }

    // Check whether product exists
    const productExists = await ProductModel.findById(productId);

    if (!productExists) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    // Check duplicate inventory
    const inventoryExists = await InventoryModel.findOne({
      productId,
    });

    if (inventoryExists) {
      return res.status(409).json({
        message: "Inventory already exists for this product",
      });
    }

    // Convert values to numbers
    const numericQuantity = Number(quantity);
    const numericThreshold =
      minThreshold !== undefined ? Number(minThreshold) : 5;

    // Calculate inventory status
    const status = calculateStatus(
      numericQuantity,
      numericThreshold,
    );

    // Create inventory
    const inventory = await InventoryModel.create({
      productId,
      quantity: numericQuantity,
      minThreshold: numericThreshold,
      status,
    });

    return res.status(201).json({
      message: "Inventory created successfully",
      data: inventory,
    });
  } catch (error: any) {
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

// GET ALL INVENTORIES
export const getInventories = async (
  req: Request,
  res: Response,
) => {
  try {
    const inventories = await InventoryModel.find()
      .populate(
        "productId",
        "name sku costPrice sellingPrice status",
      )
      .sort({ createdAt: -1 });

    return res.status(200).json({
      message: "Inventories fetched successfully",
      data: inventories,
    });
  } catch (error: any) {
    return res.status(500).json({
      message: "Failed to fetch inventories",
      error: error.message,
    });
  }
};

// GET INVENTORY BY ID
export const getInventoryById = async (
  req: Request,
  res: Response,
) => {
  try {
    const { id } = req.params;

    // Validate inventory ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid inventory ID",
      });
    }

    const inventory = await InventoryModel.findById(id).populate(
      "productId",
      "name sku costPrice sellingPrice status",
    );

    if (!inventory) {
      return res.status(404).json({
        message: "Inventory not found",
      });
    }

    return res.status(200).json({
      message: "Inventory fetched successfully",
      data: inventory,
    });
  } catch (error: any) {
    return res.status(500).json({
      message: "Failed to fetch inventory",
      error: error.message,
    });
  }
};

// UPDATE INVENTORY
export const updateInventory = async (
  req: Request,
  res: Response,
) => {
  try {
    const { id } = req.params;
    const { quantity, minThreshold } = req.body;

    // Validate inventory ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid inventory ID",
      });
    }

    // Validate quantity if provided
    if (
      quantity !== undefined &&
      (
        !Number.isFinite(Number(quantity)) ||
        Number(quantity) < 0
      )
    ) {
      return res.status(400).json({
        message: "Quantity must be a valid non-negative number",
      });
    }

    // Validate minThreshold if provided
    if (
      minThreshold !== undefined &&
      (
        !Number.isFinite(Number(minThreshold)) ||
        Number(minThreshold) < 0
      )
    ) {
      return res.status(400).json({
        message: "minThreshold must be a valid non-negative number",
      });
    }

    // Find inventory
    const inventory = await InventoryModel.findById(id);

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
    inventory.status = calculateStatus(
      inventory.quantity,
      inventory.minThreshold,
    );

    // Save changes
    await inventory.save();

    return res.status(200).json({
      message: "Inventory updated successfully",
      data: inventory,
    });
  } catch (error: any) {
    return res.status(500).json({
      message: "Failed to update inventory",
      error: error.message,
    });
  }
};

// DELETE INVENTORY
export const deleteInventory = async (
  req: Request,
  res: Response,
) => {
  try {
    const { id } = req.params;

    // Validate inventory ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid inventory ID",
      });
    }

    const inventory = await InventoryModel.findByIdAndDelete(id);

    if (!inventory) {
      return res.status(404).json({
        message: "Inventory not found",
      });
    }

    return res.status(200).json({
      message: "Inventory deleted successfully",
    });
  } catch (error: any) {
    return res.status(500).json({
      message: "Failed to delete inventory",
      error: error.message,
    });
  }
};

// GET LOW STOCK INVENTORY
export const getLowStockInventory = async (
  req: Request,
  res: Response,
) => {
  try {
    const lowStock = await InventoryModel.find({
      $expr: {
        $lte: ["$quantity", "$minThreshold"],
      },
    }).populate(
      "productId",
      "name sku costPrice sellingPrice status",
    );

    return res.status(200).json({
      message: "Low stock inventory fetched successfully",
      data: lowStock,
    });
  } catch (error: any) {
    return res.status(500).json({
      message: "Failed to fetch low stock inventory",
      error: error.message,
    });
  }
};
