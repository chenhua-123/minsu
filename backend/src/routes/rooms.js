/**
 * 房型路由(用户端)
 */

const express = require('express');
const router = express.Router();
const { sequelize } = require('../config/database');
const Response = require('../utils/response');
const PriceService = require('../services/priceService');
const InventoryService = require('../services/inventoryService');

/**
 * 查询房型价格和库存
 * GET /api/v1/rooms/availability
 */
router.get('/availability', async (req, res) => {
  try {
    const {
      merchantId,
      roomTypeId,
      checkInDate,
      checkOutDate
    } = req.query;

    if (!merchantId || !roomTypeId || !checkInDate || !checkOutDate) {
      return Response.error(res, '缺少必要参数');
    }

    // 查询房型信息
    const [roomTypes] = await sequelize.query(`
      SELECT * FROM room_types
      WHERE id = ? AND merchant_id = ? AND status = 1
    `, {
      replacements: [roomTypeId, merchantId]
    });

    if (roomTypes.length === 0) {
      return Response.notFound(res, '房型不存在');
    }

    const roomType = roomTypes[0];

    // 查询价格
    const priceInfo = await PriceService.calculateOrderPrice(
      merchantId,
      roomTypeId,
      checkInDate,
      checkOutDate
    );

    // 查询库存
    const minInventory = await InventoryService.getMinAvailableInventory(
      merchantId,
      roomTypeId,
      checkInDate,
      checkOutDate
    );

    return Response.success(res, {
      roomType,
      priceInfo,
      availableRooms: minInventory,
      isAvailable: minInventory > 0
    });
  } catch (error) {
    console.error('查询房型可用性失败:', error);
    return Response.serverError(res, '查询失败', error);
  }
});

/**
 * 获取价格日历
 * GET /api/v1/rooms/price-calendar
 */
router.get('/price-calendar', async (req, res) => {
  try {
    const {
      merchantId,
      roomTypeId,
      month
    } = req.query;

    if (!merchantId || !roomTypeId || !month) {
      return Response.error(res, '缺少必要参数');
    }

    const moment = require('moment');
    const startDate = moment(month).startOf('month').format('YYYY-MM-DD');
    const endDate = moment(month).endOf('month').format('YYYY-MM-DD');

    // 获取价格日历
    const priceCalendar = await PriceService.getPriceCalendar(
      merchantId,
      roomTypeId,
      startDate,
      endDate
    );

    // 获取库存日历
    const inventoryCalendar = await InventoryService.getInventoryCalendar(
      merchantId,
      roomTypeId,
      startDate,
      endDate
    );

    // 合并价格和库存数据
    const calendar = priceCalendar.map(priceItem => {
      const inventoryItem = inventoryCalendar.find(inv => inv.date === priceItem.date);
      return {
        date: priceItem.date,
        price: priceItem.price,
        isWeekend: priceItem.is_weekend,
        isHoliday: priceItem.is_holiday,
        availableInventory: inventoryItem ? inventoryItem.available_inventory : 0,
        isAvailable: inventoryItem && inventoryItem.available_inventory > 0
      };
    });

    return Response.success(res, calendar);
  } catch (error) {
    console.error('获取价格日历失败:', error);
    return Response.serverError(res, '查询失败');
  }
});

module.exports = router;
