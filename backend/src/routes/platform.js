/**
 * 平台管理端路由
 */

const express = require('express');
const router = express.Router();
const { sequelize } = require('../config/database');
const { authenticatePlatformAdmin, checkPlatformRole } = require('../middleware/auth');
const Response = require('../utils/response');
const BillingService = require('../services/billingService');

// 所有平台接口需要管理员认证
router.use(authenticatePlatformAdmin);

/**
 * 获取平台概况
 * GET /api/v1/platform/dashboard
 */
router.get('/dashboard', async (req, res) => {
  try {
    // 商家统计
    const [merchantStats] = await sequelize.query(`
      SELECT
        COUNT(*) as total_merchants,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_merchants,
        SUM(CASE WHEN status = 'trial' THEN 1 ELSE 0 END) as trial_merchants,
        SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) as suspended_merchants
      FROM merchants
    `);

    // 本月收入统计
    const [revenueStats] = await sequelize.query(`
      SELECT
        COUNT(*) as total_bills,
        SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END) as paid_amount,
        SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END) as pending_amount,
        SUM(CASE WHEN status = 'overdue' THEN amount ELSE 0 END) as overdue_amount
      FROM merchant_bills
      WHERE DATE_FORMAT(billing_month, '%Y-%m') = DATE_FORMAT(NOW(), '%Y-%m')
    `);

    // 订单统计
    const [orderStats] = await sequelize.query(`
      SELECT
        COUNT(*) as total_orders,
        SUM(total_amount) as total_revenue
      FROM orders
      WHERE DATE_FORMAT(created_at, '%Y-%m') = DATE_FORMAT(NOW(), '%Y-%m')
        AND status IN ('paid', 'confirmed', 'checked_in', 'checked_out')
    `);

    return Response.success(res, {
      merchants: merchantStats[0],
      revenue: revenueStats[0],
      orders: orderStats[0]
    });
  } catch (error) {
    console.error('获取平台概况失败:', error);
    return Response.serverError(res, '查询失败');
  }
});

/**
 * 获取商家列表
 * GET /api/v1/platform/merchants
 */
router.get('/merchants', async (req, res) => {
  try {
    const { status, keyword, page = 1, pageSize = 20 } = req.query;
    const offset = (page - 1) * pageSize;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (status) {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    if (keyword) {
      whereClause += ' AND (name LIKE ? OR merchant_code LIKE ?)';
      params.push(`%${keyword}%`, `%${keyword}%`);
    }

    const [merchants] = await sequelize.query(`
      SELECT
        id,
        merchant_code,
        name,
        contact_name,
        contact_phone,
        city,
        plan_type,
        plan_price,
        status,
        expire_date,
        created_at
      FROM merchants
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `, {
      replacements: [...params, parseInt(pageSize), offset]
    });

    const [countResult] = await sequelize.query(`
      SELECT COUNT(*) as total
      FROM merchants
      ${whereClause}
    `, {
      replacements: params
    });

    return Response.page(
      res,
      merchants,
      countResult[0].total,
      page,
      pageSize
    );
  } catch (error) {
    console.error('获取商家列表失败:', error);
    return Response.serverError(res, '查询失败');
  }
});

/**
 * 暂停/恢复商家
 * POST /api/v1/platform/merchants/:id/toggle-status
 */
router.post('/merchants/:id/toggle-status', checkPlatformRole('super_admin', 'admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body; // 'suspend' or 'activate'

    if (!['suspend', 'activate'].includes(action)) {
      return Response.error(res, '无效的操作');
    }

    const newStatus = action === 'suspend' ? 'suspended' : 'active';

    await sequelize.query(`
      UPDATE merchants
      SET status = ?
      WHERE id = ?
    `, {
      replacements: [newStatus, id]
    });

    // 更新缓存
    const { CacheUtil } = require('../config/redis');
    await CacheUtil.set(`merchant:status:${id}`, newStatus, 3600);

    return Response.success(res, null, '操作成功');
  } catch (error) {
    console.error('切换商家状态失败:', error);
    return Response.serverError(res, '操作失败');
  }
});

/**
 * 手动生成月度账单
 * POST /api/v1/platform/billing/generate
 */
router.post('/billing/generate', checkPlatformRole('super_admin'), async (req, res) => {
  try {
    const result = await BillingService.generateMonthlyBills();
    return Response.success(res, result, '账单生成成功');
  } catch (error) {
    console.error('生成账单失败:', error);
    return Response.serverError(res, '生成失败');
  }
});

/**
 * 检查逾期账单
 * POST /api/v1/platform/billing/check-overdue
 */
router.post('/billing/check-overdue', checkPlatformRole('super_admin'), async (req, res) => {
  try {
    const result = await BillingService.checkOverdueBills();
    return Response.success(res, result, '检查完成');
  } catch (error) {
    console.error('检查逾期账单失败:', error);
    return Response.serverError(res, '检查失败');
  }
});

module.exports = router;
