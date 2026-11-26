"""The radar: records every query, groups them by shape, and finds problems."""
import re
import sqlite3
import threading
import time
from collections import Counter, deque

STR_RE = re.compile(r"'(?:[^']|'')*'")
NUM_RE = re.compile(r"(?<![a-z_])\d+(?:\.\d+)?", re.I)
INLIST_RE = re.compile(r"\(\s*\?(?:\s*,\s*\?)+\s*\)")
WS_RE = re.compile(r"\s+")
TABLE_RE = re.compile(r"\b(?:from|join|into|update)\s+([a-z_][a-z0-9_]*)(?:\s+(?:as\s+)?([a-z_][a-z0-9_]*))?", re.I)
WHERE_COL_RE = re.compile(r"(?:\b([a-z_][a-z0-9_]*)\.)?\b([a-z_][a-z0-9_]*)\s*=\s*\?", re.I)
SQL_WORDS = {"where", "on", "join", "set", "values", "order", "group", "limit", "inner", "left"}

N_PLUS_ONE_MIN = 8      # same shape this many times in one request
SLOW_MS = 10.0


def fingerprint(sql):
    """Same query with different values -> one shape."""
    s = STR_RE.sub("?", sql)
    s = NUM_RE.sub("?", s)
    s = INLIST_RE.sub("(...)", s)
    return WS_RE.sub(" ", s).strip().lower()


def tables_in(shape):
    found = {}
    for name, alias in TABLE_RE.findall(shape):
        found[name] = name
        if alias and alias.lower() not in SQL_WORDS:
            found[alias] = name
    return found


def pct(values, p):
    if not values:
        return 0.0
    s = sorted(values)
    return s[min(len(s) - 1, int(p * len(s)))]


class Shape:
    def __init__(self, sid, text):
        self.id = sid
        self.text = text
        self.kind = text.split(" ", 1)[0]
        self.alias = tables_in(text)
        self.tables = sorted(set(self.alias.values()))
        self.count = 0
        self.total = 0.0
        self.max = 0.0
        self.recent = deque(maxlen=300)
        self.per_sec = deque(maxlen=240)      # [sec, sum_ms, n]
        self.sample = None
        self.params = ()

    def add(self, sec, ms, sql, params):
        self.count += 1
        self.total += ms
        self.max = max(self.max, ms)
        self.recent.append(ms)
        if self.per_sec and self.per_sec[-1][0] == sec:
            self.per_sec[-1][1] += ms
            self.per_sec[-1][2] += 1
        else:
            self.per_sec.append([sec, ms, 1])
        self.sample, self.params = sql, params

    def avg_since(self, sec):
        rows = [r for r in self.per_sec if r[0] >= sec]
        n = sum(r[2] for r in rows)
        return sum(r[1] for r in rows) / n if n else None

    def summary(self):
        return {"id": self.id, "shape": self.text, "kind": self.kind, "tables": self.tables,
                "calls": self.count, "total_ms": round(self.total, 1),
                "avg_ms": round(self.total / self.count, 2) if self.count else 0,
                "p95_ms": round(pct(self.recent, 0.95), 2), "max_ms": round(self.max, 2)}


class Radar:
    def __init__(self, db_path):
        self.db_path = db_path
        self.lock = threading.Lock()
        self.local = threading.local()
        self.reset()

    def reset(self):
        with self.lock:
            self.shapes = {}                        # shape text -> Shape
            self.by_id = {}                         # shape id -> Shape
            self.events = deque(maxlen=400)
            self.seq = 0
            self.total = 0
            self.timeline = deque(maxlen=240)       # [sec, n, [ms...]]
            self.table_hits = Counter()
            self.table_slow = Counter()
            self.requests = {}                      # name -> deque[(sec, ms, queries)]
            self.findings = {}
            self.marks = []                         # fixes drawn on the chart

    # ---- recording (called from every bot thread) ----
    def begin_request(self, name):
        self.local.req = {"name": name, "shapes": Counter(), "start": time.perf_counter()}

    def end_request(self):
        req = getattr(self.local, "req", None)
        self.local.req = None
        if not req:
            return
        ms = (time.perf_counter() - req["start"]) * 1000
        sec = int(time.time())
        with self.lock:
            log = self.requests.setdefault(req["name"], deque(maxlen=600))
            log.append((sec, ms, sum(req["shapes"].values())))
            for sid, n in req["shapes"].items():
                shape = self.by_id.get(sid)
                if shape and n >= N_PLUS_ONE_MIN and shape.kind == "select":
                    self._n_plus_one(req["name"], shape, n)

    def record(self, sql, params, ms):
        text = fingerprint(sql)
        sec = int(time.time())
        req = getattr(self.local, "req", None)
        with self.lock:
            shape = self.shapes.get(text)
            if shape is None:
                shape = self.shapes[text] = Shape(len(self.shapes) + 1, text)
                self.by_id[shape.id] = shape
            shape.add(sec, ms, sql, params)
            self.total += 1
            self.seq += 1
            if self.timeline and self.timeline[-1][0] == sec:
                bucket = self.timeline[-1]
                bucket[1] += 1
                if len(bucket[2]) < 4000:
                    bucket[2].append(ms)
            else:
                self.timeline.append([sec, 1, [ms]])
            for t in shape.tables:
                self.table_hits[t] += 1
                if ms >= SLOW_MS:
                    self.table_slow[t] += 1
            self.events.append({"seq": self.seq, "shape": shape.id, "sql": sql[:160], "ms": round(ms, 2),
                                "tables": shape.tables, "request": req["name"] if req else "-"})
            if req:
                req["shapes"][shape.id] += 1

    # ---- findings ----
    def _n_plus_one(self, request, shape, n):
        key = ("n+1", request, shape.id)
        f = self.findings.get(key)
        if f is None:
            f = self.findings[key] = {"key": f"n1-{request}-{shape.id}", "kind": "n_plus_one",
                                      "request": request, "shape": shape.id, "sql": shape.text,
                                      "times": 0, "seen": 0, "status": "open"}
        f["times"] = max(f["times"], n)
        f["seen"] += 1

    def missing_index(self, shape, table, column, plan, rows):
        key = ("index", table, column)
        with self.lock:
            f = self.findings.get(key)
            if f is None:
                self.findings[key] = {"key": f"ix-{table}-{column}", "kind": "missing_index",
                                      "table": table, "column": column, "shape": shape.id,
                                      "sql": shape.text, "plan": plan, "rows": rows, "status": "open"}

    def mark_fixed(self, key, label):
        sec = int(time.time())
        with self.lock:
            for k, f in self.findings.items():
                if f["key"] == key:
                    f["status"] = "fixed"
                    f["fixed_at"] = sec
                    shape = self._by_id(f["shape"])
                    if shape:
                        f["before_ms"] = round(shape.total / shape.count, 2)
                    if f["kind"] == "n_plus_one":
                        log = self.requests.get(f["request"], [])
                        before = [r for r in log if r[0] < sec]
                        if before:
                            f["before_req_ms"] = round(sum(r[1] for r in before) / len(before), 2)
                            f["before_queries"] = round(sum(r[2] for r in before) / len(before), 1)
            self.marks.append({"sec": sec, "label": label})

    def _by_id(self, sid):
        return self.by_id.get(sid)

    def top_selects(self, n):
        with self.lock:
            shapes = [s for s in self.shapes.values() if s.kind == "select" and s.count >= 5]
            shapes.sort(key=lambda s: s.total, reverse=True)
            return [(s, s.sample, s.params, s.total / s.count) for s in shapes[:n]]

    def _after(self, f):
        if f["status"] != "fixed":
            return
        sec = f["fixed_at"] + 1
        if f["kind"] == "missing_index":
            shape = self._by_id(f["shape"])
            after = shape.avg_since(sec) if shape else None
            f["after_ms"] = round(after, 2) if after is not None else None
        else:
            after = [r for r in self.requests.get(f["request"], []) if r[0] >= sec]
            if after:
                f["after_req_ms"] = round(sum(r[1] for r in after) / len(after), 2)
                f["after_queries"] = round(sum(r[2] for r in after) / len(after), 1)

    # ---- snapshots for the page ----
    def live(self, since):
        now = int(time.time())
        with self.lock:
            events = [e for e in self.events if e["seq"] > since][-40:]
            done = [b for b in self.timeline if b[0] < now][-90:]
            timeline = [{"sec": b[0], "qps": b[1], "p95": round(pct(b[2], 0.95), 2)} for b in done]
            top = sorted(self.shapes.values(), key=lambda s: s.total, reverse=True)[:8]
            for f in self.findings.values():
                self._after(f)
            return {"seq": self.seq, "total": self.total, "events": events, "timeline": timeline,
                    "top": [s.summary() for s in top], "table_hits": dict(self.table_hits),
                    "table_slow": dict(self.table_slow), "findings": list(self.findings.values()),
                    "marks": list(self.marks), "shapes": len(self.shapes)}

    def shape_detail(self, sid):
        with self.lock:
            shape = self._by_id(sid)
            if not shape:
                return None
            out = shape.summary()
            out["sample"] = shape.sample
            out["series"] = [{"sec": r[0], "avg": round(r[1] / r[2], 2), "n": r[2]} for r in list(shape.per_sec)[-90:]]
            sample, params = shape.sample, shape.params
        out["plan"] = explain(self.db_path, sample, params)
        return out


def explain(db_path, sql, params):
    if not sql or not sql.lstrip().lower().startswith("select"):
        return []
    con = sqlite3.connect(db_path)
    try:
        return [{"id": r[0], "parent": r[1], "detail": r[3]}
                for r in con.execute("EXPLAIN QUERY PLAN " + sql, params)]
    finally:
        con.close()
