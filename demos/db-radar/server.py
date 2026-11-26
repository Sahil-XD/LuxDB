"""DB Radar demo server: python server.py  ->  http://127.0.0.1:8130"""
import json
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from radar.analyzer import Analyzer, drop_radar_indexes, schema_info  # noqa: E402
from radar.engine import Radar  # noqa: E402
from radar.workload import Workload, build_db  # noqa: E402

DB_PATH = os.path.join(HERE, "data", "trading_demo.db")
PORT = 8130


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=os.path.join(HERE, "web"), **kwargs)

    def log_message(self, *args):
        pass

    def send_json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlparse(self.path)
        qs = parse_qs(url.query)
        if url.path == "/api/live":
            data = RADAR.live(int(qs.get("since", ["0"])[0]))
            data["control"] = WORK.state()
            return self.send_json(data)
        if url.path == "/api/schema":
            return self.send_json(schema_info(DB_PATH))
        if url.path == "/api/shape":
            detail = RADAR.shape_detail(int(qs.get("id", ["0"])[0]))
            return self.send_json(detail or {"error": "not found"}, 200 if detail else 404)
        return super().do_GET()

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        body = json.loads(self.rfile.read(length) or b"{}")
        path = urlparse(self.path).path
        if path == "/api/control":
            if "running" in body:
                WORK.running = bool(body["running"])
            if "bots" in body:
                WORK.set_bots(int(body["bots"]))
            return self.send_json(WORK.state())
        if path == "/api/fix":
            if body.get("kind") == "missing_index":
                ANALYZER.create_index(body["table"], body["column"])
                RADAR.mark_fixed(body["key"], f"index on {body['table']}.{body['column']}")
            elif body.get("kind") == "n_plus_one":
                WORK.fixed.add(body["request"])
                RADAR.mark_fixed(body["key"], f"one JOIN in {body['request']}")
            return self.send_json({"ok": True})
        if path == "/api/reset":
            was = WORK.running
            WORK.running = False
            drop_radar_indexes(DB_PATH)
            WORK.fixed.clear()
            RADAR.reset()
            WORK.running = was
            return self.send_json({"ok": True})
        self.send_json({"error": "unknown"}, 404)


if __name__ == "__main__":
    print("Preparing the demo database (first run takes a few seconds)...")
    build_db(DB_PATH)
    drop_radar_indexes(DB_PATH)
    RADAR = Radar(DB_PATH)
    ANALYZER = Analyzer(RADAR, DB_PATH)
    ANALYZER.start()
    WORK = Workload(DB_PATH, RADAR)
    WORK.set_bots(4)
    print(f"DB Radar running at http://127.0.0.1:{PORT}")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
