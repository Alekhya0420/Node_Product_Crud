import { createClient } from "redis";

export const redisClient = createClient({
  url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
  disableOfflineQueue: true,
  socket: { connectTimeout: 2000 },
});

redisClient.on("error", () => {
  console.warn("Redis unavailable. Check REDIS_URL and Redis server.");
});
redisClient.on("ready", () => console.info("Redis connected."));

export async function connectRedis() {
  if (!process.env.REDIS_URL || redisClient.isOpen) return;
  try {
    await redisClient.connect();
  } catch {
    console.warn("Redis connection failed. Backend continues running.");
  }
}

export function disconnectRedis() {
  if (redisClient.isOpen) redisClient.destroy();
}
