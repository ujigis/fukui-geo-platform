"""農業地域類型（旧市区町村単位）の整形。第1次・第2次の2つのデータセットで共通に使う。"""
import shapely
import geopandas as gpd

C1 = {'1': '都市的地域', '2': '平地農業地域', '3': '中間農業地域', '4': '山間農業地域'}
C2 = {'1': '水田型', '2': '田畑型', '3': '畑地型'}
NONE1 = '分類なし'

def prepare(gdf):
    g = gdf.copy()
    def nm(r):
        for k in ('農業地域類型_旧市区町村名', 'KCITY_NAME', 'CITY_NAME'):
            v = r.get(k)
            if isinstance(v, str) and v: return v
        return ''
    g['name'] = g.apply(nm, axis=1)
    g['city'] = g['CITY_NAME']
    g['class1'] = g['農業地域類型_第1次分類'].map(lambda v: C1.get(str(v), NONE1))
    g['class2'] = g['農業地域類型_第2次分類'].map(lambda v: C2.get(str(v), NONE1))
    g['area_ha'] = g.to_crs(6675).geometry.area / 10000.0
    # 隣り合う境界が食い違わないように、面全体をまとめて簡略化（約15m）
    g = g.to_crs(4326)
    try:
        g['geometry'] = shapely.coverage_simplify(g.geometry.values, 0.00015)
    except Exception:
        g['geometry'] = g.geometry.simplify(0.00015, preserve_topology=True)
    return g[['city', 'name', 'class1', 'class2', 'area_ha', 'geometry']]
