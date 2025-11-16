/**
 * 支付服务
 * 支持微信支付、支付宝支付
 */

const { sequelize } = require('../config/database');
const axios = require('axios');

class PaymentService {
  /**
   * 创建支付订单
   */
  static async createPayment(paymentData) {
    const {
      orderId,
      billId,
      userId,
      merchantId,
      amount,
      paymentMethod,
      paymentType = 'order'
    } = paymentData;

    const transaction = await sequelize.transaction();

    try {
      // 生成支付单号
      const paymentNo = this.generatePaymentNo();

      // 创建支付记录
      const [result] = await sequelize.query(`
        INSERT INTO payments (
          payment_no,
          order_id,
          bill_id,
          user_id,
          merchant_id,
          payment_type,
          amount,
          payment_method,
          status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
      `, {
        replacements: [
          paymentNo,
          orderId || null,
          billId || null,
          userId || null,
          merchantId || null,
          paymentType,
          amount,
          paymentMethod
        ],
        transaction
      });

      const paymentId = result;

      await transaction.commit();

      // 根据支付方式调用对应的支付接口
      let paymentParams = {};

      switch (paymentMethod) {
        case 'wechat':
          paymentParams = await this.createWechatPayment(paymentNo, amount, paymentType);
          break;
        case 'alipay':
          paymentParams = await this.createAlipayPayment(paymentNo, amount, paymentType);
          break;
        default:
          throw new Error('不支持的支付方式');
      }

      return {
        paymentId,
        paymentNo,
        ...paymentParams
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * 微信支付 - 小程序支付
   */
  static async createWechatPayment(paymentNo, amount, paymentType) {
    try {
      // 这里应该使用真实的微信支付SDK
      // 以下是示例代码结构

      const WxPay = require('wechatpay-node-v3');

      const pay = new WxPay({
        appid: process.env.WECHAT_APPID,
        mchid: process.env.WECHAT_PAY_MCHID,
        publicKey: Buffer.from(process.env.WECHAT_PAY_PUBLIC_KEY || ''),
        privateKey: Buffer.from(process.env.WECHAT_PAY_PRIVATE_KEY || ''),
      });

      const params = {
        description: paymentType === 'order' ? '酒店预订' : '商家续费',
        out_trade_no: paymentNo,
        notify_url: process.env.WECHAT_PAY_NOTIFY_URL,
        amount: {
          total: Math.round(amount * 100), // 转为分
          currency: 'CNY'
        }
      };

      // 这里返回支付参数,实际应调用微信支付API
      // const result = await pay.transactions_jsapi(params);

      // 模拟返回
      return {
        paymentMethod: 'wechat',
        timeStamp: String(Date.now()),
        nonceStr: this.generateNonceStr(),
        package: `prepay_id=mock_prepay_id_${paymentNo}`,
        signType: 'RSA',
        paySign: 'mock_sign'
      };
    } catch (error) {
      console.error('微信支付创建失败:', error);
      throw new Error('微信支付创建失败');
    }
  }

  /**
   * 支付宝支付
   */
  static async createAlipayPayment(paymentNo, amount, paymentType) {
    try {
      // 这里应该使用真实的支付宝SDK
      // 以下是示例代码结构

      const AlipaySdk = require('alipay-sdk').default;

      const alipaySdk = new AlipaySdk({
        appId: process.env.ALIPAY_APPID,
        privateKey: process.env.ALIPAY_PRIVATE_KEY,
        alipayPublicKey: process.env.ALIPAY_PUBLIC_KEY,
        gateway: 'https://openapi.alipay.com/gateway.do'
      });

      const formData = new AlipaySdk.AlipayFormData();
      formData.setMethod('get');
      formData.addField('notifyUrl', process.env.ALIPAY_NOTIFY_URL);
      formData.addField('returnUrl', process.env.ALIPAY_RETURN_URL);
      formData.addField('bizContent', {
        outTradeNo: paymentNo,
        productCode: 'QUICK_MSECURITY_PAY',
        totalAmount: amount,
        subject: paymentType === 'order' ? '酒店预订' : '商家续费',
        body: paymentType === 'order' ? '酒店预订支付' : '商家续费支付',
      });

      // 实际应调用支付宝API
      // const result = await alipaySdk.exec('alipay.trade.app.pay', {}, { formData });

      // 模拟返回
      return {
        paymentMethod: 'alipay',
        orderString: `mock_alipay_order_string_${paymentNo}`
      };
    } catch (error) {
      console.error('支付宝支付创建失败:', error);
      throw new Error('支付宝支付创建失败');
    }
  }

  /**
   * 微信支付回调处理
   */
  static async handleWechatNotify(notifyData) {
    const transaction = await sequelize.transaction();

    try {
      // 验证签名(实际应使用微信SDK验证)
      // const verified = this.verifyWechatSign(notifyData);
      // if (!verified) {
      //   throw new Error('签名验证失败');
      // }

      const { out_trade_no, transaction_id, trade_state } = notifyData;

      if (trade_state !== 'SUCCESS') {
        throw new Error('支付未成功');
      }

      // 更新支付记录
      await sequelize.query(`
        UPDATE payments
        SET
          status = 'success',
          transaction_id = ?,
          paid_at = NOW(),
          callback_data = ?
        WHERE payment_no = ? AND status = 'pending'
      `, {
        replacements: [
          transaction_id,
          JSON.stringify(notifyData),
          out_trade_no
        ],
        transaction
      });

      // 获取支付信息
      const [payments] = await sequelize.query(`
        SELECT * FROM payments
        WHERE payment_no = ?
      `, {
        replacements: [out_trade_no],
        transaction
      });

      if (payments.length === 0) {
        throw new Error('支付记录不存在');
      }

      const payment = payments[0];

      // 根据支付类型处理业务逻辑
      if (payment.payment_type === 'order' && payment.order_id) {
        // 更新订单状态
        await sequelize.query(`
          UPDATE orders
          SET
            status = 'paid',
            paid_amount = total_amount,
            payment_method = ?,
            payment_transaction_id = ?,
            paid_at = NOW()
          WHERE id = ?
        `, {
          replacements: [
            payment.payment_method,
            transaction_id,
            payment.order_id
          ],
          transaction
        });
      } else if (payment.payment_type === 'bill' && payment.bill_id) {
        // 处理账单支付
        const BillingService = require('./billingService');
        await BillingService.payBill(payment.bill_id, {
          paymentMethod: payment.payment_method,
          transactionId: transaction_id
        });
      }

      await transaction.commit();

      return { success: true };
    } catch (error) {
      await transaction.rollback();
      console.error('微信支付回调处理失败:', error);
      throw error;
    }
  }

  /**
   * 支付宝支付回调处理
   */
  static async handleAlipayNotify(notifyData) {
    const transaction = await sequelize.transaction();

    try {
      // 验证签名(实际应使用支付宝SDK验证)
      // const verified = this.verifyAlipaySign(notifyData);
      // if (!verified) {
      //   throw new Error('签名验证失败');
      // }

      const { out_trade_no, trade_no, trade_status } = notifyData;

      if (trade_status !== 'TRADE_SUCCESS') {
        throw new Error('支付未成功');
      }

      // 更新支付记录
      await sequelize.query(`
        UPDATE payments
        SET
          status = 'success',
          transaction_id = ?,
          paid_at = NOW(),
          callback_data = ?
        WHERE payment_no = ? AND status = 'pending'
      `, {
        replacements: [
          trade_no,
          JSON.stringify(notifyData),
          out_trade_no
        ],
        transaction
      });

      // 获取支付信息并处理业务逻辑(同微信支付)
      const [payments] = await sequelize.query(`
        SELECT * FROM payments
        WHERE payment_no = ?
      `, {
        replacements: [out_trade_no],
        transaction
      });

      if (payments.length === 0) {
        throw new Error('支付记录不存在');
      }

      const payment = payments[0];

      if (payment.payment_type === 'order' && payment.order_id) {
        await sequelize.query(`
          UPDATE orders
          SET
            status = 'paid',
            paid_amount = total_amount,
            payment_method = ?,
            payment_transaction_id = ?,
            paid_at = NOW()
          WHERE id = ?
        `, {
          replacements: [
            payment.payment_method,
            trade_no,
            payment.order_id
          ],
          transaction
        });
      } else if (payment.payment_type === 'bill' && payment.bill_id) {
        const BillingService = require('./billingService');
        await BillingService.payBill(payment.bill_id, {
          paymentMethod: payment.payment_method,
          transactionId: trade_no
        });
      }

      await transaction.commit();

      return { success: true };
    } catch (error) {
      await transaction.rollback();
      console.error('支付宝支付回调处理失败:', error);
      throw error;
    }
  }

  /**
   * 退款
   */
  static async refund(paymentId, refundAmount, reason) {
    const transaction = await sequelize.transaction();

    try {
      // 获取支付信息
      const [payments] = await sequelize.query(`
        SELECT * FROM payments
        WHERE id = ? AND status = 'success'
      `, {
        replacements: [paymentId],
        transaction
      });

      if (payments.length === 0) {
        throw new Error('支付记录不存在或未支付成功');
      }

      const payment = payments[0];

      if (parseFloat(refundAmount) > parseFloat(payment.amount)) {
        throw new Error('退款金额不能大于支付金额');
      }

      // 调用对应支付方式的退款接口
      let refundResult;

      if (payment.payment_method === 'wechat') {
        // refundResult = await this.wechatRefund(payment, refundAmount);
        refundResult = { refund_id: 'mock_refund_' + Date.now() };
      } else if (payment.payment_method === 'alipay') {
        // refundResult = await this.alipayRefund(payment, refundAmount);
        refundResult = { trade_no: 'mock_refund_' + Date.now() };
      } else {
        throw new Error('不支持的支付方式');
      }

      // 更新支付记录
      await sequelize.query(`
        UPDATE payments
        SET
          status = 'refunded',
          refund_amount = ?,
          refunded_at = NOW(),
          refund_transaction_id = ?
        WHERE id = ?
      `, {
        replacements: [
          refundAmount,
          refundResult.refund_id || refundResult.trade_no,
          paymentId
        ],
        transaction
      });

      // 更新订单状态
      if (payment.order_id) {
        await sequelize.query(`
          UPDATE orders
          SET status = 'refunded'
          WHERE id = ?
        `, {
          replacements: [payment.order_id],
          transaction
        });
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
   * 生成支付单号
   */
  static generatePaymentNo() {
    const timestamp = Date.now().toString();
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `PAY${timestamp}${random}`;
  }

  /**
   * 生成随机字符串
   */
  static generateNonceStr(length = 32) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }
}

module.exports = PaymentService;
