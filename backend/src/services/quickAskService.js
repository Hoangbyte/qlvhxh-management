/**
 * 3.4 – Hỏi tình hình theo dữ liệu và quyền truy cập.
 * Nguyên tắc (kế hoạch dòng 57, 67):
 *   * chỉ trả lời từ dữ liệu hệ thống, qua đúng các hàm / thủ tục lọc quyền đang dùng ở các màn hình
 *     (fn_visible_tasks, fn_waiting_documents, danh sách chờ ký, fn_visible_meetings ...);
 *   * luôn nêu phạm vi (toàn phòng / của riêng bạn), bộ lọc và thời điểm lấy dữ liệu;
 *   * không suy đoán pháp lý: câu hỏi về luật, nghị định ... được từ chối lịch sự.
 * Quyền: F23_QUICK_ASK (lãnh đạo: toàn phòng; chuyên viên: dữ liệu của mình).
 */
const { sql, getPool } = require("../config/db");
const { AppError } = require("../utils/apiResponse");
const { formatDateOnly } = require("../utils/workflowHelpers");
const { parseQuestion } = require("../utils/quickAskParser");
const sprint1Service = require("./sprint1Service");

const FIELD_NAMES = {
  1: "Nội vụ",
  2: "Y tế",
  3: "Giáo dục",
  4: "Văn hóa – Xã hội",
  5: "Khoa học và Công nghệ",
  6: "Dân tộc – Tôn giáo",
};

const EXAMPLES = [
  "Việc nào đang quá hạn?",
  "Việc nào sắp đến hạn?",
  "Hồ sơ nào đang chờ ký?",
  "Hồ sơ nào đang chờ tôi xử lý?",
  "Tiến độ từng lĩnh vực?",
  "Lĩnh vực Y tế có việc nào quá hạn?",
  "Lịch họp tuần này?",
  "Có đề xuất gia hạn nào đang chờ?",
];

function fmtDate(value) {
  const d = formatDateOnly(value);
  if (!d) return "";
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
}

async function getContext(pool, userId, roleId) {
  const res = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .query(`
      SELECT c.role_code, c.role_level, c.role_name,
             dbo.fn_has_permission(@user_id, @role_id, 'F23_QUICK_ASK', 'X') AS can_ask,
             dbo.fn_has_permission(@user_id, @role_id, 'F08_PENDING_APPROVAL', 'X') AS can_sign,
             dbo.fn_has_permission(@user_id, @role_id, 'F19_EXTENSION_DECIDE', 'D') AS can_decide_ext,
             SYSDATETIME() AS as_of
      FROM dbo.fn_user_context(@user_id, @role_id) c;
    `);
  return res.recordset?.[0] || null;
}

async function taskQuery(pool, userId, roleId, { where, fieldId, limit = 10 }) {
  const res = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("field_id", sql.Int, fieldId)
    .input("limit", sql.Int, limit)
    .query(`
      DECLARE @t DATE = CAST(SYSDATETIME() AS DATE);
      SELECT COUNT(*) AS total FROM dbo.fn_visible_tasks(@user_id, @role_id, @t) vt
      WHERE ${where} AND (@field_id IS NULL OR vt.field_id = @field_id);
      SELECT TOP (@limit) vt.task_id, vt.task_code, vt.title, vt.assignee_name, vt.field_name, vt.due_date,
             vt.working_days_left, vt.progress_percent, vt.deadline_state
      FROM dbo.fn_visible_tasks(@user_id, @role_id, @t) vt
      WHERE ${where} AND (@field_id IS NULL OR vt.field_id = @field_id)
      ORDER BY vt.due_date ASC, vt.task_id;
    `);
  const [countRows = [], rows = []] = res.recordsets || [];
  return { total: Number(countRows[0]?.total || 0), rows };
}

function scopeText(ctx) {
  return ctx.role_level === "LEADER" ? "toàn phòng" : "của riêng bạn";
}

async function answer({ auth, question }) {
  if (typeof question !== "string" || question.trim().length === 0) {
    throw new AppError(400, "BAD_REQUEST", "Vui lòng nhập câu hỏi.", 50400);
  }
  if (question.length > 300) {
    throw new AppError(400, "BAD_REQUEST", "Câu hỏi tối đa 300 ký tự.", 50400);
  }
  const userId = auth.user.user_id;
  const roleId = auth.active_role.role_id;
  const pool = await getPool();
  const ctx = await getContext(pool, userId, roleId);
  if (!ctx || !ctx.can_ask) {
    throw new AppError(403, "FORBIDDEN", "Vai trò hiện tại không dùng được ô Hỏi tình hình.", 50403);
  }

  const parsed = parseQuestion(question);
  const fieldText = parsed.fieldId ? ` · Lĩnh vực: ${FIELD_NAMES[parsed.fieldId]}` : "";
  const base = {
    intent: parsed.intent,
    question: question.trim(),
    as_of: ctx.as_of,
    scope: scopeText(ctx),
    filters: "",
    answer: "",
    items: [],
    link: null,
    examples: [],
  };

  switch (parsed.intent) {
    case "OUT_OF_SCOPE":
      return {
        ...base,
        answer:
          "Ô Hỏi tình hình chỉ trả lời từ số liệu công việc, hồ sơ, lịch họp có trong hệ thống. " +
          "Câu hỏi về quy định pháp luật cần tra cứu văn bản gốc hoặc hỏi bộ phận pháp chế, hệ thống không suy đoán.",
        examples: EXAMPLES.slice(0, 4),
      };

    case "OVERDUE_TASKS":
    case "DUE_SOON_TASKS": {
      const overdue = parsed.intent === "OVERDUE_TASKS";
      const r = await taskQuery(pool, userId, roleId, {
        where: overdue ? "vt.deadline_state = 'OVERDUE'" : "vt.deadline_state = 'DUE_SOON'",
        fieldId: parsed.fieldId,
      });
      const label = overdue ? "quá hạn" : "sắp đến hạn";
      return {
        ...base,
        filters: `Nhiệm vụ ${label} (chưa hoàn thành)${fieldText}`,
        answer:
          r.total === 0
            ? `Không có việc nào ${label} (${scopeText(ctx)}).`
            : `Có ${r.total} việc ${label} (${scopeText(ctx)}).` +
              (r.total > r.rows.length ? ` Hiển thị ${r.rows.length} việc có hạn sớm nhất.` : ""),
        items: r.rows.map((t) => ({
          type: "TASK",
          id: t.task_id,
          title: `${t.task_code} – ${t.title}`,
          detail: `${t.assignee_name} · ${t.field_name} · hạn ${fmtDate(t.due_date)}` +
            (overdue ? "" : ` · còn ${t.working_days_left} ngày làm việc`) + ` · ${t.progress_percent}%`,
        })),
        link: { view: "tracking", deadline: overdue ? "OVERDUE" : "DUE_SOON" },
      };
    }

    case "MY_TASKS": {
      const r = await taskQuery(pool, userId, roleId, {
        where: "vt.status IN ('NEW','IN_PROGRESS') AND vt.is_mine = 1",
        fieldId: parsed.fieldId,
      });
      return {
        ...base,
        scope: "của riêng bạn",
        filters: `Nhiệm vụ giao cho bạn, chưa hoàn thành${fieldText}`,
        answer: r.total === 0 ? "Bạn không còn việc nào đang mở." : `Bạn còn ${r.total} việc chưa hoàn thành.`,
        items: r.rows.map((t) => ({
          type: "TASK",
          id: t.task_id,
          title: `${t.task_code} – ${t.title}`,
          detail: `hạn ${fmtDate(t.due_date)} · ${t.progress_percent}%` +
            (t.deadline_state === "OVERDUE" ? " · QUÁ HẠN" : t.deadline_state === "DUE_SOON" ? " · sắp hạn" : ""),
        })),
        link: { view: "mine" },
      };
    }

    case "FIELD_PROGRESS": {
      const res = await pool
        .request()
        .input("user_id", sql.Int, userId)
        .input("role_id", sql.Int, roleId)
        .input("field_id", sql.Int, parsed.fieldId)
        .query(`
          DECLARE @t DATE = CAST(SYSDATETIME() AS DATE);
          SELECT vt.field_id, vt.field_name,
                 SUM(CASE WHEN vt.status IN ('NEW','IN_PROGRESS') THEN 1 ELSE 0 END) AS open_tasks,
                 SUM(CASE WHEN vt.deadline_state = 'OVERDUE' THEN 1 ELSE 0 END) AS overdue,
                 SUM(CASE WHEN vt.deadline_state = 'DUE_SOON' THEN 1 ELSE 0 END) AS due_soon,
                 SUM(CASE WHEN vt.status = 'DONE' THEN 1 ELSE 0 END) AS done,
                 CAST(AVG(CASE WHEN vt.status IN ('NEW','IN_PROGRESS') THEN CAST(vt.progress_percent AS DECIMAL(5,1)) END) AS DECIMAL(5,1)) AS avg_progress
          FROM dbo.fn_visible_tasks(@user_id, @role_id, @t) vt
          WHERE vt.status <> 'CANCELLED' AND (@field_id IS NULL OR vt.field_id = @field_id)
          GROUP BY vt.field_id, vt.field_name
          ORDER BY vt.field_id;
        `);
      const rows = res.recordset || [];
      const sum = (k) => rows.reduce((s, r) => s + Number(r[k] || 0), 0);
      return {
        ...base,
        filters: `Nhiệm vụ không tính việc đã hủy${fieldText}`,
        answer: rows.length
          ? `${rows.length} lĩnh vực: ${sum("open_tasks")} việc đang mở, trong đó ${sum("overdue")} quá hạn, ` +
            `${sum("due_soon")} sắp hạn; đã hoàn thành ${sum("done")} việc.`
          : "Không có nhiệm vụ nào trong phạm vi bạn được xem.",
        items: rows.map((r) => ({
          type: "FIELD",
          id: r.field_id,
          title: r.field_name,
          detail: `${r.open_tasks} đang mở · ${r.overdue} quá hạn · ${r.due_soon} sắp hạn · ${r.done} đã xong` +
            (r.avg_progress === null ? "" : ` · tiến độ TB ${Number(r.avg_progress)}%`),
        })),
        link: { view: "tracking" },
      };
    }

    case "PENDING_SIGN": {
      if (!ctx.can_sign) {
        return {
          ...base,
          filters: "Hồ sơ chờ ký",
          answer: "Vai trò hiện tại không có quyền ký duyệt nên không có hồ sơ chờ bạn ký. " +
            "Dự thảo bạn đã trình có thể xem ở trang Văn bản đi.",
          link: { view: "outgoing" },
        };
      }
      const r = await sprint1Service.listPendingSignatures({ auth, page: "1", pageSize: "10" });
      return {
        ...base,
        filters: "Hồ sơ đang chờ bạn ký / duyệt (gồm theo ủy quyền hợp lệ)",
        answer: r.meta.total_rows === 0 ? "Không có hồ sơ nào chờ bạn ký." : `Có ${r.meta.total_rows} hồ sơ chờ bạn ký.`,
        items: r.items.map((a) => ({
          type: "DOCUMENT",
          id: a.document_id,
          title: `${a.reference} – ${a.summary}`,
          detail: `Trình bởi ${a.submitted_by_name || "—"}`,
        })),
        link: { view: "appr" },
      };
    }

    case "WAITING_DOCS": {
      const r = await sprint1Service.listWaitingDocuments({ auth, page: "1", pageSize: "10" });
      return {
        ...base,
        scope: "của riêng bạn",
        filters: "Hồ sơ đang chờ bạn xử lý (xử lý chính, phối hợp, dự thảo bị trả lại, văn bản chờ vào sổ)",
        answer: r.meta.total_rows === 0 ? "Không có hồ sơ nào chờ bạn xử lý." : `Có ${r.meta.total_rows} hồ sơ chờ bạn xử lý.`,
        items: r.items.map((d) => ({
          type: "DOCUMENT",
          id: d.document_id,
          title: `${d.reference} – ${d.summary}`,
          detail: `${d.reason}${d.due_date ? ` · hạn ${fmtDate(d.due_date)}` : ""}`,
        })),
        link: { view: "docs" },
      };
    }

    case "DIRECTION_DOCS": {
      if (ctx.role_level !== "LEADER") {
        return { ...base, filters: "Văn bản cần chỉ đạo", answer: "Chỉ lãnh đạo nhận văn bản cần cho ý kiến chỉ đạo." };
      }
      const r = await sprint1Service.listDirectionDocuments({ auth, page: "1", pageSize: "10" });
      return {
        ...base,
        filters: "Văn bản đang chờ bạn cho ý kiến chỉ đạo",
        answer: r.meta.total_rows === 0 ? "Không có văn bản nào chờ chỉ đạo." : `Có ${r.meta.total_rows} văn bản chờ bạn chỉ đạo.`,
        items: r.items.map((d) => ({
          type: "DOCUMENT",
          id: d.document_id,
          title: `${d.reference} – ${d.summary}`,
          detail: `Chuyển từ ${d.from_user_name}${d.due_date ? ` · hạn ${fmtDate(d.due_date)}` : ""}`,
        })),
        link: { view: "docs", k: "dir" },
      };
    }

    case "INCOMING_UNREGISTERED": {
      const res = await pool
        .request()
        .input("user_id", sql.Int, userId)
        .input("role_id", sql.Int, roleId)
        .query(`
          SELECT d.document_id, d.symbol, d.summary, d.received_at
          FROM dbo.documents d
          JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
          WHERE d.direction = 'IN' AND d.status = 'RECEIVED'
          ORDER BY d.received_at;
        `);
      const rows = res.recordset || [];
      return {
        ...base,
        filters: "Văn bản đến đã tiếp nhận nhưng chưa vào sổ (trong phạm vi bạn được xem)",
        answer: rows.length ? `Có ${rows.length} văn bản đến chưa vào sổ.` : "Không có văn bản đến nào chưa vào sổ.",
        items: rows.slice(0, 10).map((d) => ({
          type: "DOCUMENT",
          id: d.document_id,
          title: `${d.symbol || "Chưa có số"} – ${d.summary}`,
          detail: `nhận ${fmtDate(d.received_at)}`,
        })),
        link: { view: "incoming" },
      };
    }

    case "MEETINGS": {
      const res = await pool
        .request()
        .input("user_id", sql.Int, userId)
        .input("role_id", sql.Int, roleId)
        .query(`
          SELECT TOP (10) m.meeting_id, m.title, m.start_at, m.location, chair.full_name AS chair_name
          FROM dbo.fn_visible_meetings(@user_id, @role_id) v
          JOIN dbo.meetings m ON m.meeting_id = v.meeting_id
          LEFT JOIN dbo.users chair ON chair.user_id = m.chaired_by
          WHERE m.status = 'SCHEDULED' AND m.start_at >= CAST(SYSDATETIME() AS DATE)
            AND m.start_at < DATEADD(DAY, 8, CAST(SYSDATETIME() AS DATE))
          ORDER BY m.start_at;
        `);
      const rows = res.recordset || [];
      return {
        ...base,
        filters: "Cuộc họp chưa diễn ra trong 7 ngày tới mà bạn được xem / được mời",
        answer: rows.length ? `Có ${rows.length} cuộc họp trong 7 ngày tới.` : "Không có cuộc họp nào trong 7 ngày tới.",
        items: rows.map((m) => {
          const t = new Date(m.start_at).toISOString();
          return {
            type: "MEETING",
            id: m.meeting_id,
            title: m.title,
            detail: `${t.slice(11, 16)} ${fmtDate(t)}${m.location ? ` · ${m.location}` : ""}` +
              (m.chair_name ? ` · chủ trì: ${m.chair_name}` : ""),
          };
        }),
        link: { view: "meetings" },
      };
    }

    case "EXTENSIONS": {
      const res = await pool
        .request()
        .input("user_id", sql.Int, userId)
        .input("role_id", sql.Int, roleId)
        .input("can_decide", sql.Bit, Boolean(ctx.can_decide_ext))
        .query(`
          DECLARE @t DATE = CAST(SYSDATETIME() AS DATE);
          SELECT e.request_id, e.task_id, vt.task_code, vt.title, u.full_name AS requested_by_name,
                 e.proposed_due_date, e.reason
          FROM dbo.extension_requests e
          JOIN dbo.fn_visible_tasks(@user_id, @role_id, @t) vt ON vt.task_id = e.task_id
          JOIN dbo.users u ON u.user_id = e.requested_by
          WHERE e.status = 'PENDING' AND (@can_decide = 1 OR e.requested_by = @user_id)
          ORDER BY e.request_id;
        `);
      const rows = res.recordset || [];
      return {
        ...base,
        filters: ctx.can_decide_ext ? "Đề xuất gia hạn đang chờ duyệt" : "Đề xuất gia hạn bạn đã gửi, đang chờ duyệt",
        answer: rows.length ? `Có ${rows.length} đề xuất gia hạn đang chờ.` : "Không có đề xuất gia hạn nào đang chờ.",
        items: rows.slice(0, 10).map((e) => ({
          type: "TASK",
          id: e.task_id,
          title: `${e.task_code} – ${e.title}`,
          detail: `${e.requested_by_name} xin gia hạn đến ${fmtDate(e.proposed_due_date)}`,
        })),
        link: { view: "extensions" },
      };
    }

    default:
      return {
        ...base,
        answer: "Chưa hiểu câu hỏi. Ô Hỏi tình hình trả lời về việc quá hạn / sắp hạn, hồ sơ chờ ký, " +
          "hồ sơ chờ xử lý, tiến độ theo lĩnh vực, lịch họp và đề xuất gia hạn. Thử một trong các câu sau:",
        examples: EXAMPLES,
      };
  }
}

module.exports = { answer, EXAMPLES };
