/**
 * 应用主入口
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const { testConnection } = require('./config/database');
const { connectRedis } = require('./config/redis');
const JobScheduler = require('./jobs/scheduler');

// 创建Express应用
const app = express();

// 安全中间件
app.use(helmet());

// CORS配置
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true
}));

// 请求体解析
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 请求日志
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// 限流配置
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: 1000, // 最多1000个请求
  message: '请求过于频繁,请稍后再试'
});
app.use('/api/', limiter);

// 健康检查
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: Date.now(),
    uptime: process.uptime()
  });
});

// API路由
const apiPrefix = process.env.API_PREFIX || '/api/v1';

// 用户端路由
app.use(`${apiPrefix}/auth`, require('./routes/auth'));
app.use(`${apiPrefix}/hotels`, require('./routes/hotels'));
app.use(`${apiPrefix}/rooms`, require('./routes/rooms'));
app.use(`${apiPrefix}/orders`, require('./routes/orders'));
app.use(`${apiPrefix}/reviews`, require('./routes/reviews'));
app.use(`${apiPrefix}/payment`, require('./routes/payment'));

// 商家端路由
app.use(`${apiPrefix}/merchant`, require('./routes/merchant'));

// 平台管理端路由
app.use(`${apiPrefix}/platform`, require('./routes/platform'));

// 404处理
app.use((req, res) => {
  res.status(404).json({
    code: 404,
    success: false,
    message: '接口不存在',
    timestamp: Date.now()
  });
});

// 全局错误处理
app.use((err, req, res, next) => {
  console.error('Error:', err);

  const statusCode = err.statusCode || 500;
  const message = err.message || '服务器内部错误';

  res.status(statusCode).json({
    code: statusCode,
    success: false,
    message,
    timestamp: Date.now(),
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// 启动服务器
async function startServer() {
  try {
    // 测试数据库连接
    const dbConnected = await testConnection();
    if (!dbConnected) {
      throw new Error('数据库连接失败');
    }

    // 连接Redis
    const redisConnected = await connectRedis();
    if (!redisConnected) {
      console.warn('⚠️ Redis连接失败,部分功能可能受影响');
    }

    // 启动定时任务
    if (process.env.ENABLE_SCHEDULER !== 'false') {
      JobScheduler.start();
    }

    // 启动HTTP服务器
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
      console.log('='.repeat(50));
      console.log('🚀 酒店民宿SaaS系统后端服务已启动');
      console.log(`📡 服务地址: http://localhost:${PORT}`);
      console.log(`🌍 环境: ${process.env.NODE_ENV || 'development'}`);
      console.log(`📅 启动时间: ${new Date().toLocaleString('zh-CN')}`);
      console.log('='.repeat(50));
    });
  } catch (error) {
    console.error('❌ 服务器启动失败:', error);
    process.exit(1);
  }
}

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('收到SIGTERM信号,开始优雅关闭...');
  JobScheduler.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('收到SIGINT信号,开始优雅关闭...');
  JobScheduler.stop();
  process.exit(0);
});

// 未捕获的异常
process.on('uncaughtException', (error) => {
  console.error('未捕获的异常:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('未处理的Promise拒绝:', reason);
});

// 启动服务器
startServer();

module.exports = app;
