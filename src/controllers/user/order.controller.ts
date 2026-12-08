import { Response } from "express";
import mongoose from "mongoose";
import { CartModel } from "../../models/user/cart.module";
import { OrderModel, OrderDocument } from "../../models/user/order.model";
import { InventoryModel } from "../../models/inventory.model";
import { ProductModel } from "../../models/product.model";
import { AuthRequest } from "../../Authcontext/auth.middleware";
import { calculateStatus } from "../../helper/calculate.inventory";

class CheckoutError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const placeOrder = async (req: AuthRequest, res: Response) => {
  try {
    const order = await mongoose.connection.transaction(async (session) => {
      const cart = await CartModel.findOne({ userId: req.user!.id }).session(session);
      if (!cart || cart.items.length === 0) {
        throw new CheckoutError(400, "Cart is empty");
      }

      let totalAmount = 0;
      const orderItems: OrderDocument["items"] = [];

      for (const item of cart.items) {
        if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
          throw new CheckoutError(400, "Cart contains an invalid quantity");
        }
        const product = await ProductModel.findById(item.productId).session(session);
        if (!product || product.status !== "active") {
          throw new CheckoutError(400, "Cart contains an unavailable product");
        }
        if (!Number.isFinite(product.sellingPrice) || product.sellingPrice < 0) {
          throw new CheckoutError(400, "Product has an invalid selling price");
        }

        // The stock condition prevents overselling; the transaction rolls back all items on failure.
        const inventory = await InventoryModel.findOneAndUpdate(
          { productId: item.productId, quantity: { $gte: item.quantity } },
          { $inc: { quantity: -item.quantity } },
          { new: true, session },
        );
        if (!inventory) {
          throw new CheckoutError(409, `Insufficient stock for ${product.name}`);
        }
        inventory.status = calculateStatus(inventory.quantity, inventory.minThreshold);
        await inventory.save({ session });

        // Store the checkout price, never a client-supplied total or price.
        const price = product.sellingPrice;
        totalAmount += price * item.quantity;
        if (!Number.isFinite(totalAmount)) {
          throw new CheckoutError(400, "Order total is too large");
        }
        orderItems.push({ productId: item.productId, quantity: item.quantity, price });
      }

      const [createdOrder] = await OrderModel.create([
        { userId: req.user!.id, items: orderItems, totalAmount },
      ], { session });

      await CartModel.deleteOne({ _id: cart._id }, { session });
      return createdOrder;
    });

    return res.status(201).json({ message: "Order placed successfully", data: order });
  } catch (error) {
    if (error instanceof CheckoutError) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error("Order error:", error);
    return res.status(500).json({ message: "Failed to place order" });
  }
};

// Get my orders
export const getMyOrders = async (req: AuthRequest, res: Response) => {
  try {
    const orders = await OrderModel.find({ userId: req.user!.id }).populate(
      "items.productId",
      "name sku",
    );

    res.status(200).json(orders);
  } catch {
    res.status(500).json({ message: "Failed to fetch orders" });
  }
};
