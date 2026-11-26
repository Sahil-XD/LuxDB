// HTML pieces about reviews, used by several pages (report, reviewers, compare, rings).

const STATUS = {
    found: ["fail", "Fail", "bi-x-circle-fill"], minor: ["warn", "Warn", "bi-exclamation-circle-fill"],
    clear: ["pass", "Pass", "bi-check-circle-fill"], na: ["na", "N/A", "bi-dash-circle"],
};
const CHECK_INFO = {
    flood: { icon: "bi-graph-up-arrow", what: "Far more reviews than normal in a short time." },
    copies: { icon: "bi-files", what: "The same text posted again, with small changes." },
    rings: { icon: "bi-diagram-3", what: "The same accounts keep reviewing the same products together." },
    machines: { icon: "bi-cpu", what: "One account posting 10 or more reviews in a day." },
    throwaway: { icon: "bi-person-dash", what: "Accounts that review once and vanish, or never bought it." },
};

function pill(status) { const [cls, text, icon] = STATUS[status]; return `<span class="pill pill-${cls}"><i class="bi ${icon}"></i>${text}</span>`; }

function ratingText(value, type) {
    if (value == null) return "–";
    return type === "thumbs" ? `${value}%` : `★ ${value.toFixed(1)}`;
}

function starsHtml(n) { return `<span class="stars" aria-label="${n} stars">${"★".repeat(n)}<span class="opacity-25">${"★".repeat(5 - n)}</span></span>`; }

function signChips(r) {
    if (!r._s || !r._s.signs.length) return `<span class="pill pill-pass">No signs</span>`;
    return r._s.signs.map(s => `<span class="pill ${s.pts >= 2 ? "pill-fail" : "pill-warn"} me-1">${esc(s.text)}</span>`).join("");
}

// trust for one review: 100 = nothing odd, 0 = 2+ points (suspicious)
function trustOf(r) { return r._s ? Math.max(0, 100 - r._s.score * 50) : 100; }

function reviewItem(r, type, { showProduct = false } = {}) {
    const head = type === "thumbs"
        ? `<span class="fw-bold ${r.up ? "text-success" : "text-danger"}"><i class="bi bi-hand-thumbs-${r.up ? "up" : "down"}-fill"></i> ${r.up ? "Recommended" : "Not recommended"}</span>`
        : starsHtml(r.rating);
    const who = type === "thumbs"
        ? `${r.hours} h played · ${r.nrev} review${r.nrev === 1 ? "" : "s"} on Steam`
        : `<a href="reviewers.html?u=${encodeURIComponent(r.user)}">Account …${esc(r.user)}</a>${r.verified ? ` · <span class="text-success"><i class="bi bi-bag-check"></i> verified</span>` : ` · unverified`}`;
    return `<div class="review-item">
        <div class="d-flex flex-wrap align-items-center gap-2 small mb-1">
          ${head}<span class="text-body-secondary">${fmtDate(r.ts)} · ${who}</span>
          <span class="ms-auto badge rounded-pill ${trustOf(r) === 100 ? "text-bg-success" : trustOf(r) >= 50 ? "text-bg-warning" : "text-bg-danger"}">${trustOf(r)}% trust</span>
        </div>
        ${showProduct ? `<div class="small fw-semibold mb-1"><a href="report.html?id=${r.product}">${esc(titleOf.get(r.product) || r.product)}</a></div>` : ""}
        <p class="review-text mb-2">${esc(r.text) || "<i class='text-body-secondary'>No text</i>"}</p>
        <div>${signChips(r)}</div>
    </div>`;
}

// open a report by id: an ASIN, "steam" or "upload"
function reportFor(id) {
    if (id === "steam") return steamReport();
    if (id === "upload") {
        const saved = sessionStorage.getItem("frd.upload");
        if (!saved) return null;
        const { name, data } = JSON.parse(saved);
        return uploadReport(name, data);
    }
    return amazonReport(id);
}
