/**
 * 评价路由
 */

const express = require('express');
const router = express.Router();
const { sequelize } = require('../config/database');
const { authenticateUser } = require('../middleware/auth');
const Response = require('../utils/response');

/**
 * 创建评价
 * POST /api/v1/reviews
 */
router.post('/', authenticateUser, async (req, res) => {
  try {
    const {
      orderId,
      rating,
      cleanlinessRating,
      serviceRating,
      facilityRating,
      locationRating,
      content,
      images,
      isAnonymous
    } = req.body;

    const userId = req.user.id;

    if (!orderId || !rating) {
      return Response.error(res, '缺少必要参数');
    }

    // 验证订单
    const [orders] = await sequelize.query(`
      SELECT * FROM orders
      WHERE id = ? AND user_id = ? AND status = 'checked_out'
    `, {
      replacements: [orderId, userId]
    });

    if (orders.length === 0) {
      return Response.error(res, '订单不存在或未退房');
    }

    const order = orders[0];

    // 检查是否已评价
    const [existingReviews] = await sequelize.query(`
      SELECT id FROM reviews WHERE order_id = ?
    `, {
      replacements: [orderId]
    });

    if (existingReviews.length > 0) {
      return Response.error(res, '该订单已评价');
    }

    // 创建评价
    await sequelize.query(`
      INSERT INTO reviews (
        merchant_id,
        order_id,
        user_id,
        room_type_id,
        rating,
        cleanliness_rating,
        service_rating,
        facility_rating,
        location_rating,
        content,
        images,
        is_anonymous,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')
    `, {
      replacements: [
        order.merchant_id,
        orderId,
        userId,
        order.room_type_id,
        rating,
        cleanlinessRating || rating,
        serviceRating || rating,
        facilityRating || rating,
        locationRating || rating,
        content || null,
        images ? JSON.stringify(images) : null,
        isAnonymous ? 1 : 0
      ]
    });

    return Response.success(res, null, '评价成功');
  } catch (error) {
    console.error('创建评价失败:', error);
    return Response.serverError(res, '评价失败');
  }
});

/**
 * 获取评价列表
 * GET /api/v1/reviews
 */
router.get('/', async (req, res) => {
  try {
    const { merchantId, page = 1, pageSize = 20 } = req.query;
    const offset = (page - 1) * pageSize;

    if (!merchantId) {
      return Response.error(res, '缺少商家ID');
    }

    const [reviews] = await sequelize.query(`
      SELECT
        r.*,
        u.nickname,
        u.avatar,
        rt.name as room_type_name
      FROM reviews r
      LEFT JOIN users u ON r.user_id = u.id
      LEFT JOIN room_types rt ON r.room_type_id = rt.id
      WHERE r.merchant_id = ? AND r.status = 'approved'
      ORDER BY r.created_at DESC
      LIMIT ? OFFSET ?
    `, {
      replacements: [merchantId, parseInt(pageSize), offset]
    });

    const [countResult] = await sequelize.query(`
      SELECT COUNT(*) as total
      FROM reviews
      WHERE merchant_id = ? AND status = 'approved'
    `, {
      replacements: [merchantId]
    });

    return Response.page(
      res,
      reviews,
      countResult[0].total,
      page,
      pageSize
    );
  } catch (error) {
    console.error('获取评价列表失败:', error);
    return Response.serverError(res, '查询失败');
  }
});

module.exports = router;
