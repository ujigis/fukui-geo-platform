export function baseStyle(cat) {
  const sources = {}, layers = [];
  for (const b of cat.basemaps) {
    sources['bm_' + b.id] = { type: 'raster', tiles: b.tiles, tileSize: 256, maxzoom: b.maxzoom ?? 18, attribution: b.attribution };
    layers.push({ id: 'bm_' + b.id, type: 'raster', source: 'bm_' + b.id, layout: { visibility: 'none' } });
  }
  return { version: 8, sources, layers };
}
export function setBasemap(map, cat, id) {
  if (!cat.basemaps.some((b) => b.id === id)) id = cat.map.defaultBasemap;
  for (const b of cat.basemaps) map.setLayoutProperty('bm_' + b.id, 'visibility', b.id === id ? 'visible' : 'none');
  return id;
}
