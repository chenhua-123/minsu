/**
 * Redis配置
 */

const redis = require('redis');
require('dotenv').config();

const redisClient = redis.createClient({
  socket: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379
  },
  password: process.env.REDIS_PASSWORD || undefined,
  database: process.env.REDIS_DB || 0
});

redisClient.on('error', (err) => {
  console.error('❌ Redis连接错误:', err);
});

redisClient.on('connect', () => {
  console.log('✅ Redis连接成功');
});

// 连接Redis
async function connectRedis() {
  try {
    await redisClient.connect();
    return true;
  } catch (error) {
    console.error('❌ Redis连接失败:', error);
    return false;
  }
}

/**
 * 缓存工具类
 */
class CacheUtil {
  /**
   * 设置缓存
   */
  static async set(key, value, expireSeconds = 3600) {
    try {
      const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
      await redisClient.set(key, stringValue, { EX: expireSeconds });
      return true;
    } catch (error) {
      console.error('Redis set error:', error);
      return false;
    }
  }

  /**
   * 获取缓存
   */
  static async get(key) {
    try {
      const value = await redisClient.get(key);
      if (!value) return null;

      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    } catch (error) {
      console.error('Redis get error:', error);
      return null;
    }
  }

  /**
   * 删除缓存
   */
  static async del(key) {
    try {
      await redisClient.del(key);
      return true;
    } catch (error) {
      console.error('Redis del error:', error);
      return false;
    }
  }

  /**
   * 批量删除(支持通配符)
   */
  static async delPattern(pattern) {
    try {
      const keys = await redisClient.keys(pattern);
      if (keys.length > 0) {
        await redisClient.del(keys);
      }
      return true;
    } catch (error) {
      console.error('Redis delPattern error:', error);
      return false;
    }
  }

  /**
   * 检查key是否存在
   */
  static async exists(key) {
    try {
      const result = await redisClient.exists(key);
      return result === 1;
    } catch (error) {
      console.error('Redis exists error:', error);
      return false;
    }
  }

  /**
   * 设置过期时间
   */
  static async expire(key, seconds) {
    try {
      await redisClient.expire(key, seconds);
      return true;
    } catch (error) {
      console.error('Redis expire error:', error);
      return false;
    }
  }
}

module.exports = {
  redisClient,
  connectRedis,
  CacheUtil
};
