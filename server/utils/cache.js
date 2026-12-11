let createClient = null;
try {
  ({ createClient } = require('redis'));
} catch {
  createClient = null;
}

const PREFIX = 'falahiyya:';
const DEFAULT_TTL = 120; // seconds

let client = null;
let redisReady = false;
const memoryFallback = new Map();

async function initRedis() {
  if (client) return client;
  if (!createClient) {
    console.log('In-memory cache active (redis package not available)');
    return null;
  }
  const url = process.env.REDIS_URL;
  if (!url && (process.env.RENDER || process.env.NODE_ENV === 'production')) {
    console.log('In-memory cache active (REDIS_URL not set)');
    return null;
  }
  client = createClient({
    url: url || 'redis://127.0.0.1:6379',
    socket: {
      reconnectStrategy: (retries) => (retries > 3 ? false : Math.min(retries * 200, 1000)),
    },
  });

  client.on('ready', () => {
    redisReady = true;
    console.log('Redis cache connected');
  });

  client.on('error', (err) => {
    if (redisReady) {
      console.warn('Redis error (falling back to memory):', err.message);
    }
    redisReady = false;
  });

  try {
    await client.connect();
  } catch (err) {
    console.warn('Redis unavailable, using in-memory cache fallback:', err.message);
    redisReady = false;
  }
  return client;
}

async function cacheGet(key) {
  const fullKey = PREFIX + key;
  if (redisReady && client) {
    try {
      const raw = await client.get(fullKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      // fall through
    }
  }
  const entry = memoryFallback.get(fullKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryFallback.delete(fullKey);
    return null;
  }
  return entry.value;
}

async function cacheSet(key, value, ttlSeconds = DEFAULT_TTL) {
  const fullKey = PREFIX + key;
  if (redisReady && client) {
    try {
      await client.setEx(fullKey, ttlSeconds, JSON.stringify(value));
      return;
    } catch {
      // fall through
    }
  }
  memoryFallback.set(fullKey, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

async function cacheDel(key) {
  const fullKey = PREFIX + key;
  memoryFallback.delete(fullKey);
  if (redisReady && client) {
    try {
      await client.del(fullKey);
    } catch {
      // ignore
    }
  }
}

async function cacheDelPattern(prefix) {
  const fullPrefix = PREFIX + prefix;
  for (const k of memoryFallback.keys()) {
    if (k.startsWith(fullPrefix)) memoryFallback.delete(k);
  }
  if (redisReady && client) {
    try {
      const keys = await client.keys(`${fullPrefix}*`);
      if (keys.length > 0) {
        await client.del(keys);
      }
    } catch {
      // ignore
    }
  }
}

async function cacheFlushAll() {
  memoryFallback.clear();
  if (redisReady && client) {
    try {
      const keys = await client.keys(`${PREFIX}*`);
      if (keys.length > 0) {
        await client.del(keys);
      }
    } catch {
      // ignore
    }
  }
}

function getCacheStatus() {
  return { backend: redisReady ? 'redis' : 'memory' };
}

module.exports = {
  initRedis,
  cacheGet,
  cacheSet,
  cacheDel,
  cacheDelPattern,
  cacheFlushAll,
  getCacheStatus,
};
