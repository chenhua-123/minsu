/**
 * 支付路由
 */

const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth');
const Response = require('../utils/response');
const PaymentService = require('../services/paymentService');

/**
 * 创建支付
 * POST /api/v1/payment/create
 */
router.post('/create', authenticateUser, async (req, res) => {
  try {
    const {
      orderId,
      paymentMethod
    } = req.body;

    const userId = req.user.id;

    if (!orderId || !paymentMethod) {
      return Response.error(res, '缺少必要参数');
    }

    // 获取订单信息
    const { sequelize } = require('../config/database');
    const [orders] = await sequelize.query(`
      SELECT * FROM orders
      WHERE id = ? AND user_id = ?
    `, {
      replacements: [orderId, userId]
    });

    if (orders.length === 0) {
      return Response.notFound(res, '订单不存在');
    }

    const order = orders[0];

    if (order.status !== 'pending') {
      return Response.error(res, '订单状态不允许支付');
    }

    // 创建支付
    const result = await PaymentService.createPayment({
      orderId: order.id,
      userId,
      merchantId: order.merchant_id,
      amount: order.total_amount,
      paymentMethod,
      paymentType: 'order'
    });

    return Response.success(res, result, '支付创建成功');
  } catch (error) {
    console.error('创建支付失败:', error);
    return Response.error(res, error.message || '支付创建失败');
  }
});

/**
 * 微信支付回调
 * POST /api/v1/payment/wechat/notify
 */
router.post('/wechat/notify', async (req, res) => {
  try {
    const notifyData = req.body;

    await PaymentService.handleWechatNotify(notifyData);

    // 返回微信要求的格式
    res.json({
      code: 'SUCCESS',
      message: '成功'
    });
  } catch (error) {
    console.error('微信支付回调处理失败:', error);
    res.json({
      code: 'FAIL',
      message: error.message
    });
  }
});

/**
 * 支付宝支付回调
 * POST /api/v1/payment/alipay/notify
 */
router.post('/alipay/notify', async (req, res) => {
  try {
    const notifyData = req.body;

    await PaymentService.handleAlipayNotify(notifyData);

    // 返回支付宝要求的格式
    res.send('success');
  } catch (error) {
    console.error('支付宝支付回调处理失败:', error);
    res.send('fail');
  }
});

module.exports = router;
