"""民家群地区: 公開用に整える。元データの列名を英語キーにし、1地区=1レコードにまとめる。"""
import geopandas as gpd

METHOD = [  # (元の文字列に含まれる語, 公開用の表記)
    ('特徴点照合', '自動（地理院地図と特徴点照合）'),
    ('鯖江市都市計画図', '自動（鯖江市都市計画図と照合）'),
    ('ベクトルタイル', '自動（地理院ベクトルタイルと照合）'),
    ('目印', '半自動（目印を指定して位置合わせ）'),
    ('色抽出', '半自動（目印を指定して位置合わせ）'),
]

def prepare(gdf):
    gdf = gdf.copy()
    gdf['method'] = gdf['手法'].map(lambda s: next((v for k, v in METHOD if k in str(s)), str(s)))
    gdf['err_m'] = gdf['誤差m'].astype(float)
    gdf['match'] = gdf['一致度'].astype(float)
    g = gdf.rename(columns={'市町': 'city', '地区名': 'name', '所在地': 'address', '通称': 'alias', '世帯数': 'households',
                            '民家戸数': 'minka_n', '歴史特徴': 'history', '主な活動': 'activities', '範囲PDF': 'range_pdf', '写真URL': 'photo_url',
                            '指定年度': 'designated', '写真小URL': 'photo_s'})
    # 県のページの「状況」欄と同じ書き方
    def status(r):
        a = f"世帯数 約{int(r['households'])}世帯" if r['households'] == r['households'] and r['households'] is not None else ''
        b = f"伝統的民家等 {int(r['minka_n'])}戸" if r['minka_n'] == r['minka_n'] and r['minka_n'] is not None else ''
        return '\n'.join(x for x in (a, b) if x)
    g['status'] = g.apply(status, axis=1)
    g['activities'] = g['activities'].map(lambda t: str(t).replace(' ・', '\n・').strip())
    # 大野市 城下町地区のように1地区が複数ポリゴンのものは、1つにまとめる
    g = g.dissolve(by=['city', 'name'], aggfunc='first', as_index=False)
    g['area_ha'] = g.to_crs(2448).area / 10000
    return g
