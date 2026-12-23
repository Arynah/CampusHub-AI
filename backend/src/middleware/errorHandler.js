/**
 * 全局错误处理中间件
 * 统一错误响应格式 { code, message, data }
 */
function errorHandler(err, req, res, _next) {
  console.error(`[Error] ${req.method} ${req.path}:`, err.message);

  // 已知的业务错误（有 statusCode）
  if (err.statusCode) {
    return res.status(err.statusCode).json({
      code: err.statusCode,
      message: err.message,
      data: null,
    });
  }

  // Multer 文件大小超限
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      code: 400,
      message: '文件大小超过限制（最大 5MB）',
      data: null,
    });
  }

  // MySQL 重复键错误
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      code: 409,
      message: '数据已存在，请勿重复操作',
      data: null,
    });
  }

  // 默认 500
  res.status(500).json({
    code: 500,
    message: process.env.NODE_ENV === 'production'
      ? '服务器内部错误'
      : err.message,
    data: null,
  });
}

module.exports = errorHandler;
