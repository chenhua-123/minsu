/**
 * 订单路由(用户端)
 */

const express = require('express');
const router = express.Router();
const { sequelize } = require('../config/database');
const { authenticateUser } = require('../middleware/auth');
const Response = require('../utils/response');
const OrderService = require('../services/orderService');

// 所有订单接口需要用户认证
router.use(authenticateUser);

/**
 * 创建订单
 * POST /api/v1/orders
 */
router.post('/', async (req, res) => {
  try {
    const {
      merchantId,
      roomTypeId,
      checkInDate,
      checkOutDate,
      guestName,
      guestPhone,
      guestIdCard,
      guestCount,
      specialRequests
    } = req.body;

    const userId = req.user.id;

    // 验证必填字段
    if (!merchantId || !roomTypeId || !checkInDate || !checkOutDate || !guestName || !guestPhone) {
      return Response.error(res, '缺少必要参数');
    }

    // 创建订单
    const result = await OrderService.createOrder({
      merchantId,
      userId,
      roomTypeId,
      checkInDate,
      checkOutDate,
      guestName,
      guestPhone,
      guestIdCard,
      guestCount,
      specialRequests
    });

    return Response.success(res, result, '订单创建成功');
  } catch (error) {
    console.error('创建订单失败:', error);
    return Response.error(res, error.message || '创建订单失败');
  }
});

/**
 * 获取订单列表
 * GET /api/v1/orders
 */
router.get('/', async (req, res) => {
  try {
    const userId = req.user.id;
    const { status, page = 1, pageSize = 20 } = req.query;
    const offset = (page - 1) * pageSize;

    let whereClause = 'WHERE user_id = ?';
    const params = [userId];

    if (status) {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    const [orders] = await sequelize.query(`
      SELECT
        o.*,
        rt.name as room_type_name,
        rt.images as room_type_images,
        m.name as merchant_name,
        m.address as merchant_address
      FROM orders o
      LEFT JOIN room_types rt ON o.room_type_id = rt.id
      LEFT JOIN merchants m ON o.merchant_id = m.id
      ${whereClause}
      ORDER BY o.created_at DESC
      LIMIT ? OFFSET ?
    `, {
      replacements: [...params, parseInt(pageSize), offset]
    });

    const [countResult] = await sequelize.query(`
      SELECT COUNT(*) as total
      FROM orders
      ${whereClause}
    `, {
      replacements: params
    });

    return Response.page(
      res,
      orders,
      countResult[0].total,
      page,
      pageSize
    );
  } catch (error) {
    console.error('获取订单列表失败:', error);
    return Response.serverError(res, '查询失败');
  }
});

/**
 * 获取订单详情
 * GET /api/v1/orders/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const order = await OrderService.getOrderDetail(id, userId);

    if (!order) {
      return Response.notFound(res, '订单不存在');
    }

    return Response.success(res, order);
  } catch (error) {
    console.error('获取订单详情失败:', error);
    return Response.serverError(res, '查询失败');
  }
});

/**
 * 取消订单
 * POST /api/v1/orders/:id/cancel
 */
router.post('/:id/cancel', async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const userId = req.user.id;

    const result = await OrderService.cancelOrder(id, userId, reason);

    return Response.success(res, result, '订单已取消');
  } catch (error) {
    console.error('取消订单失败:', error);
    return Response.error(res, error.message || '取消订单失败');
  }
});

/**
 * 改期订单
 * POST /api/v1/orders/:id/modify
 */
router.post('/:id/modify', async (req, res) => {
  try {
    const { id } = req.params;
    const { checkInDate, checkOutDate } = req.body;
    const userId = req.user.id;

    if (!checkInDate || !checkOutDate) {
      return Response.error(res, '缺少入住/退房日期');
    }

    const result = await OrderService.modifyOrder(
      id,
      userId,
      checkInDate,
      checkOutDate
    );

    return Response.success(res, result, '订单改期成功');
  } catch (error) {
    console.error('改期订单失败:', error);
    return Response.error(res, error.message || '改期失败');
  }
});

module.exports = router;
