/**
 * 数据库初始化脚本
 */

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function initDatabase() {
  console.log('开始初始化数据库...');

  let connection;

  try {
    // 创建连接(不指定数据库)
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      multipleStatements: true
    });

    console.log('数据库连接成功');

    // 创建数据库
    const dbName = process.env.DB_NAME || 'hotel_saas';
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    console.log(`数据库 ${dbName} 创建成功`);

    // 切换到指定数据库
    await connection.query(`USE \`${dbName}\``);

    // 读取并执行schema.sql
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');

    await connection.query(schemaSql);
    console.log('数据表创建成功');

    // 插入初始数据
    await seedInitialData(connection);

    console.log('数据库初始化完成!');
  } catch (error) {
    console.error('数据库初始化失败:', error);
    throw error;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

/**
 * 插入初始数据
 */
async function seedInitialData(connection) {
  console.log('开始插入初始数据...');

  // 插入平台超级管理员
  const bcrypt = require('bcryptjs');
  const adminPassword = await bcrypt.hash('admin123456', 10);

  await connection.query(`
    INSERT INTO platform_admins (username, password, name, email, role, status)
    VALUES ('admin', ?, '超级管理员', 'admin@example.com', 'super_admin', 1)
    ON DUPLICATE KEY UPDATE username=username
  `, [adminPassword]);

  console.log('平台管理员创建成功 - 用户名: admin, 密码: admin123456');

  // 插入系统配置
  const configs = [
    ['basic_plan_price', '398.00', '基础版价格/月'],
    ['professional_plan_price', '798.00', '专业版价格/月'],
    ['enterprise_plan_price', '1598.00', '企业版价格/月'],
    ['basic_plan_max_rooms', '50', '基础版最大房间数'],
    ['professional_plan_max_rooms', '200', '专业版最大房间数'],
    ['enterprise_plan_max_rooms', '99999', '企业版最大房间数'],
    ['free_trial_days', '7', '免费试用天数'],
    ['grace_period_days', '3', '宽限期天数'],
    ['platform_commission_rate', '0.05', '平台佣金比例'],
  ];

  for (const [key, value, description] of configs) {
    await connection.query(`
      INSERT INTO system_configs (config_key, config_value, description)
      VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE config_value=?, description=?
    `, [key, value, description, value, description]);
  }

  console.log('系统配置插入成功');

  // 创建示例商家(用于测试)
  if (process.env.NODE_ENV === 'development') {
    const merchantPassword = await bcrypt.hash('123456', 10);

    const [result] = await connection.query(`
      INSERT INTO merchants (
        merchant_code, name, contact_name, contact_phone,
        province, city, address, plan_type, plan_price,
        max_rooms, expire_date, status, trial_end_date
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 1 YEAR), 'active', DATE_ADD(NOW(), INTERVAL 7 DAY))
      ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)
    `, [
      'DEMO001',
      '演示酒店',
      '张三',
      '13800138000',
      '广东省',
      '深圳市',
      '南山区科技园',
      'professional',
      798.00,
      200
    ]);

    const merchantId = result.insertId;

    // 创建商家管理员
    await connection.query(`
      INSERT INTO merchant_admins (
        merchant_id, username, password, name, phone, role, status
      )
      VALUES (?, ?, ?, ?, ?, 'owner', 1)
      ON DUPLICATE KEY UPDATE username=username
    `, [merchantId, 'demo', merchantPassword, '演示管理员', '13800138000']);

    console.log('示例商家创建成功 - 商家编码: DEMO001, 用户名: demo, 密码: 123456');
  }

  console.log('初始数据插入完成');
}

// 执行初始化
if (require.main === module) {
  initDatabase()
    .then(() => {
      console.log('\n✅ 所有操作完成!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ 初始化失败:', error.message);
      process.exit(1);
    });
}

module.exports = { initDatabase };
