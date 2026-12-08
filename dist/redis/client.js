"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.redisClient = void 0;
exports.connectRedis = connectRedis;
exports.disconnectRedis = disconnectRedis;
const redis_1 = require("redis");
exports.redisClient = (0, redis_1.createClient)({
    url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
    disableOfflineQueue: true,
    socket: { connectTimeout: 2000 },
});
exports.redisClient.on("error", () => {
    console.warn("Redis unavailable. Check REDIS_URL and Redis server.");
});
exports.redisClient.on("ready", () => console.info("Redis connected."));
async function connectRedis() {
    if (!process.env.REDIS_URL || exports.redisClient.isOpen)
        return;
    try {
        await exports.redisClient.connect();
    }
    catch {
        console.warn("Redis connection failed. Backend continues running.");
    }
}
function disconnectRedis() {
    if (exports.redisClient.isOpen)
        exports.redisClient.destroy();
}
//# sourceMappingURL=client.js.map