/**
 * JWT工具类
 */

const jwt = require('jsonwebtoken');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key';
const JWT_EXPIRE = process.env.JWT_EXPIRE || '7d';

class JWTUtil {
  /**
   * 生成Token
   */
  static generateToken(payload, expiresIn = JWT_EXPIRE) {
    return jwt.sign(payload, JWT_SECRET, { expiresIn });
  }

  /**
   * 验证Token
   */
  static verifyToken(token) {
    try {
      return jwt.verify(token, JWT_SECRET);
    } catch (error) {
      return null;
    }
  }

  /**
   * 解析Token(不验证)
   */
  static decodeToken(token) {
    try {
      return jwt.decode(token);
    } catch (error) {
      return null;
    }
  }

  /**
   * 生成用户Token
   */
  static generateUserToken(user) {
    return this.generateToken({
      id: user.id,
      openid: user.openid,
      type: 'user'
    });
  }

  /**
   * 生成商家管理员Token
   */
  static generateMerchantAdminToken(admin) {
    return this.generateToken({
      id: admin.id,
      merchantId: admin.merchant_id,
      username: admin.username,
      role: admin.role,
      type: 'merchant_admin'
    });
  }

  /**
   * 生成平台管理员Token
   */
  static generatePlatformAdminToken(admin) {
    return this.generateToken({
      id: admin.id,
      username: admin.username,
      role: admin.role,
      type: 'platform_admin'
    });
  }
}

module.exports = JWTUtil;
