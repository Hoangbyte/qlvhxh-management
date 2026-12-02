import { apiRequest } from "./api.js";

function toQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") {
      qs.set(k, String(v));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export async function fetchApprovals({
  status = "PENDING",
  fieldId,
  urgency,
  keyword,
  page = 1,
  pageSize = 50,
} = {}) {
  const { data } = await apiRequest(
    `/api/approvals${toQuery({
      status,
      field_id: fieldId,
      urgency,
      keyword,
      page,
      page_size: pageSize,
    })}`,
    { auth: true },
  );
  return data;
}

export async function decideApproval(approvalId, { decision, note, forwardTo, rowVer }) {
  const { data } = await apiRequest(`/api/approvals/${encodeURIComponent(approvalId)}/decide`, {
    method: "POST",
    auth: true,
    body: JSON.stringify({
      decision,
      note: note || null,
      forward_to: forwardTo ?? null,
      row_ver: rowVer || null,
    }),
  });
  return data;
}

export async function fetchDirections({
  status = "PENDING",
  fieldId,
  urgency,
  keyword,
  page = 1,
  pageSize = 50,
} = {}) {
  const { data } = await apiRequest(
    `/api/directions${toQuery({
      status,
      field_id: fieldId,
      urgency,
      keyword,
      page,
      page_size: pageSize,
    })}`,
    { auth: true },
  );
  return data;
}

export async function fetchDirectionRecipients(fieldId) {
  const { data } = await apiRequest(
    `/api/directions/recipients${toQuery({ field_id: fieldId })}`,
    { auth: true },
  );
  return Array.isArray(data) ? data : [];
}

export async function directFromQueue(
  handlingId,
  { toUserId, handlingType = "MAIN", instruction, dueDate, rowVer },
) {
  const { data } = await apiRequest(`/api/directions/${encodeURIComponent(handlingId)}/direct`, {
    method: "POST",
    auth: true,
    body: JSON.stringify({
      to_user_id: Number(toUserId),
      handling_type: handlingType,
      instruction: instruction || null,
      due_date: dueDate || null,
      row_ver: rowVer || null,
    }),
  });
  return data;
}

export async function fetchExtensions({
  scope,
  status,
  fieldId,
  page = 1,
  pageSize = 50,
} = {}) {
  const { data } = await apiRequest(
    `/api/extensions${toQuery({
      scope,
      status,
      field_id: fieldId,
      page,
      page_size: pageSize,
    })}`,
    { auth: true },
  );
  return data;
}

export async function createExtensionRequest({ taskId, proposedDueDate, reason }) {
  const { data } = await apiRequest("/api/extensions", {
    method: "POST",
    auth: true,
    body: JSON.stringify({
      task_id: Number(taskId),
      proposed_due_date: proposedDueDate,
      reason,
    }),
  });
  return data;
}

export async function decideExtension(requestId, { decision, note, rowVer }) {
  const { data } = await apiRequest(`/api/extensions/${encodeURIComponent(requestId)}/decide`, {
    method: "POST",
    auth: true,
    body: JSON.stringify({
      decision,
      note: note || null,
      row_ver: rowVer || null,
    }),
  });
  return data;
}