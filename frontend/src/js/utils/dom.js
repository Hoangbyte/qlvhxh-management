/**
 * Tiện ích thao tác DOM, escape HTML an toàn và hiển thị thông báo ngắn (toast).
 */

export const $ = (selector, root = document) => root.querySelector(selector);

export function esc(value) {
  return String(value ?? "").replace(/[&<>"]/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
  }[ch]));
}

let toastTimer = null;

export function toast(message) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove("on");
  }, 2800);
}

export function pill(text, variant = "") {
  return `<span class="pill ${esc(variant)}">${esc(text)}</span>`;
}

export function progressBar(percent) {
  const safe = Math.max(0, Math.min(100, Number(percent) || 0));
  return `<div class="bar" title="${safe}%"><i style="width:${safe}%"></i></div>`;
}
