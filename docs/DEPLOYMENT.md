# 酒店民宿SaaS系统部署指南

## 一、服务器环境准备

### 1.1 腾讯云资源申请

需要申请以下腾讯云资源:

- **云服务器 CVM**: 2核4G以上,推荐4核8G
- **云数据库 MySQL**: 5.7或8.0版本
- **云数据库 Redis**: 5.0以上版本
- **对象存储 COS**: 用于存储图片
- **域名**: 需要备案的域名
- **SSL证书**: HTTPS证书

### 1.2 服务器软件环境

```bash
# 更新系统
sudo apt update && sudo apt upgrade -y

# 安装Node.js 18.x
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# 验证安装
node -v
npm -v

# 安装PM2(进程管理器)
sudo npm install -g pm2

# 安装Git
sudo apt install -y git

# 安装Nginx
sudo apt install -y nginx
```

## 二、数据库配置

### 2.1 MySQL配置

登录腾讯云MySQL控制台,创建数据库:

```sql
CREATE DATABASE hotel_saas DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

配置数据库用户:

```sql
CREATE USER 'hotel_user'@'%' IDENTIFIED BY 'your_strong_password';
GRANT ALL PRIVILEGES ON hotel_saas.* TO 'hotel_user'@'%';
FLUSH PRIVILEGES;
```

### 2.2 Redis配置

在腾讯云Redis控制台中:

1. 创建Redis实例
2. 设置密码
3. 配置白名单,允许服务器IP访问

## 三、后端部署

### 3.1 下载代码

```bash
# 创建项目目录
sudo mkdir -p /var/www/hotel-saas
cd /var/www/hotel-saas

# 克隆代码(替换为你的仓库地址)
git clone https://github.com/your-username/hotel-saas.git .

# 进入后端目录
cd backend
```

### 3.2 配置环境变量

```bash
# 复制环境变量模板
cp .env.example .env

# 编辑环境变量
vim .env
```

配置内容:

```bash
# 服务器配置
NODE_ENV=production
PORT=3000
API_PREFIX=/api/v1

# 数据库配置
DB_HOST=your-mysql-host.tencentcdb.com
DB_PORT=3306
DB_NAME=hotel_saas
DB_USER=hotel_user
DB_PASSWORD=your_strong_password

# Redis配置
REDIS_HOST=your-redis-host.redis.tencentcs.com
REDIS_PORT=6379
REDIS_PASSWORD=your_redis_password

# JWT配置
JWT_SECRET=your_random_secret_key_min_32_chars
JWT_EXPIRE=7d

# 微信小程序配置
WECHAT_APPID=your_wechat_appid
WECHAT_SECRET=your_wechat_secret

# 微信支付配置
WECHAT_PAY_MCHID=your_merchant_id
WECHAT_PAY_SERIAL_NO=your_certificate_serial_no
WECHAT_PAY_PRIVATE_KEY_PATH=./certs/apiclient_key.pem
WECHAT_PAY_API_V3_KEY=your_api_v3_key
WECHAT_PAY_NOTIFY_URL=https://yourdomain.com/api/v1/payment/wechat/notify

# 支付宝配置
ALIPAY_APPID=your_alipay_appid
ALIPAY_PRIVATE_KEY=your_alipay_private_key
ALIPAY_PUBLIC_KEY=your_alipay_public_key
ALIPAY_NOTIFY_URL=https://yourdomain.com/api/v1/payment/alipay/notify

# 腾讯云COS配置
COS_SECRET_ID=your_cos_secret_id
COS_SECRET_KEY=your_cos_secret_key
COS_BUCKET=your-bucket-name
COS_REGION=ap-guangzhou
```

### 3.3 安装依赖

```bash
npm install --production
```

### 3.4 初始化数据库

```bash
npm run db:init
```

### 3.5 启动服务

使用PM2启动:

```bash
pm2 start src/app.js --name hotel-saas-api

# 设置开机自启
pm2 startup
pm2 save

# 查看日志
pm2 logs hotel-saas-api

# 查看状态
pm2 status
```

## 四、Nginx配置

### 4.1 配置反向代理

创建Nginx配置文件:

```bash
sudo vim /etc/nginx/sites-available/hotel-saas
```

配置内容:

```nginx
# API服务器配置
server {
    listen 80;
    server_name api.yourdomain.com;

    # 强制跳转HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.yourdomain.com;

    # SSL证书配置
    ssl_certificate /etc/nginx/ssl/yourdomain.com.crt;
    ssl_certificate_key /etc/nginx/ssl/yourdomain.com.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    # 日志配置
    access_log /var/log/nginx/hotel-saas-api.access.log;
    error_log /var/log/nginx/hotel-saas-api.error.log;

    # 请求体大小限制
    client_max_body_size 10M;

    # 反向代理到Node.js
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # 健康检查
    location /health {
        access_log off;
        proxy_pass http://127.0.0.1:3000;
    }
}
```

启用配置:

```bash
# 创建软链接
sudo ln -s /etc/nginx/sites-available/hotel-saas /etc/nginx/sites-enabled/

# 测试配置
sudo nginx -t

# 重启Nginx
sudo systemctl restart nginx
```

### 4.2 SSL证书配置

使用Let's Encrypt免费证书:

```bash
# 安装Certbot
sudo apt install -y certbot python3-certbot-nginx

# 申请证书
sudo certbot --nginx -d api.yourdomain.com

# 自动续期
sudo certbot renew --dry-run
```

## 五、微信小程序部署

### 5.1 配置小程序

1. 打开`miniprogram/utils/api.js`,修改API地址:

```javascript
const BASE_URL = 'https://api.yourdomain.com/api/v1';
```

2. 在微信小程序后台配置服务器域名:
   - request合法域名: `https://api.yourdomain.com`
   - uploadFile合法域名: `https://api.yourdomain.com`
   - downloadFile合法域名: `https://your-cos-bucket.cos.ap-guangzhou.myqcloud.com`

### 5.2 上传代码

1. 使用微信开发者工具打开小程序项目
2. 点击"上传"按钮
3. 填写版本号和项目备注
4. 提交审核

## 六、监控和维护

### 6.1 日志管理

```bash
# 查看PM2日志
pm2 logs hotel-saas-api

# 查看Nginx日志
tail -f /var/log/nginx/hotel-saas-api.access.log
tail -f /var/log/nginx/hotel-saas-api.error.log

# 清理旧日志
pm2 flush
```

### 6.2 性能监控

安装PM2监控:

```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
```

### 6.3 数据库备份

创建备份脚本 `/var/www/hotel-saas/backup.sh`:

```bash
#!/bin/bash

# 配置
DB_HOST="your-mysql-host"
DB_USER="hotel_user"
DB_PASS="your_password"
DB_NAME="hotel_saas"
BACKUP_DIR="/var/backups/mysql"
DATE=$(date +%Y%m%d_%H%M%S)

# 创建备份目录
mkdir -p $BACKUP_DIR

# 执行备份
mysqldump -h $DB_HOST -u $DB_USER -p$DB_PASS $DB_NAME | gzip > $BACKUP_DIR/hotel_saas_$DATE.sql.gz

# 删除7天前的备份
find $BACKUP_DIR -name "hotel_saas_*.sql.gz" -mtime +7 -delete

echo "Backup completed: hotel_saas_$DATE.sql.gz"
```

设置定时任务:

```bash
# 编辑crontab
crontab -e

# 添加每天凌晨2点执行备份
0 2 * * * /var/www/hotel-saas/backup.sh >> /var/log/mysql-backup.log 2>&1
```

## 七、更新部署

### 7.1 后端更新

```bash
cd /var/www/hotel-saas/backend

# 拉取最新代码
git pull

# 安装新依赖
npm install --production

# 重启服务
pm2 restart hotel-saas-api
```

### 7.2 数据库迁移

如果有数据库结构变更:

```bash
# 执行迁移脚本
npm run db:migrate
```

## 八、故障排查

### 8.1 常见问题

**问题1: 端口被占用**

```bash
# 查看端口占用
sudo netstat -tlnp | grep :3000

# 杀死进程
sudo kill -9 <PID>
```

**问题2: 数据库连接失败**

检查:
- 数据库服务是否正常
- 白名单配置是否正确
- 用户名密码是否正确
- 网络连接是否畅通

**问题3: Redis连接失败**

```bash
# 测试Redis连接
redis-cli -h your-redis-host -p 6379 -a your_password ping
```

### 8.2 日志分析

```bash
# 查看错误日志
pm2 logs hotel-saas-api --err

# 实时监控
pm2 monit
```

## 九、安全建议

1. **定期更新**: 及时更新系统和依赖包
2. **防火墙配置**: 只开放必要端口(80, 443)
3. **数据库安全**: 使用强密码,限制访问IP
4. **密钥管理**: JWT密钥、API密钥定期更换
5. **备份策略**: 定期备份数据库和代码
6. **监控告警**: 配置服务器监控和异常告警

## 十、性能优化

1. **Redis缓存**: 充分利用Redis缓存热点数据
2. **数据库索引**: 优化数据库查询,添加必要索引
3. **CDN加速**: 图片等静态资源使用CDN
4. **压缩传输**: Nginx开启gzip压缩
5. **负载均衡**: 流量大时使用负载均衡

## 联系支持

如遇到部署问题,请联系技术支持:
- 邮箱: support@example.com
- 电话: 400-xxx-xxxx
