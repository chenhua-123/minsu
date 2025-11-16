// pages/index/index.js
const api = require('../../utils/api');

Page({
  data: {
    currentCity: '深圳',
    hotels: [],
    page: 1,
    pageSize: 10,
    hasMore: true,
    loading: false
  },

  onLoad() {
    this.loadHotels();
  },

  /**
   * 加载酒店列表
   */
  async loadHotels(isLoadMore = false) {
    if (this.data.loading) return;

    this.setData({ loading: true });

    try {
      const { page, pageSize, currentCity } = this.data;

      const res = await api.get('/hotels', {
        city: currentCity,
        page: isLoadMore ? page : 1,
        pageSize
      });

      if (res.success) {
        const { list, pagination } = res.data;

        this.setData({
          hotels: isLoadMore ? [...this.data.hotels, ...list] : list,
          page: pagination.page,
          hasMore: pagination.page < pagination.totalPages,
          loading: false
        });
      }
    } catch (error) {
      console.error('加载酒店列表失败:', error);
      this.setData({ loading: false });
    }
  },

  /**
   * 加载更多
   */
  onLoadMore() {
    if (!this.data.hasMore || this.data.loading) return;

    this.setData({
      page: this.data.page + 1
    }, () => {
      this.loadHotels(true);
    });
  },

  /**
   * 点击酒店
   */
  onHotelTap(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/hotel/detail?id=${id}`
    });
  },

  /**
   * 点击搜索
   */
  onSearchTap() {
    wx.navigateTo({
      url: '/pages/search/search'
    });
  },

  /**
   * 选择城市
   */
  onCitySelect() {
    wx.showActionSheet({
      itemList: ['北京', '上海', '广州', '深圳', '杭州', '成都'],
      success: (res) => {
        const cities = ['北京', '上海', '广州', '深圳', '杭州', '成都'];
        this.setData({
          currentCity: cities[res.tapIndex],
          page: 1,
          hotels: []
        }, () => {
          this.loadHotels();
        });
      }
    });
  },

  /**
   * 下拉刷新
   */
  onPullDownRefresh() {
    this.setData({
      page: 1,
      hotels: []
    }, () => {
      this.loadHotels();
      wx.stopPullDownRefresh();
    });
  }
});
