import { bus, loadPlugins } from './api.js';
import { baseStyle, setBasemap } from './basemaps.js';
import { ensureLayer, setVisible, setOpacity, hitLayers } from './layers.js';
import { wireJump } from './jump.js?v=2';
import { wireBuffer } from './buffer.js?v=1';
import { wireLabels } from './labels.js?v=2';
import { buildPanel, setChecked, showDetail, hideDetail, wireSearch, fillPicker } from './ui.js?v=2';
import { bboxOf, absUrl, debounce, tpl } from './util.js';

const hashGet = () => Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
let cat, map;
const on = new Set();            // 表示中のレイヤーid
let basemapId, selected = null;  // selected = {ds, props}
const searchIndex = [];

async function main() {
  cat = await (await fetch('catalog/catalog.json', { cache: 'no-cache' })).json();
  const byId = (id) => cat.datasets.find((d) => d.id === id);
  maplibregl.addProtocol('pmtiles', new pmtiles.Protocol().tile);

  const hs = hashGet();
  const v = (hs.v || '').split('/').map(Number);
  const hasView = v.length === 3 && v.every(isFinite);
  map = new maplibregl.Map({
    container: 'map', style: baseStyle(cat), maxZoom: cat.map.maxZoom || 18,
    center: hasView ? [v[2], v[1]] : cat.map.center, zoom: hasView ? v[0] : cat.map.zoom,
    attributionControl: { compact: true }, hash: false,
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
  if (!hasView && cat.map.bounds) map.fitBounds(cat.map.bounds, { padding: 20, animate: false });

  const writeHash = () => {
    const c = map.getCenter(), p = new URLSearchParams();
    p.set('v', [map.getZoom().toFixed(2), c.lat.toFixed(5), c.lng.toFixed(5)].join('/'));
    if (basemapId !== cat.map.defaultBasemap) p.set('b', basemapId);
    if (on.size) p.set('l', [...on].join(','));
    if (selected) p.set('s', selected.ds.id + ':' + selKey(selected.ds, selected.props));
    history.replaceState(null, '', '#' + p.toString().replace(/%2F/g, '/').replace(/%2C/g, ','));
  };
  const writeHashSoon = debounce(writeHash, 250);

  const hlSrc = (id) => ({ type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  if (matchMedia('(max-width:760px)').matches) document.getElementById('panel').classList.add('closed');
  buildPanel(cat, {
    basemap: (id) => { basemapId = setBasemap(map, cat, id); writeHash(); },
    toggle: (ds, onoff) => toggle(ds, onoff),
    opacity: (ds, k) => setOpacity(map, ds, k),
    zoom: (ds) => ds.bbox && map.fitBounds([[ds.bbox[0], ds.bbox[1]], [ds.bbox[2], ds.bbox[3]]], { padding: 40, maxZoom: 15 }),
  });
  const selKey = (ds, props) => props[ds.display?.key || ds.display?.search?.[0] || Object.keys(props)[0]];

  function toggle(ds, onoff) {
    if (onoff) { ensureLayer(map, cat, ds); on.add(ds.id); } else on.delete(ds.id);
    setVisible(map, ds, onoff); setChecked(ds, onoff);
    if (!onoff && selected?.ds === ds) clearSelection();
    bus.emit('layer:toggle', { id: ds.id, on: onoff }); writeHash();
  }

  // 検索用の索引（検索対象に指定したデータだけ先に読む）
  async function buildIndex() {
    for (const ds of cat.datasets.filter((d) => d.display?.search && d.type === 'geojson')) {
      try {
        ds._data = await (await fetch(ds.url)).json();
        for (const f of ds._data.features) {
          const keys = ds.display.search, p = f.properties;
          searchIndex.push({ ds, props: p, bbox: bboxOf(f.geometry), geometry: f.geometry, label: tpl(ds.display.title, p), sub: tpl(ds.display.subtitle, p) || ds.short, text: keys.map((k) => p[k] ?? '').join(' ') });
        }
      } catch (e) { console.warn('索引を作れませんでした', ds.id, e); }
    }
  }
  wireSearch(() => searchIndex, (r) => { if (!on.has(r.ds.id)) toggle(r.ds, true); select(r.ds, r.props, r.geometry, true); });

  function select(ds, props, geometry, fly) {
    selected = { ds, props };
    map.getSource('hl-sel')?.setData({ type: 'FeatureCollection', features: geometry ? [{ type: 'Feature', geometry, properties: {} }] : [] });
    showDetail(ds, props, clearSelection, geometry);
    if (fly && geometry) { const b = bboxOf(geometry); map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 80, maxZoom: 16, duration: 800 }); }
    bus.emit('feature:select', { ds, props }); writeHash();
  }
  function clearSelection() { selected = null; map.getSource('hl-sel')?.setData({ type: 'FeatureCollection', features: [] }); hideDetail(); writeHash(); }

  map.on('load', async () => {
    basemapId = setBasemap(map, cat, hs.b || cat.map.defaultBasemap);
    document.getElementById('basemap').value = basemapId;
    map.addSource('hl-sel', hlSrc()); map.addSource('hl-hover', hlSrc());
    map.addLayer({ id: 'hl-fill', type: 'fill', source: 'hl-sel', paint: { 'fill-color': '#ff3b30', 'fill-opacity': 0.12 } });
    map.addLayer({ id: 'hl-line', type: 'line', source: 'hl-sel', paint: { 'line-color': '#ff3b30', 'line-width': 3 } });
    map.addLayer({ id: 'hl-hover', type: 'line', source: 'hl-hover', paint: { 'line-color': '#111', 'line-width': 2.2, 'line-opacity': 0.8 } });
    await buildIndex();
    cat.datasets.filter((d) => d.display?.picker).forEach((d) => fillPicker(d, searchIndex.filter((r) => r.ds === d), (r) => { if (!on.has(d.id)) toggle(d, true); select(r.ds, r.props, r.geometry, true); }));
    wireBuffer({ map, cat });
    wireLabels({ map, cat });
    const chome = byId('chome');
    if (chome?.url) wireJump({ map, url: absUrl(chome.url), onTown: (geometry) => {
      clearSelection();
      if (geometry) { if (chome && !on.has('chome')) toggle(chome, true); map.getSource('hl-sel')?.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry, properties: {} }] }); }
    } });
    const want = (hs.l ? hs.l.split(',') : cat.datasets.filter((d) => d.default).map((d) => d.id));
    want.forEach((id) => { const ds = byId(id); if (ds) toggle(ds, true); });
    if (!hs.l && !want.length) { const ds = byId('minka'); if (ds) toggle(ds, true); }
    if (hs.s) {
      const [dsid, ...rest] = hs.s.split(':'), val = rest.join(':'), r = searchIndex.find((x) => x.ds.id === dsid && String(selKey(x.ds, x.props)) === val);
      if (r) { if (!on.has(dsid)) toggle(r.ds, true); select(r.ds, r.props, r.geometry, !hasView); }
    }
    bus.emit('map:ready', { map });
  });

  // ホバー（名前を小さく表示）とクリック（詳細）
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.getElementById('mapwrap').append(tip);
  const hitAll = () => cat.datasets.filter((d) => on.has(d.id)).flatMap((d) => hitLayers(d));
  const owner = (layerId) => cat.datasets.find((d) => d.id === layerId.split(':')[0]);
  const pick = (pt) => {
    const ids = hitAll().filter((i) => map.getLayer(i)); if (!ids.length) return null;
    // 重なっているときは、カタログの並びで先にあるデータ(＝主役のデータ)を優先する
    const fs = map.queryRenderedFeatures(pt, { layers: ids }).map((f) => ({ f, ds: owner(f.layer.id) }));
    fs.sort((a, b) => cat.datasets.indexOf(a.ds) - cat.datasets.indexOf(b.ds));
    return fs[0] || null;
  };
  map.on('mousemove', (e) => {
    const p = pick(e.point); map.getCanvas().style.cursor = p ? 'pointer' : '';
    if (p && p.ds.display?.hover) {
      tip.hidden = false; tip.textContent = tpl(p.ds.display.title, p.f.properties);
      tip.style.left = e.point.x + 'px'; tip.style.top = e.point.y + 'px';
      map.getSource('hl-hover').setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: p.f.geometry, properties: {} }] });
    } else { tip.hidden = true; map.getSource('hl-hover')?.setData({ type: 'FeatureCollection', features: [] }); }
  });
  map.on('click', (e) => {
    const p = pick(e.point);
    if (p) select(p.ds, p.f.properties, p.f.geometry, false); else if (selected) clearSelection();
  });
  map.on('moveend', writeHashSoon);

  await loadPlugins(cat.plugins, {
    map, catalog: cat, on: bus.on, addSection: (title, node) => {
      const s = document.createElement('section'); const h2 = document.createElement('h2'); h2.textContent = title; s.append(h2, node); document.getElementById('pluginSlot').append(s);
    }, addLayerType: (n, hd) => import('./layers.js').then((m) => m.registerType(n, hd)),
  });
}
main().catch((e) => { console.error(e); document.getElementById('subtitle').textContent = '読み込みに失敗しました: ' + e.message; });
