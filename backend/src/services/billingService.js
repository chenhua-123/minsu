/**
 * SaaS计费服务
 * 核心功能:商家账单管理、自动计费、欠费停用
 */

const { sequelize } = require('../config/database');
const { CacheUtil } = require('../config/redis');
const moment = require('moment');

class BillingService {
  /**
   * 生成月度账单
   * 每月1号自动执行
   */
  static async generateMonthlyBills() {
    console.log('开始生成月度账单...');

    const transaction = await sequelize.transaction();

    try {
      // 获取所有活跃和试用期结束的商家
      const [merchants] = await sequelize.query(`
        SELECT
          id,
          merchant_code,
          name,
          plan_type,
          plan_price,
          status,
          trial_end_date,
          expire_date
        FROM merchants
        WHERE status IN ('trial', 'active')
      `, { transaction });

      const currentMonth = moment().startOf('month');
      const billsCreated = [];

      for (const merchant of merchants) {
        // 检查是否还在试用期
        if (merchant.status === 'trial') {
          const trialEndDate = moment(merchant.trial_end_date);
          if (trialEndDate.isAfter(moment())) {
            console.log(`商家 ${merchant.name} 仍在试用期,跳过`);
            continue;
          }

          // 试用期结束,转为正式商家
          await sequelize.query(`
            UPDATE merchants
            SET status = 'active',
                expire_date = DATE_ADD(NOW(), INTERVAL 1 MONTH)
            WHERE id = ?
          `, {
            replacements: [merchant.id],
            transaction
          });
        }

        // 检查是否已生成本月账单
        const [existingBills] = await sequelize.query(`
          SELECT id FROM merchant_bills
          WHERE merchant_id = ?
            AND billing_month = ?
        `, {
          replacements: [merchant.id, currentMonth.format('YYYY-MM-DD')],
          transaction
        });

        if (existingBills.length > 0) {
          console.log(`商家 ${merchant.name} 本月账单已存在,跳过`);
          continue;
        }

        // 生成账单
        const billNo = this.generateBillNo();
        const dueDate = moment().add(7, 'days').format('YYYY-MM-DD'); // 7天付款期限

        await sequelize.query(`
          INSERT INTO merchant_bills (
            merchant_id,
            bill_no,
            billing_month,
            amount,
            status,
            due_date
          )
          VALUES (?, ?, ?, ?, 'pending', ?)
        `, {
          replacements: [
            merchant.id,
            billNo,
            currentMonth.format('YYYY-MM-DD'),
            merchant.plan_price,
            dueDate
          ],
          transaction
        });

        billsCreated.push({
          merchantId: merchant.id,
          merchantName: merchant.name,
          billNo: billNo,
          amount: merchant.plan_price
        });

        console.log(`✅ 已为商家 ${merchant.name} 生成账单 ${billNo},金额 ¥${merchant.plan_price}`);
      }

      await transaction.commit();

      console.log(`月度账单生成完成,共生成 ${billsCreated.length} 张账单`);

      return billsCreated;
    } catch (error) {
      await transaction.rollback();
      console.error('生成月度账单失败:', error);
      throw error;
    }
  }

  /**
   * 检查逾期账单并处理
   * 每天执行一次
   */
  static async checkOverdueBills() {
    console.log('开始检查逾期账单...');

    const transaction = await sequelize.transaction();

    try {
      const today = moment().format('YYYY-MM-DD');

      // 查找逾期未支付的账单
      const [overdueBills] = await sequelize.query(`
        SELECT
          b.id,
          b.merchant_id,
          b.bill_no,
          b.amount,
          b.due_date,
          m.name as merchant_name,
          m.status as merchant_status
        FROM merchant_bills b
        LEFT JOIN merchants m ON b.merchant_id = m.id
        WHERE b.status = 'pending'
          AND b.due_date < ?
      `, {
        replacements: [today],
        transaction
      });

      const suspendedMerchants = [];

      for (const bill of overdueBills) {
        // 更新账单状态为逾期
        await sequelize.query(`
          UPDATE merchant_bills
          SET status = 'overdue'
          WHERE id = ?
        `, {
          replacements: [bill.id],
          transaction
        });

        // 暂停商家服务
        if (bill.merchant_status === 'active') {
          await sequelize.query(`
            UPDATE merchants
            SET status = 'suspended'
            WHERE id = ?
          `, {
            replacements: [bill.merchant_id],
            transaction
          });

          // 更新缓存
          await CacheUtil.set(
            `merchant:status:${bill.merchant_id}`,
            'suspended',
            3600
          );

          suspendedMerchants.push({
            merchantId: bill.merchant_id,
            merchantName: bill.merchant_name,
            billNo: bill.bill_no,
            amount: bill.amount
          });

          console.log(`⚠️ 商家 ${bill.merchant_name} 账单逾期,已暂停服务`);
        }
      }

      await transaction.commit();

      console.log(`逾期检查完成,共暂停 ${suspendedMerchants.length} 个商家`);

      return {
        overdueBills: overdueBills.length,
        suspendedMerchants
      };
    } catch (error) {
      await transaction.rollback();
      console.error('检查逾期账单失败:', error);
      throw error;
    }
  }

  /**
   * 账单支付
   */
  static async payBill(billId, paymentData) {
    const transaction = await sequelize.transaction();

    try {
      const { paymentMethod, transactionId } = paymentData;

      // 获取账单信息
      const [bills] = await sequelize.query(`
        SELECT
          b.*,
          m.expire_date
        FROM merchant_bills b
        LEFT JOIN merchants m ON b.merchant_id = m.id
        WHERE b.id = ?
      `, {
        replacements: [billId],
        transaction
      });

      if (bills.length === 0) {
        throw new Error('账单不存在');
      }

      const bill = bills[0];

      if (bill.status === 'paid') {
        throw new Error('账单已支付');
      }

      // 更新账单状态
      await sequelize.query(`
        UPDATE merchant_bills
        SET
          status = 'paid',
          paid_at = NOW(),
          payment_method = ?,
          payment_transaction_id = ?
        WHERE id = ?
      `, {
        replacements: [paymentMethod, transactionId, billId],
        transaction
      });

      // 延长商家服务期限
      const newExpireDate = moment(bill.expire_date || new Date())
        .add(1, 'month')
        .format('YYYY-MM-DD');

      await sequelize.query(`
        UPDATE merchants
        SET
          status = 'active',
          expire_date = ?
        WHERE id = ?
      `, {
        replacements: [newExpireDate, bill.merchant_id],
        transaction
      });

      // 更新缓存
      await CacheUtil.set(
        `merchant:status:${bill.merchant_id}`,
        'active',
        3600
      );

      await transaction.commit();

      console.log(`✅ 账单 ${bill.bill_no} 支付成功,商家服务延长至 ${newExpireDate}`);

      return {
        success: true,
        newExpireDate
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * 获取商家账单列表
   */
  static async getMerchantBills(merchantId, options = {}) {
    const { page = 1, pageSize = 20, status } = options;
    const offset = (page - 1) * pageSize;

    let whereClause = 'WHERE merchant_id = ?';
    const params = [merchantId];

    if (status) {
      whereClause += ' AND status = ?';
      params.push(status);
    }

    const [bills] = await sequelize.query(`
      SELECT
        id,
        bill_no,
        billing_month,
        amount,
        status,
        due_date,
        paid_at,
        payment_method,
        created_at
      FROM merchant_bills
      ${whereClause}
      ORDER BY billing_month DESC
      LIMIT ? OFFSET ?
    `, {
      replacements: [...params, pageSize, offset]
    });

    const [countResult] = await sequelize.query(`
      SELECT COUNT(*) as total
      FROM merchant_bills
      ${whereClause}
    `, {
      replacements: params
    });

    return {
      list: bills,
      total: countResult[0].total,
      page,
      pageSize
    };
  }

  /**
   * 商家主动续费
   */
  static async renewSubscription(merchantId, months = 1) {
    const transaction = await sequelize.transaction();

    try {
      // 获取商家信息
      const [merchants] = await sequelize.query(`
        SELECT
          id,
          merchant_code,
          name,
          plan_price,
          expire_date,
          status
        FROM merchants
        WHERE id = ?
      `, {
        replacements: [merchantId],
        transaction
      });

      if (merchants.length === 0) {
        throw new Error('商家不存在');
      }

      const merchant = merchants[0];
      const totalAmount = parseFloat(merchant.plan_price) * months;

      // 创建续费账单
      const billNo = this.generateBillNo();
      const dueDate = moment().add(1, 'days').format('YYYY-MM-DD');

      const [result] = await sequelize.query(`
        INSERT INTO merchant_bills (
          merchant_id,
          bill_no,
          billing_month,
          amount,
          status,
          due_date,
          notes
        )
        VALUES (?, ?, ?, ?, 'pending', ?, ?)
      `, {
        replacements: [
          merchantId,
          billNo,
          moment().format('YYYY-MM-DD'),
          totalAmount,
          dueDate,
          `主动续费${months}个月`
        ],
        transaction
      });

      await transaction.commit();

      return {
        billId: result,
        billNo,
        amount: totalAmount,
        months
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * 升级/降级套餐
   */
  static async changePlan(merchantId, newPlanType) {
    const transaction = await sequelize.transaction();

    try {
      // 套餐配置
      const planConfig = {
        basic: { price: 398, maxRooms: 50 },
        professional: { price: 798, maxRooms: 200 },
        enterprise: { price: 1598, maxRooms: 99999 }
      };

      if (!planConfig[newPlanType]) {
        throw new Error('无效的套餐类型');
      }

      const newPlan = planConfig[newPlanType];

      // 更新商家套餐
      await sequelize.query(`
        UPDATE merchants
        SET
          plan_type = ?,
          plan_price = ?,
          max_rooms = ?
        WHERE id = ?
      `, {
        replacements: [
          newPlanType,
          newPlan.price,
          newPlan.maxRooms,
          merchantId
        ],
        transaction
      });

      await transaction.commit();

      console.log(`商家 ${merchantId} 套餐变更为 ${newPlanType}`);

      return {
        success: true,
        newPlanType,
        newPrice: newPlan.price,
        maxRooms: newPlan.maxRooms
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * 生成账单号
   */
  static generateBillNo() {
    const timestamp = Date.now().toString();
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `BILL${timestamp}${random}`;
  }

  /**
   * 获取商家当前状态
   */
  static async getMerchantStatus(merchantId) {
    const [results] = await sequelize.query(`
      SELECT
        status,
        expire_date,
        plan_type,
        plan_price,
        trial_end_date
      FROM merchants
      WHERE id = ?
    `, {
      replacements: [merchantId]
    });

    if (results.length === 0) {
      return null;
    }

    const merchant = results[0];

    // 检查是否有未支付账单
    const [unpaidBills] = await sequelize.query(`
      SELECT COUNT(*) as count, SUM(amount) as total_amount
      FROM merchant_bills
      WHERE merchant_id = ?
        AND status IN ('pending', 'overdue')
    `, {
      replacements: [merchantId]
    });

    return {
      ...merchant,
      unpaidBills: unpaidBills[0].count,
      unpaidAmount: unpaidBills[0].total_amount || 0,
      daysUntilExpire: moment(merchant.expire_date).diff(moment(), 'days')
    };
  }
}

module.exports = BillingService;
