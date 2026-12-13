#!/usr/bin/env python3
"""全台博物館友善地圖：把 raw/moc.json（scrape.py 抓的博物之島資料）和人工查證資料合併成 data.js。

用法：python3 -I build.py
人工查證資料（都要附出處網址，用館名對應，台／臺、空白、括號不影響比對）：
  curated/easyread.json  易讀本     name, easyread, downloadUrl, source
  curated/social.json    社會處方箋 name, social, dementia, senior, desc, source
  curated/access.json    無障礙服務 name, wheelchair, stroller, parking, accParking, nursing, visual, hearing, kids,
                                    freeDisabled, freeSenior, hours, closed, note, source
  curated/geo.json       缺座標的館的補查座標（館名 → lat, lng, by）
  curated/extra.json     博物之島沒有收錄的館：name, city, theme, address, lat, lng, phone, website, hours
"""
import datetime, hashlib, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CITIES = ["基隆市", "臺北市", "新北市", "桃園市", "新竹市", "新竹縣", "苗栗縣", "臺中市", "彰化縣", "南投縣", "雲林縣",
          "嘉義市", "嘉義縣", "臺南市", "高雄市", "屏東縣", "宜蘭縣", "花蓮縣", "臺東縣", "澎湖縣", "金門縣", "連江縣"]
FAC = {"停車場": "park", "餐飲區": "food", "哺集乳室": "nursing", "兒童或親子館／區": "kids"}
HARD = {"無障礙通道(坡道)": "ramp", "整體動線便於輪椅、手推車通行": "ramp", "無障礙電梯": "lift", "無障礙廁所": "wc",
        "無障礙汽(機)車位": "accpark", "電動輪椅充電": "charge"}
SOFT = {"輔具借用": "aid", "友善導覽": "guide", "電動輪椅充電": "charge"}
ACC = {"wheelchair": "aid", "stroller": "stroller", "parking": "park", "accParking": "accpark", "nursing": "nursing",
       "visual": "visual", "hearing": "hearing", "kids": "kids"}
# 地址沒寫縣市的館
CITY_FIX = {"台東故事館": "臺東縣", "臺東縣臺東市順天宮": "臺東縣", "阿底旦文化故事館": "臺東縣", "雄鎮北門": "高雄市",
            "紅毛港文化園區": "高雄市", "板陶窯工藝園區": "嘉義縣", "板頭文化藝術村": "嘉義縣", "溪州鄉農用地方文化館": "彰化縣",
            "紙寮窩造紙工坊": "新竹縣"}
ORDER = ["easy", "social", "dementia", "senior", "ramp", "lift", "wc", "aid", "charge", "visual", "hearing", "guide",
         "kids", "nursing", "stroller", "park", "accpark", "free", "food"]


def norm(s):
    s = (s or "").replace("台", "臺")
    return re.sub(r"[\s\-－—–·・()（）\[\]「」『』,，、.。:：]", "", s).lower()


def load(name):
    p = os.path.join(HERE, "curated", name)
    return json.load(open(p, encoding="utf8")) if os.path.exists(p) else []


def city_of(addr):
    a = re.sub(r"^\d{3,6}", "", (addr or "").strip()).replace("台", "臺")
    for c in CITIES:
        if a.startswith(c):
            return c
    for c in CITIES:
        if c in a[:12]:
            return c
    return ""


def short(text, limit=170):
    t = re.sub(r"\s+", " ", text or "").strip()
    if len(t) <= limit:
        return t
    cut = t[:limit]
    i = max(cut.rfind("。"), cut.rfind("；"), cut.rfind("！"))
    return cut[: i + 1] if i > 60 else cut.rstrip("，、 ") + "…"


def ok_url(u):
    u = (u or "").strip()
    if u and not re.match(r"https?://", u, re.I) and re.match(r"[\w.-]+\.[a-z]{2,}", u):
        u = "http://" + u
    return u if re.match(r"https?://\S+$", u, re.I) else ""


def main():
    moc = json.load(open(os.path.join(HERE, "raw", "moc.json"), encoding="utf8"))
    recs, index = [], {}
    for x in moc:
        try:
            lat, lng = float(x["lat"]), float(x["lng"])
            if not (21.5 < lat < 26.6 and 117.9 < lng < 122.3):
                lat = lng = None
        except ValueError:
            lat = lng = None
        f = set()
        for src, table in ((x["facilities"], FAC), (x["hardware"], HARD), (x["software"], SOFT)):
            for v in src:
                if v in table:
                    f.add(table[v])
        free = bool(x["feeTitle"]) and all(t == "全部免費" for t in x["feeTitle"])
        if free:
            f.add("free")
        other = [v for v in x["facilities"] + x["hardware"] + x["software"]
                 if v not in FAC and v not in HARD and v not in SOFT and v not in ("其他", "廁所", "諮詢服務臺")]
        r = {"id": x["id"][:8], "n": x["name"].strip(), "city": city_of(x["address"]), "theme": x["theme"],
             "sub": x["subthemes"], "addr": re.sub(r"^\d{3,6}\s*", "", x["address"]), "tel": x["phone"],
             "web": ok_url(x["website"]), "fb": ok_url(x["facebook"]),
             "moc": "https://museums.moc.gov.tw/MusData/Detail?museumsId=" + x["id"],
             "lat": lat, "lng": lng, "hours": x["hours"][:400], "fee": [r[:3] for r in x["fees"]][:8], "free": free,
             "intro": short(x["intro"]), "her": x["heritage"], "other": list(dict.fromkeys(other)), "_f": f}
        recs.append(r)
        index[norm(r["n"])] = r

    for x in load("extra.json"):
        r = {"id": "x" + hashlib.md5(x["name"].encode("utf8")).hexdigest()[:7], "n": x["name"], "city": x.get("city", ""),
             "theme": x.get("theme", "綜合與其他"), "sub": [], "addr": x.get("address", ""), "tel": x.get("phone", ""),
             "web": ok_url(x.get("website")), "fb": "", "moc": "", "lat": x.get("lat"), "lng": x.get("lng"),
             "hours": x.get("hours", ""), "fee": [], "free": bool(x.get("free")), "intro": x.get("intro", ""),
             "her": [], "other": [], "_f": {"free"} if x.get("free") else set()}
        recs.append(r)
        index[norm(r["n"])] = r

    # 博物之島沒填座標的館：用 curated/geo.json（OpenStreetMap 查得；by!=name 表示只到路段或鄉鎮）
    gp = os.path.join(HERE, "curated", "geo.json")
    geo = json.load(open(gp, encoding="utf8")) if os.path.exists(gp) else {}
    for r in recs:
        g = geo.get(r["n"])
        if g and not r.get("lat"):
            r["lat"], r["lng"] = g["lat"], g["lng"]
            if g.get("by") != "name":
                r["approx"] = 1
        if not r["city"]:
            r["city"] = CITY_FIX.get(r["n"], "")
        if not r["theme"]:
            r["theme"] = "綜合與其他"

    def find(name):
        k = norm(name)
        if k in index:
            return index[k]
        hits = [r for kk, r in index.items() if k and (k in kk or kk in k)]
        return hits[0] if len(hits) == 1 else None

    missing = []
    for x in load("easyread.json"):
        r = find(x["name"])
        if not r:
            missing.append(("易讀本", x["name"])); continue
        r["_f"].add("easy")
        r["easy"] = {"t": x.get("easyread", ""), "url": ok_url(x.get("downloadUrl")), "src": ok_url(x.get("source"))}
    for x in load("social.json"):
        r = find(x["name"])
        if not r:
            missing.append(("社會處方箋", x["name"])); continue
        for k in ("social", "dementia", "senior"):
            if x.get(k):
                r["_f"].add(k)
        r["soc"] = {"t": x.get("desc", ""), "src": ok_url(x.get("source"))}
    for x in load("access.json"):
        r = find(x["name"])
        if not r:
            missing.append(("無障礙", x["name"])); continue
        for k, flag in ACC.items():
            if x.get(k) is True:
                r["_f"].add(flag)
        notes = []
        if x.get("freeDisabled"):
            notes.append("身心障礙者及陪同者免票")
        if x.get("freeSenior"):
            notes.append("65 歲以上有免票或優待（依館方規定）")
        if x.get("note"):
            notes.append(x["note"])
        r["acc"] = {"t": "；".join(notes), "src": ok_url(x.get("source"))}
        if not r["hours"] and x.get("hours"):
            r["hours"] = x["hours"] + ("\n休館：" + x["closed"] if x.get("closed") else "")

    out = []
    for r in recs:
        flags = r.pop("_f")
        r["f"] = [k for k in ORDER if k in flags]
        out.append({k: v for k, v in r.items() if v not in ("", None, [], False)})
    out.sort(key=lambda r: r["n"])
    ids = [r["id"] for r in out]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        sys.exit(f"id 重複：{dup}")
    meta = {"updated": datetime.date.today().isoformat(), "total": len(out)}
    js = "window.MUSEUMS=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\nwindow.META=" + \
         json.dumps(meta, ensure_ascii=False) + ";\n"
    open(os.path.join(HERE, "data.js"), "w", encoding="utf8").write(js)
    from collections import Counter
    c = Counter(k for r in out for k in r.get("f", []))
    print(f"館所 {len(out)}；無座標 {sum(1 for r in out if 'lat' not in r)}；無縣市 {sum(1 for r in out if 'city' not in r)}")
    print("特色統計：", {k: c[k] for k in ORDER})
    if missing:
        print("⚠ 查證資料對不到館所（請補進 curated/extra.json 或修正館名）：")
        for kind, n in missing:
            print("  ", kind, n)


if __name__ == "__main__":
    main()
