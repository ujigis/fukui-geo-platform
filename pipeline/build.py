#!/usr/bin/env python3
"""データセット定義(datasets/*/dataset.json)から公開用データとカタログを作る。

    python pipeline/build.py            # 全データセット
    python pipeline/build.py minka      # 指定したものだけ
    python pipeline/build.py --check    # 検証だけ（公開前・CIで実行）

流れ: sources/ の元データ → (prepare.py で整形) → EPSG:4326 の GeoJSON → docs/data/<id>/
      → docs/catalog/catalog.json に登録。画面側(docs/js)はこの catalog.json だけを読みます。
"""
import sys, json, hashlib, importlib.util, datetime, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
DS_DIR, DOCS = ROOT / 'datasets', ROOT / 'docs'
HEAD = ROOT / 'datasets' / '_catalog.json'          # 全体設定（地図の初期位置、背景地図、テーマ、アプリ一覧）
REQUIRED = ['id', 'title', 'theme', 'provider', 'license', 'type']
TYPES = {'geojson', 'vector-pmtiles', 'raster-xyz'}

def load_defs(only=None):
    defs = []
    for p in sorted(DS_DIR.glob('*/dataset.json')):
        d = json.loads(p.read_text(encoding='utf-8')); d['_dir'] = p.parent
        if only and d['id'] not in only: continue
        defs.append(d)
    defs.sort(key=lambda d: (d.get('order', 100), d['id']))
    return defs

def check(d, head):
    errs = []
    for k in REQUIRED:
        if not d.get(k): errs.append(f"{d.get('id')}: 必須項目 {k} がありません")
    if d.get('type') not in TYPES: errs.append(f"{d['id']}: type は {sorted(TYPES)} のどれか")
    if d.get('theme') not in {t['id'] for t in head['themes']}: errs.append(f"{d['id']}: theme '{d.get('theme')}' が _catalog.json の themes にありません")
    if d['_dir'].name != d['id']: errs.append(f"{d['id']}: フォルダ名({d['_dir'].name})とidを一致させてください")
    return errs

def run_prepare(d, gdf):
    pre = (d.get('input') or {}).get('prepare')
    if not pre: return gdf
    spec = importlib.util.spec_from_file_location('prep_' + d['id'], ROOT / pre)
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    return m.prepare(gdf)

def build_geojson(d):
    import geopandas as gpd
    inp = d['input']; gdf = gpd.read_file(ROOT / inp['path'], layer=inp.get('layer'))
    gdf = run_prepare(d, gdf)
    gdf = gdf[gdf.geometry.notna() & ~gdf.geometry.is_empty].to_crs(4326)
    keys = [f['key'] for f in d.get('fields', [])]
    missing = [k for k in keys if k not in gdf.columns]
    if missing: raise SystemExit(f"{d['id']}: prepare 後に列 {missing} がありません")
    gdf = gdf[keys + ['geometry']] if keys else gdf
    out = DOCS / 'data' / d['id']; out.mkdir(parents=True, exist_ok=True)
    fn = out / (d['id'] + '.geojson')
    if fn.exists(): fn.unlink()
    gdf.to_file(fn, driver='GeoJSON', COORDINATE_PRECISION=int(d.get('output', {}).get('precision', 6)))
    d['url'] = f"data/{d['id']}/{fn.name}"
    d['count'] = int(len(gdf)); d['bbox'] = [round(float(v), 5) for v in gdf.total_bounds]

def to_entry(d):
    e = {k: v for k, v in d.items() if k not in ('input', '_dir', '_built')}
    u = DOCS / e['url'] if e.get('url') and not e['url'].startswith('http') else None
    if u and u.exists():
        e['size'] = u.stat().st_size
        e['sha1'] = hashlib.sha1(u.read_bytes()).hexdigest()[:10]
    return e

def main(argv):
    head = json.loads(HEAD.read_text(encoding='utf-8'))
    only = [a for a in argv if not a.startswith('--')]
    defs = load_defs()
    errs = [e for d in defs for e in check(d, head)]
    if errs: print('\n'.join(errs)); sys.exit(1)
    if '--check' in argv:
        for d in defs:
            if d.get('url') and not d['url'].startswith('http') and not (DOCS / d['url']).exists() and not d.get('input'):
                print(f"{d['id']}: {d['url']} がありません"); sys.exit(1)
        cat = json.loads((DOCS / 'catalog' / 'catalog.json').read_text(encoding='utf-8'))
        ids = {x['id'] for x in cat['datasets']}
        lost = [d['id'] for d in defs if d['id'] not in ids]
        if lost: print('catalog.json に未登録(build.py を実行):', lost); sys.exit(1)
        for x in cat['datasets']:
            if not x['url'].startswith('http') and not (DOCS / x['url']).exists(): print('ファイルなし', x['url']); sys.exit(1)
        print('OK', len(cat['datasets']), 'datasets'); return
    for d in defs:
        if only and d['id'] not in only: continue
        if d.get('input'):
            print('build', d['id']); build_geojson(d)
        d['_built'] = True
    # 既存カタログに、今回作らなかったデータセットの生成結果(url/bbox/count)を引き継ぐ
    old = {}
    cp = DOCS / 'catalog' / 'catalog.json'
    if cp.exists(): old = {x['id']: x for x in json.loads(cp.read_text(encoding='utf-8'))['datasets']}
    ents = []
    for d in defs:
        if not d.get('_built') and d['id'] in old:
            for k in ('url', 'bbox', 'count'): d.setdefault(k, old[d['id']].get(k))
        ents.append(to_entry(d))
    cat = {k: v for k, v in head.items()}
    cat['generated'] = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).strftime('%Y-%m-%d')
    cat['datasets'] = ents
    cp.parent.mkdir(parents=True, exist_ok=True)
    cp.write_text(json.dumps(cat, ensure_ascii=False, indent=1), encoding='utf-8')
    print('catalog:', len(ents), 'datasets')

if __name__ == '__main__': main(sys.argv[1:])
