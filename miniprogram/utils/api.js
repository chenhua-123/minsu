/**
 * API请求封装
 */

const app = getApp();

// 请求基础配置
const BASE_URL = 'http://localhost:3000/api/v1'; // 生产环境需要替换

/**
 * 通用请求方法
 */
function request(url, options = {}) {
  return new Promise((resolve, reject) => {
    const { method = 'GET', data = {}, header = {} } = options;

    // 获取token
    const token = wx.getStorageSync('token');

    // 设置请求头
    const headers = {
      'Content-Type': 'application/json',
      ...header
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    wx.request({
      url: BASE_URL + url,
      method,
      data,
      header: headers,
      success(res) {
        if (res.statusCode === 200) {
          const { code, success, message, data } = res.data;

          if (success) {
            resolve(res.data);
          } else {
            // 处理业务错误
            if (code === 401) {
              // token过期,重新登录
              wx.removeStorageSync('token');
              wx.showToast({
                title: '请先登录',
                icon: 'none'
              });
              setTimeout(() => {
                wx.navigateTo({
                  url: '/pages/login/login'
                });
              }, 1500);
            } else {
              wx.showToast({
                title: message || '请求失败',
                icon: 'none'
              });
            }
            reject(new Error(message || '请求失败'));
          }
        } else {
          wx.showToast({
            title: '网络错误',
            icon: 'none'
          });
          reject(new Error('网络错误'));
        }
      },
      fail(error) {
        wx.showToast({
          title: '网络请求失败',
          icon: 'none'
        });
        reject(error);
      }
    });
  });
}

// GET请求
function get(url, data = {}) {
  return request(url, {
    method: 'GET',
    data
  });
}

// POST请求
function post(url, data = {}) {
  return request(url, {
    method: 'POST',
    data
  });
}

// PUT请求
function put(url, data = {}) {
  return request(url, {
    method: 'PUT',
    data
  });
}

// DELETE请求
function del(url, data = {}) {
  return request(url, {
    method: 'DELETE',
    data
  });
}

/**
 * 文件上传
 */
function upload(url, filePath, formData = {}) {
  return new Promise((resolve, reject) => {
    const token = wx.getStorageSync('token');

    wx.uploadFile({
      url: BASE_URL + url,
      filePath,
      name: 'file',
      formData,
      header: {
        'Authorization': token ? `Bearer ${token}` : ''
      },
      success(res) {
        const data = JSON.parse(res.data);
        if (data.success) {
          resolve(data);
        } else {
          wx.showToast({
            title: data.message || '上传失败',
            icon: 'none'
          });
          reject(new Error(data.message));
        }
      },
      fail(error) {
        wx.showToast({
          title: '上传失败',
          icon: 'none'
        });
        reject(error);
      }
    });
  });
}

module.exports = {
  request,
  get,
  post,
  put,
  del,
  upload
};
