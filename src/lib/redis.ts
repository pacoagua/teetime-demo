import "server-only";
import { createClient } from "redis";

function createRedisClient(url: string) {
  return createClient({
    url,
    socket: { connectTimeout: 2000, reconnectStrategy: (retries) => Math.min(retries * 200, 2000) },
  });
}

type RedisClient = ReturnType<typeof createRedisClient>;

const globalForRedis = globalThis as unknown as {
  redisPromise?: Promise<RedisClient | null>;
};

// REDIS_URL locally; Vercel's Upstash integration may provide KV_URL instead.
const redisUrl = process.env.REDIS_URL ?? process.env.KV_URL;

/**
 * Returns a connected Redis client, or null if Redis is not configured or unreachable.
 * Every caller treats Redis as optional: the app keeps working from Postgres alone.
 */
export function getRedis(): Promise<RedisClient | null> {
  if (!redisUrl) return Promise.resolve(null);
  if (globalForRedis.redisPromise) return globalForRedis.redisPromise;

  const connecting: Promise<RedisClient | null> = createRedisClient(redisUrl)
    .on("error", (err) => console.error("[redis]", err.message))
    .connect()
    .catch((err) => {
      console.error("[redis] connection failed, continuing without cache:", err.message);
      globalForRedis.redisPromise = undefined; // try again on the next request
      return null;
    });

  globalForRedis.redisPromise = connecting;
  return connecting;
}

/** Cache-aside read: return the cached JSON value, or load it, store it with a TTL, and return it. */
export async function cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const redis = await getRedis();
  if (redis) {
    try {
      const hit = await redis.get(key);
      if (hit) return JSON.parse(hit) as T;
    } catch (err) {
      console.error("[redis] read failed:", (err as Error).message);
    }
  }

  const value = await load();

  if (redis) {
    try {
      await redis.set(key, JSON.stringify(value), { EX: ttlSeconds });
    } catch (err) {
      console.error("[redis] write failed:", (err as Error).message);
    }
  }
  return value;
}

export async function invalidate(...keys: string[]): Promise<void> {
  const redis = await getRedis();
  if (!redis) return;
  try {
    await redis.del(keys);
  } catch (err) {
    console.error("[redis] invalidate failed:", (err as Error).message);
  }
}

/**
 * Fixed-window rate limit. Returns true if the caller is still under `limit` requests per `windowSeconds`.
 * Allows the request when Redis is unavailable.
 */
export async function rateLimit(id: string, limit: number, windowSeconds: number): Promise<boolean> {
  const redis = await getRedis();
  if (!redis) return true;
  try {
    const key = `ratelimit:${id}`;
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, windowSeconds);
    return count <= limit;
  } catch (err) {
    console.error("[redis] rate limit failed:", (err as Error).message);
    return true;
  }
}
