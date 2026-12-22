# ふくいジオプラットフォーム（仮称）

福井県の地理空間情報（民家群地区・水仙畑・行政界など）を、1つの地図に重ねて見るための静的WebGISです。
[交通事故マップ](https://github.com/ujigis/traffic-accident-map) と同じ **MapLibre GL JS + PMTiles + GitHub Pages** の構成で、サーバは不要です。

将来は、県・市町などが持つ地理空間情報を共有できる基盤に育てることを想定し、
**「データを足すのに、コードを書き換えなくてよい」** 設計にしています（詳しくは [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)）。

## いま載っているデータ
| ID | 内容 | 件数 |
|---|---|---|
| minka | 伝統的民家群保存活用推進地区 地区範囲（51地区、位置合わせ v10） | 51 |
| suisenbata | 水仙畑（越前海岸の水仙畑 下岬の文化的景観）v1 | 222 |
| admin | 都道府県界・市区町村界（交通事故マップと共通） | － |
| chome | 町丁・字界 福井県（交通事故マップと共通） | － |

## 構成
```
datasets/      データセットの定義（1データ=1フォルダ。dataset.json と、必要なら prepare.py）
sources/       元データ（gpkg など。公開用に変換する前のもの）
pipeline/      build.py … 元データ → docs/data/ と docs/catalog/catalog.json を作る
docs/          公開サイト本体（index.html, js/, css/, plugins/, lib/, data/, catalog/）
.github/       GitHub Pages への自動公開
```
画面は `docs/catalog/catalog.json` だけを読んでレイヤー一覧・凡例・詳細表示を作ります。

## データを足す・直す
[docs/DATA_GUIDE.md](docs/DATA_GUIDE.md) を見てください。要点は次の3つです。
1. `datasets/<id>/dataset.json` を作る（題名、出典、利用条件、見た目、表示する列）
2. 元データを `sources/` に置く（必要なら `prepare.py` で整える）
3. `python pipeline/build.py` を実行して、できたファイルをコミット

## ローカルで確認する
PMTiles は Range 要求が必要です。`python -m http.server` は使えません。
```
npx http-server docs -p 8099 -c-1
```
その後 http://localhost:8099/ を開きます。

## データ作成環境
```
pip install -r requirements.txt
python pipeline/build.py
```

## 公開（GitHub Pages）
1. GitHub で新しいリポジトリ（Public）を作る（例: `fukui-geo-platform`）
2. このフォルダの中身を push
3. Settings → Pages → Source を「GitHub Actions」に
4. push後、数分で `https://<ユーザー名>.github.io/<リポジトリ名>/` に公開されます

## 公開前に確認すること
- 各データの **利用条件**（`license`）と **提供元**（`provider`）が、`要確認` のままのものがあります。民家群地区・水仙畑は、元の提供元に公開してよいか確認してください。
- 民家群地区は、県のPDFを位置合わせした概略です。「公式の範囲ではない」旨を画面に出しています。
