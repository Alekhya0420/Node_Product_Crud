"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMyOrders = exports.placeOrder = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const cart_module_1 = require("../../models/user/cart.module");
const order_model_1 = require("../../models/user/order.model");
const inventory_model_1 = require("../../models/inventory.model");
const product_model_1 = require("../../models/product.model");
const calculate_inventory_1 = require("../../helper/calculate.inventory");
class CheckoutError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
const placeOrder = async (req, res) => {
    try {
        const order = await mongoose_1.default.connection.transaction(async (session) => {
            const cart = await cart_module_1.CartModel.findOne({ userId: req.user.id }).session(session);
            if (!cart || cart.items.length === 0) {
                throw new CheckoutError(400, "Cart is empty");
            }
            let totalAmount = 0;
            const orderItems = [];
            for (const item of cart.items) {
                if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
                    throw new CheckoutError(400, "Cart contains an invalid quantity");
                }
                const product = await product_model_1.ProductModel.findById(item.productId).session(session);
                if (!product || product.status !== "active") {
                    throw new CheckoutError(400, "Cart contains an unavailable product");
                }
                if (!Number.isFinite(product.sellingPrice) || product.sellingPrice < 0) {
                    throw new CheckoutError(400, "Product has an invalid selling price");
                }
                // The stock condition prevents overselling; the transaction rolls back all items on failure.
                const inventory = await inventory_model_1.InventoryModel.findOneAndUpdate({ productId: item.productId, quantity: { $gte: item.quantity } }, { $inc: { quantity: -item.quantity } }, { new: true, session });
                if (!inventory) {
                    throw new CheckoutError(409, `Insufficient stock for ${product.name}`);
                }
                inventory.status = (0, calculate_inventory_1.calculateStatus)(inventory.quantity, inventory.minThreshold);
                await inventory.save({ session });
                // Store the checkout price, never a client-supplied total or price.
                const price = product.sellingPrice;
                totalAmount += price * item.quantity;
                if (!Number.isFinite(totalAmount)) {
                    throw new CheckoutError(400, "Order total is too large");
                }
                orderItems.push({ productId: item.productId, quantity: item.quantity, price });
            }
            const [createdOrder] = await order_model_1.OrderModel.create([
                { userId: req.user.id, items: orderItems, totalAmount },
            ], { session });
            await cart_module_1.CartModel.deleteOne({ _id: cart._id }, { session });
            return createdOrder;
        });
        return res.status(201).json({ message: "Order placed successfully", data: order });
    }
    catch (error) {
        if (error instanceof CheckoutError) {
            return res.status(error.status).json({ message: error.message });
        }
        console.error("Order error:", error);
        return res.status(500).json({ message: "Failed to place order" });
    }
};
exports.placeOrder = placeOrder;
// Get my orders
const getMyOrders = async (req, res) => {
    try {
        const orders = await order_model_1.OrderModel.find({ userId: req.user.id }).populate("items.productId", "name sku");
        res.status(200).json(orders);
    }
    catch {
        res.status(500).json({ message: "Failed to fetch orders" });
    }
};
exports.getMyOrders = getMyOrders;
//# sourceMappingURL=order.controller.js.map