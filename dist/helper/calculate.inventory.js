"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateStatus = void 0;
const calculateStatus = (quantity, minThreshold) => {
    if (quantity === 0) {
        return "out_of_stock";
    }
    if (quantity <= minThreshold) {
        return "low_stock";
    }
    return "in_stock";
};
exports.calculateStatus = calculateStatus;
//# sourceMappingURL=calculate.inventory.js.map