// データ形式ごとの「地図への載せ方」。新しい形式は registerType で足せます。
import { absUrl } from './util.js';

export const types = {};
export const registerType = (name, handler) => { types[name] = handler; };

const OP = { fill: 'fill-opacity', line: 'line-opacity', circle: 'circle-opacity', raster: 'raster-opacity' };
const lid = (ds, suffix) => `${ds.id}:${suffix}`;

// ---- 見た目(display.style)から MapLibre のレイヤーを作る ----
function colorExpr(style, base) {
  const cb = style.colorBy;
  if (!cb) return base;
  const e = ['match', ['to-string', ['get', cb.field]]];
  for (const [v, c] of Object.entries(cb.values)) e.push(v, c);
  e.push(cb.default || base);
  return e;
}
export function presetLayers(ds) {
  const d = ds.display || {}, s = d.style || {}, out = [];
  const common = { minzoom: d.minzoom, maxzoom: d.maxzoom };
  if (d.geometry === 'polygon') {
    out.push({ suffix: 'fill', type: 'fill', paint: { 'fill-color': colorExpr(s, s.fill?.color || '#888'), 'fill-opacity': s.fill?.opacity ?? 0.4 }, ...common });
    out.push({ suffix: 'line', type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': colorExpr(s, s.line?.color || '#555'), 'line-width': s.line?.width ?? 1 }, ...common });
  } else if (d.geometry === 'line') {
    out.push({ suffix: 'line', type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': colorExpr(s, s.line?.color || '#555'), 'line-width': s.line?.width ?? 1.5 }, ...common });
  } else if (d.geometry === 'point') {
    const c = s.circle || {};
    out.push({ suffix: 'pt', type: 'circle', paint: { 'circle-color': colorExpr(s, c.color || '#d33'), 'circle-radius': c.radius ?? 5, 'circle-stroke-color': c.stroke || '#fff', 'circle-stroke-width': 1.2, 'circle-opacity': c.opacity ?? 0.9 }, ...common });
  }
  return out;
}

function addLayers(map, ds, source, before) {
  const specs = ds.display?.layers || presetLayers(ds);
  ds._ids = []; ds._base = {};
  for (const sp of specs) {
    const id = lid(ds, sp.suffix);
    const L = { id, type: sp.type, source, layout: { visibility: 'none', ...(sp.layout || {}) }, paint: sp.paint || {} };
    if (sp.sourceLayer) L['source-layer'] = sp.sourceLayer;
    if (sp.minzoom != null) L.minzoom = sp.minzoom;
    if (sp.maxzoom != null) L.maxzoom = sp.maxzoom;
    if (sp.filter) L.filter = sp.filter;
    map.addLayer(L, before);
    ds._ids.push(id);
    const op = OP[sp.type]; ds._base[id] = typeof L.paint[op] === 'number' ? L.paint[op] : (L.paint[op] === undefined ? 1 : null);
  }
}

registerType('geojson', {
  add(map, ds, before) {
    map.addSource(ds.id, { type: 'geojson', data: ds._data || absUrl(ds.url), attribution: ds.attribution });
    addLayers(map, ds, ds.id, before);
  },
});
registerType('vector-pmtiles', {
  add(map, ds, before) {
    map.addSource(ds.id, { type: 'vector', url: 'pmtiles://' + absUrl(ds.url), attribution: ds.attribution });
    addLayers(map, ds, ds.id, before);
  },
});
registerType('raster-xyz', {
  add(map, ds, before) {
    map.addSource(ds.id, { type: 'raster', tiles: [ds.url], tileSize: ds.tileSize || 256, maxzoom: ds.maxzoom ?? 18, attribution: ds.attribution });
    addLayers(map, ds, ds.id, before);
  },
});

export function ensureLayer(map, cat, ds) {
  if (ds._ids) return;
  const h = types[ds.type];
  if (!h) throw new Error('未対応のデータ形式: ' + ds.type);
  // カタログの並び順で、後ろにあるデータセットのレイヤーより下に入れる
  const idx = cat.datasets.indexOf(ds);
  let before;
  for (const o of cat.datasets.slice(idx + 1)) if (o._ids?.length) { before = o._ids[0]; break; }
  if (!before && map.getLayer('hl-fill')) before = 'hl-fill';
  h.add(map, ds, before);
}
export function setVisible(map, ds, on) {
  for (const id of ds._ids || []) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
}
export function setOpacity(map, ds, k) {
  for (const id of ds._ids || []) {
    const base = ds._base[id]; if (base == null) continue;
    const t = map.getLayer(id).type;
    map.setPaintProperty(id, OP[t], base * k);
  }
}
// 地図上でクリック・ホバーの対象にするレイヤー
export function hitLayers(ds) {
  if (ds.display?.interactive === false || !ds._ids) return [];
  return ds._ids.filter((id) => /:(fill|pt|line)$/.test(id) && !(ds._ids.includes(ds.id + ':fill') && id.endsWith(':line')));
}
export function legendItems(ds) {
  const d = ds.display || {}, s = d.style || {};
  if (d.legend) return d.legend;
  if (s.colorBy) return Object.entries(s.colorBy.values).map(([label, color]) => ({ label, color }));
  return [];
}
export function swatch(ds) {
  const d = ds.display || {}, s = d.style || {};
  if (d.legend?.length) return { color: d.legend[0].color, line: d.geometry === 'line', dash: d.legend[0].dash };
  if (d.geometry === 'line') return { color: s.line?.color || '#555', line: true };
  if (d.geometry === 'point') return { color: s.circle?.color || '#d33' };
  return { color: s.fill?.color || s.line?.color || '#888', line: false, stroke: s.line?.color };
}
