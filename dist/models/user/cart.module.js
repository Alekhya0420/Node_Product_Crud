"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CartModel = void 0;
const mongoose_1 = require("mongoose");
const cartSchema = new mongoose_1.Schema({
    userId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true,
    },
    items: [
        {
            productId: {
                type: mongoose_1.Schema.Types.ObjectId,
                ref: "Product",
                required: true,
            },
            quantity: {
                type: Number,
                required: true,
                default: 1,
                min: 1,
                validate: { validator: Number.isSafeInteger, message: "Quantity must be an integer" },
            },
        },
    ],
}, { timestamps: true, optimisticConcurrency: true });
exports.CartModel = (0, mongoose_1.model)("Cart", cartSchema);
//# sourceMappingURL=cart.module.js.map