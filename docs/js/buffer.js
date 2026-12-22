// 学校・病院などの施設（暮らし・施設）から、500m／1km の距離圏を重ねる。
// 表示中の施設レイヤーだけが対象。重なる部分は1つにまとめ、いまの地図範囲の分だけ作る。
import { bus } from './api.js';
import { absUrl } from './util.js';

const cache = {};
function circlePoly(lng, lat, m) {
  const dLat = m / 111320, dLon = m / (111320 * Math.cos(lat * Math.PI / 180)), ring = [];
  for (let i = 0; i < 48; i++) { const a = i / 48 * 2 * Math.PI; ring.push([lng + dLon * Math.cos(a), lat + dLat * Math.sin(a)]); }
  ring.push(ring[0]); return [ring];
}

export function wireBuffer({ map, cat }) {
  const c500 = document.getElementById('buf500'), c1k = document.getElementById('buf1000');
  if (!c500 || !c1k) return;
  const facs = cat.datasets.filter((d) => d.theme === 'life' && d.display?.geometry === 'point' && d.type === 'geojson');
  map.addSource('buf', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  const before = map.getLayer('hl-fill') ? 'hl-fill' : undefined;
  map.addLayer({ id: 'buf-fill', type: 'fill', source: 'buf', paint: { 'fill-color': ['match', ['get', 'r'], 500, '#f08c00', '#2b7bba'], 'fill-opacity': ['match', ['get', 'r'], 500, 0.16, 0.10] } }, before);
  map.addLayer({ id: 'buf-line', type: 'line', source: 'buf', paint: { 'line-color': ['match', ['get', 'r'], 500, '#d97706', '#2b7bba'], 'line-width': 1.6, 'line-dasharray': [4, 2] } }, before);

  async function points(ds) {
    if (!cache[ds.id]) { try { cache[ds.id] = (await (await fetch(absUrl(ds.url))).json()).features.map((f) => f.geometry.coordinates); } catch (e) { cache[ds.id] = []; } }
    return cache[ds.id];
  }
  let seq = 0;
  async function update() {
    const my = ++seq, src = map.getSource('buf'); if (!src) return;
    const rs = [c500.checked && 500, c1k.checked && 1000].filter(Boolean), feats = [];
    if (rs.length && map.getZoom() >= 10 && window.polygonClipping) {
      const on = facs.filter((d) => document.querySelector(`input[data-ds="${d.id}"]`)?.checked);
      const b = map.getBounds(), w = b.getWest() - 0.02, e = b.getEast() + 0.02, s = b.getSouth() - 0.015, n = b.getNorth() + 0.015;
      let list = [];
      for (const d of on) list = list.concat((await points(d)).filter((p) => p[0] >= w && p[0] <= e && p[1] >= s && p[1] <= n));
      if (my !== seq) return;
      list = list.slice(0, 800);
      if (list.length) for (const m of rs) {
        try { feats.push({ type: 'Feature', properties: { r: m }, geometry: { type: 'MultiPolygon', coordinates: window.polygonClipping.union(...list.map((p) => circlePoly(p[0], p[1], m))) } }); } catch (er) { /* 形が作れないときは飛ばす */ }
      }
    }
    if (my === seq) src.setData({ type: 'FeatureCollection', features: feats });
  }
  c500.addEventListener('change', update); c1k.addEventListener('change', update);
  map.on('moveend', update); bus.on('layer:toggle', update);
  update();
}
