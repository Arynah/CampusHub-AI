const jwt = require('jsonwebtoken');

/**
 * JWT 认证中间件 —— 验证请求是否携带有效 Token
 * 通过后将 decoded payload 挂载到 req.user
 */
function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      traceId: res.locals.traceId,
      code: 401,
      message: '未登录或 Token 无效',
      data: null,
    });
  }

  const token = authHeader.slice(7);

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!Number.isSafeInteger(decoded.userId) || decoded.userId < 1) throw new Error('Invalid subject');
    req.user = decoded; // 包含 studentId, userId 等
    next();
  } catch (err) {
    return res.status(401).json({
      traceId: res.locals.traceId,
      code: 401,
      message: 'Token 已过期或无效，请重新登录',
      data: null,
    });
  }
}

/**
 * 管理员权限校验（需在 authMiddleware 之后使用）
 */
function adminMiddleware(req, res, next) {
  if (!req.user || req.user.role !== 'ADMIN') {
    return res.status(403).json({
      code: 403,
      message: '权限不足，仅管理员可操作',
      data: null,
    });
  }
  next();
}

/**
 * 生成 JWT Token
 * @param {Object} payload  { userId, studentId, role }
 * @returns {string}
 */
function generateToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

/**
 * 软认证中间件 —— 有 Token 就解析，没有也不报错
 * 用于任务列表等"登录可选"的接口
 */
function softAuthMiddleware(req, _res, next) {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      // Token 无效也不报错，只是不设置 req.user
    }
  }
  next();
}

module.exports = { authMiddleware, adminMiddleware, softAuthMiddleware, generateToken };
