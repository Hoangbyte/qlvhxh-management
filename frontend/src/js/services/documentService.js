/**
 * 2.1.4 / 2.2.3 – Dịch vụ văn bản gọi API thật (thay cho dữ liệu demo DOCUMENTS_STORE cũ).
 *
 *   GET  /api/documents/lookups              danh mục loại văn bản, cơ quan ban hành, lĩnh vực
 *   GET  /api/documents/books                sổ văn bản
 *   GET  /api/documents                      tra cứu (lọc theo quyền xem ở CSDL)
 *   GET  /api/documents/:id                  chi tiết (404 nếu không tồn tại hoặc ngoài quyền)
 *   POST /api/documents/incoming             tiếp nhận văn bản đến
 *   PUT  /api/documents/incoming/:id         sửa / hiệu chỉnh văn bản đến
 *   POST /api/documents/incoming/:id/register  vào sổ văn bản đến
 *   POST /api/documents/outgoing/drafts      soạn dự thảo
 *   POST /api/documents/outgoing/:id/submit  trình ký
 *   POST /api/documents/outgoing/:id/issue   Văn thư cấp số & phát hành
 *   GET|POST /api/documents/:id/attachments  tệp đính kèm
 *
 * Quyền thao tác do backend quyết định; giao diện chỉ ẩn/hiện nút theo danh sách quyền
 * trong phiên đăng nhập (store.permissions) để người dùng không bấm vào nút chắc chắn bị 403.
 */
import { API_BASE_URL } from "../config/constants.js";
import { ApiError, apiRequest } from "./api.js";
import { store } from "../state/store.js";

const SECRET_LEVELS = new Set(["CONFIDENTIAL", "SECRET", "TOP_SECRET"]);

let lookupsCache = null;
let booksCache = [];

function trimDirection(value) {
  return typeof value === "string" ? value.trim() : value;
}

function makeRequestKey(prefix) {
  const rand =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${rand}`.slice(0, 64);
}

function cleanPayload(obj) {
  const out = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || value === null) continue;
    if (typeof value === "string" && value.trim() === "") continue;
    out[key] = typeof value === "string" ? value.trim() : value;
  }
  return out;
}

/** Chuẩn hóa một dòng văn bản từ API về dạng các trang đang dùng. */
export function normalizeDocument(doc) {
  if (!doc) return doc;
  const securityLevel = doc.security_level || "NORMAL";
  const bookNumber = doc.book_number ?? null;
  return {
    ...doc,
    direction: trimDirection(doc.direction),
    org: doc.org_name ?? doc.issuing_org_name ?? null,
    is_secret: SECRET_LEVELS.has(securityLevel),
    is_restricted: securityLevel === "RESTRICTED",
    formatted_book_number: bookNumber ? String(bookNumber).padStart(2, "0") : "",
    display_symbol: doc.symbol || doc.reference || (bookNumber ? `Số ${bookNumber}` : "Chưa có số"),
  };
}

/* ----------------------------- Danh mục ----------------------------- */

export async function loadDocumentLookups({ force = false } = {}) {
  if (lookupsCache && !force) return lookupsCache;
  const { data } = await apiRequest("/api/documents/lookups", { auth: true });
  lookupsCache = {
    doc_types: data.doc_types || [],
    organizations: data.organizations || [],
    fields: data.fields || [],
  };
  return lookupsCache;
}

export function getDocumentTypes() {
  return lookupsCache?.doc_types || [];
}

export function getIssuingOrgs() {
  return (lookupsCache?.organizations || []).filter((o) => o.org_type !== "INTERNAL");
}

export function getLookupFields() {
  return lookupsCache?.fields || [];
}

export async function fetchDocumentBooks({ direction, year } = {}) {
  const params = new URLSearchParams();
  if (direction) params.set("direction", direction);
  if (year) params.set("book_year", String(year));
  const qs = params.toString();
  const { data } = await apiRequest(`/api/documents/books${qs ? `?${qs}` : ""}`, { auth: true });
  booksCache = (data || []).map((b) => ({ ...b, direction: trimDirection(b.direction) }));
  return booksCache;
}

export function getDocumentBooks() {
  return booksCache;
}

export function clearDocumentCaches() {
  lookupsCache = null;
  booksCache = [];
}

/* ----------------------------- Tra cứu ----------------------------- */

/**
 * query: { direction, bookId, year, docTypeId, fieldId, urgency, status, fromDate, toDate, keyword, page, pageSize }
 */
export async function searchDocuments(query = {}) {
  const map = {
    direction: "direction",
    bookId: "book_id",
    year: "year",
    docTypeId: "doc_type_id",
    fieldId: "field_id",
    orgId: "org_id",
    urgency: "urgency",
    status: "status",
    fromDate: "date_from",
    toDate: "date_to",
    keyword: "keyword",
    page: "page",
    pageSize: "page_size",
  };
  const params = new URLSearchParams();
  for (const [key, apiKey] of Object.entries(map)) {
    const value = query[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      params.set(apiKey, String(value).trim());
    }
  }
  if (!params.has("page_size")) params.set("page_size", "100");
  const { data, meta } = await apiRequest(`/api/documents?${params.toString()}`, { auth: true });
  return {
    items: (data || []).map(normalizeDocument),
    total: Number(meta?.total_rows ?? (data || []).length),
  };
}

export async function fetchDocumentDetail(documentId) {
  const { data } = await apiRequest(`/api/documents/${Number(documentId)}`, { auth: true });
  return normalizeDocument(data);
}

/* ----------------------------- Văn bản đến (2.1.3 / 2.1.4) ----------------------------- */

/**
 * Tiếp nhận văn bản đến từ dữ liệu biểu mẫu. Trả về { document_id, status, book_number, is_duplicate }.
 */
export async function receiveIncomingDocument(form) {
  const body = cleanPayload({
    issuing_org_id: form.issuing_org_id ? Number(form.issuing_org_id) : undefined,
    symbol: form.symbol,
    issued_date: form.issued_date,
    doc_type_id: form.doc_type_id ? Number(form.doc_type_id) : undefined,
    field_id: form.field_id ? Number(form.field_id) : undefined,
    urgency: form.urgency,
    access_class: form.access_class,
    state_secret_level: form.state_secret_level,
    due_date: form.due_date,
    summary: form.summary,
    signer_name: form.signer_name,
    received_via: form.received_via,
    page_count: form.page_count ? Number(form.page_count) : undefined,
    copy_count: form.copy_count ? Number(form.copy_count) : undefined,
    note: form.note,
    verification_note: form.verification_note,
  });
  if (form.register_now) {
    body.register = true;
    body.request_key = makeRequestKey("recv");
  }
  if (form.add_receipt_if_duplicate) body.add_receipt_if_duplicate = true;

  const { data } = await apiRequest("/api/documents/incoming", {
    auth: true,
    method: "POST",
    body: JSON.stringify(body),
  });
  return data;
}

/** Vào sổ văn bản đến; book_id bỏ trống thì CSDL tự chọn sổ đến (thường / mật) của năm nhận. */
export async function registerIncomingDocument(documentId, { bookId, requestKey } = {}) {
  const { data } = await apiRequest(`/api/documents/incoming/${Number(documentId)}/register`, {
    auth: true,
    method: "POST",
    body: JSON.stringify(
      cleanPayload({
        book_id: bookId ? Number(bookId) : undefined,
        request_key: requestKey || makeRequestKey(`reg${documentId}`),
      }),
    ),
  });
  return data;
}

/** Sửa / hiệu chỉnh văn bản đến (đã vào sổ thì bắt buộc reason, trường định danh bị khóa). */
export async function updateIncomingDocument(documentId, form) {
  const body = cleanPayload({
    summary: form.summary,
    urgency: form.urgency,
    due_date: form.due_date,
    field_id: form.field_id ? Number(form.field_id) : undefined,
    note: form.note,
    reason: form.reason,
    row_ver: form.row_ver,
  });
  const { data } = await apiRequest(`/api/documents/incoming/${Number(documentId)}`, {
    auth: true,
    method: "PUT",
    body: JSON.stringify(body),
  });
  return data;
}

/* ----------------------------- Văn bản đi (2.2.2 / 2.2.3) ----------------------------- */

export async function createOutgoingDraft(form) {
  const { data } = await apiRequest("/api/documents/outgoing/drafts", {
    auth: true,
    method: "POST",
    body: JSON.stringify(
      cleanPayload({
        doc_type_id: form.doc_type_id ? Number(form.doc_type_id) : undefined,
        field_id: form.field_id ? Number(form.field_id) : undefined,
        summary: form.summary,
        urgency: form.urgency,
        security_level: form.security_level,
        change_note: form.change_note || "Bản dự thảo đầu tiên",
      }),
    ),
  });
  return data;
}

export async function submitOutgoingDocument(documentId, approverUserId) {
  const { data } = await apiRequest(`/api/documents/outgoing/${Number(documentId)}/submit`, {
    auth: true,
    method: "POST",
    body: JSON.stringify({ approver_user_id: Number(approverUserId) }),
  });
  return data;
}

/** Văn thư cấp số và phát hành; số và ký hiệu do CSDL tự sinh. */
export async function issueOutgoingDocument(documentId, { bookId } = {}) {
  const { data } = await apiRequest(`/api/documents/outgoing/${Number(documentId)}/issue`, {
    auth: true,
    method: "POST",
    body: JSON.stringify(cleanPayload({ book_id: bookId ? Number(bookId) : undefined })),
  });
  return data;
}

/* ----------------------------- Tệp đính kèm (2.1.5) ----------------------------- */

export async function uploadAttachment(documentId, file, { kind = "ATTACH" } = {}) {
  if (!file) return null;
  const params = new URLSearchParams({ filename: file.name, attachment_kind: kind });
  let response;
  try {
    response = await fetch(
      `${API_BASE_URL}/api/documents/${Number(documentId)}/attachments?${params.toString()}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${store.sessionId}`,
          "Content-Type": "application/octet-stream",
        },
        body: file,
      },
    );
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Không thể kết nối tới máy chủ để tải tệp lên.");
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    throw new ApiError(
      response.status,
      payload?.error?.code || "API_ERROR",
      payload?.error?.message || `Tải tệp lên thất bại (HTTP ${response.status}).`,
      payload?.error?.sql_error,
    );
  }
  return payload.data;
}

export async function downloadAttachment(documentId, attachment) {
  let response;
  try {
    response = await fetch(
      `${API_BASE_URL}/api/documents/${Number(documentId)}/attachments/${Number(attachment.attachment_id)}`,
      { headers: { Authorization: `Bearer ${store.sessionId}` } },
    );
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Không thể kết nối tới máy chủ để tải tệp.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      payload?.error?.code || "API_ERROR",
      payload?.error?.message || `Không tải được tệp (HTTP ${response.status}).`,
    );
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = attachment.original_name || "tep-dinh-kem";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
