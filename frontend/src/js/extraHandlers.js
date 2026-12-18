/**
 * Tải dữ liệu và xử lý sự kiện cho phần bổ sung (vòng đời nhiệm vụ, tài khoản, quản trị, soạn thảo NĐ 30).
 * main.js gọi createExtraHandlers(ctx) và chuyển các action / form chưa xử lý sang đây.
 */
import { store, isLeader } from "./state/store.js";
import { loadDocumentLookups } from "./services/documentService.js";
import {
  acceptTask,
  changePassword,
  checkDraftFormat,
  createAdminUser,
  createDraftDocument,
  createSubtask,
  evaluateTaskResult,
  exportDraftDocx,
  exportSavedDraftDocx,
  fetchAdminUsers,
  fetchAuditLogs,
  fetchDemoInfo,
  fetchDraftDocument,
  fetchDocumentSends,
  sendDocumentDown,
  fetchMyQueue,
  fetchTaskLifecycle,
  fetchTemplates,
  resetAdminPassword,
  resetDemoData,
  returnTask,
  saveDraftDocument,
  setAdminUserActive,
  submitTaskResult,
} from "./services/extraService.js";
import { renderDraftPreview, setDraftField } from "./pages/draftingPage.js";
import { hasPermission } from "./state/store.js";
import { toast } from "./utils/dom.js";

export function createExtraHandlers(ctx) {
  const { renderApp, navigate, openDetail, runDocAction, refreshSession, forceLogout, ensureAssignees } = ctx;

  /* ------------------------------- Tải dữ liệu ------------------------------- */
  async function loadTaskLifecycle(id) {
    try {
      store.taskLifecycle = await fetchTaskLifecycle(id);
    } catch {
      store.taskLifecycle = null;
    }
  }

  async function loadMyQueue() {
    if (!isLeader()) {
      store.myQueue = null;
      return;
    }
    try {
      store.myQueue = await fetchMyQueue();
      if (store.view === "mine") renderApp();
    } catch {
      store.myQueue = null;
    }
  }

  async function loadAdmin() {
    const a = store.admin;
    if (!a.tab || (a.tab === "users" && !hasPermission("F26_ACCOUNT_ADMIN", "X"))) {
      a.tab = hasPermission("F26_ACCOUNT_ADMIN", "X") ? "users" : "audit";
    }
    a.error = "";
    if (a.tab === "users") {
      a.loading = true;
      renderApp();
      try {
        const data = await fetchAdminUsers();
        a.users = data.users || [];
        a.roles = data.roles || [];
        a.fields = data.fields || [];
      } catch (error) {
        a.error = error.message;
      } finally {
        a.loading = false;
      }
    } else if (a.tab === "audit") {
      await loadAudit();
      return;
    } else if (a.tab === "demo") {
      a.demo = null;
      renderApp();
      try {
        a.demo = await fetchDemoInfo();
      } catch (error) {
        a.error = error.message;
        a.demo = { available: false };
      }
    }
    if (store.view === "admin") renderApp();
  }

  async function loadAudit() {
    const au = store.admin.audit;
    au.loading = true;
    renderApp();
    try {
      const r = await fetchAuditLogs({ ...au.filters, page: au.page || 1, page_size: 50 });
      au.items = r.items || [];
      au.actions = r.actions || [];
      au.meta = r.meta;
    } catch (error) {
      store.admin.error = error.message;
    } finally {
      au.loading = false;
      if (store.view === "admin") renderApp();
    }
  }

  async function loadDrafting(params = {}) {
    const d = store.drafting;
    d.loading = !d.templates.length;
    d.error = "";
    renderApp();
    try {
      if (!d.templates.length) d.templates = await fetchTemplates();
      await loadDocumentLookups().catch(() => null);
      if (params.id) {
        const doc = await fetchDraftDocument(params.id);
        d.docId = doc.document_id;
        d.doc = doc;
        d.code = doc.template_code;
        d.content = doc.content;
        d.readOnly = !doc.can_edit;
        const [sends] = await Promise.all([fetchDocumentSends(doc.document_id).catch(() => []), ensureAssignees()]);
        d.sends = sends;
      } else if (!d.code || d.docId) {
        d.docId = null;
        d.doc = null;
        d.readOnly = false;
        d.code = "";
        d.content = null;
      }
      d.check = null;
      d.dirty = false;
    } catch (error) {
      d.error = error.message;
      store.error = error.message;
    } finally {
      d.loading = false;
      if (store.view === "drafting") renderApp();
    }
  }

  function updateDraftUi() {
    const preview = document.getElementById("draft-preview");
    if (preview) preview.innerHTML = renderDraftPreview();
  }

  function fillTodayDate() {
    const current = String(store.drafting.content?.dia_danh_ngay || "");
    const place = current.split(",")[0].trim() || "...";
    const now = new Date();
    const dd = now.getDate() < 10 ? `0${now.getDate()}` : String(now.getDate());
    const m = now.getMonth() + 1;
    const mm = m < 3 ? `0${m}` : String(m);
    setDraftField("dia_danh_ngay", `${place}, ngày ${dd} tháng ${mm} năm ${now.getFullYear()}`);
    renderApp();
  }

  async function runDraftCheck() {
    const d = store.drafting;
    try {
      d.check = await checkDraftFormat(d.code, d.content);
      renderApp();
      toast(d.check.summary.passed ? "Văn bản đạt thể thức" : `Còn ${d.check.summary.errors} lỗi thể thức`);
    } catch (error) {
      store.error = error.message;
      renderApp();
    }
  }

  /* ------------------------------- Click ------------------------------- */
  function handleClick(action, target) {
    switch (action) {
      case "task-accept":
        void runDocAction(() => acceptTask(target.dataset.id, store.taskDetail?.rowVer), "Đã nhận việc");
        return true;

      case "admin-tab":
        store.admin.tab = target.dataset.tab;
        store.error = "";
        void loadAdmin();
        return true;
      case "admin-toggle-create":
        store.admin.createOpen = !store.admin.createOpen;
        renderApp();
        return true;
      case "admin-hide-temp":
        store.admin.tempPassword = null;
        renderApp();
        return true;
      case "admin-reset-password": {
        const username = target.dataset.username;
        if (!window.confirm(`Cấp lại mật khẩu tạm cho ${username}? Mật khẩu cũ và mọi phiên đăng nhập của người này hết hiệu lực ngay.`)) return true;
        void runDocAction(async () => {
          const r = await resetAdminPassword(target.dataset.id);
          store.admin.tempPassword = { username, password: r.temp_password };
          await loadAdmin();
          return r;
        }, "Đã cấp lại mật khẩu tạm");
        return true;
      }
      case "admin-toggle-active": {
        const activate = target.dataset.active !== "1";
        let reason = null;
        if (!activate) {
          const open = Number(target.dataset.open || 0);
          reason = window.prompt(`Lý do khóa tài khoản${open ? ` (người này còn ${open} việc đang mở – nên chuyển việc trước)` : ""}:`);
          if (reason === null) return true;
        }
        void runDocAction(async () => {
          const r = await setAdminUserActive(target.dataset.id, activate, reason);
          await loadAdmin();
          return r;
        }, activate ? "Đã mở khóa tài khoản" : "Đã khóa tài khoản và đăng xuất các phiên");
        return true;
      }
      case "admin-audit-page":
        store.admin.audit.page = Math.max(1, Number(target.dataset.page) || 1);
        void loadAudit();
        return true;
      case "admin-audit-reset":
        store.admin.audit.filters = {};
        store.admin.audit.page = 1;
        void loadAudit();
        return true;
      case "admin-demo-reset":
        if (!window.confirm("Khôi phục toàn bộ dữ liệu về đầu kịch bản demo? Mọi người sẽ bị đăng xuất.")) return true;
        store.docBusy = true;
        renderApp();
        resetDemoData()
          .then((r) => {
            store.docBusy = false;
            forceLogout(`Đã khôi phục dữ liệu mẫu trong ${r.duration_ms} ms (${r.overdue_tasks} việc quá hạn, ${r.due_soon_tasks} việc sắp hạn). Vui lòng đăng nhập lại.`);
          })
          .catch((error) => {
            store.docBusy = false;
            store.error = error.message;
            renderApp();
          });
        return true;

      case "open-drafting":
        openDetail("drafting", { id: Number(target.dataset.id) });
        return true;
      case "draft-template": {
        const tpl = store.drafting.templates.find((t) => t.code === target.dataset.code);
        if (!tpl) return true;
        if (store.drafting.dirty && !window.confirm("Đổi mẫu sẽ bỏ nội dung đang soạn. Tiếp tục?")) return true;
        store.drafting.code = tpl.code;
        store.drafting.content = JSON.parse(JSON.stringify(tpl.defaults));
        store.drafting.check = null;
        store.drafting.dirty = false;
        renderApp();
        return true;
      }
      case "draft-new":
        navigate("drafting");
        return true;
      case "draft-fill-date":
        fillTodayDate();
        return true;
      case "draft-check":
        void runDraftCheck();
        return true;
      case "draft-export": {
        const d = store.drafting;
        const job = d.docId && !d.dirty ? exportSavedDraftDocx(d.docId) : exportDraftDocx(d.code, d.content);
        job.then(() => toast("Đã xuất tệp .docx")).catch((error) => {
          store.error = error.message;
          renderApp();
        });
        return true;
      }
      case "draft-save": {
        const d = store.drafting;
        void runDocAction(async () => {
          const r = await saveDraftDocument(d.docId, d.code, d.content);
          d.doc = r;
          d.content = r.content;
          d.check = r.check;
          d.dirty = false;
          return r;
        }, "Đã lưu nội dung dự thảo");
        return true;
      }
      case "draft-apply-fix": {
        const i = store.drafting.check?.issues?.[Number(target.dataset.index)];
        if (!i?.suggestion) return true;
        const c = store.drafting.content;
        if (i.field === "noi_nhan" && Array.isArray(c.noi_nhan)) {
          // gợi ý cho một dòng: thay dòng sai đầu tiên, hoặc thêm dòng Lưu
          if (i.code === "NOI_NHAN_CO_DONG_LUU") setDraftField("noi_nhan", [...c.noi_nhan.filter((l) => l.trim()), i.suggestion].join("\n"));
          else {
            const base = i.suggestion.replace(/;$/, "");
            const lines = c.noi_nhan.map((l) => (l.replace(/[.,:;]+$/, "") === base ? i.suggestion : l));
            setDraftField("noi_nhan", lines.join("\n"));
          }
        } else {
          setDraftField(i.field, i.suggestion);
        }
        void runDraftCheck();
        return true;
      }
      default:
        return false;
    }
  }

  /* ------------------------------- Form ------------------------------- */
  function handleSubmit(formType, form, event) {
    const v = Object.fromEntries(new FormData(form).entries());
    const id = form.dataset.id;
    switch (formType) {
      case "task-return":
        if (!window.confirm("Trả lại việc này cho người giao? Đã trả thì không còn trong Việc của tôi.")) return true;
        void runDocAction(() => returnTask(id, v.reason, store.taskDetail?.rowVer), "Đã trả lại việc cho người giao");
        return true;
      case "task-submit-result":
        void runDocAction(() => submitTaskResult(id, {
          result_note: v.result_note,
          evidence_note: v.evidence_note || undefined,
          reply_symbol: v.reply_symbol || undefined,
          evidence_document_id: v.evidence_document_id ? Number(v.evidence_document_id) : undefined,
          row_ver: store.taskDetail?.rowVer,
        }), (r) => (r?.status === "DONE" ? "Đã nộp kết quả – nhiệm vụ hoàn thành" : "Đã nộp kết quả, chờ người giao đánh giá"));
        return true;
      case "task-evaluate": {
        const decision = event.submitter?.value || "PASS";
        if (decision === "FAIL" && !String(v.note || "").trim()) {
          store.error = "Đánh giá Chưa đạt phải ghi nhận xét / lý do.";
          renderApp();
          return true;
        }
        void runDocAction(() => evaluateTaskResult(id, decision, v.note, store.taskDetail?.rowVer),
          decision === "PASS" ? "Đã đánh giá Đạt – nhiệm vụ hoàn thành" : "Đã trả kết quả về để làm tiếp");
        return true;
      }
      case "task-subtask":
        void runDocAction(() => createSubtask(id, {
          title: v.title, assignee_id: Number(v.assignee_id), due_date: v.due_date, description: v.description || undefined,
        }), "Đã giao việc con");
        return true;
      case "change-password":
        if (v.new_password !== v.confirm_password) {
          store.error = "Hai lần nhập mật khẩu mới không khớp.";
          renderApp();
          return true;
        }
        store.docBusy = true;
        store.error = "";
        renderApp();
        changePassword(v.current_password, v.new_password)
          .then(async () => {
            store.docBusy = false;
            await refreshSession();
            toast("Đã đổi mật khẩu. Các phiên đăng nhập khác đã bị đăng xuất.");
            navigate("today");
          })
          .catch((error) => {
            store.docBusy = false;
            store.error = error.message;
            renderApp();
          });
        return true;
      case "admin-create-user": {
        const fd = new FormData(form);
        const roleIds = fd.getAll("role_ids").map(Number);
        if (!roleIds.length) {
          store.error = "Chọn ít nhất 1 vai trò.";
          renderApp();
          return true;
        }
        void runDocAction(async () => {
          const r = await createAdminUser({
            username: v.username, full_name: v.full_name, position_title: v.position_title || undefined,
            email: v.email || undefined, phone: v.phone || undefined,
            role_ids: roleIds, default_role_id: roleIds[0], leader_field_ids: fd.getAll("leader_field_ids").map(Number),
          });
          store.admin.tempPassword = { username: r.username, password: r.temp_password };
          store.admin.createOpen = false;
          await loadAdmin();
          return r;
        }, (r) => `Đã tạo tài khoản ${r?.username || ""}`);
        return true;
      }
      case "doc-send": {
        const fd = new FormData(form);
        const toUserIds = fd.getAll("to_user_ids").map(Number);
        const purpose = fd.get("purpose") || "HANDLE";
        if (!toUserIds.length) {
          store.error = "Chọn ít nhất 1 người nhận.";
          renderApp();
          return true;
        }
        if (purpose !== "INFO" && !v.due_date) {
          store.error = "Xử lý / giao việc phải có hạn.";
          renderApp();
          return true;
        }
        const label = { INFO: "để biết", HANDLE: "xử lý", TASK: "giao việc" }[purpose];
        void runDocAction(async () => {
          const r = await sendDocumentDown(id, {
            to_user_ids: toUserIds, purpose, instruction: v.instruction || undefined,
            due_date: purpose === "INFO" ? undefined : v.due_date, task_title: v.task_title || undefined,
          });
          if (store.view === "drafting") store.drafting.sends = r.sends;
          else store.docSends = r.sends;
          return r;
        }, (r) => `Đã gửi ${label} cho ${r?.sent?.map((x) => x.to_name).join(", ") || ""}`);
        return true;
      }
      case "admin-audit-filter":
        store.admin.audit.filters = Object.fromEntries(Object.entries(v).filter(([, x]) => String(x).trim() !== ""));
        store.admin.audit.page = 1;
        void loadAudit();
        return true;
      case "draft-create": {
        const d = store.drafting;
        void runDocAction(async () => {
          const r = await createDraftDocument({ template_code: d.code, content: d.content, field_id: Number(v.field_id), urgency: v.urgency });
          d.docId = r.document_id;
          d.doc = r;
          d.content = r.content;
          d.check = r.check;
          d.dirty = false;
          d.readOnly = !r.can_edit;
          d.sends = [];
          store.params = { id: r.document_id };
          await ensureAssignees();
          return r;
        }, (r) => `Đã lưu dự thảo văn bản đi #${r?.document_id}${r?.check && !r.check.summary.passed ? ` (còn ${r.check.summary.errors} lỗi thể thức)` : ""}`);
        return true;
      }
      default:
        return false;
    }
  }

  /** Ô nhập của trang soạn thảo: cập nhật dữ liệu và chỉ vẽ lại khung xem trước. */
  function handleInput(event) {
    const el = event.target.closest?.("[data-draft-field]");
    if (!el) return false;
    setDraftField(el.dataset.draftField, el.value);
    updateDraftUi();
    return true;
  }

  return { loadTaskLifecycle, loadMyQueue, loadAdmin, loadDrafting, handleClick, handleSubmit, handleInput };
}
