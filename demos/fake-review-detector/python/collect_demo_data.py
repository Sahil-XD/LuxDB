"""Collects the data used by the demo page (run once, before the demo).

Steam:  daily review counts + a sample of reviews for Helldivers 2,
        15 Apr - 25 May 2024 (the PSN review bomb), from Steam's official
        GetAppReviews API (no key needed).
Amazon: a slice of the Amazon Reviews 2023 "Digital Music" category
        (UC San Diego McAuley Lab), picked around the most suspicious
        products, so the browser does not have to load all 130k reviews.

Output: data/steam_helldivers2.js and data/amazon_digital_music.js
        (plain JS files, so index.html works by double-clicking it).

Usage:  python collect_demo_data.py steam
        python collect_demo_data.py amazon <reviews.jsonl.gz> <meta.jsonl.gz>
"""
import collections
import datetime
import gzip
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "data")

STEAM_API = "https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/"
APPID = 553850  # Helldivers 2
START = datetime.date(2024, 4, 15)
END = datetime.date(2024, 5, 25)


def steam_day(day):
    start = int(datetime.datetime(day.year, day.month, day.day, tzinfo=datetime.timezone.utc).timestamp())
    query = {
        "appid": APPID,
        "filter": 1,
        "num_per_page": 100,
        "purchase_type": 1,
        "filter_offtopic_activity": False,
        "date_range_start": start,
        "date_range_end": start + 86399,
    }
    url = STEAM_API + "?" + urllib.parse.urlencode({"input_json": json.dumps(query)})
    with urllib.request.urlopen(url, timeout=30) as resp:
        return json.load(resp)["response"]


def collect_steam():
    days, reviews = [], []
    day = START
    while day <= END:
        r = steam_day(day)
        s = r.get("query_summary", {})
        days.append({"date": day.isoformat(), "up": s.get("total_positive", 0), "down": s.get("total_negative", 0)})
        for x in r.get("reviews", []):
            a = x["author"]
            reviews.append({
                "id": x["recommendationid"],
                "user": a["steamid"][-6:],
                "ts": x["timestamp_created"],
                "up": x["voted_up"],
                "hours": round(a.get("playtime_at_review", 0) / 60, 1),
                "nrev": a.get("num_reviews", 0),
                "free": x.get("received_for_free", False),
                "refunded": x.get("refunded", False),
                "votes": x.get("votes_up", 0),
                "text": x["review"][:600],
            })
        print(day, days[-1]["up"], days[-1]["down"], len(r.get("reviews", [])))
        day += datetime.timedelta(days=1)
        time.sleep(1.2)
    data = {"source": "steam", "name": "Helldivers 2", "appid": APPID, "days": days, "reviews": reviews}
    write_js("steam_helldivers2.js", "STEAM_DATA", data)


def clean(text):
    return html.unescape(re.sub(r"<[^>]+>", " ", text or "")).strip()


def ring_products(rows, window=3 * 86400):
    """Products where two accounts reviewed together (within 3 days) on 2+ products."""
    by_product = collections.defaultdict(list)
    for r in rows:
        by_product[r["parent_asin"]].append((r["timestamp"] // 1000, r["user_id"]))
    shared = collections.defaultdict(set)
    for asin, lst in by_product.items():
        lst.sort()
        for i in range(len(lst)):
            for j in range(i + 1, len(lst)):
                if lst[j][0] - lst[i][0] > window:
                    break
                if lst[i][1] != lst[j][1]:
                    shared[tuple(sorted((lst[i][1], lst[j][1])))].add(asin)
    out = set()
    for products in shared.values():
        if len(products) >= 2:
            out |= products
    return out


def collect_amazon(reviews_path, meta_path):
    rows = []
    for line in gzip.open(reviews_path, "rt", encoding="utf-8"):
        r = json.loads(line)
        rows.append(r)

    norm = lambda t: re.sub(r"\s+", " ", clean(t).lower())
    text_count = collections.Counter(norm(r["text"]) for r in rows if len(norm(r["text"])) > 40)
    user_day = collections.Counter((r["user_id"], r["timestamp"] // 86400000) for r in rows)

    # a product is interesting if its reviews contain copied text or same-day floods
    score = collections.Counter()
    for r in rows:
        if text_count.get(norm(r["text"]), 0) >= 3:
            score[r["parent_asin"]] += 1
        if user_day[(r["user_id"], r["timestamp"] // 86400000)] >= 10:
            score[r["parent_asin"]] += 1
    per_product = collections.Counter(r["parent_asin"] for r in rows)
    suspicious = [asin for asin, _ in score.most_common(60)]
    busy_normal = [asin for asin, n in per_product.most_common(80) if asin not in score][:20]
    keep = set(suspicious) | set(busy_normal) | ring_products(rows)

    titles = {}
    for line in gzip.open(meta_path, "rt", encoding="utf-8"):
        m = json.loads(line)
        if m["parent_asin"] in keep:
            titles[m["parent_asin"]] = (m.get("title") or "").strip()[:90]

    # counted over the FULL category, so the demo knows each reviewer's real activity
    user_total = collections.Counter(r["user_id"] for r in rows)

    reviews = []
    for r in rows:
        if r["parent_asin"] in keep:
            reviews.append({
                "id": len(reviews),
                "product": r["parent_asin"],
                "user": r["user_id"][-6:],
                "ts": r["timestamp"] // 1000,
                "rating": int(r["rating"]),
                "verified": r.get("verified_purchase", False),
                "votes": r.get("helpful_vote", 0),
                "userDay": user_day[(r["user_id"], r["timestamp"] // 86400000)],
                "userTotal": user_total[r["user_id"]],
                "text": clean(r["text"])[:600],
            })
    products = [{"asin": a, "title": titles.get(a) or a, "count": per_product[a]} for a in keep]
    products.sort(key=lambda p: -p["count"])
    data = {"source": "amazon", "name": "Amazon Digital Music", "products": products, "reviews": reviews}
    write_js("amazon_digital_music.js", "AMAZON_DATA", data)


def write_js(filename, var, data):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, filename)
    with open(path, "w", encoding="utf-8") as f:
        f.write("const " + var + " = " + json.dumps(data, ensure_ascii=False) + ";\n")
    print("wrote", path, len(data["reviews"]), "reviews")


if __name__ == "__main__":
    if sys.argv[1] == "steam":
        collect_steam()
    else:
        collect_amazon(sys.argv[2], sys.argv[3])
