/**
 * 定时任务调度器
 * 负责执行定时任务,如账单生成、状态检查等
 */

const schedule = require('node-schedule');
const BillingService = require('../services/billingService');

class JobScheduler {
  /**
   * 启动所有定时任务
   */
  static start() {
    console.log('启动定时任务调度器...');

    // 每月1号凌晨2点生成月度账单
    this.scheduleMonthlyBilling();

    // 每天凌晨3点检查逾期账单
    this.scheduleOverdueCheck();

    // 每天凌晨4点清理过期数据
    this.scheduleDataCleanup();

    console.log('✅ 定时任务调度器已启动');
  }

  /**
   * 月度账单生成任务
   * Cron: 0 2 1 * * (每月1号凌晨2点)
   */
  static scheduleMonthlyBilling() {
    schedule.scheduleJob('monthlyBilling', '0 2 1 * *', async () => {
      console.log('========== 开始执行月度账单生成任务 ==========');
      try {
        const result = await BillingService.generateMonthlyBills();
        console.log('月度账单生成成功:', result);
        console.log('========== 月度账单生成任务完成 ==========');
      } catch (error) {
        console.error('月度账单生成失败:', error);
      }
    });

    console.log('✅ 月度账单生成任务已启动 (每月1号凌晨2点)');
  }

  /**
   * 逾期账单检查任务
   * Cron: 0 3 * * * (每天凌晨3点)
   */
  static scheduleOverdueCheck() {
    schedule.scheduleJob('overdueCheck', '0 3 * * *', async () => {
      console.log('========== 开始执行逾期账单检查任务 ==========');
      try {
        const result = await BillingService.checkOverdueBills();
        console.log('逾期账单检查完成:', result);
        console.log('========== 逾期账单检查任务完成 ==========');
      } catch (error) {
        console.error('逾期账单检查失败:', error);
      }
    });

    console.log('✅ 逾期账单检查任务已启动 (每天凌晨3点)');
  }

  /**
   * 数据清理任务
   * Cron: 0 4 * * * (每天凌晨4点)
   */
  static scheduleDataCleanup() {
    schedule.scheduleJob('dataCleanup', '0 4 * * *', async () => {
      console.log('========== 开始执行数据清理任务 ==========');
      try {
        // 清理90天前的操作日志
        const { sequelize } = require('../config/database');
        await sequelize.query(`
          DELETE FROM operation_logs
          WHERE created_at < DATE_SUB(NOW(), INTERVAL 90 DAY)
        `);

        console.log('数据清理完成');
        console.log('========== 数据清理任务完成 ==========');
      } catch (error) {
        console.error('数据清理失败:', error);
      }
    });

    console.log('✅ 数据清理任务已启动 (每天凌晨4点)');
  }

  /**
   * 停止所有定时任务
   */
  static stop() {
    schedule.gracefulShutdown();
    console.log('定时任务调度器已停止');
  }
}

module.exports = JobScheduler;
