// Page flow: 1) pick what to check  2) "checking..."  3) one-screen result; details open in a pop-up.

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fmtDate = ts => new Date(ts * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortDay = iso => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const monthName = key => new Date(key + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const dayKey = ts => new Date(ts * 1000).toISOString().slice(0, 10);
const monthKey = ts => new Date(ts * 1000).toISOString().slice(0, 7);
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const num = n => n.toLocaleString("en-US");
const plural = (n, word) => `${num(n)} ${word}${n === 1 ? "" : "s"}`;

STEAM_DATA.reviews.forEach((r, i) => (r._i = i));
AMAZON_DATA.reviews.forEach((r, i) => (r._i = i));
const titleOf = new Map(AMAZON_DATA.products.map(p => [p.asin, p.title]));
const byProduct = new Map();
AMAZON_DATA.reviews.forEach(r => {
    if (!byProduct.has(r.product)) byProduct.set(r.product, []);
    byProduct.get(r.product).push(r);
});

/* ================= screens ================= */
function show(name) {
    ["input", "analyzing", "results"].forEach(s => ($("screen-" + s).hidden = s !== name));
    window.scrollTo(0, 0);
}

const CHECK_STEPS = ["Reading the reviews", "Looking for review floods", "Looking for copied reviews",
    "Looking for review rings", "Looking for review machines", "Checking for throwaway accounts"];

async function check(title, build) {
    show("analyzing");
    $("analyzing-title").textContent = title;
    const list = $("progress-list");
    list.innerHTML = CHECK_STEPS.map(s => `<li><span class="ic"></span><span>${s}</span></li>`).join("");
    const analysis = build();                      // the real work (fast)
    for (const li of list.children) {             // then walk the steps so people can follow
        li.classList.add("running");
        await sleep(300);
        li.classList.remove("running");
        li.classList.add("done");
        li.querySelector(".ic").textContent = "✓";
    }
    await sleep(200);
    renderResults(analysis);
    show("results");
}

$("back-btn").addEventListener("click", () => show("input"));

/* ================= input screen ================= */
document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t === tab));
        document.querySelectorAll(".tab-body").forEach(b => (b.hidden = b.dataset.body !== tab.dataset.tab));
    });
});

$("form-steam").addEventListener("submit", e => {
    e.preventDefault();
    const q = $("steam-input").value.trim().toLowerCase();
    if (q.includes("helldivers") || q.includes("553850")) check("Checking 4,100 reviews of Helldivers 2…", steamAnalysis);
    else $("steam-hint").innerHTML = "This demo has <b>Helldivers 2</b> downloaded. The project downloads any game live from Steam's API.";
});
document.querySelectorAll("[data-steam]").forEach(b => b.addEventListener("click", () => {
    $("steam-input").value = "store.steampowered.com/app/553850/HELLDIVERS_2";
    $("form-steam").requestSubmit();
}));

$("amazon-list").innerHTML = AMAZON_DATA.products.map(p => `<option value="${esc(p.title)}">`).join("");
const AMAZON_EXAMPLES = ["B00PI7F5FU", "B00K3EWKLU", "B00DI8OLKG", "B000058983"];
$("amazon-try").innerHTML += AMAZON_EXAMPLES.map(a => `<button class="try-chip" data-asin="${a}">${esc(titleOf.get(a).slice(0, 34))}</button>`).join("");
document.querySelectorAll("[data-asin]").forEach(b => b.addEventListener("click", () => {
    $("amazon-input").value = titleOf.get(b.dataset.asin);
    $("form-amazon").requestSubmit();
}));
$("form-amazon").addEventListener("submit", e => {
    e.preventDefault();
    const q = $("amazon-input").value.trim().toLowerCase();
    const p = q && (AMAZON_DATA.products.find(x => x.title.toLowerCase() === q) || AMAZON_DATA.products.find(x => x.title.toLowerCase().includes(q)));
    if (!p) { $("amazon-hint").textContent = `No match. The demo has ${AMAZON_DATA.products.length} products; start typing to see them.`; return; }
    check(`Checking ${num(byProduct.get(p.asin).length)} reviews of “${p.title.slice(0, 50)}”…`, () => amazonAnalysis(p.asin));
});

$("file-input").addEventListener("change", e => e.target.files[0] && handleFile(e.target.files[0]));
const drop = $("drop");
drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("over"); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); });

function handleFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const data = readReviewsFile(file.name, reader.result);
            $("upload-error").hidden = true;
            check(`Checking ${num(data.reviews.length)} reviews from ${file.name}…`, () => uploadAnalysis(file.name, data));
        } catch (err) {
            $("upload-error").textContent = "Could not read the file: " + err.message;
            $("upload-error").hidden = false;
        }
    };
    reader.readAsText(file);
}

$("sample-link").addEventListener("click", e => {
    e.preventDefault();
    const url = URL.createObjectURL(new Blob([sampleCSV()], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: "sample_reviews.csv" }).click();
    URL.revokeObjectURL(url);
});

/* ================= shared helpers ================= */
function groupMap(groups) { const m = new Map(); groups.forEach(g => g.members.forEach(i => m.set(i, g))); return m; }
function ringIndex(rings) { const s = new Set(); rings.forEach(r => r.reviews.forEach(i => s.add(i))); return s; }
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
function isPositive(r) { return r.up !== undefined ? r.up : r.rating >= 4; }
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
function avgStars(list) { return Number((list.reduce((s, r) => s + r.rating, 0) / list.length).toFixed(1)); }
function ratingOf(list, type) {
    if (!list.length) return "–";
    return type === "thumbs" ? pct(list.filter(r => r.up).length, list.length) + "% 👍" : "★ " + avgStars(list).toFixed(1);
}

/* ================= STEAM ================= */
function steamAnalysis() {
    const days = STEAM_DATA.days, reviews = STEAM_DATA.reviews;
    const floods = findFloods(days.map(d => ({ key: d.date, total: d.up + d.down })), { window: 7, factor: 3, minCount: 50 });
    const floodKeys = new Set(floods.filter(f => f.flood).map(f => f.key));
    const copies = findCopies(reviews);
    const ctx = { copyOf: groupMap(copies.groups), ringOf: new Set(), floodKeys, floodKeyOf: r => dayKey(r.ts) };
    reviews.forEach(r => (r._s = scoreReview(r, ctx)));

    const total = d => d.up + d.down;
    const all = days.reduce((s, d) => s + total(d), 0), up = days.reduce((s, d) => s + d.up, 0);
    const normal = days.filter((_, i) => !floods[i].flood);
    const nAll = normal.reduce((s, d) => s + total(d), 0), nUp = normal.reduce((s, d) => s + d.up, 0);
    const floodDays = floods.filter(f => f.flood);
    const floodShare = pct(floodDays.reduce((s, f) => s + f.total, 0), all);
    const peak = floodDays.reduce((a, b) => (b.ratio > a.ratio ? b : a));
    const played = reviews.filter(r => r.hours < 1).length;

    return {
        title: "Helldivers 2",
        source: "Steam · English reviews · 15 Apr – 25 May 2024",
        verdict: { level: "red", headline: "Don't trust this rating.", reason: `${floodShare}% of its reviews came in one ${floodDays.length}-day flood.` },
        ratings: [
            { label: "All reviews", value: pct(up, all) + "% 👍", sub: num(all) + " reviews" },
            { label: "Without the flood days", value: pct(nUp, nAll) + "% 👍", sub: num(nAll) + " reviews" },
        ],
        checks: [
            {
                name: "Review flood", status: "found", short: `${Math.round(peak.ratio)}× more reviews than normal`,
                evidence: () => floodEvidence(days.map((d, i) => ({ label: shortDay(d.date), up: d.up, down: d.down, flood: floods[i].flood, ratio: floods[i].ratio })),
                    `Normal day: ~${num(Math.round(peak.baseline))} reviews. ${shortDay(peak.key)}: ${num(peak.total)}.`),
            },
            copiesCheck(copies.groups, reviews),
            { name: "Review rings", status: "na", short: "Needs reviews from several games" },
            { name: "Review machines", status: "na", short: "Steam doesn't share this" },
            {
                name: "Throwaway accounts", status: played ? "minor" : "clear", short: played ? `${played} reviewers played under 1 h` : "None",
                evidence: played ? () => reviewList(reviews.filter(r => r.hours < 1).sort((a, b) => b._s.score - a._s.score).slice(0, 8), "thumbs") : null,
            },
        ],
        flagged: reviews.filter(r => r._s.suspicious).sort((a, b) => b._s.score - a._s.score),
        ratingType: "thumbs",
    };
}

/* ================= AMAZON ================= */
let AMZ = null;
function amazonGlobal() {
    if (AMZ) return AMZ;
    const reviews = AMAZON_DATA.reviews;
    const copies = findCopies(reviews);
    const rings = findRings(reviews);
    const floodsByProduct = new Map(), floodKeys = new Set();
    for (const p of AMAZON_DATA.products) {
        const series = timeSeries(byProduct.get(p.asin), "month");
        const f = findFloods(series.map(x => ({ key: x.key, total: x.up + x.down })), { window: 6, factor: 4, minCount: 5 });
        floodsByProduct.set(p.asin, { series, floods: f });
        f.filter(x => x.flood).forEach(x => floodKeys.add(p.asin + "|" + x.key));
    }
    const ctx = { copyOf: groupMap(copies.groups), ringOf: ringIndex(rings), floodKeys, floodKeyOf: r => r.product + "|" + monthKey(r.ts) };
    reviews.forEach(r => (r._s = scoreReview(r, ctx)));
    AMZ = { copies, rings, floodsByProduct };
    return AMZ;
}

function amazonAnalysis(asin) {
    const g = amazonGlobal(), reviews = AMAZON_DATA.reviews, list = byProduct.get(asin);
    const { series, floods } = g.floodsByProduct.get(asin);
    const groups = g.copies.groups.filter(x => x.members.some(i => reviews[i].product === asin));
    const rings = g.rings.filter(r => [...r.reviews].some(i => reviews[i].product === asin));
    const machines = list.filter(r => r.userDay >= MACHINE_PER_DAY);
    const throwaway = list.filter(r => r.userTotal === 1 && r.verified === false);
    const clean = list.filter(r => !r._s.suspicious);
    const flagged = list.length - clean.length;

    const checks = [
        floodCheck(series, floods, "month"),
        copiesCheck(groups, reviews),
        ringsCheck(rings, reviews),
        machinesCheck(machines),
        throwawayCheck(throwaway, "stars"),
    ];
    return {
        title: titleOf.get(asin),
        source: `Amazon · Digital Music · ${plural(list.length, "review")}`,
        verdict: verdictFor(flagged, list.length, checks),
        ratings: [
            { label: "Rating shown", value: ratingOf(list, "stars"), sub: plural(list.length, "review") },
            { label: "Without suspicious reviews", value: ratingOf(clean, "stars"), sub: plural(clean.length, "review") },
        ],
        checks,
        flagged: list.filter(r => r._s.suspicious).sort((a, b) => b._s.score - a._s.score),
        ratingType: "stars",
    };
}

/* ================= UPLOAD ================= */
function uploadAnalysis(fileName, data) {
    const reviews = data.reviews;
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

    const checks = [
        floodCheck(series, floods, unit),
        copiesCheck(copies.groups, reviews),
        data.hasProduct ? ringsCheck(rings, reviews) : { name: "Review rings", status: "na", short: "Needs a product column" },
        machinesCheck(reviews.filter(r => r.userDay >= MACHINE_PER_DAY)),
        data.hasVerified ? throwawayCheck(reviews.filter(r => r.userTotal === 1 && r.verified === false), data.ratingType)
                         : { name: "Throwaway accounts", status: "na", short: "Needs a verified column" },
    ];
    return {
        title: fileName, source: `Your file · ${plural(reviews.length, "review")}`,
        verdict: verdictFor(reviews.length - clean.length, reviews.length, checks),
        ratings: [
            { label: "All reviews", value: ratingOf(reviews, data.ratingType), sub: plural(reviews.length, "review") },
            { label: "Without suspicious reviews", value: ratingOf(clean, data.ratingType), sub: plural(clean.length, "review") },
        ],
        checks,
        flagged: reviews.filter(r => r._s.suspicious).sort((a, b) => b._s.score - a._s.score),
        ratingType: data.ratingType,
    };
}

/* ================= the five checks: short line + evidence for the pop-up ================= */
function floodCheck(series, floods, unit) {
    const label = k => (unit === "day" ? shortDay(k) : monthName(k));
    const points = series.map((x, i) => ({ label: label(x.key), up: x.up, down: x.down, flood: floods[i].flood, ratio: floods[i].ratio }));
    const hits = floods.filter(f => f.flood);
    if (!hits.length) return { name: "Review flood", status: "clear", short: "Normal pace",
        evidence: () => floodEvidence(points, `No ${unit} had 3× more reviews than usual.`) };
    const peak = hits.reduce((a, b) => (b.ratio > a.ratio ? b : a));
    return {
        name: "Review flood", status: peak.total >= 20 ? "found" : "minor",
        short: `${num(peak.total)} in ${label(peak.key)}, ${Math.round(peak.ratio)}× normal`,
        evidence: () => floodEvidence(points, `Normal ${unit}: ~${num(Math.round(peak.baseline))} reviews. ${label(peak.key)}: ${num(peak.total)}.`),
    };
}

function copiesCheck(groups, reviews) {
    if (!groups.length) return { name: "Copied reviews", status: "clear", short: "No copied text" };
    const g = groups[0];
    return {
        name: "Copied reviews", status: "found",
        short: `Same text ${g.members.length}×${g.products > 1 ? ` on ${g.products} products` : ""}`,
        evidence: () => groups.slice(0, 3).map(x => copyGroupHtml(x, reviews)).join(""),
    };
}

function ringsCheck(rings, reviews) {
    if (!rings.length) return { name: "Review rings", status: "clear", short: "No rings" };
    const r = rings[0];
    return {
        name: "Review rings", status: "found", short: `${r.users.size} accounts, ${r.products.size} products, same days`,
        evidence: () => rings.slice(0, 2).map(x => ringHtml(x, reviews)).join(""),
    };
}

function machinesCheck(list) {
    if (!list.length) return { name: "Review machines", status: "clear", short: "None" };
    const seen = new Map();
    list.forEach(r => { const k = r.user + "|" + dayKey(r.ts); if (!seen.has(k)) seen.set(k, r); });
    const worst = [...seen.values()].sort((a, b) => b.userDay - a.userDay);
    return {
        name: "Review machines", status: "found", short: `1 account, ${worst[0].userDay} reviews in a day`,
        evidence: () => `<ul class="mini-list">${worst.slice(0, 5).map(r =>
            `<li>Account <b>…${esc(r.user)}</b>: <b>${r.userDay} reviews</b> on ${fmtDate(r.ts)}</li>`).join("")}</ul>`,
    };
}

function throwawayCheck(list, type) {
    if (!list.length) return { name: "Throwaway accounts", status: "clear", short: "None" };
    return {
        name: "Throwaway accounts", status: "minor", short: `${plural(list.length, "one-time reviewer")}`,
        evidence: () => reviewList(list.slice(0, 8), type),
    };
}

function verdictFor(flagged, total, checks) {
    const share = pct(flagged, total);
    const strong = checks.filter(c => c.status === "found" && ["Copied reviews", "Review rings", "Review machines"].includes(c.name));
    if (share >= 30) return { level: "red", headline: "Don't trust this rating.", reason: `${flagged} of ${total} reviews look suspicious.` };
    if (strong.length || share >= 10) return { level: "amber", headline: "Be careful with this rating.", reason: `${strong[0] ? strong[0].name : "Warning signs"}: ${(strong[0] || checks.find(c => c.status !== "clear" && c.status !== "na")).short.toLowerCase()}.` };
    return { level: "green", headline: "This rating looks honest.", reason: "No strong warning signs." };
}

/* ================= evidence pieces (shown in the pop-up) ================= */
function floodEvidence(points, note) {
    const id = "chart-" + Math.random().toString(36).slice(2);
    requestAnimationFrame(() => {
        const el = document.getElementById(id);
        if (el) barChart(el, points.map(p => ({ label: p.label, up: p.up, down: p.down, burst: p.flood, ratio: p.ratio })),
            { tip: i => `<b>${esc(points[i].label)}</b><br>${num(points[i].up)} positive · ${num(points[i].down)} negative` });
    });
    return `<div class="chart" id="${id}"></div>
        <div class="legend"><span><i class="dot up"></i>positive</span><span><i class="dot down"></i>negative</span><span><i class="dot burst"></i>flood</span></div>
        <div class="callout">${note}</div>`;
}

function sharedWords(a, b) {
    const sb = shingles(b), out = new Set();
    for (const s of shingles(a)) if (sb.has(s)) s.split(" ").forEach(w => out.add(w));
    return out;
}
function highlight(text, wordSet) {
    return text.split(/(\s+)/).map(tok => {
        const w = tok.toLowerCase().replace(/[^a-z0-9']/g, "");
        return w && wordSet.has(w) ? `<mark>${esc(tok)}</mark>` : esc(tok);
    }).join("");
}
function copyGroupHtml(g, reviews) {
    const a = reviews[g.members[0]], b = reviews[g.members[1]];
    const who = g.users === 1 ? "1 account" : `${g.users} accounts`;
    return `<div class="copy-group">
        <div class="copy-head">${g.members.length} copies · ${who}${g.products > 1 ? ` · ${g.products} products` : ""}</div>
        <div class="copy-text">“${highlight(a.text.slice(0, 260), sharedWords(a.text, b.text))}${a.text.length > 260 ? "…" : ""}”</div>
    </div>`;
}

function ringHtml(ring, reviews) {
    const users = [...ring.users], products = [...ring.products];
    const rs = [...ring.reviews].map(i => reviews[i]);
    const letter = i => String.fromCharCode(65 + i);
    const rows = Math.max(users.length, products.length), rowH = 50, H = rows * rowH + 8, W = 640;
    const uy = i => 28 + i * rowH + (rows - users.length) * rowH / 2;
    const py = j => 28 + j * rowH + (rows - products.length) * rowH / 2;
    let svg = `<svg class="ring-graph" viewBox="0 0 ${W} ${H}">`;
    rs.forEach(r => {
        const i = users.indexOf(r.user), j = products.indexOf(r.product);
        if (i >= 0 && j >= 0) svg += `<line x1="160" y1="${uy(i)}" x2="410" y2="${py(j)}" stroke="#4F46E5" stroke-width="2" opacity=".5"/>`;
    });
    users.forEach((u, i) => {
        svg += `<circle cx="160" cy="${uy(i)}" r="17" fill="#FFF1F2" stroke="#BE123C" stroke-width="2"/>
                <text x="160" y="${uy(i) + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="#BE123C">${letter(i)}</text>
                <text x="132" y="${uy(i) + 4}" text-anchor="end" font-size="12" fill="#64748B">…${esc(u)}</text>`;
    });
    products.forEach((p, j) => {
        svg += `<rect x="410" y="${py(j) - 16}" width="220" height="32" rx="8" fill="#EEF2FF" stroke="#4F46E5"/>
                <text x="420" y="${py(j) + 4}" font-size="12" fill="#0F172A">${esc((titleOf.get(p) || p).slice(0, 30))}</text>`;
    });
    svg += `</svg>`;
    const cell = (u, p) => {
        const r = rs.filter(x => x.user === u && x.product === p).sort((a, b) => a.ts - b.ts)[0];
        return r ? `${r.rating ? r.rating + "★" : r.up ? "👍" : "👎"} ${fmtDate(r.ts)}` : "–";
    };
    return `${svg}
        <table class="ring-table"><tr><th>Product</th>${users.map((u, i) => `<th>${letter(i)}</th>`).join("")}</tr>
        ${products.map(p => `<tr><td>${esc((titleOf.get(p) || p).slice(0, 36))}</td>${users.map(u => `<td>${cell(u, p)}</td>`).join("")}</tr>`).join("")}</table>`;
}

function reviewHtml(r, type) {
    const vote = type === "thumbs" ? `${r.up ? "👍" : "👎"}${r.hours !== undefined ? ` · ${r.hours} h played` : ""}`
        : `<span class="stars">${"★".repeat(r.rating || 0)}</span>${r.verified === false ? " · not verified" : ""}`;
    return `<div class="review">
        <div class="review-head"><span>…${esc(r.user)}</span><span>${fmtDate(r.ts)}</span><span>${vote}</span></div>
        <div class="review-text">${esc(r.text) || "<i class='muted'>(no text)</i>"}</div>
        <div>${r._s ? r._s.signs.map(s => `<span class="chip ${s.pts >= 2 ? "strong" : "weak"}">${esc(s.text)}</span>`).join("") : ""}</div>
    </div>`;
}
function reviewList(list, type) { return list.map(r => reviewHtml(r, type)).join(""); }

document.addEventListener("click", e => { if (e.target.classList.contains("review-text")) e.target.classList.toggle("open"); });

/* ================= pop-up ================= */
function openModal(title, html) {
    $("modal-title").textContent = title;
    $("modal").hidden = false;
    $("modal-body").innerHTML = html;   // after showing, so charts can measure their width
}
function closeModal() { $("modal").hidden = true; $("modal-body").innerHTML = ""; hideTip(); }
$("modal-close").addEventListener("click", closeModal);
$("modal").addEventListener("click", e => { if (e.target === $("modal")) closeModal(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("modal").hidden) closeModal(); });

/* ================= results: one screen ================= */
const STATUS_TEXT = { found: "Found", minor: "Weak sign", clear: "Clean", na: "N/A" };
const VERDICT_ICON = { red: "⚠️", amber: "⚠", green: "✓" };

function renderResults(a) {
    $("results").innerHTML = `
        <div class="res-head"><h1>${esc(a.title)}</h1><p>${esc(a.source)}</p></div>
        <div class="res-top">
            <div class="verdict ${a.verdict.level}"><div class="vic">${VERDICT_ICON[a.verdict.level]}</div>
                <div><h2>${a.verdict.headline}</h2><p>${a.verdict.reason}</p></div></div>
            <div class="ratings">${ratingBox(a.ratings[0])}<div class="rating-arrow">→</div>${ratingBox(a.ratings[1])}</div>
        </div>
        <div class="tiles">
            ${a.checks.map((c, i) => `
                <button class="tile ${c.status}${c.evidence ? " clickable" : ""}" data-i="${i}" ${c.evidence ? "" : "disabled"}>
                    <div class="tile-top"><span class="tile-num">${i + 1}</span><span class="status ${c.status}">${STATUS_TEXT[c.status]}</span></div>
                    <div class="tile-name">${c.name}</div>
                    <div class="tile-line">${esc(c.short)}</div>
                    ${c.evidence ? `<div class="tile-more">See evidence →</div>` : ""}
                </button>`).join("")}
        </div>
        <div class="res-foot">
            <span>Suspicious = one strong sign, or two weak ones.</span>
            ${a.flagged.length ? `<button class="link-btn" id="flagged-btn">See the ${num(a.flagged.length)} suspicious reviews →</button>` : ""}
        </div>`;

    document.querySelectorAll(".tile.clickable").forEach(t => t.addEventListener("click", () => {
        const c = a.checks[Number(t.dataset.i)];
        openModal(c.name, c.evidence());
    }));
    const fb = $("flagged-btn");
    if (fb) fb.addEventListener("click", () => openModal(`Suspicious reviews (${num(a.flagged.length)})`, reviewList(a.flagged.slice(0, 40), a.ratingType)));
}

function ratingBox(r) {
    return `<div class="rating-box"><div class="label">${r.label}</div><div class="value">${r.value}</div><div class="sub">${r.sub}</div></div>`;
}
