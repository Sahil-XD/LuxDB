"""Download public scam-link lists and save them as data/scam_list.js for the demo.

Sources (both free, no key):
  - Phishing.Database (github.com/mitchellkrogza/Phishing.Database): active phishing domains
  - OpenPhish community feed (github.com/openphish/public_feed): phishing URLs, refreshed every few hours

Usage: python collect_feeds.py
"""
import collections
import datetime
import json
import os
import urllib.parse
import urllib.request

PDB = "https://raw.githubusercontent.com/mitchellkrogza/Phishing.Database/master/phishing-domains-ACTIVE.txt"
OPENPHISH = "https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt"

# Big shared sites where one bad page doesn't make the whole host bad.
SHARED = {"sites.google.com", "docs.google.com", "drive.google.com", "github.com", "dropbox.com"}

# Free website hosts: anyone can make name.host.com in a minute.
FREE_HOSTS = ["duckdns.org", "appspot.com", "pages.dev", "webflow.io", "vercel.app", "weeblysite.com",
              "000webhostapp.com", "github.io", "weebly.com", "r2.dev", "web.app", "glitch.me", "netlify.app",
              "workers.dev", "dweb.link", "godaddysites.com", "square.site", "gitbook.io", "firebaseapp.com",
              "repl.co", "blogspot.com", "wixsite.com", "framer.app", "onrender.com", "ngrok-free.app"]


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "scam-link-demo"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read().decode("utf-8", "ignore")


def main():
    domains = {d.strip().lower() for d in get(PDB).splitlines() if d.strip() and not d.startswith("#")}
    urls = [u.strip() for u in get(OPENPHISH).splitlines() if u.strip()]
    for u in urls:
        host = (urllib.parse.urlsplit(u).hostname or "").lower()
        if host:
            domains.add(host)
    domains -= SHARED

    on_free = collections.Counter()
    for d in domains:
        for h in FREE_HOSTS:
            if d.endswith("." + h):
                on_free[h] += 1

    data = {
        "updated": datetime.date.today().isoformat(),
        "count": len(domains),
        "freeHosts": {h: on_free[h] for h in FREE_HOSTS},
        "fresh": urls[:40],
        "domains": "\n".join(sorted(domains)),
    }
    os.makedirs("data", exist_ok=True)
    with open("data/scam_list.js", "w", encoding="utf-8") as f:
        f.write("const SCAM_LIST = " + json.dumps(data) + ";\n")
    print(f"saved {len(domains):,} domains, {len(urls)} fresh URLs")


if __name__ == "__main__":
    main()
