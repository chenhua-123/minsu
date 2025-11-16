/**
 * 价格管理服务
 */

const { sequelize } = require('../config/database');
const moment = require('moment');

class PriceService {
  /**
   * 初始化价格日历
   */
  static async initPriceCalendar(merchantId, roomTypeId, basePrice, weekendPrice, startDate, endDate) {
    const start = moment(startDate);
    const end = moment(endDate);
    const days = end.diff(start, 'days') + 1;

    const priceData = [];
    for (let i = 0; i < days; i++) {
      const date = start.clone().add(i, 'days');
      const isWeekend = date.day() === 0 || date.day() === 6; // 周日=0, 周六=6

      priceData.push({
        merchant_id: merchantId,
        room_type_id: roomTypeId,
        date: date.format('YYYY-MM-DD'),
        price: isWeekend ? (weekendPrice || basePrice) : basePrice,
        is_weekend: isWeekend ? 1 : 0,
        is_holiday: 0,
        price_type: isWeekend ? 'weekend' : 'base'
      });
    }

    // 批量插入
    const sql = `
      INSERT INTO price_calendar
      (merchant_id, room_type_id, date, price, is_weekend, is_holiday, price_type)
      VALUES ?
      ON DUPLICATE KEY UPDATE
        price = VALUES(price),
        price_type = VALUES(price_type)
    `;

    const values = priceData.map(item => [
      item.merchant_id,
      item.room_type_id,
      item.date,
      item.price,
      item.is_weekend,
      item.is_holiday,
      item.price_type
    ]);

    await sequelize.query(sql, { replacements: [values] });
    return true;
  }

  /**
   * 设置特定日期价格
   */
  static async setDatePrice(merchantId, roomTypeId, date, price, priceType = 'custom') {
    await sequelize.query(`
      INSERT INTO price_calendar
      (merchant_id, room_type_id, date, price, price_type, is_weekend, is_holiday)
      VALUES (?, ?, ?, ?, ?, 0, 0)
      ON DUPLICATE KEY UPDATE
        price = VALUES(price),
        price_type = VALUES(price_type)
    `, {
      replacements: [merchantId, roomTypeId, date, price, priceType]
    });

    return true;
  }

  /**
   * 批量设置日期价格
   */
  static async setBatchDatePrice(merchantId, roomTypeId, dates, price, priceType = 'custom') {
    const values = dates.map(date => [
      merchantId,
      roomTypeId,
      date,
      price,
      priceType,
      0,
      0
    ]);

    const sql = `
      INSERT INTO price_calendar
      (merchant_id, room_type_id, date, price, price_type, is_weekend, is_holiday)
      VALUES ?
      ON DUPLICATE KEY UPDATE
        price = VALUES(price),
        price_type = VALUES(price_type)
    `;

    await sequelize.query(sql, { replacements: [values] });
    return true;
  }

  /**
   * 设置节假日价格
   */
  static async setHolidayPrice(merchantId, roomTypeId, startDate, endDate, price) {
    await sequelize.query(`
      UPDATE price_calendar
      SET
        price = ?,
        is_holiday = 1,
        price_type = 'holiday'
      WHERE merchant_id = ?
        AND room_type_id = ?
        AND date >= ?
        AND date <= ?
    `, {
      replacements: [price, merchantId, roomTypeId, startDate, endDate]
    });

    return true;
  }

  /**
   * 获取价格日历
   */
  static async getPriceCalendar(merchantId, roomTypeId, startDate, endDate) {
    const [results] = await sequelize.query(`
      SELECT
        date,
        price,
        is_weekend,
        is_holiday,
        price_type
      FROM price_calendar
      WHERE merchant_id = ?
        AND room_type_id = ?
        AND date >= ?
        AND date <= ?
      ORDER BY date
    `, {
      replacements: [merchantId, roomTypeId, startDate, endDate]
    });

    return results;
  }

  /**
   * 计算订单总价格
   */
  static async calculateOrderPrice(merchantId, roomTypeId, checkInDate, checkOutDate) {
    const [results] = await sequelize.query(`
      SELECT
        date,
        price
      FROM price_calendar
      WHERE merchant_id = ?
        AND room_type_id = ?
        AND date >= ?
        AND date < ?
      ORDER BY date
    `, {
      replacements: [merchantId, roomTypeId, checkInDate, checkOutDate]
    });

    if (results.length === 0) {
      throw new Error('价格数据未初始化');
    }

    const totalPrice = results.reduce((sum, item) => sum + parseFloat(item.price), 0);
    const nights = results.length;

    return {
      totalPrice: totalPrice.toFixed(2),
      nights: nights,
      dailyPrices: results,
      averagePrice: (totalPrice / nights).toFixed(2)
    };
  }

  /**
   * 批量获取多个房型的价格
   */
  static async getBatchPrices(merchantId, roomTypeIds, startDate, endDate) {
    const [results] = await sequelize.query(`
      SELECT
        room_type_id,
        date,
        price,
        is_weekend,
        is_holiday,
        price_type
      FROM price_calendar
      WHERE merchant_id = ?
        AND room_type_id IN (?)
        AND date >= ?
        AND date <= ?
      ORDER BY room_type_id, date
    `, {
      replacements: [merchantId, roomTypeIds, startDate, endDate]
    });

    // 按房型分组
    const grouped = {};
    results.forEach(item => {
      if (!grouped[item.room_type_id]) {
        grouped[item.room_type_id] = [];
      }
      grouped[item.room_type_id].push(item);
    });

    return grouped;
  }

  /**
   * 获取最低价格(用于列表展示"￥XXX起")
   */
  static async getMinPrice(merchantId, roomTypeId, days = 30) {
    const startDate = moment().format('YYYY-MM-DD');
    const endDate = moment().add(days, 'days').format('YYYY-MM-DD');

    const [results] = await sequelize.query(`
      SELECT
        MIN(price) as min_price
      FROM price_calendar
      WHERE merchant_id = ?
        AND room_type_id = ?
        AND date >= ?
        AND date <= ?
    `, {
      replacements: [merchantId, roomTypeId, startDate, endDate]
    });

    return results[0]?.min_price || 0;
  }
}

module.exports = PriceService;
