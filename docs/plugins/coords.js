// サンプルのプラグイン: マウス位置の緯度経度とズームを、地図の左下に表示します。
export default function (api) {
  const el = document.createElement('div'); el.id = 'coords'; el.textContent = '—';
  document.getElementById('mapwrap').append(el);
  api.map.on('mousemove', (e) => { el.textContent = `${e.lngLat.lat.toFixed(5)}, ${e.lngLat.lng.toFixed(5)}　z${api.map.getZoom().toFixed(1)}`; });
}
