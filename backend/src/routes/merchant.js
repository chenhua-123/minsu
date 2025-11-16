/**
 * 商家端路由
 */

const express = require('express');
const router = express.Router();
const { sequelize } = require('../config/database');
const { authenticateMerchantAdmin, checkMerchantRole } = require('../middleware/auth');
const { tenantIsolation, checkMerchantStatus } = require('../middleware/tenant');
const Response = require('../utils/response');
const PriceService = require('../services/priceService');
const InventoryService = require('../services/inventoryService');
const BillingService = require('../services/billingService');

// 所有商家接口需要认证和租户隔离
router.use(authenticateMerchantAdmin);
router.use(tenantIsolation);
router.use(checkMerchantStatus);

/**
 * 获取商家概况
 * GET /api/v1/merchant/dashboard
 */
router.get('/dashboard', async (req, res) => {
  try {
    const merchantId = req.merchantId;

    // 今日订单统计
    const [todayOrders] = await sequelize.query(`
      SELECT
        COUNT(*) as total_orders,
        SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) as paid_orders,
        SUM(CASE WHEN status = 'paid' THEN total_amount ELSE 0 END) as total_revenue
      FROM orders
      WHERE merchant_id = ?
        AND DATE(created_at) = CURDATE()
    `, {
      replacements: [merchantId]
    });

    // 本月统计
    const [monthStats] = await sequelize.query(`
      SELECT
        COUNT(*) as total_orders,
        SUM(total_amount) as total_revenue
      FROM orders
      WHERE merchant_id = ?
        AND DATE_FORMAT(created_at, '%Y-%m') = DATE_FORMAT(NOW(), '%Y-%m')
        AND status IN ('paid', 'confirmed', 'checked_in', 'checked_out')
    `, {
      replacements: [merchantId]
    });

    // 今日入住/退房
    const [todayCheckInOut] = await sequelize.query(`
      SELECT
        SUM(CASE WHEN check_in_date = CURDATE() THEN 1 ELSE 0 END) as check_in_count,
        SUM(CASE WHEN check_out_date = CURDATE() THEN 1 ELSE 0 END) as check_out_count
      FROM orders
      WHERE merchant_id = ?
        AND status IN ('confirmed', 'checked_in', 'checked_out')
    `, {
      replacements: [merchantId]
    });

    // 获取商家状态
    const merchantStatus = await BillingService.getMerchantStatus(merchantId);

    return Response.success(res, {
      today: {
        orders: todayOrders[0].total_orders,
        paidOrders: todayOrders[0].paid_orders,
        revenue: todayOrders[0].total_revenue,
        checkIn: todayCheckInOut[0].check_in_count,
        checkOut: todayCheckInOut[0].check_out_count
      },
      month: {
        orders: monthStats[0].total_orders,
        revenue: monthStats[0].total_revenue
      },
      merchantStatus
    });
  } catch (error) {
    console.error('获取商家概况失败:', error);
    return Response.serverError(res, '查询失败');
  }
});

/**
 * 获取房型列表
 * GET /api/v1/merchant/room-types
 */
router.get('/room-types', async (req, res) => {
  try {
    const merchantId = req.merchantId;

    const [roomTypes] = await sequelize.query(`
      SELECT * FROM room_types
      WHERE merchant_id = ?
      ORDER BY sort_order, id
    `, {
      replacements: [merchantId]
    });

    return Response.success(res, roomTypes);
  } catch (error) {
    console.error('获取房型列表失败:', error);
    return Response.serverError(res, '查询失败');
  }
});

/**
 * 创建房型
 * POST /api/v1/merchant/room-types
 */
router.post('/room-types', checkMerchantRole('owner', 'admin'), async (req, res) => {
  try {
    const merchantId = req.merchantId;
    const {
      name,
      description,
      area,
      maxOccupancy,
      bedType,
      floor,
      amenities,
      basePrice,
      weekendPrice,
      images,
      totalRooms
    } = req.body;

    const [result] = await sequelize.query(`
      INSERT INTO room_types (
        merchant_id, name, description, area, max_occupancy,
        bed_type, floor, amenities, base_price, weekend_price,
        images, total_rooms, status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `, {
      replacements: [
        merchantId,
        name,
        description || null,
        area || null,
        maxOccupancy || 2,
        bedType || null,
        floor || null,
        amenities ? JSON.stringify(amenities) : null,
        basePrice,
        weekendPrice || basePrice,
        images ? JSON.stringify(images) : null,
        totalRooms || 1
      ]
    });

    const roomTypeId = result;

    // 初始化未来90天的价格和库存
    const moment = require('moment');
    const startDate = moment().format('YYYY-MM-DD');
    const endDate = moment().add(90, 'days').format('YYYY-MM-DD');

    await PriceService.initPriceCalendar(
      merchantId,
      roomTypeId,
      basePrice,
      weekendPrice || basePrice,
      startDate,
      endDate
    );

    await InventoryService.initInventoryCalendar(
      merchantId,
      roomTypeId,
      totalRooms || 1,
      startDate,
      endDate
    );

    return Response.success(res, { id: roomTypeId }, '房型创建成功');
  } catch (error) {
    console.error('创建房型失败:', error);
    return Response.serverError(res, '创建失败');
  }
});

/**
 * 获取订单列表
 * GET /api/v1/merchant/orders
 */
router.get('/orders', async (req, res) => {
  try {
    const merchantId = req.merchantId;
    const { status, page = 1, pageSize = 20 } = req.query;
    const offset = (page - 1) * pageSize;

    let whereClause = 'WHERE merchant_id = ?';
    const params = [merchantId];

    if (status) {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    const [orders] = await sequelize.query(`
      SELECT
        o.*,
        rt.name as room_type_name,
        u.nickname as user_nickname,
        u.phone as user_phone
      FROM orders o
      LEFT JOIN room_types rt ON o.room_type_id = rt.id
      LEFT JOIN users u ON o.user_id = u.id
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
 * 获取账单列表
 * GET /api/v1/merchant/bills
 */
router.get('/bills', async (req, res) => {
  try {
    const merchantId = req.merchantId;
    const { status, page = 1, pageSize = 20 } = req.query;

    const result = await BillingService.getMerchantBills(merchantId, {
      status,
      page,
      pageSize
    });

    return Response.page(
      res,
      result.list,
      result.total,
      page,
      pageSize
    );
  } catch (error) {
    console.error('获取账单列表失败:', error);
    return Response.serverError(res, '查询失败');
  }
});

module.exports = router;
