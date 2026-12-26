const OrderService = require('../services/order.service');

/**
 * 订单控制器
 */
const OrderController = {

  // POST /api/tasks/:taskId/accept
  // 接单（URL 中的 :taskId 即为任务ID）
  async acceptTask(req, res, next) {
    try {
      const result = await OrderService.acceptTask(
        Number(req.params.taskId),
        req.user.userId,
      );

      res.status(201).json({
        code: 200,
        message: 'order created',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },

  // POST /api/orders/:orderId/cancel
  async cancelOrder(req, res, next) {
    try {
      const { reason } = req.body;
      const result = await OrderService.cancelOrder(
        Number(req.params.orderId),
        req.user.userId,
        reason,
      );

      // 附带信用分变动提示
      const message = result.creditChange !== 0
        ? `订单已取消，${result.creditReason}`
        : 'order cancelled';

      res.json({
        code: 200,
        message,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },

  // POST /api/orders/:orderId/complete
  async completeOrder(req, res, next) {
    try {
      const result = await OrderService.completeOrder(
        Number(req.params.orderId),
        req.user.userId,
      );

      res.json({
        code: 200,
        message: result.status === 'COMPLETED'
          ? '订单已完成'
          : '已确认完成，等待对方确认',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/orders/:orderId
  async getOrderDetail(req, res, next) {
    try {
      const order = await OrderService.getOrderDetail(Number(req.params.orderId), req.user.userId);

      res.json({
        code: 200,
        message: 'success',
        data: order,
      });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/orders/pending-review  —— 待评价订单（必须在 /history 之前）
  async getPendingReviews(req, res, next) {
    try {
      const { page, size } = req.query;
      const result = await OrderService.getPendingReviews(req.user.userId, { page, size });
      res.json({ code: 200, message: 'success', data: result });
    } catch (err) { next(err); }
  },

  // GET /api/orders/history
  async getOrderHistory(req, res, next) {
    try {
      const { page, size, status, role } = req.query;
      const result = await OrderService.getOrderHistory(
        req.user.userId,
        { page, size, status, role },
      );

      res.json({
        code: 200,
        message: 'success',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = OrderController;
