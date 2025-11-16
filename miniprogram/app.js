// app.js
const api = require('./utils/api');

App({
  globalData: {
    userInfo: null,
    token: null,
    apiUrl: 'http://localhost:3000/api/v1' // 生产环境需要替换为实际域名
  },

  onLaunch() {
    // 检查登录态
    this.checkLogin();
  },

  /**
   * 检查登录状态
   */
  checkLogin() {
    const token = wx.getStorageSync('token');
    if (token) {
      this.globalData.token = token;
      // 可选:验证token是否有效
      this.getUserInfo();
    }
  },

  /**
   * 微信登录
   */
  async login() {
    try {
      // 获取微信登录code
      const { code } = await wx.login();

      if (!code) {
        throw new Error('获取登录凭证失败');
      }

      // 调用后端登录接口
      const res = await api.post('/auth/wechat/login', { code });

      if (res.success) {
        this.globalData.token = res.data.token;
        this.globalData.userInfo = res.data.user;

        // 保存token
        wx.setStorageSync('token', res.data.token);

        return res.data;
      } else {
        throw new Error(res.message || '登录失败');
      }
    } catch (error) {
      console.error('登录失败:', error);
      wx.showToast({
        title: '登录失败',
        icon: 'none'
      });
      throw error;
    }
  },

  /**
   * 获取用户信息
   */
  async getUserInfo() {
    try {
      const res = await api.get('/auth/user/info');
      if (res.success) {
        this.globalData.userInfo = res.data;
      }
    } catch (error) {
      console.error('获取用户信息失败:', error);
    }
  },

  /**
   * 退出登录
   */
  logout() {
    this.globalData.token = null;
    this.globalData.userInfo = null;
    wx.removeStorageSync('token');
    wx.reLaunch({
      url: '/pages/index/index'
    });
  }
});
