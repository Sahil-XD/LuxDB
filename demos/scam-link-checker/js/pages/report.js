// Link report: report.html?u=<link>

const L = parseLink(param("u") || "");
$("#loading").hidden = true;
if (!L) $("#bad").hidden = false; else draw();

function draw() {
    const r = checkLink(L), v = verdictOf(r);
    saveCheck(L, r, v);
    const safe = s => (r.listed ? defang(s) : s);              // never show a known scam as a clickable-looking address
    document.title = `${v.word}: ${L.host} · Scam Link Checker`;
    $("#report").hidden = false;

    $("#vCard").classList.add("v-" + v.level);
    $("#dial").innerHTML = dial(v.score, "safety");
    $("#vIcon").className = `bi ${v.icon} fs-3 ${verdictIcon(v.level)}`;
    $("#vWord").textContent = v.word;
    $("#vText").textContent = v.text;
    $("#realSite").textContent = safe(L.site);
    const brand = r.checks[1].brand;
    $("#looksLike").innerHTML = brand ? `<i class="bi bi-person-badge text-danger"></i> Pretends to be <b>${brand.name}</b>. The real one is <span class="mono">${brand.sites[0]}</span>.`
        : r.official ? `<i class="bi bi-patch-check text-success"></i> Official site of <b>${r.official.name}</b>.` : "";
    $("#steps").innerHTML = NEXT_STEPS[v.level].map(s => `<li class="mb-1">${s}</li>`).join("");

    // the full link with the real site highlighted
    const shown = safe(L.raw), site = safe(L.site), at = shown.lastIndexOf(site);
    $("#urlBig").innerHTML = at < 0 ? esc(shown)
        : `<span class="fake">${esc(shown.slice(0, at))}</span><span class="real">${esc(site)}</span><span class="fake">${esc(shown.slice(at + site.length))}</span>`;

    const flagged = r.checks.filter(c => c.status !== "clear").length;
    $("#nFlag").textContent = `${flagged} / ${r.checks.length}`;
    $("#checks").innerHTML = r.checks.map(c => `
        <div class="col"><div class="card check-tile ${c.status} h-100"><div class="card-body">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="icon-tile"><i class="bi ${CHECK_ICON[c.name]}"></i></span>
            <span class="pill ${{ found: "pill-fail", minor: "pill-warn", clear: "pill-pass" }[c.status]}">${{ found: "Found", minor: "Weak sign", clear: "Clear" }[c.status]}</span>
          </div>
          <h2 class="h6 fw-bold mb-1">${c.name}</h2>
          <p class="small mb-0 ${c.status === "clear" ? "text-body-secondary" : ""}">${esc(safe(c.line))}</p>
          ${c.all && c.all.length > 1 ? `<ul class="small mt-2 mb-0 ps-3">${c.all.slice(1).map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        </div></div></div>`).join("");

    $("#parts").innerHTML = urlParts(L).map(([part, val, what]) => `<tr class="${part === "Real site" ? "key" : ""}">
        <td>${part}</td><td class="mono">${esc(safe(val))}</td><td class="small text-body-secondary">${what}</td></tr>`).join("");

    // other listed scam sites like this one: same free host, or the same brand name
    const key = brand ? brand.key : L.site.split(".")[0];
    const similar = [];
    if (key.length >= 3) for (const d of LIST) { if (d !== L.host && d.includes(key)) { similar.push(d); if (similar.length >= 400) break; } }
    $("#nSimilar").textContent = similar.length >= 400 ? "400+" : similar.length;
    $("#similar").innerHTML = similar.length
        ? `<p class="small text-body-secondary">Scam sites in the list that also contain "<b>${esc(key)}</b>". Shown with [.] so they can't be clicked.</p>
           <div class="columns-3 small mono">${similar.slice(0, 45).map(d => `<div class="py-1">${esc(defang(d))}</div>`).join("")}</div>`
        : `<p class="text-body-secondary mb-0">No similar sites in the list.</p>`;

    $("#raw").textContent = JSON.stringify({ input: safe(L.raw), host: safe(L.host), site: safe(L.site), score: r.score, safety: v.score, verdict: v.word,
        checks: r.checks.map(c => ({ name: c.name, status: c.status, points: c.pts === 99 ? "listed" : c.pts, detail: safe(c.line) })) }, null, 2);

    $("#reportBtn").href = "report-scam.html?u=" + encodeURIComponent(L.raw);
    $("#copyBtn").addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(defang(L.raw)); $("#copyBtn").innerHTML = `<i class="bi bi-check2 me-1"></i>Copied`; }
        catch { prompt("Copy:", defang(L.raw)); }
    });
}
