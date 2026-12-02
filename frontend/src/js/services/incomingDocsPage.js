import { apiRequest } from '../services/api.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function renderIncomingDocsPage(arg1, arg2) {
  const container = arg1 instanceof HTMLElement ? arg1 : null;
  const ctx = container ? arg2 || {} : arg1 || {};
  const filters = ctx.state?.incomingFilters || {};

  const qs = new URLSearchParams();
  if (filters.status) qs.set('status', filters.status);
  if (filters.urgency) qs.set('urgency', filters.urgency);
  if (filters.q) qs.set('q', filters.q);

  let docs = [];
  let loadError = '';
  try {
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest(`/api/documents${query}`);
    docs = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
  } catch (err) {
    loadError = err?.message || 'Không tải được danh sách văn bản đến.';
  }

  const listHtml = docs.length
    ? docs
        .map(
          (doc) => `
        <div class="doc-list-item">
          <button type="button" class="doc-list-main" data-nav="doc-detail" data-doc-id="${esc(doc.id)}">
            <div class="doc-list-top">
              <strong>${esc(doc.symbol || doc.docSymbol || 'Chưa có số ký hiệu')}</strong>
              <span style="font-size:12px;color:var(--mu);">${esc(doc.status || '')}</span>
            </div>
            <div class="doc-list-summary">${esc(doc.summary || doc.title || 'Không có trích yếu')}</div>
            <div style="font-size:12px;color:var(--sbt);">
              Cơ quan gửi: ${esc(doc.sender || doc.issuingOrg || '—')} · Độ khẩn: ${esc(doc.urgency || 'THUONG')}
            </div>
          </button>
          <div class="doc-list-actions">
            <button type="button" class="btn" data-nav="doc-detail" data-doc-id="${esc(doc.id)}">Chi tiết</button>
          </div>
        </div>`
        )
        .join('')
    : `<div style="padding:18px;color:var(--mu);">Chưa có văn bản đến phù hợp bộ lọc.</div>`;

  const html = `
    <section class="pn">
      <div class="page-toolbar" style="padding:16px 18px;">
        <div>
          <h2>Văn bản đến</h2>
          <p style="font-size:13px;color:var(--mu);">Tiếp nhận, vào sổ và phân luồng xử lý văn bản đến.</p>
        </div>
      </div>
      ${loadError ? `<div class="confirm-banner">${esc(loadError)}</div>` : ''}
      ${listHtml}
    </section>
  `;

  if (container) {
    container.innerHTML = html;
  }

  return html;
}