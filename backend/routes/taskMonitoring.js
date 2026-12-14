const express = require("express");
const sql = require("mssql");

function mapSqlError(err, fallbackMessage = "Lỗi xử lý yêu cầu.") {
  const sqlCode =
    err?.number ||
    err?.originalError?.info?.number ||
    err?.precedingErrors?.[0]?.number;

  const statusMap = {
    50400: { status: 400, code: "BAD_REQUEST" },
    50403: { status: 403, code: "FORBIDDEN" },
    50404: { status: 404, code: "NOT_FOUND" },
    50409: { status: 409, code: "CONFLICT" },
  };

  if (statusMap[sqlCode]) {
    return {
      ...statusMap[sqlCode],
      sqlError: sqlCode,
      message: err.message || fallbackMessage,
    };
  }

  return {
    status: 500,
    code: "INTERNAL_ERROR",
    sqlError: sqlCode || null,
    message: fallbackMessage,
  };
}

function createTaskMonitoringRouter(getPool) {
  const router = express.Router();

  async function requireSession(req, res, next) {
    try {
      const authHeader = req.headers.authorization || "";
      const token = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";

      if (!token) {
        return res.status(401).json({
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "Thiếu thông tin phiên đăng nhập.",
          },
        });
      }

      const pool = await getPool();
      const result = await pool
        .request()
        .input("session_id", sql.UniqueIdentifier, token)
        .query(`
          SELECT TOP (1) s.user_id, s.role_id
          FROM dbo.user_sessions s
          JOIN dbo.users u ON u.user_id = s.user_id
          WHERE s.session_id = @session_id
            AND s.revoked_at IS NULL
            AND s.expires_at > SYSDATETIME()
            AND u.is_active = 1
        `);

      if (!result.recordset.length) {
        return res.status(401).json({
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
          },
        });
      }

      req.auth = {
        userId: result.recordset[0].user_id,
        roleId: result.recordset[0].role_id,
      };
      return next();
    } catch (err) {
      console.error("Session check error:", err.message);
      return res.status(500).json({
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Không thể xác thực phiên đăng nhập.",
        },
      });
    }
  }

  router.use(requireSession);

  router.get("/monitoring", async (req, res) => {
    try {
      const { userId, roleId } = req.auth;
      const {
        field_id,
        assignee_id,
        status,
        deadline_state,
        q,
        page = "1",
        page_size = "20",
      } = req.query;

      const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
      const sizeNum = Math.min(100, Math.max(1, Number.parseInt(page_size, 10) || 20));
      const offset = (pageNum - 1) * sizeNum;

      const pool = await getPool();
      const request = pool
        .request()
        .input("user_id", sql.Int, userId)
        .input("role_id", sql.Int, roleId)
        .input("field_id", sql.Int, field_id ? Number(field_id) : null)
        .input("assignee_id", sql.Int, assignee_id ? Number(assignee_id) : null)
        .input("status", sql.VarChar(12), status || null)
        .input("deadline_state", sql.VarChar(20), deadline_state || null)
        .input("q", sql.NVarChar(300), q ? `%${q.trim()}%` : null)
        .input("offset", sql.Int, offset)
        .input("page_size", sql.Int, sizeNum);

      const result = await request.query(`
        DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);

        WITH filtered AS (
          SELECT *
          FROM dbo.fn_visible_tasks(@user_id, @role_id, @today)
          WHERE (@field_id IS NULL OR field_id = @field_id)
            AND (@assignee_id IS NULL OR assignee_id = @assignee_id)
            AND (@status IS NULL OR status = @status)
            AND (@deadline_state IS NULL OR deadline_state = @deadline_state)
            AND (@q IS NULL OR title LIKE @q OR task_code LIKE @q OR assignee_name LIKE @q)
        )
        SELECT
          *,
          COUNT(*) OVER() AS total_rows,
          SUM(CASE WHEN deadline_state = 'OVERDUE' THEN 1 ELSE 0 END) OVER() AS overdue_count,
          SUM(CASE WHEN deadline_state = 'DUE_SOON' THEN 1 ELSE 0 END) OVER() AS due_soon_count
        FROM filtered
        ORDER BY
          CASE deadline_state
            WHEN 'OVERDUE' THEN 0
            WHEN 'DUE_SOON' THEN 1
            WHEN 'ON_TRACK' THEN 2
            ELSE 3
          END,
          due_date ASC,
          task_id DESC
        OFFSET @offset ROWS FETCH NEXT @page_size ROWS ONLY;
      `);

      const rows = result.recordset || [];
      const totalRows = rows.length ? rows[0].total_rows : 0;
      const overdueCount = rows.length ? rows[0].overdue_count : 0;
      const dueSoonCount = rows.length ? rows[0].due_soon_count : 0;

      const items = rows.map(
        ({ total_rows, overdue_count, due_soon_count, ...rest }) => rest,
      );

      return res.status(200).json({
        success: true,
        data: {
          items,
          alerts: {
            overdue_count: overdueCount,
            due_soon_count: dueSoonCount,
          },
        },
        meta: {
          page: pageNum,
          page_size: sizeNum,
          total_rows: totalRows,
        },
      });
    } catch (err) {
      console.error("GET /api/tasks/monitoring error:", err.message);
      const mapped = mapSqlError(err, "Không thể tải danh sách theo dõi nhiệm vụ.");
      return res.status(mapped.status).json({
        success: false,
        error: {
          code: mapped.code,
          ...(mapped.sqlError ? { sql_error: mapped.sqlError } : {}),
          message: mapped.message,
        },
      });
    }
  });

  router.get("/:id", async (req, res) => {
    try {
      const { userId, roleId } = req.auth;
      const taskId = Number.parseInt(req.params.id, 10);

      if (!Number.isInteger(taskId) || taskId <= 0) {
        return res.status(400).json({
          success: false,
          error: {
            code: "BAD_REQUEST",
            message: "Mã nhiệm vụ không hợp lệ.",
          },
        });
      }

      const pool = await getPool();
      const taskRes = await pool
        .request()
        .input("user_id", sql.Int, userId)
        .input("role_id", sql.Int, roleId)
        .input("task_id", sql.Int, taskId)
        .query(`
          DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
          SELECT v.*, t.description, t.result_note, t.parent_task_id, t.row_ver
          FROM dbo.fn_visible_tasks(@user_id, @role_id, @today) v
          JOIN dbo.tasks t ON t.task_id = v.task_id
          WHERE v.task_id = @task_id;
        `);

      if (!taskRes.recordset.length) {
        return res.status(404).json({
          success: false,
          error: {
            code: "NOT_FOUND",
            message: "Không tìm thấy nhiệm vụ hoặc bạn không có quyền xem.",
          },
        });
      }

      const updatesRes = await pool
        .request()
        .input("task_id", sql.Int, taskId)
        .query(`
          SELECT u.update_id, u.old_status, u.new_status, u.progress_percent, u.note, u.created_at,
                 usr.full_name AS updated_by_name
          FROM dbo.task_updates u
          JOIN dbo.users usr ON usr.user_id = u.updated_by
          WHERE u.task_id = @task_id
          ORDER BY u.created_at DESC, u.update_id DESC;
        `);

      return res.status(200).json({
        success: true,
        data: {
          task: taskRes.recordset[0],
          updates: updatesRes.recordset || [],
        },
      });
    } catch (err) {
      console.error("GET /api/tasks/:id error:", err.message);
      const mapped = mapSqlError(err, "Không thể lấy chi tiết nhiệm vụ.");
      return res.status(mapped.status).json({
        success: false,
        error: {
          code: mapped.code,
          ...(mapped.sqlError ? { sql_error: mapped.sqlError } : {}),
          message: mapped.message,
        },
      });
    }
  });

  router.post("/", async (req, res) => {
    try {
      const { userId, roleId } = req.auth;
      const {
        title,
        description = null,
        field_id,
        assignee_id,
        due_date,
        priority = "NORMAL",
        document_id = null,
        meeting_id = null,
      } = req.body || {};

      const pool = await getPool();
      const result = await pool
        .request()
        .input("user_id", sql.Int, userId)
        .input("role_id", sql.Int, roleId)
        .input("title", sql.NVarChar(300), title)
        .input("description", sql.NVarChar(sql.MAX), description)
        .input("field_id", sql.Int, Number(field_id))
        .input("assignee_id", sql.Int, Number(assignee_id))
        .input("due_date", sql.Date, due_date ? new Date(due_date) : null)
        .input("priority", sql.VarChar(10), priority)
        .input("document_id", sql.Int, document_id ? Number(document_id) : null)
        .input("meeting_id", sql.Int, meeting_id ? Number(meeting_id) : null)
        .output("task_id", sql.Int)
        .execute("dbo.sp_assign_task");

      return res.status(201).json({
        success: true,
        data: {
          task_id: result.output.task_id,
        },
      });
    } catch (err) {
      console.error("POST /api/tasks error:", err.message);
      const mapped = mapSqlError(err, "Không thể giao nhiệm vụ.");
      return res.status(mapped.status).json({
        success: false,
        error: {
          code: mapped.code,
          ...(mapped.sqlError ? { sql_error: mapped.sqlError } : {}),
          message: mapped.message,
        },
      });
    }
  });

  router.post("/alerts/generate", async (req, res) => {
    try {
      const pool = await getPool();
      const result = await pool
        .request()
        .input("today", sql.Date, null)
        .execute("dbo.sp_generate_deadline_notifications");

      const createdCount = result.recordset?.[0]?.notifications_created ?? 0;

      return res.status(200).json({
        success: true,
        data: {
          notifications_created: createdCount,
        },
      });
    } catch (err) {
      console.error("POST /api/tasks/alerts/generate error:", err.message);
      const mapped = mapSqlError(err, "Không thể tạo thông báo cảnh báo hạn.");
      return res.status(mapped.status).json({
        success: false,
        error: {
          code: mapped.code,
          ...(mapped.sqlError ? { sql_error: mapped.sqlError } : {}),
          message: mapped.message,
        },
      });
    }
  });

  return router;
}

module.exports = createTaskMonitoringRouter;
