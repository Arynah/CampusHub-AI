const { query } = require('../config/db');

const ReportModel = {

  /** 创建举报 */
  create(report) {
    return query(
      `INSERT INTO report (reporter_id, target_type, target_id, report_type, reason)
       VALUES (?, ?, ?, ?, ?)`,
      [report.reporterId, report.targetType, report.targetId,
        report.reportType, report.reason],
    );
  },

  /** 举报列表（管理员） */
  list({ page = 1, size = 20, status, reportType } = {}) {
    let sql = `SELECT r.*, rep.nickname AS reporter_nickname
               FROM report r
               JOIN user rep ON r.reporter_id = rep.user_id
               WHERE 1=1`;
    const values = [];

    if (status)  { sql += ' AND r.status = ?'; values.push(status); }
    if (reportType) { sql += ' AND r.report_type = ?'; values.push(reportType); }

    sql += ' ORDER BY r.create_time DESC LIMIT ? OFFSET ?';
    values.push(Number(size), (Number(page) - 1) * Number(size));
    return query(sql, values);
  },

  /** 举报计数 */
  count({ status, reportType } = {}) {
    let sql = 'SELECT COUNT(*) AS total FROM report WHERE 1=1';
    const values = [];
    if (status)  { sql += ' AND status = ?'; values.push(status); }
    if (reportType) { sql += ' AND report_type = ?'; values.push(reportType); }
    return query(sql, values);
  },

  /** 按ID查举报 */
  findById(reportId) {
    return query('SELECT * FROM report WHERE report_id = ?', [reportId]);
  },

  /** 处理举报 */
  process(reportId, { status, handlerId, handleResult }) {
    return query(
      `UPDATE report SET status = ?, handler_id = ?, handle_result = ?, handle_time = NOW()
       WHERE report_id = ?`,
      [status, handlerId, handleResult || null, reportId],
    );
  },
};

module.exports = ReportModel;
