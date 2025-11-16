-- ==========================================
-- 酒店民宿SaaS预订系统数据库设计
-- ==========================================

-- 设置字符集
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ==========================================
-- 平台管理表
-- ==========================================

-- 平台管理员表
CREATE TABLE IF NOT EXISTS `platform_admins` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(50) NOT NULL UNIQUE COMMENT '用户名',
  `password` VARCHAR(255) NOT NULL COMMENT '密码(加密)',
  `name` VARCHAR(50) NOT NULL COMMENT '姓名',
  `email` VARCHAR(100) COMMENT '邮箱',
  `phone` VARCHAR(20) COMMENT '电话',
  `role` ENUM('super_admin', 'admin', 'operator') DEFAULT 'operator' COMMENT '角色',
  `status` TINYINT DEFAULT 1 COMMENT '状态:0-禁用,1-启用',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_username (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='平台管理员表';

-- 商家表(多租户核心表)
CREATE TABLE IF NOT EXISTS `merchants` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `merchant_code` VARCHAR(32) NOT NULL UNIQUE COMMENT '商家编码',
  `name` VARCHAR(100) NOT NULL COMMENT '商家名称',
  `contact_name` VARCHAR(50) COMMENT '联系人',
  `contact_phone` VARCHAR(20) COMMENT '联系电话',
  `contact_email` VARCHAR(100) COMMENT '联系邮箱',
  `province` VARCHAR(50) COMMENT '省份',
  `city` VARCHAR(50) COMMENT '城市',
  `district` VARCHAR(50) COMMENT '区县',
  `address` VARCHAR(255) COMMENT '详细地址',
  `logo` VARCHAR(255) COMMENT 'Logo图片URL',
  `description` TEXT COMMENT '商家描述',
  `business_license` VARCHAR(255) COMMENT '营业执照',
  `plan_type` ENUM('basic', 'professional', 'enterprise') DEFAULT 'basic' COMMENT '套餐类型',
  `plan_price` DECIMAL(10,2) DEFAULT 398.00 COMMENT '套餐价格/月',
  `max_rooms` INT DEFAULT 50 COMMENT '最大房间数',
  `expire_date` DATE COMMENT '到期日期',
  `status` ENUM('trial', 'active', 'suspended', 'expired') DEFAULT 'trial' COMMENT '状态:试用,正常,暂停,过期',
  `trial_end_date` DATE COMMENT '试用结束日期',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_merchant_code (`merchant_code`),
  INDEX idx_status (`status`),
  INDEX idx_expire_date (`expire_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商家表';

-- 商家账单表
CREATE TABLE IF NOT EXISTS `merchant_bills` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `merchant_id` INT UNSIGNED NOT NULL COMMENT '商家ID',
  `bill_no` VARCHAR(32) NOT NULL UNIQUE COMMENT '账单编号',
  `billing_month` DATE NOT NULL COMMENT '账单月份',
  `amount` DECIMAL(10,2) NOT NULL COMMENT '账单金额',
  `status` ENUM('pending', 'paid', 'overdue', 'cancelled') DEFAULT 'pending' COMMENT '状态',
  `due_date` DATE NOT NULL COMMENT '到期日期',
  `paid_at` TIMESTAMP NULL COMMENT '支付时间',
  `payment_method` VARCHAR(50) COMMENT '支付方式',
  `payment_transaction_id` VARCHAR(100) COMMENT '支付流水号',
  `notes` TEXT COMMENT '备注',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`merchant_id`) REFERENCES `merchants`(`id`) ON DELETE CASCADE,
  INDEX idx_merchant_id (`merchant_id`),
  INDEX idx_bill_no (`bill_no`),
  INDEX idx_status (`status`),
  INDEX idx_billing_month (`billing_month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商家账单表';

-- ==========================================
-- 商家管理表
-- ==========================================

-- 商家管理员表
CREATE TABLE IF NOT EXISTS `merchant_admins` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `merchant_id` INT UNSIGNED NOT NULL COMMENT '商家ID',
  `username` VARCHAR(50) NOT NULL COMMENT '用户名',
  `password` VARCHAR(255) NOT NULL COMMENT '密码(加密)',
  `name` VARCHAR(50) NOT NULL COMMENT '姓名',
  `phone` VARCHAR(20) COMMENT '电话',
  `email` VARCHAR(100) COMMENT '邮箱',
  `role` ENUM('owner', 'admin', 'staff') DEFAULT 'staff' COMMENT '角色',
  `status` TINYINT DEFAULT 1 COMMENT '状态:0-禁用,1-启用',
  `last_login_at` TIMESTAMP NULL COMMENT '最后登录时间',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`merchant_id`) REFERENCES `merchants`(`id`) ON DELETE CASCADE,
  UNIQUE KEY uk_merchant_username (`merchant_id`, `username`),
  INDEX idx_merchant_id (`merchant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商家管理员表';

-- 房型表
CREATE TABLE IF NOT EXISTS `room_types` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `merchant_id` INT UNSIGNED NOT NULL COMMENT '商家ID',
  `name` VARCHAR(100) NOT NULL COMMENT '房型名称',
  `description` TEXT COMMENT '房型描述',
  `area` DECIMAL(6,2) COMMENT '面积(平方米)',
  `max_occupancy` INT DEFAULT 2 COMMENT '最大入住人数',
  `bed_type` VARCHAR(50) COMMENT '床型',
  `floor` VARCHAR(20) COMMENT '楼层',
  `amenities` JSON COMMENT '设施设备',
  `base_price` DECIMAL(10,2) NOT NULL COMMENT '基础价格',
  `weekend_price` DECIMAL(10,2) COMMENT '周末价格',
  `images` JSON COMMENT '图片列表',
  `total_rooms` INT DEFAULT 1 COMMENT '该房型总房间数',
  `sort_order` INT DEFAULT 0 COMMENT '排序',
  `status` TINYINT DEFAULT 1 COMMENT '状态:0-下架,1-上架',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`merchant_id`) REFERENCES `merchants`(`id`) ON DELETE CASCADE,
  INDEX idx_merchant_id (`merchant_id`),
  INDEX idx_status (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='房型表';

-- 房间表(具体房间)
CREATE TABLE IF NOT EXISTS `rooms` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `merchant_id` INT UNSIGNED NOT NULL COMMENT '商家ID',
  `room_type_id` INT UNSIGNED NOT NULL COMMENT '房型ID',
  `room_no` VARCHAR(20) NOT NULL COMMENT '房间号',
  `floor` VARCHAR(20) COMMENT '楼层',
  `status` ENUM('available', 'occupied', 'maintenance', 'disabled') DEFAULT 'available' COMMENT '状态',
  `notes` TEXT COMMENT '备注',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`merchant_id`) REFERENCES `merchants`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`room_type_id`) REFERENCES `room_types`(`id`) ON DELETE CASCADE,
  UNIQUE KEY uk_merchant_room_no (`merchant_id`, `room_no`),
  INDEX idx_merchant_id (`merchant_id`),
  INDEX idx_room_type_id (`room_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='房间表';

-- 价格日历表
CREATE TABLE IF NOT EXISTS `price_calendar` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `merchant_id` INT UNSIGNED NOT NULL COMMENT '商家ID',
  `room_type_id` INT UNSIGNED NOT NULL COMMENT '房型ID',
  `date` DATE NOT NULL COMMENT '日期',
  `price` DECIMAL(10,2) NOT NULL COMMENT '价格',
  `is_weekend` TINYINT DEFAULT 0 COMMENT '是否周末',
  `is_holiday` TINYINT DEFAULT 0 COMMENT '是否节假日',
  `price_type` ENUM('base', 'weekend', 'holiday', 'custom') DEFAULT 'base' COMMENT '价格类型',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`merchant_id`) REFERENCES `merchants`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`room_type_id`) REFERENCES `room_types`(`id`) ON DELETE CASCADE,
  UNIQUE KEY uk_room_date (`merchant_id`, `room_type_id`, `date`),
  INDEX idx_merchant_id (`merchant_id`),
  INDEX idx_date (`date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='价格日历表';

-- 库存日历表
CREATE TABLE IF NOT EXISTS `inventory_calendar` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `merchant_id` INT UNSIGNED NOT NULL COMMENT '商家ID',
  `room_type_id` INT UNSIGNED NOT NULL COMMENT '房型ID',
  `date` DATE NOT NULL COMMENT '日期',
  `total_inventory` INT NOT NULL DEFAULT 0 COMMENT '总库存',
  `available_inventory` INT NOT NULL DEFAULT 0 COMMENT '可用库存',
  `occupied_inventory` INT NOT NULL DEFAULT 0 COMMENT '已占用库存',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`merchant_id`) REFERENCES `merchants`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`room_type_id`) REFERENCES `room_types`(`id`) ON DELETE CASCADE,
  UNIQUE KEY uk_room_date (`merchant_id`, `room_type_id`, `date`),
  INDEX idx_merchant_id (`merchant_id`),
  INDEX idx_date (`date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='库存日历表';

-- ==========================================
-- 用户和订单表
-- ==========================================

-- 用户表
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `openid` VARCHAR(100) NOT NULL UNIQUE COMMENT '微信OpenID',
  `unionid` VARCHAR(100) COMMENT '微信UnionID',
  `nickname` VARCHAR(100) COMMENT '昵称',
  `avatar` VARCHAR(255) COMMENT '头像',
  `phone` VARCHAR(20) COMMENT '手机号',
  `gender` TINYINT COMMENT '性别:0-未知,1-男,2-女',
  `real_name` VARCHAR(50) COMMENT '真实姓名',
  `id_card` VARCHAR(18) COMMENT '身份证号',
  `points` INT DEFAULT 0 COMMENT '积分',
  `status` TINYINT DEFAULT 1 COMMENT '状态:0-禁用,1-正常',
  `last_login_at` TIMESTAMP NULL COMMENT '最后登录时间',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_openid (`openid`),
  INDEX idx_phone (`phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

-- 订单表
CREATE TABLE IF NOT EXISTS `orders` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `order_no` VARCHAR(32) NOT NULL UNIQUE COMMENT '订单号',
  `merchant_id` INT UNSIGNED NOT NULL COMMENT '商家ID',
  `user_id` INT UNSIGNED NOT NULL COMMENT '用户ID',
  `room_type_id` INT UNSIGNED NOT NULL COMMENT '房型ID',
  `room_id` INT UNSIGNED COMMENT '房间ID(入住时分配)',
  `check_in_date` DATE NOT NULL COMMENT '入住日期',
  `check_out_date` DATE NOT NULL COMMENT '退房日期',
  `nights` INT NOT NULL COMMENT '入住天数',
  `guest_name` VARCHAR(50) NOT NULL COMMENT '入住人姓名',
  `guest_phone` VARCHAR(20) NOT NULL COMMENT '入住人电话',
  `guest_id_card` VARCHAR(18) COMMENT '入住人身份证',
  `guest_count` INT DEFAULT 1 COMMENT '入住人数',
  `total_amount` DECIMAL(10,2) NOT NULL COMMENT '订单总金额',
  `discount_amount` DECIMAL(10,2) DEFAULT 0.00 COMMENT '优惠金额',
  `paid_amount` DECIMAL(10,2) DEFAULT 0.00 COMMENT '实付金额',
  `status` ENUM('pending', 'paid', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'refunded') DEFAULT 'pending' COMMENT '订单状态',
  `payment_method` VARCHAR(50) COMMENT '支付方式',
  `payment_transaction_id` VARCHAR(100) COMMENT '支付流水号',
  `paid_at` TIMESTAMP NULL COMMENT '支付时间',
  `confirmed_at` TIMESTAMP NULL COMMENT '确认时间',
  `checked_in_at` TIMESTAMP NULL COMMENT '入住时间',
  `checked_out_at` TIMESTAMP NULL COMMENT '退房时间',
  `cancelled_at` TIMESTAMP NULL COMMENT '取消时间',
  `cancel_reason` VARCHAR(255) COMMENT '取消原因',
  `special_requests` TEXT COMMENT '特殊要求',
  `notes` TEXT COMMENT '备注',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`merchant_id`) REFERENCES `merchants`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`room_type_id`) REFERENCES `room_types`(`id`) ON DELETE CASCADE,
  INDEX idx_order_no (`order_no`),
  INDEX idx_merchant_id (`merchant_id`),
  INDEX idx_user_id (`user_id`),
  INDEX idx_status (`status`),
  INDEX idx_check_in_date (`check_in_date`),
  INDEX idx_created_at (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单表';

-- 订单明细表
CREATE TABLE IF NOT EXISTS `order_details` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `order_id` BIGINT UNSIGNED NOT NULL COMMENT '订单ID',
  `date` DATE NOT NULL COMMENT '日期',
  `price` DECIMAL(10,2) NOT NULL COMMENT '当日价格',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE,
  INDEX idx_order_id (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单明细表';

-- 订单变更记录表
CREATE TABLE IF NOT EXISTS `order_changes` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `order_id` BIGINT UNSIGNED NOT NULL COMMENT '订单ID',
  `change_type` ENUM('modify', 'cancel', 'refund') NOT NULL COMMENT '变更类型',
  `old_check_in_date` DATE COMMENT '原入住日期',
  `new_check_in_date` DATE COMMENT '新入住日期',
  `old_check_out_date` DATE COMMENT '原退房日期',
  `new_check_out_date` DATE COMMENT '新退房日期',
  `old_amount` DECIMAL(10,2) COMMENT '原金额',
  `new_amount` DECIMAL(10,2) COMMENT '新金额',
  `diff_amount` DECIMAL(10,2) COMMENT '差额',
  `reason` VARCHAR(255) COMMENT '变更原因',
  `operator_type` ENUM('user', 'merchant', 'system') COMMENT '操作者类型',
  `operator_id` INT COMMENT '操作者ID',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE,
  INDEX idx_order_id (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单变更记录表';

-- 支付记录表
CREATE TABLE IF NOT EXISTS `payments` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `payment_no` VARCHAR(32) NOT NULL UNIQUE COMMENT '支付单号',
  `order_id` BIGINT UNSIGNED COMMENT '订单ID',
  `bill_id` INT UNSIGNED COMMENT '账单ID',
  `user_id` INT UNSIGNED COMMENT '用户ID',
  `merchant_id` INT UNSIGNED COMMENT '商家ID',
  `payment_type` ENUM('order', 'bill') NOT NULL COMMENT '支付类型',
  `amount` DECIMAL(10,2) NOT NULL COMMENT '支付金额',
  `payment_method` ENUM('wechat', 'alipay', 'bank_card', 'balance') NOT NULL COMMENT '支付方式',
  `status` ENUM('pending', 'success', 'failed', 'refunded') DEFAULT 'pending' COMMENT '支付状态',
  `transaction_id` VARCHAR(100) COMMENT '第三方交易号',
  `paid_at` TIMESTAMP NULL COMMENT '支付时间',
  `refund_amount` DECIMAL(10,2) DEFAULT 0.00 COMMENT '退款金额',
  `refunded_at` TIMESTAMP NULL COMMENT '退款时间',
  `refund_transaction_id` VARCHAR(100) COMMENT '退款流水号',
  `callback_data` JSON COMMENT '回调数据',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE,
  INDEX idx_payment_no (`payment_no`),
  INDEX idx_order_id (`order_id`),
  INDEX idx_status (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='支付记录表';

-- ==========================================
-- 评价和晒图表
-- ==========================================

-- 评价表
CREATE TABLE IF NOT EXISTS `reviews` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `merchant_id` INT UNSIGNED NOT NULL COMMENT '商家ID',
  `order_id` BIGINT UNSIGNED NOT NULL COMMENT '订单ID',
  `user_id` INT UNSIGNED NOT NULL COMMENT '用户ID',
  `room_type_id` INT UNSIGNED NOT NULL COMMENT '房型ID',
  `rating` TINYINT NOT NULL COMMENT '评分(1-5)',
  `cleanliness_rating` TINYINT COMMENT '清洁度评分',
  `service_rating` TINYINT COMMENT '服务评分',
  `facility_rating` TINYINT COMMENT '设施评分',
  `location_rating` TINYINT COMMENT '位置评分',
  `content` TEXT COMMENT '评价内容',
  `images` JSON COMMENT '晒图',
  `is_anonymous` TINYINT DEFAULT 0 COMMENT '是否匿名',
  `reply_content` TEXT COMMENT '商家回复',
  `replied_at` TIMESTAMP NULL COMMENT '回复时间',
  `status` ENUM('pending', 'approved', 'rejected') DEFAULT 'pending' COMMENT '审核状态',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`merchant_id`) REFERENCES `merchants`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`room_type_id`) REFERENCES `room_types`(`id`) ON DELETE CASCADE,
  INDEX idx_merchant_id (`merchant_id`),
  INDEX idx_order_id (`order_id`),
  INDEX idx_user_id (`user_id`),
  INDEX idx_status (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='评价表';

-- ==========================================
-- 系统配置表
-- ==========================================

-- 系统配置表
CREATE TABLE IF NOT EXISTS `system_configs` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `config_key` VARCHAR(100) NOT NULL UNIQUE COMMENT '配置键',
  `config_value` TEXT COMMENT '配置值',
  `description` VARCHAR(255) COMMENT '描述',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统配置表';

-- 操作日志表
CREATE TABLE IF NOT EXISTS `operation_logs` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `merchant_id` INT UNSIGNED COMMENT '商家ID',
  `operator_type` ENUM('platform', 'merchant', 'user', 'system') NOT NULL COMMENT '操作者类型',
  `operator_id` INT COMMENT '操作者ID',
  `operator_name` VARCHAR(50) COMMENT '操作者名称',
  `module` VARCHAR(50) NOT NULL COMMENT '模块',
  `action` VARCHAR(50) NOT NULL COMMENT '动作',
  `description` VARCHAR(255) COMMENT '描述',
  `ip_address` VARCHAR(50) COMMENT 'IP地址',
  `user_agent` VARCHAR(255) COMMENT 'User Agent',
  `request_data` JSON COMMENT '请求数据',
  `response_data` JSON COMMENT '响应数据',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_merchant_id (`merchant_id`),
  INDEX idx_operator (`operator_type`, `operator_id`),
  INDEX idx_created_at (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='操作日志表';

SET FOREIGN_KEY_CHECKS = 1;
