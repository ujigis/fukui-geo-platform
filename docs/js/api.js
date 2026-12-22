// 画面の部品どうしと、プラグインをつなぐ小さなイベント基盤。
const handlers = {};
export const bus = {
  on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => { handlers[ev] = handlers[ev].filter((f) => f !== fn); }; },
  emit(ev, data) { (handlers[ev] || []).forEach((fn) => { try { fn(data); } catch (e) { console.error('[plugin]', ev, e); } }); },
};
// プラグインは `export default function (api) {...}` の形。api で使えるもの:
//   api.map            MapLibre の Map
//   api.catalog        読み込み済みのカタログ
//   api.on(ev, fn)     'layer:toggle' {id,on} / 'feature:select' {ds,feature} / 'map:ready' など
//   api.addSection(title, node)   左パネルの下に区画を足す
//   api.addLayerType(name, handler)  新しいデータ形式(WMTS等)を足す
//   api.state          { get(), set(key,value) } URLに残したい状態の読み書き
export async function loadPlugins(list, ctx) {
  for (const p of list || []) {
    try {
      const mod = await import(new URL('../' + p, import.meta.url).href);
      (mod.default || mod.init)(ctx);
    } catch (e) { console.warn('プラグインを読み込めませんでした:', p, e); }
  }
}
