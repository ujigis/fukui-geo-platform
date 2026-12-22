// 市町 → 町丁・字 を選んで、その場所へ移動する（町丁・字界のデータを使う）
import { bboxOf } from './util.js';

const CITIES = { '201': '福井市', '202': '敦賀市', '204': '小浜市', '205': '大野市', '206': '勝山市', '207': '鯖江市', '208': 'あわら市', '209': '越前市', '210': '坂井市',
  '322': '永平寺町', '382': '池田町', '404': '南越前町', '423': '越前町', '442': '美浜町', '481': '高浜町', '483': 'おおい町', '501': '若狭町' };

export async function wireJump({ map, url, onTown }) {
  const selC = document.getElementById('jumpCity'), selT = document.getElementById('jumpTown');
  if (!selC || !selT) return;
  let data;
  try { data = await (await fetch(url)).json(); } catch (e) { console.warn('町丁・字の一覧を読めませんでした', e); return; }
  const by = {};
  for (const f of data.features) {
    const p = f.properties, b = bboxOf(f.geometry), c = (by[p.c] ||= { bbox: [1e9, 1e9, -1e9, -1e9], towns: [] });
    c.bbox = [Math.min(c.bbox[0], b[0]), Math.min(c.bbox[1], b[1]), Math.max(c.bbox[2], b[2]), Math.max(c.bbox[3], b[3])];
    c.towns.push({ n: p.n, k: p.k || p.n, bbox: b, geometry: f.geometry });
  }
  const opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; };
  selC.append(...Object.entries(CITIES).filter(([c]) => by[c]).map(([c, n]) => opt(c, n)));
  selC.disabled = false;
  const fit = (b, maxZoom) => map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 60, maxZoom, duration: 800 });
  selC.addEventListener('change', () => {
    selT.textContent = ''; selT.append(opt('', '町丁・字を選ぶ'));
    const c = by[selC.value]; onTown(null);
    if (!c) { selT.disabled = true; return; }
    c.towns.sort((a, b) => a.k.localeCompare(b.k, 'ja'));
    selT.append(...c.towns.map((t, i) => opt(String(i), t.n)));
    selT.disabled = false; fit(c.bbox, 14);
  });
  selT.addEventListener('change', () => {
    const c = by[selC.value]; if (!c) return;
    if (selT.value === '') { onTown(null); fit(c.bbox, 14); return; }
    const t = c.towns[Number(selT.value)]; onTown(t.geometry); fit(t.bbox, 17);
  });
}
