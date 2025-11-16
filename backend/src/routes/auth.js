/**
 * 认证路由
 */

const express = require('express');
const router = express.Router();
const axios = require('axios');
const bcrypt = require('bcryptjs');
const { sequelize } = require('../config/database');
const JWTUtil = require('../utils/jwt');
const Response = require('../utils/response');

/**
 * 微信小程序登录
 * POST /api/v1/auth/wechat/login
 */
router.post('/wechat/login', async (req, res) => {
  try {
    const { code } = req.body;

    if (!code) {
      return Response.error(res, '缺少code参数');
    }

    // 调用微信接口获取openid
    const wxResponse = await axios.get('https://api.weixin.qq.com/sns/jscode2session', {
      params: {
        appid: process.env.WECHAT_APPID,
        secret: process.env.WECHAT_SECRET,
        js_code: code,
        grant_type: 'authorization_code'
      }
    });

    const { openid, unionid, session_key } = wxResponse.data;

    if (!openid) {
      return Response.error(res, '微信登录失败:' + (wxResponse.data.errmsg || '未知错误'));
    }

    // 查找或创建用户
    let [users] = await sequelize.query(`
      SELECT * FROM users WHERE openid = ?
    `, {
      replacements: [openid]
    });

    let user;

    if (users.length === 0) {
      // 创建新用户
      const [result] = await sequelize.query(`
        INSERT INTO users (openid, unionid, last_login_at)
        VALUES (?, ?, NOW())
      `, {
        replacements: [openid, unionid || null]
      });

      user = {
        id: result,
        openid,
        unionid
      };
    } else {
      user = users[0];

      // 更新最后登录时间
      await sequelize.query(`
        UPDATE users
        SET last_login_at = NOW()
        WHERE id = ?
      `, {
        replacements: [user.id]
      });
    }

    // 生成Token
    const token = JWTUtil.generateUserToken(user);

    return Response.success(res, {
      token,
      user: {
        id: user.id,
        nickname: user.nickname,
        avatar: user.avatar,
        phone: user.phone
      },
      isNewUser: users.length === 0
    }, '登录成功');
  } catch (error) {
    console.error('微信登录失败:', error);
    return Response.serverError(res, '登录失败');
  }
});

/**
 * 更新用户信息
 * POST /api/v1/auth/user/update
 */
router.post('/user/update', async (req, res) => {
  try {
    const { nickname, avatar, phone } = req.body;
    const userId = req.user.id;

    await sequelize.query(`
      UPDATE users
      SET
        nickname = COALESCE(?, nickname),
        avatar = COALESCE(?, avatar),
        phone = COALESCE(?, phone)
      WHERE id = ?
    `, {
      replacements: [nickname, avatar, phone, userId]
    });

    return Response.success(res, null, '更新成功');
  } catch (error) {
    console.error('更新用户信息失败:', error);
    return Response.serverError(res, '更新失败');
  }
});

/**
 * 商家管理员登录
 * POST /api/v1/auth/merchant/login
 */
router.post('/merchant/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return Response.error(res, '用户名和密码不能为空');
    }

    // 查找商家管理员
    const [admins] = await sequelize.query(`
      SELECT
        ma.*,
        m.status as merchant_status,
        m.expire_date
      FROM merchant_admins ma
      LEFT JOIN merchants m ON ma.merchant_id = m.id
      WHERE ma.username = ?
    `, {
      replacements: [username]
    });

    if (admins.length === 0) {
      return Response.error(res, '用户名或密码错误');
    }

    const admin = admins[0];

    // 验证密码
    const passwordMatch = await bcrypt.compare(password, admin.password);
    if (!passwordMatch) {
      return Response.error(res, '用户名或密码错误');
    }

    // 检查账号状态
    if (admin.status === 0) {
      return Response.forbidden(res, '账号已被禁用');
    }

    // 检查商家状态
    if (admin.merchant_status === 'suspended') {
      return Response.forbidden(res, '商家账号已暂停,请联系平台续费');
    }

    if (admin.merchant_status === 'expired') {
      return Response.forbidden(res, '商家账号已过期,请及时续费');
    }

    // 更新最后登录时间
    await sequelize.query(`
      UPDATE merchant_admins
      SET last_login_at = NOW()
      WHERE id = ?
    `, {
      replacements: [admin.id]
    });

    // 生成Token
    const token = JWTUtil.generateMerchantAdminToken(admin);

    return Response.success(res, {
      token,
      admin: {
        id: admin.id,
        username: admin.username,
        name: admin.name,
        role: admin.role,
        merchantId: admin.merchant_id
      }
    }, '登录成功');
  } catch (error) {
    console.error('商家管理员登录失败:', error);
    return Response.serverError(res, '登录失败');
  }
});

/**
 * 平台管理员登录
 * POST /api/v1/auth/platform/login
 */
router.post('/platform/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return Response.error(res, '用户名和密码不能为空');
    }

    // 查找平台管理员
    const [admins] = await sequelize.query(`
      SELECT * FROM platform_admins
      WHERE username = ?
    `, {
      replacements: [username]
    });

    if (admins.length === 0) {
      return Response.error(res, '用户名或密码错误');
    }

    const admin = admins[0];

    // 验证密码
    const passwordMatch = await bcrypt.compare(password, admin.password);
    if (!passwordMatch) {
      return Response.error(res, '用户名或密码错误');
    }

    // 检查账号状态
    if (admin.status === 0) {
      return Response.forbidden(res, '账号已被禁用');
    }

    // 生成Token
    const token = JWTUtil.generatePlatformAdminToken(admin);

    return Response.success(res, {
      token,
      admin: {
        id: admin.id,
        username: admin.username,
        name: admin.name,
        role: admin.role
      }
    }, '登录成功');
  } catch (error) {
    console.error('平台管理员登录失败:', error);
    return Response.serverError(res, '登录失败');
  }
});

module.exports = router;
