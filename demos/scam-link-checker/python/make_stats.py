"""Read data/scam_list.js and work out the numbers for the Stats and Brand Watch pages.

Writes data/stats.js. Pure Python, no extra libraries.
Usage (from the scam-link-checker folder): python python/make_stats.py
"""
import collections
import json

BRANDS = {  # brand -> its real websites
    "Google": ["google.com", "gmail.com", "youtube.com"], "Amazon": ["amazon.in", "amazon.com", "amazonaws.com"],
    "Flipkart": ["flipkart.com"], "Paytm": ["paytm.com"], "PhonePe": ["phonepe.com"], "SBI": ["sbi.co.in", "onlinesbi.sbi"],
    "HDFC Bank": ["hdfcbank.com"], "ICICI Bank": ["icicibank.com"], "IRCTC": ["irctc.co.in"], "WhatsApp": ["whatsapp.com"],
    "Instagram": ["instagram.com"], "Facebook": ["facebook.com"], "Netflix": ["netflix.com"], "Microsoft": ["microsoft.com", "live.com", "office.com"],
    "Apple": ["apple.com", "icloud.com"], "PayPal": ["paypal.com"], "LinkedIn": ["linkedin.com"], "Telegram": ["telegram.org", "telegra.ph", "t.me"],
    "Coinbase": ["coinbase.com"], "Binance": ["binance.com"], "Roblox": ["roblox.com"], "Steam": ["steamcommunity.com", "steampowered.com"],
    "DHL": ["dhl.com"], "FedEx": ["fedex.com"]
}
KEYS = {"Google": ["google"], "Amazon": ["amazon"], "Flipkart": ["flipkart"], "Paytm": ["paytm"], "PhonePe": ["phonepe"],
        "SBI": ["sbi"], "HDFC Bank": ["hdfc"], "ICICI Bank": ["icici"], "IRCTC": ["irctc"], "WhatsApp": ["whatsapp"],
        "Instagram": ["instagram"], "Facebook": ["facebook"], "Netflix": ["netflix"], "Microsoft": ["microsoft", "outlook", "office365"],
        "Apple": ["apple", "icloud"], "PayPal": ["paypal"], "LinkedIn": ["linkedin"], "Telegram": ["telegram"], "Coinbase": ["coinbase"],
        "Binance": ["binance"], "Roblox": ["roblox"], "Steam": ["steamcommunity", "steampowered"], "DHL": ["dhl"], "FedEx": ["fedex"]}
BAIT = ["login", "secure", "verify", "account", "update", "support", "wallet", "auth", "signin", "help", "service", "online",
        "bank", "pay", "claim", "reward", "gift", "bonus", "refund", "kyc", "otp", "recover", "unlock", "appeal", "billing"]
LEET = str.maketrans({"0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "7": "t"})


def edit_distance(a, b):
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def tokens(domain):
    return [t.translate(LEET) for t in domain.replace("_", "-").replace(".", "-").split("-") if t]


def brand_of(domain):
    for t in tokens(domain):
        for brand, keys in KEYS.items():
            for k in keys:
                if t == k or (len(k) >= 4 and t.startswith(k) and t[len(k):] in BAIT) or (len(k) >= 4 and t.endswith(k) and t[:-len(k)] in BAIT):
                    return brand
                if len(k) >= 6 and len(t) >= 6 and t[0] == k[0] and abs(len(t) - len(k)) <= 1 and edit_distance(t, k) == 1:
                    return brand
    return None


def examples(found):
    """Short, clear examples. Skip brand.<country> names: some are the brand's own country sites."""
    keys = [k for ks in KEYS.values() for k in ks]
    clear = [d for d in found if not (d.count(".") == 1 and d.split(".")[0] in keys)]
    return sorted(clear, key=len)[:12]


def main():
    raw = open("data/scam_list.js", encoding="utf-8").read()
    data = json.loads(raw[raw.index("{"):raw.rindex("}") + 1])
    domains = data["domains"].split("\n")

    tld = collections.Counter(d.rsplit(".", 1)[-1] for d in domains)
    bait = collections.Counter()
    for d in domains:
        words = set(tokens(d))
        for w in BAIT:
            if w in words:
                bait[w] += 1

    brands = collections.defaultdict(list)
    for d in domains:
        b = brand_of(d)
        if b and not any(d == s or d.endswith("." + s) for s in BRANDS.get(b, [])):
            brands[b].append(d)

    stats = {
        "count": data["count"], "updated": data["updated"], "fresh": data["fresh"],
        "tlds": tld.most_common(12),
        "freeHosts": sorted(data["freeHosts"].items(), key=lambda x: -x[1])[:12],
        "bait": bait.most_common(12),
        "brands": sorted(([b, len(v), examples(v)] for b, v in brands.items()), key=lambda x: -x[1]),
        "lengths": collections.Counter(min(len(d) // 5 * 5, 60) for d in domains).most_common(),
    }
    with open("data/stats.js", "w", encoding="utf-8") as f:
        f.write("const SCAM_STATS = " + json.dumps(stats) + ";\n")
    print("brands:", [(b, n) for b, n, _ in stats["brands"]])
    print("tlds:", stats["tlds"][:6])
    print("bait:", stats["bait"][:6])


if __name__ == "__main__":
    main()
