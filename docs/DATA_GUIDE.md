# データの追加・更新の手順

## A. ファイル（gpkg・shp・GeoJSON）から足す

1. **元データを置く**: `sources/<名前>.gpkg` など。
2. **フォルダを作る**: `datasets/<id>/dataset.json`（`<id>` は半角英数。フォルダ名と `id` を同じにする）。
3. **必要なら整形スクリプト**: `datasets/<id>/prepare.py` に `prepare(gdf) -> gdf` を書く（列名の変更、集約、面積計算など）。
4. **実行**: `python pipeline/build.py <id>`。`docs/data/<id>/` と `docs/catalog/catalog.json` ができる。
5. **確認**: `npx http-server docs -p 8099 -c-1` で表示を見る。
6. **コミット**して push。

## B. 外部の地図タイル（ハザードマップなど）を足す
元データは不要。`dataset.json` に `"type": "raster-xyz"` と `url`（`{z}/{x}/{y}` 入り）を書き、`build.py` を実行する。

```json
{
  "id": "hazard-flood", "theme": "disaster", "title": "洪水浸水想定区域（想定最大規模）",
  "type": "raster-xyz", "url": "https://disaportaldata.gsi.go.jp/raster/01_flood_l2_shinsuishin_data/{z}/{x}/{y}.png",
  "maxzoom": 17, "provider": "国土交通省 ハザードマップポータルサイト", "license": "要確認",
  "source": {"name": "重ねるハザードマップ", "url": "https://disaportal.gsi.go.jp/"},
  "attribution": "国土交通省",
  "display": {"geometry": "polygon", "interactive": false, "legend": [{"label": "浸水想定", "color": "#2b8cbe"}]}
}
```

## C. PMTiles（大きなデータ）を足す
`tippecanoe` で `docs/data/<id>/<id>.pmtiles` を作り、`dataset.json` に `"type": "vector-pmtiles"` と `"url"` を書く。見た目は `display.layers` に MapLibre のレイヤー定義（`sourceLayer`, `type`, `paint`）を書く。`datasets/admin/dataset.json` が実例。

## dataset.json の項目

| 項目 | 必須 | 説明 |
|---|:-:|---|
| `id` | ○ | 半角英数。フォルダ名と同じ |
| `title` / `short` | ○/ | 一覧の題名 / 短い名前 |
| `theme` | ○ | `datasets/_catalog.json` の `themes` のid |
| `description` | | データの説明 |
| `provider` | ○ | 提供元・作成者 |
| `license` | ○ | 利用条件（不明なら「要確認」） |
| `source` | | `{name, url}` 出典 |
| `version` / `updated` | | 版・更新日 |
| `type` | ○ | `geojson` / `vector-pmtiles` / `raster-xyz` |
| `input` | | `{path, layer, prepare}` 元データ（なければ `url` を直接書く） |
| `fields` | | 残す列 `[{key, label, unit, digits}]`（公開しない列は書かない） |
| `display.geometry` | | `polygon` / `line` / `point` |
| `display.style` | | `{fill:{color,opacity}, line:{color,width}, colorBy:{field,values,default}}` |
| `display.layers` | | MapLibre のレイヤー定義を直接書く（`style` より優先） |
| `display.title` / `subtitle` | | 詳細カードの見出し。列名、または `{name}` のような雛形 |
| `display.popupFields` | | 詳細カードに出す列 |
| `display.search` | | 検索対象の列（GeoJSONのみ） |
| `display.key` | | 選択をURLに残すときの列（一意な値） |
| `display.hover` | | ホバーで名前を表示 |
| `display.minzoom` / `maxzoom` | | 表示するズーム範囲 |
| `display.interactive` | | `false` でクリック対象から外す |
| `caveats` | | 注意点の文章（詳細カードとダイアログに表示） |
| `order` | | 一覧と重なりの順（小さいほど上・手前） |

## 公開してはいけないもの
個人情報、希少種の位置、利用条件で再配布が禁じられたデータは入れない。迷ったら `license` を「要確認」にして、提供元に確認する。
