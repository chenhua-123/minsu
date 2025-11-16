/**
 * 酒店/民宿路由(用户端)
 */

const express = require('express');
const router = express.Router();
const { sequelize } = require('../config/database');
const Response = require('../utils/response');

/**
 * 获取酒店/民宿列表
 * GET /api/v1/hotels
 */
router.get('/', async (req, res) => {
  try {
    const {
      city,
      keyword,
      page = 1,
      pageSize = 20
    } = req.query;

    const offset = (page - 1) * pageSize;
    let whereClause = "WHERE m.status = 'active'";
    const params = [];

    if (city) {
      whereClause += ' AND m.city = ?';
      params.push(city);
    }

    if (keyword) {
      whereClause += ' AND (m.name LIKE ? OR m.address LIKE ?)';
      params.push(`%${keyword}%`, `%${keyword}%`);
    }

    // 查询列表
    const [merchants] = await sequelize.query(`
      SELECT
        m.id,
        m.name,
        m.logo,
        m.city,
        m.district,
        m.address,
        m.description,
        (SELECT MIN(base_price) FROM room_types WHERE merchant_id = m.id AND status = 1) as min_price,
        (SELECT AVG(rating) FROM reviews WHERE merchant_id = m.id AND status = 'approved') as avg_rating,
        (SELECT COUNT(*) FROM reviews WHERE merchant_id = m.id AND status = 'approved') as review_count
      FROM merchants m
      ${whereClause}
      ORDER BY m.created_at DESC
      LIMIT ? OFFSET ?
    `, {
      replacements: [...params, parseInt(pageSize), offset]
    });

    // 查询总数
    const [countResult] = await sequelize.query(`
      SELECT COUNT(*) as total
      FROM merchants m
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
    console.error('获取酒店列表失败:', error);
    return Response.serverError(res, '查询失败');
  }
});

/**
 * 获取酒店详情
 * GET /api/v1/hotels/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // 查询酒店信息
    const [merchants] = await sequelize.query(`
      SELECT
        id,
        name,
        logo,
        province,
        city,
        district,
        address,
        description,
        contact_phone
      FROM merchants
      WHERE id = ? AND status = 'active'
    `, {
      replacements: [id]
    });

    if (merchants.length === 0) {
      return Response.notFound(res, '酒店不存在');
    }

    const merchant = merchants[0];

    // 查询房型列表
    const [roomTypes] = await sequelize.query(`
      SELECT
        id,
        name,
        description,
        area,
        max_occupancy,
        bed_type,
        floor,
        amenities,
        base_price,
        weekend_price,
        images,
        total_rooms
      FROM room_types
      WHERE merchant_id = ? AND status = 1
      ORDER BY sort_order, base_price
    `, {
      replacements: [id]
    });

    // 查询评价
    const [reviews] = await sequelize.query(`
      SELECT
        r.id,
        r.rating,
        r.content,
        r.images,
        r.created_at,
        u.nickname,
        u.avatar
      FROM reviews r
      LEFT JOIN users u ON r.user_id = u.id
      WHERE r.merchant_id = ? AND r.status = 'approved'
      ORDER BY r.created_at DESC
      LIMIT 10
    `, {
      replacements: [id]
    });

    // 计算平均评分
    const [ratingStats] = await sequelize.query(`
      SELECT
        AVG(rating) as avg_rating,
        AVG(cleanliness_rating) as avg_cleanliness,
        AVG(service_rating) as avg_service,
        AVG(facility_rating) as avg_facility,
        AVG(location_rating) as avg_location,
        COUNT(*) as review_count
      FROM reviews
      WHERE merchant_id = ? AND status = 'approved'
    `, {
      replacements: [id]
    });

    merchant.roomTypes = roomTypes;
    merchant.reviews = reviews;
    merchant.ratingStats = ratingStats[0];

    return Response.success(res, merchant);
  } catch (error) {
    console.error('获取酒店详情失败:', error);
    return Response.serverError(res, '查询失败');
  }
});

module.exports = router;
