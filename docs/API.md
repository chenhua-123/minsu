# API接口文档

## 基础信息

- 基础URL: `https://api.yourdomain.com/api/v1`
- 数据格式: JSON
- 字符编码: UTF-8

## 通用响应格式

### 成功响应

```json
{
  "code": 200,
  "success": true,
  "message": "操作成功",
  "data": {},
  "timestamp": 1234567890
}
```

### 错误响应

```json
{
  "code": 400,
  "success": false,
  "message": "错误信息",
  "data": null,
  "timestamp": 1234567890
}
```

### 分页响应

```json
{
  "code": 200,
  "success": true,
  "message": "查询成功",
  "data": {
    "list": [],
    "pagination": {
      "total": 100,
      "page": 1,
      "pageSize": 20,
      "totalPages": 5
    }
  },
  "timestamp": 1234567890
}
```

## 认证方式

大部分接口需要在请求头中携带Token:

```
Authorization: Bearer {token}
```

## 一、用户端接口

### 1.1 微信登录

**接口**: `POST /auth/wechat/login`

**请求参数**:

```json
{
  "code": "微信登录code"
}
```

**响应数据**:

```json
{
  "token": "jwt_token",
  "user": {
    "id": 1,
    "nickname": "用户昵称",
    "avatar": "头像URL",
    "phone": "手机号"
  },
  "isNewUser": false
}
```

### 1.2 获取酒店列表

**接口**: `GET /hotels`

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| city | string | 否 | 城市名称 |
| keyword | string | 否 | 搜索关键词 |
| page | number | 否 | 页码,默认1 |
| pageSize | number | 否 | 每页数量,默认20 |

**响应数据**:

```json
{
  "list": [
    {
      "id": 1,
      "name": "酒店名称",
      "logo": "logo图片",
      "city": "深圳",
      "district": "南山区",
      "address": "详细地址",
      "description": "酒店描述",
      "min_price": 299,
      "avg_rating": 4.5,
      "review_count": 128
    }
  ],
  "pagination": {
    "total": 100,
    "page": 1,
    "pageSize": 20,
    "totalPages": 5
  }
}
```

### 1.3 获取酒店详情

**接口**: `GET /hotels/:id`

**响应数据**:

```json
{
  "id": 1,
  "name": "酒店名称",
  "logo": "logo图片",
  "province": "广东省",
  "city": "深圳市",
  "district": "南山区",
  "address": "详细地址",
  "description": "酒店描述",
  "contact_phone": "联系电话",
  "roomTypes": [
    {
      "id": 1,
      "name": "豪华大床房",
      "description": "房型描述",
      "area": 35,
      "max_occupancy": 2,
      "bed_type": "大床",
      "amenities": ["WiFi", "空调", "电视"],
      "base_price": 299,
      "weekend_price": 399,
      "images": ["图片1", "图片2"],
      "total_rooms": 10
    }
  ],
  "reviews": [
    {
      "id": 1,
      "rating": 5,
      "content": "很不错",
      "images": ["图片1"],
      "created_at": "2024-01-01 12:00:00",
      "nickname": "用户昵称",
      "avatar": "头像"
    }
  ],
  "ratingStats": {
    "avg_rating": 4.8,
    "avg_cleanliness": 4.9,
    "avg_service": 4.7,
    "avg_facility": 4.8,
    "avg_location": 4.6,
    "review_count": 128
  }
}
```

### 1.4 查询房型可用性

**接口**: `GET /rooms/availability`

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| merchantId | number | 是 | 商家ID |
| roomTypeId | number | 是 | 房型ID |
| checkInDate | string | 是 | 入住日期 YYYY-MM-DD |
| checkOutDate | string | 是 | 退房日期 YYYY-MM-DD |

**响应数据**:

```json
{
  "roomType": {
    "id": 1,
    "name": "豪华大床房"
  },
  "priceInfo": {
    "totalPrice": "897.00",
    "nights": 3,
    "averagePrice": "299.00",
    "dailyPrices": [
      {
        "date": "2024-01-01",
        "price": "299.00"
      }
    ]
  },
  "availableRooms": 5,
  "isAvailable": true
}
```

### 1.5 创建订单

**接口**: `POST /orders`

**认证**: 需要用户Token

**请求参数**:

```json
{
  "merchantId": 1,
  "roomTypeId": 1,
  "checkInDate": "2024-01-01",
  "checkOutDate": "2024-01-04",
  "guestName": "张三",
  "guestPhone": "13800138000",
  "guestIdCard": "身份证号(可选)",
  "guestCount": 2,
  "specialRequests": "特殊要求(可选)"
}
```

**响应数据**:

```json
{
  "orderId": 1,
  "orderNo": "ORD1234567890",
  "totalAmount": "897.00",
  "nights": 3
}
```

### 1.6 获取订单列表

**接口**: `GET /orders`

**认证**: 需要用户Token

**请求参数**:

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| status | string | 否 | 订单状态 |
| page | number | 否 | 页码 |
| pageSize | number | 否 | 每页数量 |

**订单状态**:
- pending: 待支付
- paid: 已支付
- confirmed: 已确认
- checked_in: 已入住
- checked_out: 已退房
- cancelled: 已取消
- refunded: 已退款

### 1.7 取消订单

**接口**: `POST /orders/:id/cancel`

**认证**: 需要用户Token

**请求参数**:

```json
{
  "reason": "取消原因"
}
```

### 1.8 改期订单

**接口**: `POST /orders/:id/modify`

**认证**: 需要用户Token

**请求参数**:

```json
{
  "checkInDate": "2024-01-05",
  "checkOutDate": "2024-01-08"
}
```

**响应数据**:

```json
{
  "success": true,
  "diffAmount": "100.00",
  "newTotalAmount": "997.00",
  "message": "需补差价"
}
```

### 1.9 创建支付

**接口**: `POST /payment/create`

**认证**: 需要用户Token

**请求参数**:

```json
{
  "orderId": 1,
  "paymentMethod": "wechat"
}
```

**支付方式**:
- wechat: 微信支付
- alipay: 支付宝支付

**响应数据**(微信支付):

```json
{
  "paymentId": 1,
  "paymentNo": "PAY1234567890",
  "paymentMethod": "wechat",
  "timeStamp": "1234567890",
  "nonceStr": "随机字符串",
  "package": "prepay_id=xxx",
  "signType": "RSA",
  "paySign": "签名"
}
```

### 1.10 创建评价

**接口**: `POST /reviews`

**认证**: 需要用户Token

**请求参数**:

```json
{
  "orderId": 1,
  "rating": 5,
  "cleanlinessRating": 5,
  "serviceRating": 5,
  "facilityRating": 5,
  "locationRating": 5,
  "content": "评价内容",
  "images": ["图片URL1", "图片URL2"],
  "isAnonymous": false
}
```

## 二、商家端接口

### 2.1 商家登录

**接口**: `POST /auth/merchant/login`

**请求参数**:

```json
{
  "username": "用户名",
  "password": "密码"
}
```

### 2.2 获取商家概况

**接口**: `GET /merchant/dashboard`

**认证**: 需要商家Token

**响应数据**:

```json
{
  "today": {
    "orders": 10,
    "paidOrders": 8,
    "revenue": 2990,
    "checkIn": 5,
    "checkOut": 3
  },
  "month": {
    "orders": 200,
    "revenue": 59800
  },
  "merchantStatus": {
    "status": "active",
    "expire_date": "2025-01-01",
    "plan_type": "professional",
    "plan_price": 798,
    "unpaidBills": 0,
    "unpaidAmount": 0,
    "daysUntilExpire": 180
  }
}
```

### 2.3 创建房型

**接口**: `POST /merchant/room-types`

**认证**: 需要商家Token,owner或admin角色

**请求参数**:

```json
{
  "name": "豪华大床房",
  "description": "房型描述",
  "area": 35,
  "maxOccupancy": 2,
  "bedType": "大床",
  "floor": "3层",
  "amenities": ["WiFi", "空调", "电视"],
  "basePrice": 299,
  "weekendPrice": 399,
  "images": ["图片URL1"],
  "totalRooms": 10
}
```

### 2.4 获取订单列表

**接口**: `GET /merchant/orders`

**认证**: 需要商家Token

**请求参数**: 同用户端订单列表

### 2.5 获取账单列表

**接口**: `GET /merchant/bills`

**认证**: 需要商家Token

## 三、平台管理端接口

### 3.1 平台登录

**接口**: `POST /auth/platform/login`

### 3.2 获取平台概况

**接口**: `GET /platform/dashboard`

**认证**: 需要平台管理员Token

### 3.3 获取商家列表

**接口**: `GET /platform/merchants`

**认证**: 需要平台管理员Token

### 3.4 暂停/恢复商家

**接口**: `POST /platform/merchants/:id/toggle-status`

**认证**: 需要平台管理员Token(super_admin或admin)

**请求参数**:

```json
{
  "action": "suspend"
}
```

action可选值:
- suspend: 暂停
- activate: 激活

### 3.5 生成月度账单

**接口**: `POST /platform/billing/generate`

**认证**: 需要平台管理员Token(super_admin)

## 错误码说明

| 错误码 | 说明 |
|--------|------|
| 200 | 成功 |
| 400 | 请求参数错误 |
| 401 | 未授权,需要登录 |
| 403 | 禁止访问,权限不足 |
| 404 | 资源不存在 |
| 500 | 服务器内部错误 |
