// Check page: pick an Amazon product, a Steam game, or upload a file. Then go to report.html?id=...

/* ---------- Amazon: searchable, sortable, paged product cards ---------- */
const FAMOUS = ["B00PI7F5FU", "B00K3EWKLU", "B00DI8OLKG", "B000058983"];
const all = AMAZON_DATA.products.filter(p => !p.title.startsWith("Test "));

function drawProducts() {
    const q = $("#amzSearch").value.trim().toLowerCase();
    let list = all.filter(p => p.title.toLowerCase().includes(q));
    if ($("#amzExamples").checked) list = list.filter(p => FAMOUS.includes(p.asin));
    list.sort($("#amzSort").value === "title" ? (a, b) => a.title.localeCompare(b.title) : (a, b) => b.count - a.count);
    paginate({
        items: list, perPage: 9, list: $("#amzGrid"), pager: $("#amzPager"),
        render: p => `
          <div class="col">
            <a class="card card-lift h-100 text-decoration-none text-body" href="report.html?id=${p.asin}">
              <div class="card-body d-flex gap-3">
                <div class="icon-tile flex-shrink-0"><i class="bi bi-music-note-beamed"></i></div>
                <div class="min-w-0">
                  <div class="fw-semibold text-truncate" title="${esc(p.title)}">${esc(p.title)}</div>
                  <div class="small text-body-secondary">${num(p.count)} reviews · ${p.asin}</div>
                  ${FAMOUS.includes(p.asin) ? `<span class="badge bg-brand-subtle text-brand mt-1">Famous example</span>` : ""}
                </div>
              </div>
            </a>
          </div>`,
    });
}
["input", "change"].forEach(ev => {
    $("#amzSearch").addEventListener(ev, drawProducts);
    $("#amzSort").addEventListener(ev, drawProducts);
    $("#amzExamples").addEventListener(ev, drawProducts);
});
drawProducts();

/* ---------- Steam ---------- */
$("#steamForm").addEventListener("submit", e => {
    e.preventDefault();
    const v = $("#steamUrl").value.trim().toLowerCase();
    const msg = $("#steamMsg");
    if (!v) { msg.textContent = "Paste a Steam store link or a game name."; msg.classList.remove("d-none"); return; }
    if (v.includes("553850") || v.includes("helldivers")) { location.href = "report.html?id=steam"; return; }
    const appid = (v.match(/app\/(\d+)/) || [])[1];
    msg.innerHTML = `This demo only has <b>Helldivers 2</b> saved${appid ? ` (you asked for app ${appid})` : ""}. In the full project, Python downloads any game's reviews from Steam. <a href="report.html?id=steam" class="alert-link">Open Helldivers 2</a>`;
    msg.classList.remove("d-none");
});

/* ---------- Upload: read the file, show a preview, then run ---------- */
let parsed = null;
$("#file").addEventListener("change", async () => {
    const file = $("#file").files[0];
    parsed = null;
    $("#runUpload").disabled = true;
    if (!file) return;
    try {
        const data = readReviewsFile(file.name, await file.text());
        parsed = { name: $("#fileName").value.trim() || file.name, data };
        $("#rowCount").textContent = `${num(data.reviews.length)} reviews`;
        $("#rowCount").className = "badge text-bg-success ms-1";
        const ok = (has, text) => `<span class="badge ${has ? "text-bg-success" : "text-bg-secondary"} me-1"><i class="bi ${has ? "bi-check-lg" : "bi-dash"}"></i> ${text}</span>`;
        $("#colCheck").innerHTML = ok(true, "user") + ok(true, "date") + ok(true, "text") + ok(true, data.ratingType === "thumbs" ? "thumbs up/down" : "stars") +
            ok(data.hasProduct, "product (finds rings)") + ok(data.hasVerified, "verified");
        $("#preview").innerHTML = `<thead><tr><th>User</th><th>Date</th><th>Rating</th>${data.hasProduct ? "<th>Product</th>" : ""}<th>Text</th></tr></thead><tbody>` +
            data.reviews.slice(0, 8).map(r => `<tr><td class="mono">${esc(r.user.slice(0, 14))}</td><td class="text-nowrap">${new Date(r.ts * 1000).toISOString().slice(0, 10)}</td>
              <td>${r.up !== undefined ? (r.up ? "👍" : "👎") : "★" + r.rating}</td>${data.hasProduct ? `<td class="text-truncate" style="max-width:140px">${esc(r.product)}</td>` : ""}
              <td class="text-truncate" style="max-width:220px">${esc(r.text)}</td></tr>`).join("") + "</tbody>";
        $("#previewEmpty").hidden = true;
        $("#runUpload").disabled = false;
    } catch (err) {
        $("#rowCount").textContent = "can't read";
        $("#rowCount").className = "badge text-bg-danger ms-1";
        $("#colCheck").innerHTML = `<div class="alert alert-danger mb-0"><i class="bi bi-exclamation-triangle me-1"></i>${esc(err.message)}</div>`;
        $("#preview").innerHTML = "";
    }
});

$("#uploadForm").addEventListener("submit", e => {
    e.preventDefault();
    if (!parsed) return;
    parsed.name = $("#fileName").value.trim() || parsed.name;
    try {
        sessionStorage.setItem("frd.upload", JSON.stringify(parsed));
        location.href = "report.html?id=upload";
    } catch {
        $("#colCheck").innerHTML = `<div class="alert alert-danger mb-0">This file is too big for the demo. Try under 10,000 reviews.</div>`;
    }
});

$("#sampleLink").addEventListener("click", e => {
    e.preventDefault();
    const url = URL.createObjectURL(new Blob([sampleCSV()], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: "sample_reviews.csv" }).click();
    URL.revokeObjectURL(url);
});

// open the right tab when the link ends with #upload or #steam
if (["#upload", "#steam"].includes(location.hash)) bootstrap.Tab.getOrCreateInstance(document.querySelector(`[data-bs-target="${location.hash}"]`)).show();
