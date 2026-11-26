// The analysis engine: turns raw reviews into reports. No HTML in here, only data.
// Needs: data/*.js (STEAM_DATA, AMAZON_DATA) and js/detectors.js loaded first.

const dayKey = ts => new Date(ts * 1000).toISOString().slice(0, 10);
const monthKey = ts => new Date(ts * 1000).toISOString().slice(0, 7);
const fmtDate = ts => new Date(ts * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortDay = iso => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const monthName = key => new Date(key + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

const AMZ_REVIEWS = AMAZON_DATA.reviews;
const titleOf = new Map(AMAZON_DATA.products.map(p => [p.asin, p.title]));
const byProduct = new Map();
const byUser = new Map();
AMZ_REVIEWS.forEach((r, i) => {
    r._i = i;
    if (!byProduct.has(r.product)) byProduct.set(r.product, []);
    byProduct.get(r.product).push(r);
    if (!byUser.has(r.user)) byUser.set(r.user, []);
    byUser.get(r.user).push(r);
});
STEAM_DATA.reviews.forEach((r, i) => (r._i = i));

/* ---------- small helpers ---------- */
function groupMap(groups) { const m = new Map(); groups.forEach(g => g.members.forEach(i => m.set(i, g))); return m; }
function ringIndex(rings) { const s = new Set(); rings.forEach(r => r.reviews.forEach(i => s.add(i))); return s; }
function isPositive(r) { return r.up !== undefined ? r.up : r.rating >= 4; }
function monthsBetween(a, b) {
    const out = [];
    let [y, m] = a.split("-").map(Number);
    const [by, bm] = b.split("-").map(Number);
    while (y < by || (y === by && m <= bm)) { out.push(`${y}-${String(m).padStart(2, "0")}`); if (++m > 12) { m = 1; y++; } }
    return out;
}
function daysBetween(a, b) {
    const out = [];
    for (let t = Date.parse(a + "T00:00:00Z"); t <= Date.parse(b + "T00:00:00Z"); t += 86400000) out.push(new Date(t).toISOString().slice(0, 10));
    return out;
}
function timeSeries(list, unit) {
    const keyOf = unit === "day" ? r => dayKey(r.ts) : r => monthKey(r.ts);
    const counts = new Map();
    list.forEach(r => {
        const k = keyOf(r);
        if (!counts.has(k)) counts.set(k, { up: 0, down: 0 });
        counts.get(k)[isPositive(r) ? "up" : "down"]++;
    });
    const keys = [...counts.keys()].sort();
    const all = unit === "day" ? daysBetween(keys[0], keys[keys.length - 1]) : monthsBetween(keys[0], keys[keys.length - 1]);
    return all.map(k => ({ key: k, ...(counts.get(k) || { up: 0, down: 0 }) }));
}
function stars(list) { return list.length ? Number((list.reduce((s, r) => s + r.rating, 0) / list.length).toFixed(1)) : null; }
function thumbs(list) { return list.length ? pct(list.filter(r => r.up).length, list.length) : null; }
function starCounts(list) { const c = [0, 0, 0, 0, 0]; list.forEach(r => c[r.rating - 1]++); return c; }

/* ---------- Amazon: checks run once over the whole dataset (rings and copies cross products) ---------- */
let AMZ = null;
function amazonGlobal() {
    if (AMZ) return AMZ;
    const copies = findCopies(AMZ_REVIEWS);
    const rings = findRings(AMZ_REVIEWS);
    const floodsByProduct = new Map(), floodKeys = new Set();
    for (const p of AMAZON_DATA.products) {
        const series = timeSeries(byProduct.get(p.asin), "month");
        const f = findFloods(series.map(x => ({ key: x.key, total: x.up + x.down })), { window: 6, factor: 4, minCount: 5 });
        floodsByProduct.set(p.asin, { series, floods: f });
        f.filter(x => x.flood).forEach(x => floodKeys.add(p.asin + "|" + x.key));
    }
    const ctx = { copyOf: groupMap(copies.groups), ringOf: ringIndex(rings), floodKeys, floodKeyOf: r => r.product + "|" + monthKey(r.ts) };
    AMZ_REVIEWS.forEach(r => (r._s = scoreReview(r, ctx)));
    AMZ = { copies, rings, floodsByProduct };
    return AMZ;
}

/* ---------- one report object, same shape for Amazon, Steam and uploads ---------- */
function makeChecks({ series, floods, unit, groups, rings, machines, throwaway, ringsNA, machinesNA, throwawayNA, hours }) {
    const label = k => (unit === "day" ? shortDay(k) : monthName(k));
    const hits = floods.filter(f => f.flood);
    const peak = hits.length ? hits.reduce((a, b) => (b.ratio > a.ratio ? b : a)) : null;
    const machineDays = new Map();
    machines.forEach(r => { const k = r.user + "|" + dayKey(r.ts); if (!machineDays.has(k)) machineDays.set(k, r); });
    const worstMachine = [...machineDays.values()].sort((a, b) => b.userDay - a.userDay)[0];
    return [
        { key: "flood", name: "Review flood", strength: "weak",
          status: peak ? (peak.total >= 20 ? "found" : "minor") : "clear",
          short: peak ? `${num(peak.total)} in ${label(peak.key)}, ${Math.round(peak.ratio)}× normal` : "Normal pace",
          peak, label },
        { key: "copies", name: "Copied reviews", strength: "strong", status: groups.length ? "found" : "clear",
          short: groups.length ? `Same text ${groups[0].members.length}×${groups[0].products > 1 ? ` on ${groups[0].products} products` : ""}` : "No copied text" },
        ringsNA ? { key: "rings", name: "Review rings", strength: "strong", status: "na", short: ringsNA }
            : { key: "rings", name: "Review rings", strength: "strong", status: rings.length ? "found" : "clear",
                short: rings.length ? `${rings[0].users.size} accounts, ${rings[0].products.size} products, same days` : "No rings" },
        machinesNA ? { key: "machines", name: "Review machines", strength: "strong", status: "na", short: machinesNA }
            : { key: "machines", name: "Review machines", strength: "strong", status: worstMachine ? "found" : "clear",
                short: worstMachine ? `1 account, ${worstMachine.userDay} reviews in a day` : "None", worst: worstMachine },
        throwawayNA ? { key: "throwaway", name: "Throwaway accounts", strength: "weak", status: "na", short: throwawayNA }
            : { key: "throwaway", name: "Throwaway accounts", strength: "weak", status: throwaway.length ? "minor" : "clear",
                short: throwaway.length ? (hours ? `${num(throwaway.length)} played under 1 hour` : `${num(throwaway.length)} one-time reviewers`) : "None" },
    ];
}

function verdictFor(flagged, total, checks) {
    const share = pct(flagged, total);
    const strong = checks.filter(c => c.status === "found" && c.strength === "strong");
    const score = Math.max(0, 100 - share);           // trust score: share of reviews that look normal
    if (share >= 30) return { level: "red", score, headline: "Don't trust this rating", reason: `${num(flagged)} of ${num(total)} reviews look suspicious.` };
    if (strong.length || share >= 10) return { level: "amber", score, headline: "Be careful with this rating", reason: `${strong[0] ? strong[0].name + ": " + strong[0].short.toLowerCase() : num(flagged) + " suspicious reviews"}.` };
    return { level: "green", score, headline: "This rating looks honest", reason: "No strong warning signs." };
}

function amazonReport(asin) {
    const g = amazonGlobal(), list = byProduct.get(asin);
    if (!list) return null;
    const { series, floods } = g.floodsByProduct.get(asin);
    const groups = g.copies.groups.filter(x => x.members.some(i => AMZ_REVIEWS[i].product === asin));
    const rings = g.rings.filter(r => [...r.reviews].some(i => AMZ_REVIEWS[i].product === asin));
    const machines = list.filter(r => r.userDay >= MACHINE_PER_DAY);
    const throwaway = list.filter(r => r.userTotal === 1 && r.verified === false);
    const clean = list.filter(r => !r._s.suspicious);
    const checks = makeChecks({ series, floods, unit: "month", groups, rings, machines, throwaway });
    return {
        id: asin, kind: "amazon", title: titleOf.get(asin), source: "Amazon · Digital Music", ratingType: "stars",
        reviews: list, all: AMZ_REVIEWS, total: list.length, flagged: list.length - clean.length,
        shown: stars(list), cleanRating: stars(clean), cleanCount: clean.length,
        starsAll: starCounts(list), starsClean: starCounts(clean),
        series, floods, unit: "month", groups, rings, checks,
        verdict: verdictFor(list.length - clean.length, list.length, checks),
        suspicious: list.filter(r => r._s.suspicious).sort((a, b) => b._s.score - a._s.score),
    };
}

let STEAM = null;
function steamReport() {
    if (STEAM) return STEAM;
    const days = STEAM_DATA.days, reviews = STEAM_DATA.reviews;
    const series = days.map(d => ({ key: d.date, up: d.up, down: d.down }));
    const floods = findFloods(series.map(x => ({ key: x.key, total: x.up + x.down })), { window: 7, factor: 3, minCount: 50 });
    const floodKeys = new Set(floods.filter(f => f.flood).map(f => f.key));
    const copies = findCopies(reviews);
    const ctx = { copyOf: groupMap(copies.groups), ringOf: new Set(), floodKeys, floodKeyOf: r => dayKey(r.ts) };
    reviews.forEach(r => (r._s = scoreReview(r, ctx)));
    const total = d => d.up + d.down;
    const all = days.reduce((s, d) => s + total(d), 0), up = days.reduce((s, d) => s + d.up, 0);
    const normal = days.filter((_, i) => !floods[i].flood);
    const nAll = normal.reduce((s, d) => s + total(d), 0), nUp = normal.reduce((s, d) => s + d.up, 0);
    const floodTotal = floods.filter(f => f.flood).reduce((s, f) => s + f.total, 0);
    const played = reviews.filter(r => r.hours < 1);
    const checks = makeChecks({ series, floods, unit: "day", groups: copies.groups, rings: [], machines: [], throwaway: played, hours: true,
        ringsNA: "Needs reviews from several games", machinesNA: "Steam doesn't share this" });
    const verdict = { level: "red", score: 100 - pct(floodTotal, all), headline: "Don't trust this rating",
        reason: `${pct(floodTotal, all)}% of all reviews came during a review flood.` };
    STEAM = {
        id: "steam", kind: "steam", title: STEAM_DATA.name, source: "Steam · 15 Apr – 25 May 2024", ratingType: "thumbs",
        reviews, all: reviews, total: all, sample: reviews.length, flagged: floodTotal,
        shown: pct(up, all), cleanRating: pct(nUp, nAll), cleanCount: nAll,
        series, floods, unit: "day", groups: copies.groups, rings: [], checks, verdict,
        suspicious: reviews.filter(r => r._s.suspicious).sort((a, b) => b._s.score - a._s.score),
    };
    return STEAM;
}

function uploadReport(name, data) {
    const reviews = data.reviews;
    reviews.forEach((r, i) => (r._i = i));
    const span = (Math.max(...reviews.map(r => r.ts)) - Math.min(...reviews.map(r => r.ts))) / 86400;
    const unit = span <= 120 ? "day" : "month";
    const series = timeSeries(reviews, unit);
    const floods = findFloods(series.map(x => ({ key: x.key, total: x.up + x.down })), unit === "day" ? { window: 7, factor: 3, minCount: 5 } : { window: 6, factor: 4, minCount: 5 });
    const floodKeys = new Set(floods.filter(f => f.flood).map(f => f.key));
    const copies = findCopies(reviews);
    const rings = data.hasProduct ? findRings(reviews) : [];
    const ctx = { copyOf: groupMap(copies.groups), ringOf: ringIndex(rings), floodKeys, floodKeyOf: r => (unit === "day" ? dayKey(r.ts) : monthKey(r.ts)) };
    reviews.forEach(r => (r._s = scoreReview(r, ctx)));
    const clean = reviews.filter(r => !r._s.suspicious);
    const checks = makeChecks({ series, floods, unit, groups: copies.groups, rings,
        machines: reviews.filter(r => r.userDay >= MACHINE_PER_DAY),
        throwaway: reviews.filter(r => r.userTotal === 1 && r.verified === false),
        ringsNA: data.hasProduct ? null : "Needs a product column", throwawayNA: data.hasVerified ? null : "Needs a verified column" });
    const rate = data.ratingType === "thumbs" ? thumbs : stars;
    return {
        id: "upload", kind: "upload", title: name, source: "Your file", ratingType: data.ratingType,
        reviews, all: reviews, total: reviews.length, flagged: reviews.length - clean.length,
        shown: rate(reviews), cleanRating: rate(clean), cleanCount: clean.length,
        starsAll: data.ratingType === "stars" ? starCounts(reviews) : null, starsClean: data.ratingType === "stars" ? starCounts(clean) : null,
        series, floods, unit, groups: copies.groups, rings, checks,
        verdict: verdictFor(reviews.length - clean.length, reviews.length, checks),
        suspicious: reviews.filter(r => r._s.suspicious).sort((a, b) => b._s.score - a._s.score),
    };
}

/* ---------- reviewer profile: everything one account did ---------- */
function reviewerProfile(user) {
    amazonGlobal();
    const list = (byUser.get(user) || []).slice().sort((a, b) => a.ts - b.ts);
    if (!list.length) return null;
    const perDay = new Map();
    list.forEach(r => perDay.set(dayKey(r.ts), (perDay.get(dayKey(r.ts)) || 0) + 1));
    const signs = new Map();
    list.forEach(r => r._s.signs.forEach(s => signs.set(s.kind, s)));
    const ring = AMZ.rings.find(x => x.users.has(user));
    return {
        user, reviews: list, products: new Set(list.map(r => r.product)).size,
        first: list[0].ts, last: list[list.length - 1].ts,
        busiest: [...perDay].sort((a, b) => b[1] - a[1])[0],
        perDay: [...perDay].sort(),
        verified: list.filter(r => r.verified).length, avgStars: stars(list),
        flagged: list.filter(r => r._s.suspicious).length, signs: [...signs.values()], ring,
        totalInDataset: list[0].userTotal,
    };
}

/* ---------- whole-dataset table for the dashboard ---------- */
function datasetRows() {
    amazonGlobal();
    return AMAZON_DATA.products.map(p => {
        const list = byProduct.get(p.asin), clean = list.filter(r => !r._s.suspicious);
        return { asin: p.asin, title: p.title, reviews: list.length, flagged: list.length - clean.length,
                 share: pct(list.length - clean.length, list.length), shown: stars(list), clean: stars(clean) };
    });
}

/* ---------- which accounts to show on the reviewer page by default ---------- */
function notableReviewers() {
    amazonGlobal();
    return [...byUser].map(([user, list]) => ({ user, count: list.length, flagged: list.filter(r => r._s.suspicious).length, top: list[0].userDay }))
        .filter(x => x.flagged).sort((a, b) => b.count - a.count).slice(0, 8);
}
