/**
 * 认证中间件
 */

const JWTUtil = require('../utils/jwt');
const Response = require('../utils/response');
const { CacheUtil } = require('../config/redis');

/**
 * 用户认证中间件
 */
async function authenticateUser(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return Response.unauthorized(res, '请先登录');
    }

    const decoded = JWTUtil.verifyToken(token);
    if (!decoded || decoded.type !== 'user') {
      return Response.unauthorized(res, 'Token无效或已过期');
    }

    // 检查用户是否被禁用
    const userStatus = await CacheUtil.get(`user:status:${decoded.id}`);
    if (userStatus === 'disabled') {
      return Response.forbidden(res, '账号已被禁用');
    }

    req.user = decoded;
    next();
  } catch (error) {
    return Response.unauthorized(res, '认证失败');
  }
}

/**
 * 商家管理员认证中间件
 */
async function authenticateMerchantAdmin(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return Response.unauthorized(res, '请先登录');
    }

    const decoded = JWTUtil.verifyToken(token);
    if (!decoded || decoded.type !== 'merchant_admin') {
      return Response.unauthorized(res, 'Token无效或已过期');
    }

    // 检查商家状态
    const merchantStatus = await CacheUtil.get(`merchant:status:${decoded.merchantId}`);
    if (merchantStatus === 'suspended' || merchantStatus === 'expired') {
      return Response.forbidden(res, '商家账号已暂停或过期,请联系平台续费');
    }

    req.merchantAdmin = decoded;
    req.merchantId = decoded.merchantId;
    next();
  } catch (error) {
    return Response.unauthorized(res, '认证失败');
  }
}

/**
 * 平台管理员认证中间件
 */
async function authenticatePlatformAdmin(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return Response.unauthorized(res, '请先登录');
    }

    const decoded = JWTUtil.verifyToken(token);
    if (!decoded || decoded.type !== 'platform_admin') {
      return Response.unauthorized(res, 'Token无效或已过期');
    }

    req.platformAdmin = decoded;
    next();
  } catch (error) {
    return Response.unauthorized(res, '认证失败');
  }
}

/**
 * 商家权限检查中间件
 */
function checkMerchantRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.merchantAdmin) {
      return Response.unauthorized(res, '未登录');
    }

    if (!allowedRoles.includes(req.merchantAdmin.role)) {
      return Response.forbidden(res, '权限不足');
    }

    next();
  };
}

/**
 * 平台权限检查中间件
 */
function checkPlatformRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.platformAdmin) {
      return Response.unauthorized(res, '未登录');
    }

    if (!allowedRoles.includes(req.platformAdmin.role)) {
      return Response.forbidden(res, '权限不足');
    }

    next();
  };
}

/**
 * 从请求中提取Token
 */
function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  return req.query.token || req.body.token || null;
}

module.exports = {
  authenticateUser,
  authenticateMerchantAdmin,
  authenticatePlatformAdmin,
  checkMerchantRole,
  checkPlatformRole
};
