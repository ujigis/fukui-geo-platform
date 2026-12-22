// 小さな道具
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}
export function fmtValue(v, f) {
  if (v == null || v === '' || (typeof v === 'number' && !isFinite(v))) return '—';
  if (typeof v === 'number') {
    const s = v.toLocaleString('ja-JP', { minimumFractionDigits: f.digits ?? 0, maximumFractionDigits: f.digits ?? 0 });
    return f.unit ? s + ' ' + f.unit : s;
  }
  return f.unit ? v + ' ' + f.unit : String(v);
}
// 「{name}」のような雛形、または列名だけを受け付ける
export function tpl(t, props) {
  if (!t) return '';
  if (t.includes('{')) return t.replace(/\{(\w+)\}/g, (_, k) => props[k] ?? '');
  return props[t] ?? '';
}
export function bboxOf(geom) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  (function w(c) { if (typeof c[0] === 'number') { if (c[0] < x0) x0 = c[0]; if (c[0] > x1) x1 = c[0]; if (c[1] < y0) y0 = c[1]; if (c[1] > y1) y1 = c[1]; } else c.forEach(w); })(geom.coordinates);
  return [x0, y0, x1, y1];
}
export const absUrl = (p) => new URL(p, document.baseURI).href;
export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
