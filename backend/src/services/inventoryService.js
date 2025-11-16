/**
 * 库存管理服务
 * 核心功能:库存占用、释放、查询
 */

const { sequelize } = require('../config/database');
const moment = require('moment');

class InventoryService {
  /**
   * 初始化库存日历
   * 为房型在指定日期范围内创建库存记录
   */
  static async initInventoryCalendar(merchantId, roomTypeId, totalRooms, startDate, endDate) {
    const start = moment(startDate);
    const end = moment(endDate);
    const days = end.diff(start, 'days') + 1;

    const inventoryData = [];
    for (let i = 0; i < days; i++) {
      const date = start.clone().add(i, 'days').format('YYYY-MM-DD');
      inventoryData.push({
        merchant_id: merchantId,
        room_type_id: roomTypeId,
        date: date,
        total_inventory: totalRooms,
        available_inventory: totalRooms,
        occupied_inventory: 0
      });
    }

    // 批量插入,如果已存在则跳过
    const sql = `
      INSERT INTO inventory_calendar
      (merchant_id, room_type_id, date, total_inventory, available_inventory, occupied_inventory)
      VALUES ?
      ON DUPLICATE KEY UPDATE
        total_inventory = VALUES(total_inventory),
        available_inventory = total_inventory - occupied_inventory
    `;

    const values = inventoryData.map(item => [
      item.merchant_id,
      item.room_type_id,
      item.date,
      item.total_inventory,
      item.available_inventory,
      item.occupied_inventory
    ]);

    await sequelize.query(sql, { replacements: [values] });
    return true;
  }

  /**
   * 检查库存是否充足
   */
  static async checkInventoryAvailable(merchantId, roomTypeId, checkInDate, checkOutDate, quantity = 1) {
    const start = moment(checkInDate);
    const end = moment(checkOutDate);
    const nights = end.diff(start, 'days');

    if (nights <= 0) {
      throw new Error('退房日期必须大于入住日期');
    }

    // 查询日期范围内的库存
    const [results] = await sequelize.query(`
      SELECT
        date,
        available_inventory
      FROM inventory_calendar
      WHERE merchant_id = ?
        AND room_type_id = ?
        AND date >= ?
        AND date < ?
      ORDER BY date
    `, {
      replacements: [merchantId, roomTypeId, checkInDate, checkOutDate]
    });

    // 检查是否所有日期都有库存记录
    if (results.length !== nights) {
      throw new Error('部分日期库存未初始化');
    }

    // 检查每天的库存是否充足
    for (const item of results) {
      if (item.available_inventory < quantity) {
        return {
          available: false,
          insufficientDate: item.date,
          availableQuantity: item.available_inventory
        };
      }
    }

    return {
      available: true,
      nights: nights
    };
  }

  /**
   * 占用库存
   * 创建订单时调用
   */
  static async occupyInventory(merchantId, roomTypeId, checkInDate, checkOutDate, quantity = 1, orderId = null) {
    const transaction = await sequelize.transaction();

    try {
      // 先检查库存
      const checkResult = await this.checkInventoryAvailable(
        merchantId,
        roomTypeId,
        checkInDate,
        checkOutDate,
        quantity
      );

      if (!checkResult.available) {
        throw new Error(`${checkResult.insufficientDate} 库存不足,仅剩 ${checkResult.availableQuantity} 间`);
      }

      // 占用库存
      await sequelize.query(`
        UPDATE inventory_calendar
        SET
          available_inventory = available_inventory - ?,
          occupied_inventory = occupied_inventory + ?
        WHERE merchant_id = ?
          AND room_type_id = ?
          AND date >= ?
          AND date < ?
      `, {
        replacements: [quantity, quantity, merchantId, roomTypeId, checkInDate, checkOutDate],
        transaction
      });

      await transaction.commit();
      return true;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * 释放库存
   * 取消订单或退房时调用
   */
  static async releaseInventory(merchantId, roomTypeId, checkInDate, checkOutDate, quantity = 1) {
    const transaction = await sequelize.transaction();

    try {
      await sequelize.query(`
        UPDATE inventory_calendar
        SET
          available_inventory = available_inventory + ?,
          occupied_inventory = occupied_inventory - ?
        WHERE merchant_id = ?
          AND room_type_id = ?
          AND date >= ?
          AND date < ?
          AND occupied_inventory >= ?
      `, {
        replacements: [quantity, quantity, merchantId, roomTypeId, checkInDate, checkOutDate, quantity],
        transaction
      });

      await transaction.commit();
      return true;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * 查询库存日历
   */
  static async getInventoryCalendar(merchantId, roomTypeId, startDate, endDate) {
    const [results] = await sequelize.query(`
      SELECT
        date,
        total_inventory,
        available_inventory,
        occupied_inventory
      FROM inventory_calendar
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
   * 批量查询多个房型的库存
   */
  static async getBatchInventory(merchantId, roomTypeIds, startDate, endDate) {
    const [results] = await sequelize.query(`
      SELECT
        room_type_id,
        date,
        total_inventory,
        available_inventory,
        occupied_inventory
      FROM inventory_calendar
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
   * 获取最低可用库存(用于显示"仅剩X间")
   */
  static async getMinAvailableInventory(merchantId, roomTypeId, checkInDate, checkOutDate) {
    const [results] = await sequelize.query(`
      SELECT
        MIN(available_inventory) as min_available
      FROM inventory_calendar
      WHERE merchant_id = ?
        AND room_type_id = ?
        AND date >= ?
        AND date < ?
    `, {
      replacements: [merchantId, roomTypeId, checkInDate, checkOutDate]
    });

    return results[0]?.min_available || 0;
  }
}

module.exports = InventoryService;
