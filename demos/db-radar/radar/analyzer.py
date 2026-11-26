"""Looks at the slowest query shapes and asks SQLite how it runs them."""
import re
import sqlite3
import threading
import time

from .engine import WHERE_COL_RE, explain

SCAN_RE = re.compile(r"^SCAN (?:TABLE )?([a-z_][a-z0-9_]*)", re.I)
WHERE_PART_RE = re.compile(r"\bwhere\b(.*?)(?:\border by\b|\bgroup by\b|\blimit\b|$)")


def schema_info(db_path):
    con = sqlite3.connect(db_path, timeout=30)
    try:
        names = [r[0] for r in con.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
        tables = []
        for t in names:
            cols = [{"name": c[1], "type": c[2], "pk": bool(c[5])} for c in con.execute(f"PRAGMA table_info({t})")]
            fks = [{"column": f[3], "ref_table": f[2], "ref_column": f[4]}
                   for f in con.execute(f"PRAGMA foreign_key_list({t})")]
            idx = [i[1] for i in con.execute(f"PRAGMA index_list({t})") if not i[1].startswith("sqlite_autoindex")]
            rows = con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
            tables.append({"name": t, "columns": cols, "fks": fks, "indexes": idx, "rows": rows})
        return tables
    finally:
        con.close()


class Analyzer(threading.Thread):
    """Every 2 s: run EXPLAIN on the costliest SELECT shapes and look for full table scans."""

    def __init__(self, radar, db_path):
        super().__init__(daemon=True)
        self.radar = radar
        self.db_path = db_path
        info = schema_info(db_path)
        self.columns = {t["name"]: {c["name"] for c in t["columns"]} for t in info}
        self.rows = {t["name"]: t["rows"] for t in info}

    def run(self):
        while True:
            time.sleep(2)
            try:
                self.scan()
            except sqlite3.Error as e:
                print("analyzer:", e)

    def scan(self):
        for shape, sql, params, avg_ms in self.radar.top_selects(8):
            if avg_ms < 2:
                continue
            plan = explain(self.db_path, sql, params)
            details = [r["detail"] for r in plan]
            for d in details:
                m = SCAN_RE.match(d)
                if not m or "USING" in d.upper():
                    continue
                table = shape.alias.get(m.group(1), m.group(1))
                if table not in self.columns:
                    continue
                col = self.where_column(shape.text, table, shape.alias)
                if col:
                    self.radar.missing_index(shape, table, col, details, self.rows.get(table))

    def where_column(self, text, table, alias):
        m = WHERE_PART_RE.search(text)
        if not m:
            return None
        for owner, col in WHERE_COL_RE.findall(m.group(1)):
            owner = alias.get(owner, owner) if owner else table
            if owner == table and col in self.columns[table]:
                return col
        return None

    def create_index(self, table, column):
        if table not in self.columns or column not in self.columns[table]:
            raise ValueError("unknown table or column")
        con = sqlite3.connect(self.db_path, timeout=60)
        try:
            con.execute(f"CREATE INDEX IF NOT EXISTS radar_idx_{table}_{column} ON {table}({column})")
            con.commit()
        finally:
            con.close()


def drop_radar_indexes(db_path):
    con = sqlite3.connect(db_path, timeout=60)
    try:
        names = [r[0] for r in con.execute(
            "SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'radar_idx_%'")]
        for n in names:
            con.execute(f"DROP INDEX {n}")
        con.commit()
    finally:
        con.close()
