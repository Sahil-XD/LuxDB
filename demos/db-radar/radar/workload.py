"""A trading app (shaped like the sem-2 schema) and bot threads that use it."""
import os
import random
import sqlite3
import threading
import time

SCHEMA = """
CREATE TABLE sectors (sector_id INTEGER PRIMARY KEY, sector_name TEXT NOT NULL UNIQUE);
CREATE TABLE stocks (
    ticker TEXT PRIMARY KEY, company_name TEXT NOT NULL,
    sector_id INTEGER REFERENCES sectors(sector_id), current_price REAL NOT NULL,
    open_price REAL NOT NULL, prev_close REAL NOT NULL, market_cap REAL NOT NULL);
CREATE TABLE users (
    user_id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
    balance REAL NOT NULL DEFAULT 100000, created_at TEXT NOT NULL);
CREATE TABLE orders (
    order_id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(user_id),
    ticker TEXT REFERENCES stocks(ticker), is_buy INTEGER NOT NULL, order_type TEXT NOT NULL,
    price REAL NOT NULL, quantity INTEGER NOT NULL, status TEXT NOT NULL, timestamp TEXT NOT NULL);
CREATE TABLE portfolio (
    user_id INTEGER REFERENCES users(user_id), ticker TEXT REFERENCES stocks(ticker),
    quantity INTEGER NOT NULL, avg_buy_price REAL NOT NULL, PRIMARY KEY (user_id, ticker));
CREATE TABLE watchlist (
    user_id INTEGER REFERENCES users(user_id), ticker TEXT REFERENCES stocks(ticker),
    PRIMARY KEY (user_id, ticker));
CREATE TABLE price_history (
    history_id INTEGER PRIMARY KEY, ticker TEXT REFERENCES stocks(ticker),
    price REAL NOT NULL, recorded_at TEXT NOT NULL);
CREATE TABLE trades (
    trade_id INTEGER PRIMARY KEY, buy_order_id INTEGER REFERENCES orders(order_id),
    sell_order_id INTEGER REFERENCES orders(order_id), ticker TEXT REFERENCES stocks(ticker),
    executed_price REAL NOT NULL, quantity INTEGER NOT NULL, executed_at TEXT NOT NULL);
"""

USERS, ORDERS, PRICES, TRADES = 2000, 300_000, 200_000, 120_000
PREFIX = ["ADI", "BHA", "CHE", "DEV", "EKA", "GAN", "HIM", "IND", "JAI", "KAV",
          "LAK", "MAH", "NAV", "OMK", "PRA", "RAJ", "SUR", "TAR", "UMA", "VAS"]
SUFFIX = ["TECH", "PHARMA", "STEEL", "BANK", "POWER", "AUTO", "FOODS", "INFRA", "CHEM", "TEXT"]
TICKERS = [p + s for p in PREFIX for s in SUFFIX]


def stamp(rnd):
    return time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(1735689600 + rnd.randrange(60_000_000)))


def build_db(path):
    """Create and fill the demo database once; reuse it after that."""
    if os.path.exists(path):
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    rnd = random.Random(7)
    con = sqlite3.connect(path)
    con.executescript(SCHEMA)
    con.executemany("INSERT INTO sectors VALUES (?, ?)", [(i + 1, s) for i, s in enumerate(SUFFIX)])
    stocks = []
    for t in TICKERS:
        prev = round(rnd.uniform(50, 4000), 2)
        stocks.append((t, t.title() + " Ltd", SUFFIX.index(t[3:]) + 1, prev, prev, prev, prev * rnd.randint(10**6, 10**8)))
    con.executemany("INSERT INTO stocks VALUES (?, ?, ?, ?, ?, ?, ?)", stocks)
    con.executemany("INSERT INTO users VALUES (?, ?, ?, ?, ?)",
                    [(u, f"user{u}", f"Trader {u}", 100000.0, stamp(rnd)) for u in range(1, USERS + 1)])
    con.executemany("INSERT INTO orders VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?)",
                    ((rnd.randint(1, USERS), rnd.choice(TICKERS), rnd.randint(0, 1), rnd.choice(["LIMIT", "MARKET"]),
                      round(rnd.uniform(50, 4000), 2), rnd.randint(1, 200), rnd.choice(["FILLED", "OPEN", "CANCELLED"]),
                      stamp(rnd)) for _ in range(ORDERS)))
    holdings = []
    for u in range(1, USERS + 1):
        for t in rnd.sample(TICKERS, rnd.randint(10, 40)):
            holdings.append((u, t, rnd.randint(1, 500), round(rnd.uniform(50, 4000), 2)))
    con.executemany("INSERT INTO portfolio VALUES (?, ?, ?, ?)", holdings)
    con.executemany("INSERT INTO watchlist VALUES (?, ?)",
                    [(u, t) for u in range(1, USERS + 1) for t in rnd.sample(TICKERS, 5)])
    con.executemany("INSERT INTO price_history VALUES (NULL, ?, ?, ?)",
                    ((rnd.choice(TICKERS), round(rnd.uniform(50, 4000), 2), stamp(rnd)) for _ in range(PRICES)))
    con.executemany("INSERT INTO trades VALUES (NULL, ?, ?, ?, ?, ?, ?)",
                    ((rnd.randint(1, ORDERS), rnd.randint(1, ORDERS), rnd.choice(TICKERS),
                      round(rnd.uniform(50, 4000), 2), rnd.randint(1, 200), stamp(rnd)) for _ in range(TRADES)))
    con.commit()
    con.execute("PRAGMA journal_mode=WAL")
    con.close()


class DB:
    """The 'agent': wraps the driver so every query is timed and reported."""

    def __init__(self, path, radar):
        self.con = sqlite3.connect(path, timeout=10, isolation_level=None)
        self.radar = radar

    def q(self, sql, params=()):
        t0 = time.perf_counter()
        rows = self.con.execute(sql, params).fetchall()
        self.radar.record(sql, params, (time.perf_counter() - t0) * 1000)
        return rows


# ---- the app's requests (written the way a hurried student would) ----
def view_portfolio(db, rnd, fixed):
    uid = rnd.randint(1, USERS)
    if fixed:
        db.q("SELECT p.ticker, p.quantity, s.current_price FROM portfolio p "
             "JOIN stocks s ON s.ticker = p.ticker WHERE p.user_id = ?", (uid,))
        return
    for ticker, _qty in db.q("SELECT ticker, quantity FROM portfolio WHERE user_id = ?", (uid,)):
        db.q(f"SELECT current_price FROM stocks WHERE ticker = '{ticker}'")


def order_history(db, rnd, fixed):
    db.q("SELECT order_id, ticker, is_buy, price, quantity, status, timestamp FROM orders "
         "WHERE user_id = ? ORDER BY timestamp DESC LIMIT 20", (rnd.randint(1, USERS),))


def stock_page(db, rnd, fixed):
    t = rnd.choice(TICKERS)
    db.q("SELECT * FROM stocks WHERE ticker = ?", (t,))
    db.q("SELECT price, recorded_at FROM price_history WHERE ticker = ? ORDER BY recorded_at DESC LIMIT 50", (t,))


def trade_feed(db, rnd, fixed):
    db.q("SELECT trade_id, executed_price, quantity, executed_at FROM trades "
         "WHERE ticker = ? ORDER BY executed_at DESC LIMIT 20", (rnd.choice(TICKERS),))


def place_order(db, rnd, fixed):
    uid, t = rnd.randint(1, USERS), rnd.choice(TICKERS)
    price, qty = round(rnd.uniform(50, 4000), 2), rnd.randint(1, 50)
    db.q("SELECT balance FROM users WHERE user_id = ?", (uid,))
    db.q("INSERT INTO orders (user_id, ticker, is_buy, order_type, price, quantity, status, timestamp) "
         "VALUES (?, ?, 1, 'LIMIT', ?, ?, 'OPEN', datetime('now'))", (uid, t, price, qty))
    db.q("UPDATE users SET balance = balance - ? WHERE user_id = ?", (price * qty, uid))


def price_tick(db, rnd, fixed):
    t = rnd.choice(TICKERS)
    price = round(rnd.uniform(50, 4000), 2)
    db.q("UPDATE stocks SET current_price = ? WHERE ticker = ?", (price, t))
    db.q("INSERT INTO price_history (ticker, price, recorded_at) VALUES (?, ?, datetime('now'))", (t, price))


def market_movers(db, rnd, fixed):
    db.q("SELECT ticker, current_price, prev_close FROM stocks "
         "ORDER BY (current_price - prev_close) / prev_close DESC LIMIT 10")


def watchlist(db, rnd, fixed):
    db.q("SELECT w.ticker, s.current_price FROM watchlist w JOIN stocks s ON s.ticker = w.ticker "
         "WHERE w.user_id = ?", (rnd.randint(1, USERS),))


REQUESTS = {"view_portfolio": (view_portfolio, 22), "order_history": (order_history, 14),
            "stock_page": (stock_page, 18), "trade_feed": (trade_feed, 10), "place_order": (place_order, 14),
            "price_tick": (price_tick, 10), "market_movers": (market_movers, 6), "watchlist": (watchlist, 6)}
NAMES = list(REQUESTS)
WEIGHTS = [REQUESTS[n][1] for n in NAMES]


class Workload:
    def __init__(self, path, radar):
        self.path, self.radar = path, radar
        self.running = True
        self.delay = 0.03
        self.fixed = set()
        self.bots = []
        self.lock = threading.Lock()

    def state(self):
        return {"running": self.running, "bots": len(self.bots), "delay": self.delay, "fixed": sorted(self.fixed)}

    def set_bots(self, n):
        n = max(0, min(12, n))
        with self.lock:
            while len(self.bots) < n:
                stop = threading.Event()
                th = threading.Thread(target=self._bot, args=(stop, len(self.bots) + 1), daemon=True)
                self.bots.append((th, stop))
                th.start()
            while len(self.bots) > n:
                self.bots.pop()[1].set()

    def _bot(self, stop, seed):
        rnd = random.Random(seed * 7919)
        db = DB(self.path, self.radar)
        while not stop.is_set():
            if not self.running:
                time.sleep(0.1)
                continue
            name = rnd.choices(NAMES, WEIGHTS)[0]
            self.radar.begin_request(name)
            try:
                REQUESTS[name][0](db, rnd, name in self.fixed)
            except sqlite3.OperationalError:
                pass                                   # "database is locked" under heavy writes
            finally:
                self.radar.end_request()
            time.sleep(rnd.uniform(0, 2 * self.delay))
