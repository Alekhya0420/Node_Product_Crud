"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeFromCart = exports.getMyCart = exports.updateCartItem = exports.addToCart = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const cart_module_1 = require("../../models/user/cart.module");
const product_model_1 = require("../../models/product.model");
const validProductId = (value) => typeof value === "string" && mongoose_1.default.isObjectIdOrHexString(value);
const validQuantity = (value) => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const cartError = (res, error, message) => {
    if (error instanceof mongoose_1.default.Error.VersionError ||
        error?.code === 11000) {
        return res.status(409).json({ message: "Cart changed. Refresh and try again" });
    }
    return res.status(500).json({ message });
};
// Adding an existing item increases its quantity.
const addToCart = async (req, res) => {
    try {
        const { productId, quantity } = req.body ?? {};
        if (!validProductId(productId) || !validQuantity(quantity)) {
            return res.status(400).json({ message: "Valid productId and positive integer quantity required" });
        }
        const product = await product_model_1.ProductModel.findById(productId);
        if (!product)
            return res.status(404).json({ message: "Product not found" });
        if (product.status !== "active") {
            return res.status(400).json({ message: "Product is inactive" });
        }
        let cart = await cart_module_1.CartModel.findOne({ userId: req.user.id });
        if (!cart)
            cart = new cart_module_1.CartModel({ userId: req.user.id, items: [] });
        const item = cart.items.find((entry) => entry.productId.equals(productId));
        if (item) {
            if (!Number.isSafeInteger(item.quantity + quantity)) {
                return res.status(400).json({ message: "Quantity is too large" });
            }
            item.quantity += quantity;
        }
        else {
            cart.items.push({ productId: new mongoose_1.default.Types.ObjectId(productId), quantity });
        }
        await cart.save();
        return res.status(200).json({ message: "Product added to cart", data: cart });
    }
    catch (error) {
        return cartError(res, error, "Failed to add to cart");
    }
};
exports.addToCart = addToCart;
// Editing replaces the selected item's quantity.
const updateCartItem = async (req, res) => {
    try {
        const { productId, quantity } = req.body ?? {};
        if (!validProductId(productId) || !validQuantity(quantity)) {
            return res.status(400).json({ message: "Valid productId and positive integer quantity required" });
        }
        const cart = await cart_module_1.CartModel.findOne({ userId: req.user.id });
        if (!cart)
            return res.status(404).json({ message: "Cart not found" });
        const item = cart.items.find((entry) => entry.productId.equals(productId));
        if (!item)
            return res.status(404).json({ message: "Item not found in cart" });
        item.quantity = quantity;
        await cart.save();
        return res.status(200).json({ message: "Cart updated", data: cart });
    }
    catch (error) {
        return cartError(res, error, "Failed to update cart");
    }
};
exports.updateCartItem = updateCartItem;
const getMyCart = async (req, res) => {
    try {
        const cart = await cart_module_1.CartModel.findOne({ userId: req.user.id })
            .populate("items.productId", "name sku sellingPrice unit status");
        return res.status(200).json({
            message: "Cart fetched successfully",
            data: cart ?? { userId: req.user.id, items: [] },
        });
    }
    catch {
        return res.status(500).json({ message: "Failed to fetch cart" });
    }
};
exports.getMyCart = getMyCart;
const removeFromCart = async (req, res) => {
    try {
        const { productId } = req.body ?? {};
        if (!validProductId(productId)) {
            return res.status(400).json({ message: "Valid productId required" });
        }
        const cart = await cart_module_1.CartModel.findOne({ userId: req.user.id });
        if (!cart)
            return res.status(404).json({ message: "Cart not found" });
        const index = cart.items.findIndex((entry) => entry.productId.equals(productId));
        if (index === -1)
            return res.status(404).json({ message: "Item not found in cart" });
        cart.items.splice(index, 1);
        await cart.save();
        return res.status(200).json({ message: "Item removed from cart", data: cart });
    }
    catch (error) {
        return cartError(res, error, "Failed to remove item");
    }
};
exports.removeFromCart = removeFromCart;
//# sourceMappingURL=cart.controller.js.map