/**
 * 订单服务
 */

const { sequelize } = require('../config/database');
const moment = require('moment');
const InventoryService = require('./inventoryService');
const PriceService = require('./priceService');

class OrderService {
  /**
   * 创建订单
   */
  static async createOrder(orderData) {
    const transaction = await sequelize.transaction();

    try {
      const {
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
      } = orderData;

      // 1. 检查库存
      const inventoryCheck = await InventoryService.checkInventoryAvailable(
        merchantId,
        roomTypeId,
        checkInDate,
        checkOutDate,
        1
      );

      if (!inventoryCheck.available) {
        throw new Error(`${inventoryCheck.insufficientDate} 房间已售罄`);
      }

      // 2. 计算价格
      const priceInfo = await PriceService.calculateOrderPrice(
        merchantId,
        roomTypeId,
        checkInDate,
        checkOutDate
      );

      // 3. 生成订单号
      const orderNo = this.generateOrderNo();

      // 4. 创建订单
      const [result] = await sequelize.query(`
        INSERT INTO orders (
          order_no, merchant_id, user_id, room_type_id,
          check_in_date, check_out_date, nights,
          guest_name, guest_phone, guest_id_card, guest_count,
          total_amount, paid_amount, status, special_requests
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.00, 'pending', ?)
      `, {
        replacements: [
          orderNo,
          merchantId,
          userId,
          roomTypeId,
          checkInDate,
          checkOutDate,
          inventoryCheck.nights,
          guestName,
          guestPhone,
          guestIdCard || null,
          guestCount || 1,
          priceInfo.totalPrice,
          specialRequests || null
        ],
        transaction
      });

      const orderId = result;

      // 5. 创建订单明细
      const orderDetails = priceInfo.dailyPrices.map(item => [
        orderId,
        item.date,
        item.price
      ]);

      await sequelize.query(`
        INSERT INTO order_details (order_id, date, price)
        VALUES ?
      `, {
        replacements: [orderDetails],
        transaction
      });

      // 6. 占用库存
      await InventoryService.occupyInventory(
        merchantId,
        roomTypeId,
        checkInDate,
        checkOutDate,
        1,
        orderId
      );

      await transaction.commit();

      return {
        orderId,
        orderNo,
        totalAmount: priceInfo.totalPrice,
        nights: inventoryCheck.nights
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * 取消订单
   */
  static async cancelOrder(orderId, userId, reason) {
    const transaction = await sequelize.transaction();

    try {
      // 1. 获取订单信息
      const [orders] = await sequelize.query(`
        SELECT
          id, order_no, merchant_id, user_id, room_type_id,
          check_in_date, check_out_date, status, total_amount, paid_amount
        FROM orders
        WHERE id = ? AND user_id = ?
      `, {
        replacements: [orderId, userId],
        transaction
      });

      if (orders.length === 0) {
        throw new Error('订单不存在');
      }

      const order = orders[0];

      // 2. 检查订单状态
      if (!['pending', 'paid', 'confirmed'].includes(order.status)) {
        throw new Error('当前订单状态不允许取消');
      }

      // 3. 检查是否可以取消(入住前24小时)
      const now = moment();
      const checkInTime = moment(order.check_in_date);
      const hoursDiff = checkInTime.diff(now, 'hours');

      if (hoursDiff < 24) {
        throw new Error('入住前24小时内不可取消');
      }

      // 4. 更新订单状态
      await sequelize.query(`
        UPDATE orders
        SET status = 'cancelled',
            cancelled_at = NOW(),
            cancel_reason = ?
        WHERE id = ?
      `, {
        replacements: [reason, orderId],
        transaction
      });

      // 5. 释放库存
      await InventoryService.releaseInventory(
        order.merchant_id,
        order.room_type_id,
        order.check_in_date,
        order.check_out_date,
        1
      );

      // 6. 记录变更
      await sequelize.query(`
        INSERT INTO order_changes (
          order_id, change_type, reason, operator_type, operator_id
        )
        VALUES (?, 'cancel', ?, 'user', ?)
      `, {
        replacements: [orderId, reason, userId],
        transaction
      });

      // 7. 如果已支付,需要退款
      let refundAmount = 0;
      if (order.paid_amount > 0) {
        refundAmount = order.paid_amount;
        // 这里应该调用退款接口
        // await PaymentService.refund(orderId, refundAmount);
      }

      await transaction.commit();

      return {
        success: true,
        refundAmount
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * 改期订单
   */
  static async modifyOrder(orderId, userId, newCheckInDate, newCheckOutDate) {
    const transaction = await sequelize.transaction();

    try {
      // 1. 获取原订单
      const [orders] = await sequelize.query(`
        SELECT
          id, merchant_id, user_id, room_type_id,
          check_in_date, check_out_date, status, total_amount
        FROM orders
        WHERE id = ? AND user_id = ?
      `, {
        replacements: [orderId, userId],
        transaction
      });

      if (orders.length === 0) {
        throw new Error('订单不存在');
      }

      const order = orders[0];

      if (!['pending', 'paid', 'confirmed'].includes(order.status)) {
        throw new Error('当前订单状态不允许改期');
      }

      // 2. 检查新日期库存
      const inventoryCheck = await InventoryService.checkInventoryAvailable(
        order.merchant_id,
        order.room_type_id,
        newCheckInDate,
        newCheckOutDate,
        1
      );

      if (!inventoryCheck.available) {
        throw new Error(`新日期 ${inventoryCheck.insufficientDate} 房间已售罄`);
      }

      // 3. 计算新价格
      const newPriceInfo = await PriceService.calculateOrderPrice(
        order.merchant_id,
        order.room_type_id,
        newCheckInDate,
        newCheckOutDate
      );

      const oldAmount = parseFloat(order.total_amount);
      const newAmount = parseFloat(newPriceInfo.totalPrice);
      const diffAmount = newAmount - oldAmount;

      // 4. 释放原库存
      await InventoryService.releaseInventory(
        order.merchant_id,
        order.room_type_id,
        order.check_in_date,
        order.check_out_date,
        1
      );

      // 5. 占用新库存
      await InventoryService.occupyInventory(
        order.merchant_id,
        order.room_type_id,
        newCheckInDate,
        newCheckOutDate,
        1,
        orderId
      );

      // 6. 更新订单
      await sequelize.query(`
        UPDATE orders
        SET
          check_in_date = ?,
          check_out_date = ?,
          nights = ?,
          total_amount = ?
        WHERE id = ?
      `, {
        replacements: [
          newCheckInDate,
          newCheckOutDate,
          inventoryCheck.nights,
          newPriceInfo.totalPrice,
          orderId
        ],
        transaction
      });

      // 7. 删除旧的订单明细
      await sequelize.query(`
        DELETE FROM order_details WHERE order_id = ?
      `, {
        replacements: [orderId],
        transaction
      });

      // 8. 创建新的订单明细
      const orderDetails = newPriceInfo.dailyPrices.map(item => [
        orderId,
        item.date,
        item.price
      ]);

      await sequelize.query(`
        INSERT INTO order_details (order_id, date, price)
        VALUES ?
      `, {
        replacements: [orderDetails],
        transaction
      });

      // 9. 记录变更
      await sequelize.query(`
        INSERT INTO order_changes (
          order_id, change_type,
          old_check_in_date, new_check_in_date,
          old_check_out_date, new_check_out_date,
          old_amount, new_amount, diff_amount,
          operator_type, operator_id
        )
        VALUES (?, 'modify', ?, ?, ?, ?, ?, ?, ?, 'user', ?)
      `, {
        replacements: [
          orderId,
          order.check_in_date,
          newCheckInDate,
          order.check_out_date,
          newCheckOutDate,
          oldAmount,
          newAmount,
          diffAmount,
          userId
        ],
        transaction
      });

      await transaction.commit();

      return {
        success: true,
        diffAmount: diffAmount.toFixed(2),
        newTotalAmount: newPriceInfo.totalPrice,
        message: diffAmount > 0 ? '需补差价' : (diffAmount < 0 ? '将退差价' : '无需补差价')
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * 获取订单详情
   */
  static async getOrderDetail(orderId, userId = null) {
    let sql = `
      SELECT
        o.*,
        rt.name as room_type_name,
        rt.images as room_type_images,
        m.name as merchant_name,
        m.address as merchant_address
      FROM orders o
      LEFT JOIN room_types rt ON o.room_type_id = rt.id
      LEFT JOIN merchants m ON o.merchant_id = m.id
      WHERE o.id = ?
    `;

    const params = [orderId];

    if (userId) {
      sql += ' AND o.user_id = ?';
      params.push(userId);
    }

    const [results] = await sequelize.query(sql, { replacements: params });

    if (results.length === 0) {
      return null;
    }

    const order = results[0];

    // 获取订单明细
    const [details] = await sequelize.query(`
      SELECT date, price
      FROM order_details
      WHERE order_id = ?
      ORDER BY date
    `, {
      replacements: [orderId]
    });

    order.details = details;

    return order;
  }

  /**
   * 生成订单号
   */
  static generateOrderNo() {
    const timestamp = Date.now().toString();
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `ORD${timestamp}${random}`;
  }
}

module.exports = OrderService;
