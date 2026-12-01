import { Response } from "express";
import mongoose from "mongoose";
import { CartModel } from "../../models/user/cart.module";
import { ProductModel } from "../../models/product.model";
import { AuthRequest } from "../../middlewares/auth.middleware";

const validProductId = (value: unknown): value is string =>
  typeof value === "string" && mongoose.isObjectIdOrHexString(value);

const validQuantity = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

const cartError = (res: Response, error: unknown, message: string) => {
  if (
    error instanceof mongoose.Error.VersionError ||
    (error as { code?: number })?.code === 11000
  ) {
    return res.status(409).json({ message: "Cart changed. Refresh and try again" });
  }
  return res.status(500).json({ message });
};

// Adding an existing item increases its quantity.
export const addToCart = async (req: AuthRequest, res: Response) => {
  try {
    const { productId, quantity } = req.body ?? {};
    if (!validProductId(productId) || !validQuantity(quantity)) {
      return res.status(400).json({ message: "Valid productId and positive integer quantity required" });
    }

    const product = await ProductModel.findById(productId);
    if (!product) return res.status(404).json({ message: "Product not found" });
    if (product.status !== "active") {
      return res.status(400).json({ message: "Product is inactive" });
    }

    let cart = await CartModel.findOne({ userId: req.user!.id });
    if (!cart) cart = new CartModel({ userId: req.user!.id, items: [] });

    const item = cart.items.find((entry) => entry.productId.equals(productId));
    if (item) {
      if (!Number.isSafeInteger(item.quantity + quantity)) {
        return res.status(400).json({ message: "Quantity is too large" });
      }
      item.quantity += quantity;
    } else {
      cart.items.push({ productId: new mongoose.Types.ObjectId(productId), quantity });
    }
    await cart.save();
    return res.status(200).json({ message: "Product added to cart", data: cart });
  } catch (error) {
    return cartError(res, error, "Failed to add to cart");
  }
};

// Editing replaces the selected item's quantity.
export const updateCartItem = async (req: AuthRequest, res: Response) => {
  try {
    const { productId, quantity } = req.body ?? {};
    if (!validProductId(productId) || !validQuantity(quantity)) {
      return res.status(400).json({ message: "Valid productId and positive integer quantity required" });
    }
    const cart = await CartModel.findOne({ userId: req.user!.id });
    if (!cart) return res.status(404).json({ message: "Cart not found" });
    const item = cart.items.find((entry) => entry.productId.equals(productId));
    if (!item) return res.status(404).json({ message: "Item not found in cart" });
    item.quantity = quantity;
    await cart.save();
    return res.status(200).json({ message: "Cart updated", data: cart });
  } catch (error) {
    return cartError(res, error, "Failed to update cart");
  }
};

export const getMyCart = async (req: AuthRequest, res: Response) => {
  try {
    const cart = await CartModel.findOne({ userId: req.user!.id })
      .populate("items.productId", "name sku sellingPrice unit status");
    return res.status(200).json({
      message: "Cart fetched successfully",
      data: cart ?? { userId: req.user!.id, items: [] },
    });
  } catch {
    return res.status(500).json({ message: "Failed to fetch cart" });
  }
};

export const removeFromCart = async (req: AuthRequest, res: Response) => {
  try {
    const { productId } = req.body ?? {};
    if (!validProductId(productId)) {
      return res.status(400).json({ message: "Valid productId required" });
    }
    const cart = await CartModel.findOne({ userId: req.user!.id });
    if (!cart) return res.status(404).json({ message: "Cart not found" });
    const index = cart.items.findIndex((entry) => entry.productId.equals(productId));
    if (index === -1) return res.status(404).json({ message: "Item not found in cart" });
    cart.items.splice(index, 1);
    await cart.save();
    return res.status(200).json({ message: "Item removed from cart", data: cart });
  } catch (error) {
    return cartError(res, error, "Failed to remove item");
  }
};
