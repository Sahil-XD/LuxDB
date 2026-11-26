// Reading an uploaded CSV / JSON file of reviews and turning it into the same shape
// the detectors use. This is the "insert your own data" path.

const COLUMN_NAMES = {
    user: ["user", "user_id", "userid", "reviewer", "author", "account", "username"],
    date: ["date", "time", "timestamp", "created", "posted", "review_date"],
    rating: ["rating", "stars", "score", "recommended", "voted_up"],
    text: ["text", "review", "body", "content", "comment", "review_text"],
    product: ["product", "product_id", "asin", "item", "game", "title"],
    verified: ["verified", "verified_purchase"],
};

function parseCSV(text) {
    const rows = [];
    let row = [], field = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
            else if (c === '"') quoted = false;
            else field += c;
        } else if (c === '"') quoted = true;
        else if (c === ",") { row.push(field); field = ""; }
        else if (c === "\n" || c === "\r") {
            if (c === "\r" && text[i + 1] === "\n") i++;
            row.push(field); rows.push(row); row = []; field = "";
        } else field += c;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    const header = (rows.shift() || []).map(h => h.trim().toLowerCase());
    return rows.filter(r => r.some(x => x.trim() !== ""))
        .map(r => Object.fromEntries(header.map((h, i) => [h, r[i] === undefined ? "" : r[i]])));
}

function pickColumn(record, kind) {
    const keys = Object.keys(record);
    return keys.find(k => COLUMN_NAMES[kind].includes(k.trim().toLowerCase()));
}

function toTimestamp(v) {
    if (v === "" || v === undefined || v === null) return NaN;
    const n = Number(v);
    if (!Number.isNaN(n)) return n > 1e12 ? Math.floor(n / 1000) : n;
    return Math.floor(Date.parse(v) / 1000);
}

// returns { reviews, ratingType, hasProduct, hasVerified } or throws an Error with a readable message
function readReviewsFile(name, text) {
    let records;
    if (name.toLowerCase().endsWith(".json")) {
        const data = JSON.parse(text);
        records = Array.isArray(data) ? data : data.reviews;
        if (!Array.isArray(records)) throw new Error("The JSON file should be a list of reviews.");
    } else {
        records = parseCSV(text);
    }
    if (!records.length) throw new Error("The file has no reviews in it.");

    const first = records[0];
    const col = {};
    for (const kind of Object.keys(COLUMN_NAMES)) col[kind] = pickColumn(first, kind);
    const missing = ["user", "date", "text"].filter(k => !col[k]);
    if (missing.length) throw new Error("Missing column(s): " + missing.join(", ") + ". Needed: user, date, rating, text.");

    const reviews = [];
    let thumbs = false;
    for (const rec of records) {
        const ts = toTimestamp(rec[col.date]);
        if (Number.isNaN(ts)) continue;
        const r = { user: String(rec[col.user]).trim(), ts, text: String(rec[col.text] || "") };
        if (col.product) r.product = String(rec[col.product]).trim();
        if (col.verified) r.verified = /^(true|1|yes|y)$/i.test(String(rec[col.verified]).trim());
        if (col.rating) {
            const raw = String(rec[col.rating]).trim();
            if (/^(true|false|yes|no)$/i.test(raw)) { thumbs = true; r.up = /^(true|yes)$/i.test(raw); }
            else r.rating = Math.max(1, Math.min(5, Math.round(Number(raw)) || 0));
        }
        reviews.push(r);
    }
    if (!reviews.length) throw new Error("Could not read any dates. Use a date like 2024-05-03 or a Unix timestamp.");

    // activity per account, counted inside the file
    const perDay = new Map(), perUser = new Map();
    for (const r of reviews) {
        const d = r.user + "|" + Math.floor(r.ts / 86400);
        perDay.set(d, (perDay.get(d) || 0) + 1);
        perUser.set(r.user, (perUser.get(r.user) || 0) + 1);
    }
    reviews.forEach((r, i) => {
        r._i = i;
        r.userDay = perDay.get(r.user + "|" + Math.floor(r.ts / 86400));
        r.userTotal = perUser.get(r.user);
    });
    return { reviews, ratingType: thumbs ? "thumbs" : "stars", hasProduct: !!col.product, hasVerified: !!col.verified };
}

// A real sample: Amazon reviews of a few products, as a CSV the user can upload.
function sampleCSV() {
    const wanted = ["Reeves", "Henty", "GEORGE FEST", "Forever Changes"];
    const titles = new Map(AMAZON_DATA.products.map(p => [p.asin, p.title]));
    const rows = AMAZON_DATA.reviews.filter(r => wanted.some(w => (titles.get(r.product) || "").includes(w)));
    const q = s => '"' + String(s).replace(/"/g, '""') + '"';
    const lines = ["user,date,rating,verified,product,text"];
    for (const r of rows) {
        lines.push([q("acct_" + r.user), new Date(r.ts * 1000).toISOString().slice(0, 10), r.rating,
            r.verified, q(titles.get(r.product)), q(r.text)].join(","));
    }
    return lines.join("\n");
}
