// 「暮らし・施設」のレイヤーを表示しているとき、拡大すると施設名を地図に出す（ズーム12以上、画面内の最大200件）。
import { bus } from './api.js';
import { absUrl } from './util.js';

const cache = {};
export function wireLabels({ map, cat }) {
  const facs = cat.datasets.filter((d) => d.theme === 'life' && d.display?.geometry === 'point' && d.type === 'geojson');
  let marks = [], seq = 0;
  async function rows(ds) {
    if (!cache[ds.id]) {
      try { cache[ds.id] = (await (await fetch(absUrl(ds.url))).json()).features.map((f) => ({ n: f.properties.name, p: f.geometry.coordinates })); } catch (e) { cache[ds.id] = []; }
    }
    return cache[ds.id];
  }
  async function update() {
    const my = ++seq;
    const on = map.getZoom() >= 12 ? facs.filter((d) => document.querySelector(`input[data-ds="${d.id}"]`)?.checked) : [];
    const items = [], b = map.getBounds();
    for (const d of on) {
      const col = d.display.style?.circle?.color || '#333';
      for (const r of await rows(d)) if (items.length < 200 && b.contains(r.p)) items.push({ ...r, col });
    }
    if (my !== seq) return;
    marks.forEach((m) => m.remove()); marks = [];
    for (const it of items) {
      const el = document.createElement('div'); el.className = 'facLabel'; el.textContent = it.n; el.style.color = it.col;
      marks.push(new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, 7] }).setLngLat(it.p).addTo(map));
    }
  }
  map.on('moveend', update); bus.on('layer:toggle', update); update();
}
