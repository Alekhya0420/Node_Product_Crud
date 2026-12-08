# Redis setup

The `redis` Node.js package is installed. A Redis server must also be running
locally or available through a hosted provider.

Set its connection URL in the project `.env`:

```env
REDIS_URL=redis://127.0.0.1:6379
```

`client.ts` exports `redisClient`, `connectRedis`, and `disconnectRedis`.
The backend starts the connection in `src/index.ts` and closes it when the
HTTP server closes. The client reconnects automatically after connection loss.
Without `REDIS_URL`, the connection is not started.

`category.controller.ts` caches category list responses for five minutes.
Pages and search/status filters have separate entries inside the single
`ecommerce:categories` Redis hash. Successful category creation, update,
delete, and bulk delete clear that key. The next list request fetches MongoDB
and caches the new result. Single-category requests still read MongoDB.
Redis errors fall back to MongoDB; a failed cache invalidation can leave
old responses until the five-minute expiry.
