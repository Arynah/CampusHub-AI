const rateLimit = require('express-rate-limit');

/**
 * 全局限流：每个 IP 每分钟最多 120 次请求
 */
const generalLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1 分钟
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    code: 429,
    message: '请求过于频繁，请稍后再试',
    data: null,
  },
});

/**
 * 任务发布限流：每个 IP 每小时最多 20 个任务（NFR-05）
 */
const taskPublishLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,  // 1 小时
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    code: 429,
    message: '发布频率超限，同一IP每小时最多发布20个任务',
    data: null,
  },
});

/**
 * 登录接口限流：每个 IP 每分钟最多 10 次
 */
const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    code: 429,
    message: '登录尝试过于频繁，请稍后再试',
    data: null,
  },
});

module.exports = { generalLimiter, taskPublishLimiter, loginLimiter };
