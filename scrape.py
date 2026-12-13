#!/usr/bin/env python3
"""從文化部「博物之島」（museums.moc.gov.tw）抓全台館所的公開資料，快取在 raw/。

用法：python3 -I scrape.py          # 只抓還沒抓過的頁面
      python3 -I scrape.py --fresh  # 全部重抓（更新資料時用）
輸出：raw/list/page-N.html、raw/detail/<id>.html、raw/moc.json（解析後的清單）
之後再跑 build.py 合併人工查證資料，產生 data.js。
"""
import html, json, os, re, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
BASE = "https://museums.moc.gov.tw"
UA = "Mozilla/5.0 (museum-map catalog; public data)"
FRESH = "--fresh" in sys.argv


def get(url, path):
    if os.path.exists(path) and not FRESH and os.path.getsize(path) > 2000:
        return open(path, encoding="utf8").read()
    for attempt in range(3):
        r = subprocess.run(["curl", "-sL", "-m", "40", "-A", UA, url], capture_output=True)
        t = r.stdout.decode("utf8", "replace")
        if len(t) > 2000:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            open(path, "w", encoding="utf8").write(t)
            time.sleep(0.4)
            return t
        time.sleep(2 + attempt * 3)
    print("抓取失敗：", url)
    return ""


def clean(s):
    s = re.sub(r"<br\s*/?>", "\n", s)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    s = re.sub(r"[ \t\r　]+", " ", s)
    return re.sub(r"\s*\n\s*", "\n", s).strip()


def section(t, title):
    """取出 <h3>…title…</h3> 之後到下一個 </section> 的 HTML。"""
    m = re.search(r"<h3>(?:(?!</h3>).)*?" + re.escape(title) + r".*?</h3>(.*?)</section>", t, re.S)
    return m.group(1) if m else ""


def parse(mid, t):
    d = {"id": mid}
    m = re.search(r"<title>\s*(.*?)\s*-\s*博物之島", t, re.S)
    d["name"] = html.unescape(m.group(1)).strip() if m else ""
    d["intro"] = clean(section(t, "單位簡介"))
    d["heritage"] = [clean(x) for x in re.findall(r'<div class="MusAsset_item">(.*?)</div>', t, re.S)]
    d["facilities"] = [clean(x) for x in re.findall(r'<div class="Mus_facility_name">(.*?)</div>', t, re.S)]
    for key, cls in (("hardware", "hardware"), ("software", "software")):
        m = re.search(r'MusAccess_box ' + cls + r'">(.*?)</ul>', t, re.S)
        d[key] = [clean(x) for x in re.findall(r"<li>(.*?)</li>", m.group(1), re.S)] if m else []
    m = re.search(r'class="BasicInfo_address">(.*?)</p>', t, re.S)
    d["address"] = clean(m.group(1)) if m else ""
    contact = [clean(x) for x in re.findall(r"<p[^>]*>(.*?)</p>", section(t, "聯絡資訊"), re.S)]
    d["phone"] = next((c for c in contact if "@" not in c and re.search(r"\d", c)), "")
    theme = section(t, "主題屬性")
    m = re.search(r'<div class="(?:BasicInfo_MainCate\w*|theme)">(.*?)</div>', theme, re.S)
    d["theme"] = clean(m.group(1)) if m else ""
    m = re.search(r"<span>(.*?)</span>", theme, re.S)
    d["subthemes"] = clean(m.group(1)).split() if m else []
    d["scale"] = clean(section(t, "館所規模"))
    m = re.search(r"官方網站/部落格.*?<a[^>]*href=\"([^\"]+)\"", t, re.S)
    d["website"] = html.unescape(m.group(1)).strip() if m else ""
    m = re.search(r"<span>Facebook</span>.*?<a[^>]*href=\"([^\"]+)\"", t, re.S)
    d["facebook"] = html.unescape(m.group(1)).strip() if m else ""
    la = re.search(r"lat = '([^']*)'", t)
    lo = re.search(r"lng = '([^']*)'", t)
    d["lat"] = la.group(1) if la else ""
    d["lng"] = lo.group(1) if lo else ""
    try:  # 少數館把經緯度填反了
        if float(d["lat"]) > 100 > float(d["lng"]):
            d["lat"], d["lng"] = d["lng"], d["lat"]
    except ValueError:
        pass
    m = re.search(r'id="OpenTime".*?<div class="content_box[^"]*">(.*?)</div>', t, re.S)
    d["hours"] = clean(m.group(1)) if m else ""
    m = re.search(r'id="admissionFee".*?<div class="content_box[^"]*">(.*?)</div>\s*</div>\s*<div style="display: none;" id="OpenDate"', t, re.S)
    fee = m.group(1) if m else ""
    d["feeTitle"] = [clean(x) for x in re.findall(r"<h3>(.*?)</h3>", fee, re.S)]
    rows = []
    for tr in re.findall(r'<div class="div2tr">(.*?)</div>\s*(?=<div class="div2tr">|</div>)', fee, re.S):
        cells = [clean(x) for x in re.findall(r'<div class="div2td"[^>]*>(.*?)</div>', tr + "</div>", re.S)]
        if len(cells) >= 2:
            rows.append(cells[:3])
    d["fees"] = rows
    m = re.search(r'<img src="(/Upload/FrontPhoto/[^"]+)"', t)
    d["photo"] = BASE + m.group(1) if m else ""
    return d


def list_ids():
    """清單頁要用表單 POST 翻頁（GET ?page= 會被忽略），而且排序不固定，所以多跑幾輪直到不再出現新館。"""
    jar = os.path.join(RAW, "cookies.txt")
    cache = os.path.join(RAW, "ids.json")
    if os.path.exists(cache) and not FRESH:
        return json.load(open(cache))
    os.makedirs(RAW, exist_ok=True)

    def curl(*args):
        r = subprocess.run(["curl", "-sL", "-m", "40", "-b", jar, "-c", jar, "-A", UA, *args], capture_output=True)
        return r.stdout.decode("utf8", "replace")

    first = curl(f"{BASE}/MusData")
    tok = re.search(r'id="SearchForm"[^>]*><input name="__RequestVerificationToken" type="hidden" value="([^"]+)', first).group(1)
    last = int(re.search(r'PagedList-skipToLast"><a href="/MusData\?page=(\d+)', first).group(1))
    ids, stale = [], 0
    for rnd in range(1, 7):
        before = len(ids)
        for page in range(1, last + 1):
            t = curl("--data-urlencode", "__RequestVerificationToken=" + tok,
                     "--data-urlencode", "MuseumQuery.CityId=00000000-0000-0000-0000-000000000000",
                     "--data-urlencode", f"page={page}", f"{BASE}/MusData")
            # 只取清單區塊，避開每頁都有的推薦館所
            body = t.split('id="webListMuseum"')[0]
            for i in dict.fromkeys(re.findall(r"/MusData/Detail\?museumsId=([0-9a-f-]{36})", body)):
                if i not in ids:
                    ids.append(i)
            time.sleep(0.25)
        print(f"第 {rnd} 輪：{last} 頁，累計 {len(ids)} 館", flush=True)
        stale = stale + 1 if len(ids) == before else 0
        if stale >= 1 and len(ids) >= (last - 1) * 6:
            break
    json.dump(ids, open(cache, "w"))
    return ids


def main():
    ids = list_ids()
    out = []
    for n, mid in enumerate(ids, 1):
        t = get(f"{BASE}/MusData/Detail?museumsId={mid}", os.path.join(RAW, "detail", mid + ".html"))
        if not t:
            continue
        d = parse(mid, t)
        if d["name"]:
            out.append(d)
        if n % 50 == 0:
            print(f"詳細頁 {n}/{len(ids)}", flush=True)
    json.dump(out, open(os.path.join(RAW, "moc.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print("完成：", len(out), "館 →", os.path.join(RAW, "moc.json"))


if __name__ == "__main__":
    main()
