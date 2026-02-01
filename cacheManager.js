const NodeCache = require('node-cache');

// Cache configuration: 1 hour (3600 seconds)
const cache = new NodeCache({ stdTTL: 3600 });

class CacheManager {
  get(key) {
    return cache.get(key);
  }

  set(key, value, ttl) {
    cache.set(key, value, ttl);
  }

  delete(key) {
    cache.del(key);
  }

  flush() {
    cache.flushAll();
  }

  getStats() {
    return cache.getStats();
  }
}

module.exports = new CacheManager();
