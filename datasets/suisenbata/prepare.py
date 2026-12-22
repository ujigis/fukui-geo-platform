"""水仙畑: CAD由来の列(アイテムID, 原点X/Y/Z 等)を落として、IDと面積だけにする。"""
import geopandas as gpd

def prepare(gdf):
    g = gdf.copy()
    g = g[g.geometry.notna() & ~g.geometry.is_empty]
    g['area_m2'] = g.to_crs(2448).area           # 元データは平面直角座標系 第VI系(EPSG:2448)
    g = g[g['area_m2'] >= 1].copy()               # 1㎡未満のごく小さな図形(作図時のゴミ)は除く
    g['id'] = g['アイテムID'].astype(int)
    return g
