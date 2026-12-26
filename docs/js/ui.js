import { h, fmtValue, tpl, esc, bboxOf } from './util.js';
import { swatch, legendItems } from './layers.js';

const $ = (id) => document.getElementById(id);

export function buildPanel(cat, cb) {
  $('title').textContent = cat.title;
  document.title = cat.title;
  $('subtitle').textContent = cat.subtitle || '';
  // 背景地図
  const sel = $('basemap');
  cat.basemaps.forEach((b) => sel.append(h('option', { value: b.id }, b.title)));
  sel.addEventListener('change', () => cb.basemap(sel.value));
  // テーマごとのレイヤー一覧
  const box = $('layers'); box.textContent = '';
  const themes = [...cat.themes].sort((a, b) => (a.order || 0) - (b.order || 0));
  for (const t of themes) {
    const items = cat.datasets.filter((d) => d.theme === t.id);
    if (!items.length) continue;
    const sec = h('div', { class: 'theme' }, h('h2', {}, t.title));
    items.forEach((ds) => sec.append(dsRow(ds, cb)));
    box.append(sec);
  }
  // 関連アプリ
  if (cat.apps?.length) {
    $('appsSec').hidden = false;
    cat.apps.forEach((a) => $('apps').append(h('li', {}, h('a', { href: a.url, target: '_blank', rel: 'noopener' }, a.title), h('small', {}, a.description || ''))));
  }
  $('foot').textContent = 'データの出典は各レイヤーの ⓘ から確認できます。背景地図：国土地理院・OpenStreetMap。';
  $('helpBtn').addEventListener('click', () => dialog(helpNode(cat)));
  $('shareBtn').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.href); $('shareMsg').textContent = 'コピーしました'; } catch { $('shareMsg').textContent = 'アドレス欄のURLをコピーしてください'; }
    setTimeout(() => ($('shareMsg').textContent = ''), 2500);
  });
  $('panelToggle').addEventListener('click', () => {
    const p = $('panel'); p.classList.toggle('closed'); $('panelToggle').setAttribute('aria-expanded', String(!p.classList.contains('closed')));
  });
}

function dsRow(ds, cb) {
  const sw = swatch(ds);
  const swEl = h('span', { class: 'sw' + (sw.line ? ' line' : '') + (sw.dash ? ' dash' : '') });
  if (sw.line) swEl.style.borderColor = sw.color; else { swEl.style.background = sw.color; if (sw.stroke) swEl.style.borderColor = sw.stroke; }
  const chk = h('input', { type: 'checkbox', 'data-ds': ds.id, 'aria-label': ds.title });
  chk.addEventListener('change', () => { ext.hidden = !chk.checked; cb.toggle(ds, chk.checked); });
  const row = h('div', { class: 'ds-row' },
    h('label', {}, chk, swEl, h('span', { class: 't' }, ds.title)),
    h('button', { class: 'ib', type: 'button', title: 'データの説明・出典', 'aria-label': ds.title + 'の説明', onclick: () => dialog(infoNode(ds)) }, 'ⓘ'),
    ds.bbox && (ds.bbox[2] - ds.bbox[0]) < 4 ? h('button', { class: 'ib', type: 'button', title: 'この範囲へ移動', 'aria-label': ds.title + 'へ移動', onclick: () => cb.zoom(ds) }, '⌖') : null);
  const op = h('input', { type: 'range', min: 0, max: 100, value: 100, 'aria-label': '濃さ' });
  op.addEventListener('input', () => cb.opacity(ds, op.value / 100));
  const lg = legendItems(ds);
  const pick = ds.display?.picker ? h('div', { class: 'ds-pick' }, h('select', { 'aria-label': ds.title + 'の地区を選ぶ', disabled: true }, h('option', { value: '' }, '読み込み中…'))) : null;
  const ext = h('div', { class: 'ds-ext', hidden: true }, h('label', {}, '濃さ ', op), pick,
    lg.length ? h('div', { class: 'lg' }, lg.map((it) => { const s = h('i', { class: 'sw' + (it.dash ? ' dash line' : '') }); if (it.dash) s.style.borderColor = it.color; else s.style.background = it.color; return h('span', {}, s, it.label); })) : null);
  return h('div', { class: 'ds', 'data-id': ds.id }, row, ext);
}
// 地区の選択リスト（市町ごとにまとめて表示。選ぶとその地区へ移動して詳細を表示）
export function fillPicker(ds, items, onPick) {
  const sel = document.querySelector(`.ds[data-id="${ds.id}"] .ds-pick select`); if (!sel) return;
  const label = ds.display.picker.label || '地区を選ぶ';
  sel.textContent = ''; sel.append(h('option', { value: '' }, label));
  const groups = new Map();
  items.forEach((r, i) => { const g = r.props[ds.display.picker.group] || ''; if (!groups.has(g)) groups.set(g, []); groups.get(g).push({ r, i }); });
  const order = ds.display.picker.order || [];
  const keys = [...groups.keys()].sort((a, b) => { const x = order.indexOf(a), y = order.indexOf(b); return (x < 0 ? 999 : x) - (y < 0 ? 999 : y) || a.localeCompare(b, 'ja'); });
  for (const k of keys) {
    const og = h('optgroup', { label: k + '（' + groups.get(k).length + '）' });
    groups.get(k).sort((p, q) => String(p.r.label).localeCompare(String(q.r.label), 'ja')).forEach(({ r, i }) => og.append(h('option', { value: String(i) }, r.label)));
    sel.append(og);
  }
  sel.disabled = false;
  sel.addEventListener('change', () => { if (sel.value === '') return; onPick(items[Number(sel.value)]); });
}
export function setChecked(ds, on) {
  const c = document.querySelector(`input[data-ds="${ds.id}"]`); if (!c) return;
  c.checked = on; c.closest('.ds').querySelector('.ds-ext').hidden = !on;
}

// ---- 地物の詳細カード ----
export function showDetail(ds, props, close, geometry) {
  const d = ds.display || {}, box = $('detail'); box.textContent = '';
  const rows = (d.popupFields || []).filter((k) => props[k] != null && props[k] !== '').map((k) => {
    const f = (ds.fields || []).find((x) => x.key === k) || { key: k, label: k };
    const v = props[k], isUrl = f.type === 'link' && /^https?:\/\//.test(String(v));
    return h('tr', {}, h('th', {}, f.label || k), h('td', {}, isUrl ? h('a', { href: v, target: '_blank', rel: 'noopener noreferrer' }, f.linkText || '開く') : fmtValue(v, f)));
  });
  box.append(...[
    h('button', { class: 'x', type: 'button', 'aria-label': '閉じる', onclick: close }, '×'),
    h('h3', {}, tpl(d.title, props) || ds.title),
    h('p', { class: 'ds-name' }, [tpl(d.subtitle, props), ds.short || ds.title].filter(Boolean).join('　／　')),
    photoFig(d.photo, props),
    rows.length ? h('table', {}, h('tbody', {}, rows)) : null,
    geoLinks(geometry),
    ds.caveats?.length ? h('div', { class: 'cav' }, ds.caveats[0]) : null,
    h('p', { style: 'margin:8px 0 0' }, h('button', { type: 'button', class: 'ib', style: 'color:var(--acc)', onclick: () => dialog(infoNode(ds)) }, 'このデータの出典・注意点 ›'))].filter(Boolean));
  box.hidden = false;
  if (matchMedia('(max-width:760px)').matches) $('panel').classList.add('closed');
}
export function hideDetail() { $('detail').hidden = true; }

// ---- ダイアログ ----
function dialog(node) { const d = $('dlg'); $('dlgBody').replaceChildren(node); d.showModal?.(); }
function infoNode(ds) {
  const dl = h('dl', {});
  const add = (k, v) => { if (v) { dl.append(h('dt', {}, k)); dl.append(h('dd', {}, v)); } };
  add('提供元・作成', ds.provider);
  add('利用条件', ds.license);
  add('出典', ds.source?.url ? h('a', { href: ds.source.url, target: '_blank', rel: 'noopener' }, ds.source.name || ds.source.url) : ds.source?.name);
  add('版・更新日', [ds.version, ds.updated].filter(Boolean).join('　'));
  add('件数', ds.count != null ? ds.count.toLocaleString('ja-JP') + ' 件' : '');
  add('ファイル', ds.size ? (ds.size / 1048576).toFixed(1) + ' MB' : '');
  const ab = ds.about, aboutBox = ab ? h('div', { class: 'about' }, h('h4', {}, ab.title), h('p', {}, ab.text),
    /^https?:\/\//.test(ab.url || '') ? h('p', {}, h('a', { href: ab.url, target: '_blank', rel: 'noopener noreferrer' }, ab.linkText || ab.url)) : null) : null;
  const out = h('div', {}, h('h3', {}, ds.title), aboutBox, h('p', {}, ds.description || ''), dl);
  if (ds.caveats?.length) out.append(h('ul', {}, ds.caveats.map((c) => h('li', {}, c))));
  if (ds.type === 'geojson' && ds.url) out.append(h('p', {}, h('a', { href: ds.url, download: '' }, 'GeoJSONをダウンロード')));
  return out;
}
function helpNode(cat) {
  return h('div', {}, h('h3', {}, '使い方'), h('ul', {},
    h('li', {}, '左のレイヤー一覧のチェックを入れると、地図に重なります。「濃さ」で透け具合を変えられます。'),
    h('li', {}, '地図上の図形をクリックすると、詳細が表示されます。ⓘ で、データの出典と注意点を確認できます。'),
    h('li', {}, '検索欄に地区名・市町名を入れると、その場所へ移動します。'),
    h('li', {}, '「URLをコピー」で、いま見ている場所・背景・レイヤーをそのまま共有できます。')),
    h('p', {}, '背景地図・データの出典は、画面右下と各レイヤーの ⓘ に表示しています。'));
}

// ---- 検索 ----
export function wireSearch(getIndex, pick) {
  const q = $('q'), ul = $('qres');
  const close = () => { ul.hidden = true; ul.textContent = ''; };
  q.addEventListener('input', () => {
    const t = q.value.trim(); if (!t) return close();
    const hits = getIndex().filter((r) => r.text.includes(t)).slice(0, 12);
    ul.textContent = '';
    hits.forEach((r) => ul.append(h('li', { onclick: () => { pick(r); q.value = r.label; close(); } }, r.label, h('small', {}, r.sub))));
    if (!hits.length) ul.append(h('li', {}, '見つかりません'));
    ul.hidden = false;
  });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const li = ul.querySelector('li'); li?.click(); } if (e.key === 'Escape') close(); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.search')) close(); });
}

// Google マップ／ストリートビューへのジャンプ（地物の中心の位置で開く。新しいタブ）
function geoLinks(geometry) {
  if (!geometry?.coordinates) return null;
  const b = bboxOf(geometry), lng = ((b[0] + b[2]) / 2).toFixed(6), lat = ((b[1] + b[3]) / 2).toFixed(6);
  const a = (label, href) => h('a', { class: 'gl', href, target: '_blank', rel: 'noopener noreferrer' }, label);
  return h('div', { class: 'gls' },
    a('Googleマップ', `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`),
    a('ストリートビュー', `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`));
}

// 地区の写真（提供元のサーバーから直接表示。クリックで大きい写真を新しいタブで開く）
function photoFig(ph, props) {
  const src = ph && props[ph.src];
  if (!src || !/^https?:\/\//.test(String(src))) return null;
  const href = props[ph.href], cap = props[ph.caption] || '';
  const img = h('img', { src, alt: cap, loading: 'lazy', referrerpolicy: 'no-referrer' });
  return h('figure', { class: 'ph' }, /^https?:\/\//.test(String(href)) ? h('a', { href, target: '_blank', rel: 'noopener noreferrer', title: '大きい写真を開く' }, img) : img,
    h('figcaption', {}, cap, ph.credit ? h('span', {}, ph.credit) : null));
}
