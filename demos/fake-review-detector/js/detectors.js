// The detection logic. In the real project this moves to Python;
// here it runs in the browser so the demo works as plain files.
//
// Five detectors:
//   1. Review flood      - too many reviews in too little time
//   2. Copied reviews    - the same words posted again
//   3. Review rings      - the same group of accounts reviewing together
//   4. Review machines   - one account posting dozens of reviews in a day
//   5. Throwaway accounts- barely used it, first review ever, got it free...

const SHINGLE_WORDS = 3;     // a shingle = 3 words in a row
const MIN_SHINGLES = 8;      // skip reviews under 10 words: catchphrases repeat naturally
const NUM_HASHES = 64;       // MinHash fingerprint length
const BANDS = 16;            // LSH: 16 bands of 4 numbers each
const ROWS = NUM_HASHES / BANDS;
const COPY_THRESHOLD = 0.6;  // 60% of shingles shared = copy
const RING_WINDOW = 3 * 86400;   // reviews within 3 days count as "together"
const RING_MIN_PRODUCTS = 2;     // ...on at least 2 different products
const MACHINE_PER_DAY = 10;      // 10+ reviews by one account in one day

/* ---------- text fingerprints ---------- */
function words(text) {
    return text.toLowerCase().replace(/[^a-z0-9\s']/g, " ").split(/\s+/).filter(Boolean);
}

function shingles(text) {
    const w = words(text);
    const set = new Set();
    for (let i = 0; i + SHINGLE_WORDS <= w.length; i++) set.add(w.slice(i, i + SHINGLE_WORDS).join(" "));
    return set;
}

function hash32(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
}

function mix32(x) {
    x ^= x >>> 16; x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15; x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
}

const SEEDS = Array.from({ length: NUM_HASHES }, (_, i) => mix32(i + 1));

// 64 numbers per review: for each hash function, the smallest hash of any of its 3-word chunks
function minhash(set) {
    const sig = new Uint32Array(NUM_HASHES).fill(0xffffffff);
    for (const sh of set) {
        const base = hash32(sh);
        for (let i = 0; i < NUM_HASHES; i++) {
            const v = mix32(base ^ SEEDS[i]);
            if (v < sig[i]) sig[i] = v;
        }
    }
    return sig;
}

function jaccard(a, b) {
    let inter = 0;
    for (const x of a) if (b.has(x)) inter++;
    return inter / (a.size + b.size - inter);
}

class UnionFind {
    constructor() { this.parent = new Map(); }
    find(x) {
        if (!this.parent.has(x)) this.parent.set(x, x);
        while (this.parent.get(x) !== x) {
            this.parent.set(x, this.parent.get(this.parent.get(x)));
            x = this.parent.get(x);
        }
        return x;
    }
    union(a, b) { a = this.find(a); b = this.find(b); if (a !== b) this.parent.set(b, a); }
}

/* ---------- 2. copied reviews ---------- */
function findCopies(reviews) {
    const ids = [], sets = [];
    reviews.forEach((r, i) => {
        const s = shingles(r.text || "");
        if (s.size >= MIN_SHINGLES) { ids.push(i); sets.push(s); }
    });
    const sigs = sets.map(minhash);

    const buckets = new Map();
    sigs.forEach((sig, j) => {
        for (let b = 0; b < BANDS; b++) {
            const key = b + ":" + Array.prototype.slice.call(sig, b * ROWS, b * ROWS + ROWS).join(",");
            if (!buckets.has(key)) buckets.set(key, []);
            buckets.get(key).push(j);
        }
    });

    const n = ids.length, uf = new UnionFind(), seen = new Set();
    let checked = 0;
    for (const members of buckets.values()) {
        for (let x = 0; x < members.length; x++) {
            for (let y = x + 1; y < members.length; y++) {
                const a = members[x], b = members[y];
                const key = a < b ? a * n + b : b * n + a;
                if (seen.has(key)) continue;
                seen.add(key);
                checked++;
                if (jaccard(sets[a], sets[b]) >= COPY_THRESHOLD) uf.union(a, b);
            }
        }
    }

    const byRoot = new Map();
    for (let j = 0; j < n; j++) {
        const root = uf.find(j);
        if (!byRoot.has(root)) byRoot.set(root, []);
        byRoot.get(root).push(ids[j]);
    }
    const groups = [...byRoot.values()]
        .filter(m => m.length >= 2)
        .map(members => ({
            members,
            users: new Set(members.map(i => reviews[i].user)).size,
            products: new Set(members.map(i => reviews[i].product)).size,
        }))
        .filter(g => g.members.length >= 3 || g.users >= 2 || g.products >= 2)
        .sort((a, b) => b.members.length - a.members.length);
    return { groups, stats: { eligible: n, allPairs: n * (n - 1) / 2, checked } };
}

/* ---------- 3. review rings ---------- */
// Two accounts are linked if they reviewed the same product within 3 days,
// on at least 2 different products. Linked accounts are grouped with union-find.
function findRings(reviews) {
    const byProduct = new Map();
    reviews.forEach((r, i) => {
        if (!r.product) return;
        if (!byProduct.has(r.product)) byProduct.set(r.product, []);
        byProduct.get(r.product).push(i);
    });
    const shared = new Map();   // "userA|userB" -> Map(product -> [reviewIdx, reviewIdx])
    for (const [product, list] of byProduct) {
        list.sort((a, b) => reviews[a].ts - reviews[b].ts);
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const ra = reviews[list[i]], rb = reviews[list[j]];
                if (rb.ts - ra.ts > RING_WINDOW) break;
                if (ra.user === rb.user) continue;
                const key = ra.user < rb.user ? ra.user + "|" + rb.user : rb.user + "|" + ra.user;
                if (!shared.has(key)) shared.set(key, new Map());
                shared.get(key).set(product, [list[i], list[j]]);
            }
        }
    }
    const uf = new UnionFind();
    const edges = [];
    for (const [key, products] of shared) {
        if (products.size < RING_MIN_PRODUCTS) continue;
        const [a, b] = key.split("|");
        uf.union(a, b);
        edges.push({ a, b, products });
    }
    const rings = new Map();
    for (const e of edges) {
        const root = uf.find(e.a);
        if (!rings.has(root)) rings.set(root, { users: new Set(), products: new Set(), reviews: new Set() });
        const ring = rings.get(root);
        ring.users.add(e.a); ring.users.add(e.b);
        for (const [p, idx] of e.products) { ring.products.add(p); idx.forEach(i => ring.reviews.add(i)); }
    }
    return [...rings.values()].sort((x, y) => y.users.size - x.users.size || y.products.size - x.products.size);
}

/* ---------- 1. review flood ---------- */
function median(nums) {
    if (!nums.length) return 0;
    const s = [...nums].sort((a, b) => a - b), m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// series: [{key, total}] in time order. Baseline = median of the last `window` NORMAL points.
function findFloods(series, { window = 7, factor = 3, minCount = 5, minHistory = 3 } = {}) {
    const normal = [];
    return series.map(p => {
        const recent = normal.slice(-window);
        const baseline = Math.max(1, median(recent));
        const ratio = p.total / baseline;
        const flood = recent.length >= minHistory && ratio >= factor && p.total >= minCount;
        if (!flood) normal.push(p.total);
        return { ...p, baseline, ratio, flood };
    });
}

/* ---------- scoring ---------- */
// Strong sign = 2 points, weak sign = 1 point. 2+ points = suspicious.
function scoreReview(r, ctx) {
    const signs = [];
    const copy = ctx.copyOf.get(r._i);
    if (copy) signs.push({ pts: 2, kind: "copy", text: copy.products >= 2 ? `Same text on ${copy.products} products` : `Same text posted ${copy.members.length} times` });
    if (ctx.ringOf.has(r._i)) signs.push({ pts: 2, kind: "ring", text: "Part of a review ring" });
    if (r.userDay >= MACHINE_PER_DAY) signs.push({ pts: 2, kind: "machine", text: `${r.userDay} reviews that day` });
    if (r.hours !== undefined && r.hours < 1) signs.push({ pts: 2, kind: "throwaway", text: `Played only ${r.hours} h` });
    if (ctx.floodKeys.has(ctx.floodKeyOf(r))) signs.push({ pts: 1, kind: "flood", text: "Posted during a flood" });
    if (r.nrev !== undefined && r.nrev <= 1) signs.push({ pts: 1, kind: "throwaway", text: "First review ever" });
    if (r.userTotal === 1 && r.verified === false) signs.push({ pts: 1, kind: "throwaway", text: "Only review, not a verified buyer" });
    if (r.free) signs.push({ pts: 1, kind: "throwaway", text: "Got it for free" });
    if (r.refunded) signs.push({ pts: 1, kind: "throwaway", text: "Refunded it" });
    const score = signs.reduce((s, x) => s + x.pts, 0);
    return { signs, score, suspicious: score >= 2 };
}
