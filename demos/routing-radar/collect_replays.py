"""Build the two replays for the demo from RIPE RIS raw BGP data (collector rrc00).

  YouTube, 24 Feb 2008: Pakistan Telecom announces a piece of YouTube's address space.
  Facebook, 4 Oct 2021: Facebook's routes to its own DNS servers disappear.

Downloads ~120 MB of update files into raw/ (once), then writes data/replays.js.
Usage: python collect_replays.py
"""
import collections
import datetime
import glob
import json
import os
import urllib.request

from mrt import read_updates

BASE = "https://data.ris.ripe.net/rrc00/"


def download(month, day, times):
    os.makedirs("raw", exist_ok=True)
    paths = []
    for t in times:
        path = f"raw/{day}.{t}.gz"
        if not os.path.exists(path):
            url = f"{BASE}{month}/updates.{day}.{t}.gz"
            req = urllib.request.Request(url, headers={"User-Agent": "routing-radar-demo"})
            with urllib.request.urlopen(req, timeout=120) as r, open(path, "wb") as f:
                f.write(r.read())
        paths.append(path)
    return paths


def hhmm(ts):
    return datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime("%H:%M")


def youtube():
    times = [f"{h:02d}{m:02d}" for h in range(18, 23) for m in (0, 15, 30, 45) if (h, m) >= (18, 30)]
    files = download("2008.02", "20080224", times)
    watched = {"208.65.152.0/22", "208.65.153.0/24", "208.65.153.0/25", "208.65.153.128/25"}
    origin = {}                   # (peer, prefix) -> origin AS
    to_pakistan = collections.OrderedDict()
    events = []
    for path in files:
        for ts, peer, kind, prefix, as_path in read_updates(path):
            if prefix not in watched:
                continue
            if kind == "W":
                origin.pop((peer, prefix), None)
            else:
                origin[(peer, prefix)] = as_path[-1]
                events.append({"t": hhmm(ts), "prefix": prefix, "origin": as_path[-1], "path": as_path})
            to_pakistan[hhmm(ts)] = len({p for p in {p for p, _ in origin} if winner(origin, p) == 17557})
    return {"toPakistan": list(to_pakistan.items()), "firstEvents": events[:3], "count": len(events)}


def winner(origin, peer):
    """Longest prefix match for one YouTube address (208.65.153.1) in this peer's table."""
    best = None
    for (p, prefix), o in origin.items():
        if p == peer and prefix != "208.65.153.128/25":       # .128/25 doesn't contain .1
            bits = int(prefix.split("/")[1])
            if best is None or bits > best[0]:
                best = (bits, o)
    return best and best[1]


def facebook():
    times = [f"15{m:02d}" for m in range(20, 60, 5)] + [f"{h}{m:02d}" for h, m in
             [(20, 50), (20, 55), (21, 0), (21, 5), (21, 10), (21, 15), (21, 20), (21, 25), (21, 30)]]
    files = download("2021.10", "20211004", times)
    dns = "129.134.30.0/23"       # one of the prefixes holding Facebook's DNS servers
    events = [(ts, peer, kind) for path in files for ts, peer, kind, prefix, _ in read_updates(path) if prefix == dns]
    has_route = {peer: True for _, peer, _ in events}   # every peer had the route before the outage
    series = collections.OrderedDict()
    for ts, peer, kind in events:
        has_route[peer] = kind == "A"
        series[hhmm(ts)] = sum(has_route.values())
    return {"prefix": dns, "peers": len(has_route), "series": list(series.items())}


if __name__ == "__main__":
    os.makedirs("data", exist_ok=True)
    data = {"youtube": youtube(), "facebook": facebook()}
    with open("data/replays.js", "w", encoding="utf-8") as f:
        f.write("const REPLAYS = " + json.dumps(data) + ";\n")
    print(json.dumps(data)[:600])
