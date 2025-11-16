/**
 * 多租户中间件
 * 确保数据隔离
 */

const Response = require('../utils/response');

/**
 * 多租户数据隔离中间件
 * 自动在查询条件中添加merchant_id过滤
 */
function tenantIsolation(req, res, next) {
  // 如果是商家管理员,确保只能访问自己商家的数据
  if (req.merchantAdmin && req.merchantAdmin.merchantId) {
    req.tenantId = req.merchantAdmin.merchantId;

    // 在查询参数中强制添加商家ID
    if (req.query) {
      req.query.merchantId = req.tenantId;
    }

    // 在请求体中强制添加商家ID(用于创建/更新操作)
    if (req.body && typeof req.body === 'object') {
      req.body.merchant_id = req.tenantId;
      req.body.merchantId = req.tenantId;
    }
  }

  next();
}

/**
 * 验证资源所有权
 * 确保商家只能操作自己的资源
 */
async function verifyResourceOwnership(model, idField = 'id') {
  return async (req, res, next) => {
    try {
      const resourceId = req.params[idField] || req.body[idField];

      if (!resourceId) {
        return Response.error(res, '资源ID不能为空');
      }

      if (!req.tenantId) {
        return Response.forbidden(res, '无租户信息');
      }

      // 查询资源
      const resource = await model.findOne({
        where: {
          id: resourceId,
          merchant_id: req.tenantId
        }
      });

      if (!resource) {
        return Response.notFound(res, '资源不存在或无权访问');
      }

      req.resource = resource;
      next();
    } catch (error) {
      console.error('Resource ownership verification error:', error);
      return Response.serverError(res, '验证失败');
    }
  };
}

/**
 * 商家状态检查中间件
 */
async function checkMerchantStatus(req, res, next) {
  try {
    if (!req.merchantId) {
      return next();
    }

    const { CacheUtil } = require('../config/redis');

    // 从缓存获取商家状态
    let merchantStatus = await CacheUtil.get(`merchant:status:${req.merchantId}`);

    // 如果缓存不存在,从数据库查询
    if (!merchantStatus) {
      const { sequelize } = require('../config/database');
      const [results] = await sequelize.query(
        'SELECT status, expire_date FROM merchants WHERE id = ?',
        { replacements: [req.merchantId] }
      );

      if (results.length === 0) {
        return Response.forbidden(res, '商家不存在');
      }

      merchantStatus = results[0].status;

      // 写入缓存(5分钟)
      await CacheUtil.set(`merchant:status:${req.merchantId}`, merchantStatus, 300);
    }

    // 检查商家状态
    if (merchantStatus === 'suspended') {
      return Response.forbidden(res, '商家账号已暂停,请联系平台处理');
    }

    if (merchantStatus === 'expired') {
      return Response.forbidden(res, '商家账号已过期,请及时续费');
    }

    next();
  } catch (error) {
    console.error('Merchant status check error:', error);
    return Response.serverError(res, '状态检查失败');
  }
}

module.exports = {
  tenantIsolation,
  verifyResourceOwnership,
  checkMerchantStatus
};
