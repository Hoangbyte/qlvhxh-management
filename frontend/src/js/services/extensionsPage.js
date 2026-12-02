import { decideExtension, fetchExtensions } from '../services/workflowService.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function renderExtensionsPage(arg1, arg2) {
  const container = arg1 instanceof HTMLElement ? arg1 : null;
  const ctx = container ? arg2 || {} : arg1 || {};
  const state = ctx.state || {};
  const statusFilter = state.extStatus || 'PENDING';

  let items = [];
  let loadError = '';
  try {
    const res = await fetchExtensions(statusFilter ? { status: statusFilter } : {});
    items = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
  } catch (err) {
    loadError = err?.message || 'Không tải được danh sách đề xuất gia hạn.';
  }

  const rowsHtml = items.length
    ? items
        .map(
          (it) => `
        <tr class="reg-row" data-ext-id="${esc(it.id)}">
          <td><strong>#${esc(it.id)}</strong></td>
          <td>${esc(it.taskTitle || it.task_title || `Nhiệm vụ #${it.taskId || it.task_id || ''}`)}</td>
          <td>${esc(it.requesterName || it.requester_name || '—')}</td>
          <td>${esc(it.currentDueDate || it.current_due_date || '—')}</td>
          <td><strong>${esc(it.requestedDueDate || it.requested_due_date || '—')}</strong></td>
          <td>${esc(it.reason || '—')}</td>
          <td>${esc(it.status || 'PENDING')}</td>
          <td>
            ${
              (it.status || 'PENDING') === 'PENDING'
                ? `<div class="btn-row-wrap">
                    <button type="button" class="btn btn-pr" data-action="ext-approve" data-id="${esc(it.id)}" data-ver="${esc(it.rowVer ?? it.row_ver ?? 1)}">Duyệt</button>
                    <button type="button" class="btn btn-danger" data-action="ext-reject" data-id="${esc(it.id)}" data-ver="${esc(it.rowVer ?? it.row_ver ?? 1)}">Từ chối</button>
                  </div>`
                : '<span>Đã xử lý</span>'
            }
          </td>
        </tr>`
        )
        .join('')
    : `<tr><td colspan="8">Không có đề xuất gia hạn nào.</td></tr>`;

  const html = `
    <section class="pn">
      <div class="page-toolbar" style="padding:16px 18px;">
        <div>
          <h2>Đề xuất gia hạn nhiệm vụ</h2>
          <p style="font-size:13px;color:var(--mu);">Theo dõi và phê duyệt yêu cầu điều chỉnh hạn xử lý.</p>
        </div>
        <div class="btn-row-wrap">
          <select class="ipt" data-filter="extStatus">
            <option value="PENDING" ${statusFilter === 'PENDING' ? 'selected' : ''}>Chờ duyệt</option>
            <option value="APPROVED" ${statusFilter === 'APPROVED' ? 'selected' : ''}>Đã duyệt</option>
            <option value="REJECTED" ${statusFilter === 'REJECTED' ? 'selected' : ''}>Từ chối</option>
            <option value="" ${statusFilter === '' ? 'selected' : ''}>Tất cả</option>
          </select>
        </div>
      </div>
      ${loadError ? `<div class="confirm-banner">${esc(loadError)}</div>` : ''}
      <div class="table-wrap">
        <table class="reg-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Nhiệm vụ</th>
              <th>Người đề xuất</th>
              <th>Hạn hiện tại</th>
              <th>Hạn đề xuất</th>
              <th>Lý do</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </section>
  `;

  if (container) {
    container.innerHTML = html;
    container.querySelectorAll('[data-action="ext-approve"], [data-action="ext-reject"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const decision = btn.dataset.action === 'ext-approve' ? 'APPROVED' : 'REJECTED';
        const note = window.prompt(`Ghi chú ${decision === 'APPROVED' ? 'phê duyệt' : 'từ chối'}:`, '') ?? '';
        await decideExtension(btn.dataset.id, {
          decision,
          note,
          rowVer: Number(btn.dataset.ver || 1),
        });
        await renderExtensionsPage(container, ctx);
      });
    });
  }

  return html;
}