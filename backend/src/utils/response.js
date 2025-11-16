/**
 * 统一响应格式
 */

class Response {
  /**
   * 成功响应
   */
  static success(res, data = null, message = '操作成功', code = 200) {
    return res.status(200).json({
      code,
      success: true,
      message,
      data,
      timestamp: Date.now()
    });
  }

  /**
   * 失败响应
   */
  static error(res, message = '操作失败', code = 400, data = null) {
    return res.status(code >= 500 ? 500 : 200).json({
      code,
      success: false,
      message,
      data,
      timestamp: Date.now()
    });
  }

  /**
   * 分页响应
   */
  static page(res, data, total, page, pageSize, message = '查询成功') {
    return res.status(200).json({
      code: 200,
      success: true,
      message,
      data: {
        list: data,
        pagination: {
          total,
          page: parseInt(page),
          pageSize: parseInt(pageSize),
          totalPages: Math.ceil(total / pageSize)
        }
      },
      timestamp: Date.now()
    });
  }

  /**
   * 未授权
   */
  static unauthorized(res, message = '未授权访问') {
    return this.error(res, message, 401);
  }

  /**
   * 禁止访问
   */
  static forbidden(res, message = '禁止访问') {
    return this.error(res, message, 403);
  }

  /**
   * 未找到
   */
  static notFound(res, message = '资源未找到') {
    return this.error(res, message, 404);
  }

  /**
   * 服务器错误
   */
  static serverError(res, message = '服务器内部错误', error = null) {
    console.error('Server Error:', error);
    return this.error(res, message, 500);
  }
}

module.exports = Response;
