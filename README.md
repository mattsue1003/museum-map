# 全台博物館友善地圖

幫長者、身心障礙者與帶孩子的家庭，找到適合一起去的博物館：易讀本、社會處方箋、無障礙設施、停車場、親子區，一張地圖篩選全台館所。

網站：https://mattsue1003.github.io/museum-map/

## 資料

- 館所基本資料、設施與無障礙服務：文化部「博物之島」（museums.moc.gov.tw）各館填報的公開資料。
- 易讀本、社會處方箋、失智友善、視障／聽障服務等：人工查證，放在 `curated/`，每筆附出處。
- 地圖：Leaflet ＋ OpenStreetMap。

## 更新

```
python3 -I scrape.py --fresh   # 重抓博物之島
python3 -I build.py            # 合併 curated/ → data.js
```

服務內容可能調整，出發前請再向館方確認。
