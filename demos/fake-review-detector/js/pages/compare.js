// Compare: compare.html?a=<id>&b=<id>  (form uses GET, so the choice lives in the URL)

const FAMOUS = [["B00PI7F5FU", "In Freedom's Cause (audio drama)"], ["B00DI8OLKG", "Mythology 1966-1967"], ["B00K3EWKLU", "Jim Reeves 8CD box set"], ["B000058983", "Forever Changes"]];
const others = AMAZON_DATA.products.filter(p => !p.title.startsWith("Test ") && !FAMOUS.some(f => f[0] === p.asin)).sort((x, y) => x.title.localeCompare(y.title));
const options = `<optgroup label="Famous examples">${FAMOUS.map(([id, t]) => `<option value="${id}">${esc(t)}</option>`).join("")}</optgroup>
    <optgroup label="Steam"><option value="steam">Helldivers 2</option></optgroup>
    <optgroup label="All products">${others.map(p => `<option value="${p.asin}">${esc(p.title.slice(0, 70))}</option>`).join("")}</optgroup>`;
$("#a").innerHTML = options;
$("#b").innerHTML = options;
$("#a").value = param("a") || "B00PI7F5FU";
$("#b").value = param("b") || "B000058983";

setTimeout(() => {
    const A = reportFor($("#a").value), B = reportFor($("#b").value);
    if (!A || !B) { $("#result").innerHTML = `<div class="alert alert-warning">Pick two products.</div>`; return; }
    const head = r => `
        <div class="col-md-6">
          <div class="card verdict-card v-${r.verdict.level} h-100"><div class="card-body text-center">
            <div class="small text-body-secondary">${esc(r.source)}</div>
            <h2 class="h5 fw-bold text-truncate" title="${esc(r.title)}">${esc(r.title)}</h2>
            ${dial(r.verdict.score, "trust")}
            <h3 class="h5 fw-bold v-title mt-2 mb-1">${r.verdict.headline}</h3>
            <p class="small text-body-secondary">${esc(r.verdict.reason)}</p>
            <div class="d-flex justify-content-center gap-4">
              <div><div class="small text-body-secondary">Shown</div><div class="fs-3 fw-bold">${ratingText(r.shown, r.ratingType)}</div></div>
              <div><div class="small text-body-secondary">Honest</div><div class="fs-3 fw-bold text-brand">${ratingText(r.cleanRating, r.ratingType)}</div></div>
            </div>
            <a class="btn btn-soft btn-sm mt-3" href="report.html?id=${r.id}">Full report</a>
          </div></div>
        </div>`;
    const row = (label, a, b) => `<tr><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`;
    $("#result").innerHTML = `
      <div class="row g-3 mb-4">${head(A)}${head(B)}</div>
      <div class="table-card table-responsive">
        <table class="table align-middle mb-0">
          <thead><tr><th style="width:24%">Check</th><th>${esc(A.title.slice(0, 40))}</th><th>${esc(B.title.slice(0, 40))}</th></tr></thead>
          <tbody>
            ${row("Reviews", num(A.total), num(B.total))}
            ${row("Suspicious", `${pct(A.flagged, A.total)}%`, `${pct(B.flagged, B.total)}%`)}
            ${A.checks.map((c, i) => row(c.name, `${pill(c.status)} <span class="small ms-1">${esc(c.short)}</span>`, `${pill(B.checks[i].status)} <span class="small ms-1">${esc(B.checks[i].short)}</span>`)).join("")}
          </tbody>
        </table>
      </div>`;
}, 30);
