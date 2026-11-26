// Report page: report.html?id=<ASIN | steam | upload>

const id = param("id") || "B00PI7F5FU";
let rep, period = null;

setTimeout(() => {                         // let the spinner paint before the checks run
    rep = reportFor(id);
    $("#loading").hidden = true;
    if (!rep) { $("#notFound").hidden = false; return; }
    $("#report").hidden = false;
    document.title = `${rep.title} · Report · Fake Review Detector`;
    Store.addHistory({ id, title: rep.title, verdict: rep.verdict.headline, level: rep.verdict.level, shown: ratingText(rep.shown, rep.ratingType), clean: ratingText(rep.cleanRating, rep.ratingType), flagged: rep.flagged, total: rep.total });
    drawHeader();
    drawCard();
    drawTimeline();
    drawCopies();
    drawRings();
    drawReviews();
}, 50);

function drawHeader() {
    const t = rep.ratingType, v = rep.verdict;
    $("#title").textContent = rep.title;
    $("#source").innerHTML = `${rep.source} · ${num(rep.total)} reviews${rep.sample ? ` (text checked for ${num(rep.sample)})` : ""} · checked ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
    $("#compareBtn").href = `compare.html?a=${id}`;
    $("#verdictCard").classList.add("v-" + v.level);
    $("#dial").innerHTML = dial(v.score, "trust");
    $("#vTitle").textContent = v.headline;
    $("#vReason").textContent = v.reason;
    const diff = rep.cleanRating != null && rep.shown != null ? rep.shown - rep.cleanRating : 0;
    $("#vDirection").innerHTML = Math.abs(diff) < (t === "thumbs" ? 1 : .05)
        ? `<i class="bi bi-arrow-left-right"></i> The suspicious reviews barely change the rating.`
        : `<i class="bi bi-arrow-${diff > 0 ? "up" : "down"}"></i> The suspicious reviews pushed the rating <b>${diff > 0 ? "up" : "down"}</b> by ${t === "thumbs" ? Math.abs(diff) + " points" : Math.abs(diff).toFixed(1) + " stars"}.`;

    $("#rShown").textContent = ratingText(rep.shown, t);
    $("#rShownN").textContent = `${num(rep.total)} reviews`;
    $("#rClean").textContent = ratingText(rep.cleanRating, t);
    $("#rCleanN").textContent = `${num(rep.cleanCount)} reviews`;
    const share = pct(rep.flagged, rep.total);
    $("#rRemoved").innerHTML = `<i class="bi bi-dash-circle"></i> ${share}% left out`;
    $("#rBar").style.width = share + "%";

    // star distribution: all reviews vs honest ones (stars only)
    if (rep.starsAll) {
        const bars = (counts, label) => {
            const total = counts.reduce((a, b) => a + b, 0) || 1;
            return `<div class="col-6"><div class="fw-semibold mb-1">${label}</div>` + [5, 4, 3, 2, 1].map(s => `
                <div class="d-flex align-items-center gap-2"><span style="width:22px">${s}★</span>
                  <div class="progress flex-grow-1" style="height:6px"><div class="progress-bar" style="width:${pct(counts[s - 1], total)}%;background:var(--brand)"></div></div>
                  <span class="text-body-secondary" style="width:34px">${pct(counts[s - 1], total)}%</span></div>`).join("") + `</div>`;
        };
        $("#starBars").innerHTML = bars(rep.starsAll, "All reviews") + bars(rep.starsClean, "Honest reviews only");
    } else {
        $("#starBars").innerHTML = `<div class="col-12 text-body-secondary">Steam uses thumbs up / down, so the rating is the share of positive reviews. The honest rating leaves out the flood days.</div>`;
    }
}

function drawCard() {
    $("#reportCard").innerHTML = rep.checks.map(c => `
        <a class="check-row" href="#" data-check="${c.key}">
          <span class="icon-tile flex-shrink-0"><i class="bi ${CHECK_INFO[c.key].icon}"></i></span>
          <span class="flex-grow-1"><span class="fw-bold d-block">${c.name} <span class="small fw-normal text-body-secondary">· ${c.strength} sign</span></span>
            <span class="small ${c.status === "clear" || c.status === "na" ? "text-body-secondary" : ""}">${esc(c.short)}</span></span>
          ${pill(c.status)}<i class="bi bi-chevron-right"></i>
        </a>`).join("");
    const tabFor = { flood: "timeline", copies: "copies", rings: "rings", machines: "reviews", throwaway: "reviews" };
    $("#reportCard").addEventListener("click", e => {
        const row = e.target.closest("[data-check]");
        if (!row) return;
        e.preventDefault();
        const key = row.dataset.check;
        if (key === "machines" || key === "throwaway") $("#revFilter").value = key === "machines" ? "machine" : "throwaway", drawReviews();
        bootstrap.Tab.getOrCreateInstance(document.querySelector(`[data-bs-target="#tab-${tabFor[key]}"]`)).show();
        $("#tabs").scrollIntoView({ behavior: "smooth", block: "start" });
    });
}

function drawTimeline() {
    const flood = rep.checks[0], label = flood.label;
    const points = rep.series.map((x, i) => ({ label: label(x.key), key: x.key, up: x.up, down: x.down, flood: rep.floods[i].flood, ratio: rep.floods[i].ratio }));
    const draw = () => upDownChart($("#chart"), points, {
        height: 260, label: "Reviews per " + rep.unit,
        onPick: i => { period = points[i]; $("#revFilter").value = "all"; drawReviews(); bootstrap.Tab.getOrCreateInstance(document.querySelector('[data-bs-target="#tab-reviews"]')).show(); },
    });
    draw();
    addEventListener("resize", draw);
    document.querySelector('[data-bs-target="#tab-timeline"]').addEventListener("shown.bs.tab", draw);
    $("#floodNote").innerHTML = flood.peak
        ? `<b>${label(flood.peak.key)}:</b> ${num(flood.peak.total)} reviews, when a normal ${rep.unit} had about ${num(Math.round(flood.peak.baseline))}. "Normal" is the median of the last few normal ${rep.unit}s, so one huge ${rep.unit} can't fake it.`
        : `No ${rep.unit} had 3× or more reviews than a normal ${rep.unit}.`;
}

/* words two copies share, so the copying is easy to see */
function highlightShared(text, other) {
    const otherWords = new Set(words(other));
    return esc(text).replace(/[A-Za-z0-9']+/g, w => (otherWords.has(w.toLowerCase()) && w.length > 3 ? `<mark>${w}</mark>` : w));
}

function drawCopies() {
    $("#nCopies").textContent = rep.groups.length;
    if (!rep.groups.length) { $("#copies").innerHTML = `<p class="text-body-secondary mb-0"><i class="bi bi-check-circle text-success"></i> No review text appears more than once.</p>`; return; }
    $("#copies").innerHTML = rep.groups.slice(0, 5).map((g, n) => {
        const items = g.members.map(i => rep.all[i]);
        const a = items[0], b = items[1];
        return `<div class="card mb-3">
            <div class="card-header bg-transparent small d-flex flex-wrap gap-2 justify-content-between">
              <b>Group ${n + 1}: same text ${g.members.length}×</b>
              <span class="text-body-secondary">${g.users} account${g.users > 1 ? "s" : ""} · ${g.products} product${g.products > 1 ? "s" : ""}</span>
            </div>
            <div class="card-body row g-3 small">
              <div class="col-md-6"><div class="text-body-secondary mb-1">${fmtDate(a.ts)} · …${esc(a.user)}</div>${highlightShared(a.text.slice(0, 400), b.text)}</div>
              <div class="col-md-6"><div class="text-body-secondary mb-1">${fmtDate(b.ts)} · …${esc(b.user)}</div>${highlightShared(b.text.slice(0, 400), a.text)}</div>
            </div>
          </div>`;
    }).join("") + `<p class="small text-body-secondary mb-0">Found with MinHash + LSH: ${num(rep.groups.length)} groups. Highlighted words appear in both reviews.</p>`;
}

function drawRings() {
    const na = rep.checks.find(c => c.key === "rings");
    $("#nRings").textContent = rep.rings.length;
    if (na.status === "na") { $("#rings").innerHTML = `<p class="text-body-secondary mb-0">${esc(na.short)}.</p>`; return; }
    if (!rep.rings.length) { $("#rings").innerHTML = `<p class="text-body-secondary mb-0"><i class="bi bi-check-circle text-success"></i> No group of accounts keeps reviewing the same products together.</p>`; return; }
    // table with rowspan: one block of rows per account
    $("#rings").innerHTML = rep.rings.slice(0, 3).map((ring, n) => {
        const revs = [...ring.reviews].map(i => rep.all[i]).sort((a, b) => a.user.localeCompare(b.user) || a.ts - b.ts);
        const byUser = new Map();
        revs.forEach(r => { if (!byUser.has(r.user)) byUser.set(r.user, []); byUser.get(r.user).push(r); });
        const rows = [...byUser].map(([user, list]) => list.map((r, k) => `<tr>
            ${k === 0 ? `<td rowspan="${list.length}" class="align-middle fw-semibold"><a href="reviewers.html?u=${encodeURIComponent(user)}">…${esc(user)}</a></td>` : ""}
            <td>${esc((titleOf.get(r.product) || r.product).slice(0, 60))}</td><td class="text-nowrap">${fmtDate(r.ts)}</td><td>${starsHtml(r.rating)}</td></tr>`).join("")).join("");
        return `<div class="table-card mb-3">
            <table class="table table-sm table-bordered align-middle small">
              <caption class="px-3">Ring ${n + 1}: ${ring.users.size} accounts, ${ring.products.size} products, always within 3 days of each other</caption>
              <thead><tr><th>Account</th><th>Product</th><th>Date</th><th>Rating</th></tr></thead>
              <tbody>${rows}</tbody>
            </table></div>`;
    }).join("") + `<a class="btn btn-soft btn-sm" href="rings.html"><i class="bi bi-diagram-3 me-1"></i>See all rings as a graph</a>`;
}

function drawReviews() {
    const f = $("#revFilter").value, q = $("#revSearch").value.trim().toLowerCase();
    $("#nSusp").textContent = num(rep.suspicious.length);
    let list = f === "susp" ? rep.suspicious : rep.reviews;
    if (!["susp", "all"].includes(f)) list = rep.reviews.filter(r => r._s && r._s.signs.some(s => s.kind === f));
    if (period) {
        const keyOf = rep.unit === "day" ? r => dayKey(r.ts) : r => monthKey(r.ts);
        list = list.filter(r => keyOf(r) === period.key);
        $("#period").innerHTML = `<span class="badge text-bg-primary">Only ${period.label} <button class="btn-close btn-close-white ms-1" style="font-size:.6rem" aria-label="Clear" id="clearPeriod"></button></span>`;
        $("#clearPeriod").onclick = () => { period = null; drawReviews(); };
    } else $("#period").innerHTML = "";
    if (q) list = list.filter(r => (r.text || "").toLowerCase().includes(q));
    $("#revCount").textContent = `${num(list.length)} review${list.length === 1 ? "" : "s"}`;
    paginate({ items: list, perPage: 8, list: $("#revList"), pager: $("#revPager"), render: r => reviewItem(r, rep.ratingType) });
}
$("#revFilter").addEventListener("change", drawReviews);
$("#revSearch").addEventListener("input", drawReviews);

$("#shareBtn").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); $("#shareBtn").innerHTML = `<i class="bi bi-check2 me-1"></i>Copied`; }
    catch { prompt("Copy this link:", location.href); }
});
