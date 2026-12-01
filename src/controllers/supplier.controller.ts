import { Request, Response } from "express";
import mongoose from "mongoose";
import { SupplierModel } from "../models/supplier.model";

// CREATE SUPPLIER
export const createSupplier = async (req: Request, res: Response) => {
  try {
    const { name, email, phone, address } = req.body;

    // Validation
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        message: "Supplier name is required",
      });
    }

    // Check duplicate supplier
    const supplierPresent = await SupplierModel.findOne({
      name: name.trim().toLowerCase(),
    });

    if (supplierPresent) {
      return res.status(409).json({
        message: "Supplier already exists",
      });
    }

    // Create supplier
    const supplier = await SupplierModel.create({
      name,
      email,
      phone,
      address,
    });

    return res.status(201).json({
      message: "Supplier created successfully",
      data: supplier,
    });
  } catch (error: any) {
    // Handle duplicate-key error
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Supplier already exists",
      });
    }

    console.error("Supplier creation error:", error);

    return res.status(500).json({
      message: "Failed to create supplier",
    });
  }
};


// GET ALL SUPPLIERS
export const getAllSupplier = async (req: Request, res: Response) => {
  try {
    // Pagination
    const page = Math.max(parseInt(req.query.page as string) || 1, 1);

    const limit = Math.min(
      Math.max(parseInt(req.query.limit as string) || 10, 1),
      100
    );

    const skip = (page - 1) * limit;

    // Filters
    const search = req.query.search as string;
    const status = req.query.status as string;

    const filter: any = {};

    // Search by name
    if (search) {
      filter.name = {
        $regex: search,
        $options: "i",
      };
    }

    // Filter by status
    if (status && ["active", "inactive"].includes(status)) {
      filter.status = status;
    }

    // Query suppliers
    const suppliers = await SupplierModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    // Count total matching suppliers
    const total = await SupplierModel.countDocuments(filter);

    return res.status(200).json({
      totalData: {
        totalDocs: total,
        currentPage: page,
        totalPages: Math.ceil(total / limit),
        limit,
      },
      data: suppliers,
    });
  } catch (error) {
    console.error("Get suppliers error:", error);

    return res.status(500).json({
      message: "Failed to fetch suppliers",
    });
  }
};


// GET ONE SUPPLIER
export const getOneSupplier = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Validate ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid supplier ID",
      });
    }

    const supplier = await SupplierModel.findById(id);

    if (!supplier) {
      return res.status(404).json({
        message: "Supplier not found",
      });
    }

    return res.status(200).json(supplier);
  } catch (error) {
    console.error("Get supplier error:", error);

    return res.status(500).json({
      message: "Failed to fetch supplier",
    });
  }
};


// UPDATE SUPPLIER
export const getUpdateSupplier = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, email, phone, address, status } = req.body;

    // Validate ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid supplier ID",
      });
    }

    // Validate name
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        message: "Supplier name is required",
      });
    }

    // Validate status
    if (status && !["active", "inactive"].includes(status)) {
      return res.status(400).json({
        message: "Status must be active or inactive",
      });
    }

    // Check if supplier exists
    const existingSupplier = await SupplierModel.findById(id);

    if (!existingSupplier) {
      return res.status(404).json({
        message: "Supplier not found",
      });
    }

    // Check duplicate name excluding current supplier
    const duplicateName = await SupplierModel.findOne({
      name: name.trim().toLowerCase(),
      _id: { $ne: id },
    });

    if (duplicateName) {
      return res.status(409).json({
        message: "Supplier name already exists",
      });
    }

    // Update supplier
    const supplier = await SupplierModel.findByIdAndUpdate(
      id,
      {
        name,
        email,
        phone,
        address,
        status,
      },
      {
        new: true,
        runValidators: true,
      }
    );

    return res.status(200).json({
      message: "Supplier updated successfully",
      data: supplier,
    });
  } catch (error: any) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Supplier name already exists",
      });
    }

    console.error("Update supplier error:", error);

    return res.status(500).json({
      message: "Failed to update supplier",
    });
  }
};


// DELETE ONE SUPPLIER
export const deleteSupplier = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Validate ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid supplier ID",
      });
    }

    const supplier = await SupplierModel.findByIdAndDelete(id);

    if (!supplier) {
      return res.status(404).json({
        message: "Supplier not found",
      });
    }

    return res.status(200).json({
      message: "Supplier deleted successfully",
    });
  } catch (error) {
    console.error("Delete supplier error:", error);

    return res.status(500).json({
      message: "Failed to delete supplier",
    });
  }
};


// BULK DELETE SUPPLIERS
export const bulkDeleteSupplier = async (req: Request, res: Response) => {
  try {
    const { ids } = req.body;

    // Validate IDs array
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        message: "Supplier IDs are required",
      });
    }

    // Validate each ID
    const invalidIds = ids.filter(
      (id: string) => !mongoose.isValidObjectId(id)
    );

    if (invalidIds.length > 0) {
      return res.status(400).json({
        message: "One or more supplier IDs are invalid",
        invalidIds,
      });
    }

    // Delete suppliers
    const result = await SupplierModel.deleteMany({
      _id: { $in: ids },
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        message: "No suppliers found to delete",
      });
    }

    return res.status(200).json({
      message: "Suppliers deleted successfully",
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    console.error("Bulk delete supplier error:", error);

    return res.status(500).json({
      message: "Failed to delete suppliers",
    });
  }
};