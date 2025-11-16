# 酒店民宿SaaS预订系统

## 项目简介

这是一个完整的企业级SaaS酒店/民宿预订系统,支持多商家入驻,按月收费模式。

## 系统架构

```
hotel-booking-saas/
├── backend/                 # 后端服务
│   ├── src/
│   │   ├── config/         # 配置文件
│   │   ├── models/         # 数据模型
│   │   ├── controllers/    # 控制器
│   │   ├── services/       # 业务逻辑
│   │   ├── middleware/     # 中间件
│   │   ├── routes/         # 路由
│   │   └── utils/          # 工具函数
│   ├── database/           # 数据库脚本
│   └── package.json
├── miniprogram/            # 微信小程序
│   ├── pages/              # 页面
│   ├── components/         # 组件
│   ├── utils/              # 工具
│   └── app.json
├── admin/                  # 管理后台
│   ├── src/
│   └── package.json
└── docs/                   # 文档
```

## 核心功能

### 1. 用户端功能(微信小程序)
- 房型浏览和搜索
- 日历选择入住/退房日期
- 实时查看房价和库存
- 在线预订
- 订单管理(查看、取消、改期)
- 评价晒图
- 多种支付方式(微信支付、支付宝、银行卡)

### 2. 商家端功能
- 房型管理
- 价格日历管理
- 库存管理
- 订单处理
- 评价管理
- 数据统计

### 3. 平台管理功能
- 商家管理
- 按月计费
- 欠费停用
- 系统监控

### 4. SaaS多租户特性
- 数据隔离
- 独立商家配置
- 按月订阅收费
- 自动停用欠费商家

## 技术栈

### 后端
- Node.js + Express
- MySQL 数据库
- Redis 缓存
- 腾讯云COS(对象存储)
- 微信支付SDK
- 支付宝支付SDK

### 前端
- 微信小程序
- Vue.js (管理后台)

## 部署环境
- 腾讯云服务器
- 腾讯云数据库MySQL
- 腾讯云Redis
- 腾讯云COS

## 快速开始

### 1. 安装依赖
```bash
cd backend
npm install
```

### 2. 配置环境变量
```bash
cp .env.example .env
# 编辑.env文件,填入配置信息
```

### 3. 初始化数据库
```bash
npm run db:init
```

### 4. 启动服务
```bash
npm run dev
```

## 收费模式

- 基础版: 398元/月 (支持50间房)
- 专业版: 798元/月 (支持200间房)
- 企业版: 1598元/月 (不限房间数)

## 许可证

本项目为商业软件,未经授权不得复制、分发或使用。

## 联系方式

技术支持: support@example.com
