// pages/order/list.js
const api = require('../../utils/api');
const app = getApp();

Page({
  data: {
    tabs: [
      { label: '全部', value: '' },
      { label: '待支付', value: 'pending' },
      { label: '待入住', value: 'paid,confirmed' },
      { label: '已完成', value: 'checked_out' }
    ],
    activeTab: '',
    orders: [],
    page: 1,
    pageSize: 10,
    hasMore: true,
    loading: false,
    statusText: {
      'pending': '待支付',
      'paid': '已支付',
      'confirmed': '已确认',
      'checked_in': '已入住',
      'checked_out': '已退房',
      'cancelled': '已取消',
      'refunded': '已退款'
    }
  },

  onLoad() {
    this.checkLoginAndLoad();
  },

  onShow() {
    // 刷新列表
    if (this.data.orders.length > 0) {
      this.refreshOrders();
    }
  },

  /**
   * 检查登录并加载数据
   */
  checkLoginAndLoad() {
    if (!app.globalData.token) {
      wx.showModal({
        title: '提示',
        content: '请先登录',
        success: (res) => {
          if (res.confirm) {
            app.login().then(() => {
              this.loadOrders();
            });
          }
        }
      });
      return;
    }

    this.loadOrders();
  },

  /**
   * 加载订单列表
   */
  async loadOrders(isLoadMore = false) {
    if (this.data.loading) return;

    this.setData({ loading: true });

    try {
      const { page, pageSize, activeTab } = this.data;

      const res = await api.get('/orders', {
        status: activeTab,
        page: isLoadMore ? page : 1,
        pageSize
      });

      if (res.success) {
        const { list, pagination } = res.data;

        this.setData({
          orders: isLoadMore ? [...this.data.orders, ...list] : list,
          page: pagination.page,
          hasMore: pagination.page < pagination.totalPages,
          loading: false
        });
      }
    } catch (error) {
      console.error('加载订单列表失败:', error);
      this.setData({ loading: false });
    }
  },

  /**
   * 切换选项卡
   */
  onTabChange(e) {
    const { value } = e.currentTarget.dataset;
    this.setData({
      activeTab: value,
      page: 1,
      orders: []
    }, () => {
      this.loadOrders();
    });
  },

  /**
   * 加载更多
   */
  onLoadMore() {
    if (!this.data.hasMore || this.data.loading) return;

    this.setData({
      page: this.data.page + 1
    }, () => {
      this.loadOrders(true);
    });
  },

  /**
   * 点击订单
   */
  onOrderTap(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/order/detail?id=${id}`
    });
  },

  /**
   * 支付订单
   */
  onPay(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/payment/payment?orderId=${id}`
    });
  },

  /**
   * 改期订单
   */
  onModify(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/order/modify?id=${id}`
    });
  },

  /**
   * 评价订单
   */
  onReview(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/review/create?orderId=${id}`
    });
  },

  /**
   * 取消订单
   */
  onCancel(e) {
    const { id } = e.currentTarget.dataset;

    wx.showModal({
      title: '取消订单',
      content: '确定要取消该订单吗?',
      success: async (res) => {
        if (res.confirm) {
          try {
            wx.showLoading({ title: '处理中...' });

            await api.post(`/orders/${id}/cancel`, {
              reason: '用户主动取消'
            });

            wx.hideLoading();
            wx.showToast({
              title: '订单已取消',
              icon: 'success'
            });

            // 刷新列表
            this.refreshOrders();
          } catch (error) {
            wx.hideLoading();
            console.error('取消订单失败:', error);
          }
        }
      }
    });
  },

  /**
   * 刷新订单列表
   */
  refreshOrders() {
    this.setData({
      page: 1,
      orders: []
    }, () => {
      this.loadOrders();
    });
  },

  /**
   * 阻止事件冒泡
   */
  stopPropagation() {
    // 阻止冒泡
  },

  /**
   * 下拉刷新
   */
  onPullDownRefresh() {
    this.refreshOrders();
    wx.stopPullDownRefresh();
  }
});
