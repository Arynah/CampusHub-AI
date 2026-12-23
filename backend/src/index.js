require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const errorHandler = require('./middleware/errorHandler');
const { generalLimiter } = require('./middleware/rateLimiter');
const routes = require('./routes');

const app = express();
const PORT = process.env.PORT || 3000;

// ==================== 全局中间件 ====================

// CORS 跨域（开发阶段允许所有来源）
app.use(cors());

// 解析 JSON 请求体
app.use(express.json({ limit: '5mb' }));

// 解析 URL 编码的请求体
app.use(express.urlencoded({ extended: true }));

// 静态文件服务（上传的图片）
app.use('/uploads', express.static(path.join(__dirname, '..', process.env.UPLOAD_DIR || 'uploads')));

// 全局限流
app.use(generalLimiter);

// ==================== 路由 ====================
app.use('/api', routes);

// ==================== 健康检查 ====================
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ==================== 404 处理 ====================
app.use((req, res) => {
  res.status(404).json({
    code: 404,
    message: '接口不存在',
    data: null,
  });
});

// ==================== 全局错误处理 ====================
app.use(errorHandler);

// ==================== 启动服务 ====================
app.listen(PORT, () => {
  console.log(`[CampusHub] 服务已启动: http://localhost:${PORT}`);
  console.log(`[CampusHub] 环境: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
