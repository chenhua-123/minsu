// pages/order/create.js
const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    merchantId: '',
    roomTypeId: '',
    roomType: {},
    checkInDate: '',
    checkOutDate: '',
    nights: 0,
    totalAmount: 0,
    priceDetails: [],
    guestName: '',
    guestPhone: '',
    guestIdCard: '',
    guestCount: 1,
    specialRequests: ''
  },

  onLoad(options) {
    const {
      merchantId,
      roomTypeId,
      checkInDate,
      checkOutDate
    } = options;

    this.setData({
      merchantId,
      roomTypeId,
      checkInDate,
      checkOutDate
    });

    this.loadRoomInfo();
  },

  /**
   * 加载房型信息和价格
   */
  async loadRoomInfo() {
    try {
      wx.showLoading({ title: '加载中...' });

      const { merchantId, roomTypeId, checkInDate, checkOutDate } = this.data;

      const res = await api.get('/rooms/availability', {
        merchantId,
        roomTypeId,
        checkInDate,
        checkOutDate
      });

      if (res.success) {
        const { roomType, priceInfo, availableRooms } = res.data;

        if (!availableRooms || availableRooms === 0) {
          wx.showModal({
            title: '提示',
            content: '该房型已售罄',
            showCancel: false,
            success: () => {
              wx.navigateBack();
            }
          });
          return;
        }

        this.setData({
          roomType,
          nights: priceInfo.nights,
          totalAmount: priceInfo.totalPrice,
          priceDetails: priceInfo.dailyPrices
        });
      }

      wx.hideLoading();
    } catch (error) {
      wx.hideLoading();
      console.error('加载房型信息失败:', error);
    }
  },

  /**
   * 输入框事件
   */
  onGuestNameInput(e) {
    this.setData({ guestName: e.detail.value });
  },

  onGuestPhoneInput(e) {
    this.setData({ guestPhone: e.detail.value });
  },

  onGuestIdCardInput(e) {
    this.setData({ guestIdCard: e.detail.value });
  },

  onGuestCountInput(e) {
    this.setData({ guestCount: e.detail.value });
  },

  onSpecialRequestsInput(e) {
    this.setData({ specialRequests: e.detail.value });
  },

  /**
   * 提交订单
   */
  async onSubmit() {
    // 检查登录状态
    if (!app.globalData.token) {
      wx.showModal({
        title: '提示',
        content: '请先登录',
        success: (res) => {
          if (res.confirm) {
            app.login();
          }
        }
      });
      return;
    }

    // 验证表单
    const { guestName, guestPhone } = this.data;

    if (!guestName) {
      wx.showToast({
        title: '请输入入住人姓名',
        icon: 'none'
      });
      return;
    }

    if (!guestPhone) {
      wx.showToast({
        title: '请输入手机号',
        icon: 'none'
      });
      return;
    }

    // 验证手机号格式
    if (!/^1[3-9]\d{9}$/.test(guestPhone)) {
      wx.showToast({
        title: '手机号格式不正确',
        icon: 'none'
      });
      return;
    }

    try {
      wx.showLoading({ title: '提交中...' });

      const orderData = {
        merchantId: this.data.merchantId,
        roomTypeId: this.data.roomTypeId,
        checkInDate: this.data.checkInDate,
        checkOutDate: this.data.checkOutDate,
        guestName: this.data.guestName,
        guestPhone: this.data.guestPhone,
        guestIdCard: this.data.guestIdCard,
        guestCount: this.data.guestCount,
        specialRequests: this.data.specialRequests
      };

      const res = await api.post('/orders', orderData);

      wx.hideLoading();

      if (res.success) {
        const { orderId } = res.data;

        // 跳转到支付页面
        wx.redirectTo({
          url: `/pages/payment/payment?orderId=${orderId}`
        });
      }
    } catch (error) {
      wx.hideLoading();
      console.error('创建订单失败:', error);
    }
  }
});
