import { parseDateOnly } from "../utils/date.js";
import { apiRequest } from "./api.js";

export function mapTaskFromApi(t) {
  return {
    id: t.task_id,
    code: t.task_code,
    title: t.title,
    f: t.field_id,
    fieldName: t.field_name,
    by: t.assigned_by,
    byName: t.assigned_by_name,
    to: t.assignee_id,
    assigneeName: t.assignee_name,
    pri: t.priority,
    start: parseDateOnly(t.start_date),
    due: parseDateOnly(t.due_date),
    originalDue: parseDateOnly(t.original_due_date),
    st: t.status,
    pr: Number(t.progress_percent ?? 0),
    desc: t.description || "",
    files: (t.attachments || []).map((a) => a.original_name),
    hist: (t.updates || []).map((h) => ({
      id: h.update_id,
      from: h.old_status,
      to: h.new_status,
      pr: h.progress_percent,
      note: h.note,
      who: h.updated_by_name,
      at: new Date(h.created_at),
    })),
    extensionRequests: t.extension_requests || [],
    rowVer: t.row_ver,
    resultNote: t.result_note,
    deadline_state: t.deadline_state,
    deadline_label: t.deadline_label,
    working_days_left: t.working_days_left,
    is_mine: Boolean(t.is_mine),
    is_done_late: Boolean(t.is_done_late),
    was_extended: Boolean(t.was_extended),
  };
}

export async function checkBackendHealth() {
  const { data } = await apiRequest("/api/health");
  return data;
}

export async function fetchTasks({
  scope = "mine",
  deadlineState = "",
  status = "",
  fieldId = "",
  keyword = "",
  page = 1,
  pageSize = 50,
} = {}) {
  const params = new URLSearchParams();
  params.set("scope", scope);
  params.set("page", String(page));
  params.set("page_size", String(pageSize));
  if (deadlineState) params.set("deadline_state", deadlineState);
  if (status) params.set("status", status);
  if (fieldId) params.set("field_id", String(fieldId));
  if (keyword) params.set("keyword", keyword);

  const { data, meta } = await apiRequest(`/api/tasks?${params.toString()}`, {
    auth: true,
  });

  return {
    items: (data.items || []).map(mapTaskFromApi),
    summary: data.summary || {
      total: 0,
      overdue: 0,
      due_soon: 0,
      on_track: 0,
      done: 0,
      cancelled: 0,
      due_soon_working_days: 2,
    },
    meta,
  };
}

export async function fetchTaskDetail(taskId) {
  const { data } = await apiRequest(`/api/tasks/${encodeURIComponent(taskId)}`, {
    auth: true,
  });
  return mapTaskFromApi(data);
}

export async function patchTaskProgress(taskId, { newStatus, progressPercent, note, rowVer, lateReason }) {
  const { data } = await apiRequest(`/api/tasks/${encodeURIComponent(taskId)}/progress`, {
    method: "PATCH",
    auth: true,
    body: JSON.stringify({
      new_status: newStatus,
      progress_percent: progressPercent,
      note: note || null,
      row_ver: rowVer,
      // bổ sung: việc quá hạn phải ghi lý do chậm và biện pháp khắc phục
      late_reason: lateReason || null,
    }),
  });
  return mapTaskFromApi(data);
}
