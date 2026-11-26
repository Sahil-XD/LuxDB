// Rings page: every ring drawn as a small two-column graph (accounts -> products).

setTimeout(() => {
    const rings = amazonGlobal().rings;
    $("#nRings").textContent = rings.length;
    $("#nAccts").textContent = rings.reduce((s, r) => s + r.users.size, 0);
    $("#nProds").textContent = new Set(rings.flatMap(r => [...r.products])).size;

    $("#grid").innerHTML = rings.map((ring, n) => `
        <div class="col">
          <div class="card card-lift ring-card h-100" data-n="${n}" tabindex="0">
            <div class="card-header bg-transparent d-flex justify-content-between small">
              <b>Ring ${n + 1}</b><span class="text-body-secondary">${ring.users.size} accounts · ${ring.products.size} products</span>
            </div>
            <div class="card-body">${graph(ring, n)}</div>
          </div>
        </div>`).join("");

    // hover an account: light up its edges
    $$(".acct").forEach(g => {
        g.addEventListener("mouseenter", () => $$(`.edge[data-u="${g.dataset.u}"]`).forEach(e => e.classList.add("hot")));
        g.addEventListener("mouseleave", () => $$(".edge.hot").forEach(e => e.classList.remove("hot")));
    });
    const open = card => {
        $$(".ring-card").forEach(c => c.classList.toggle("selected", c === card));
        detail(rings[+card.dataset.n], +card.dataset.n);
    };
    $$(".ring-card").forEach(c => {
        c.addEventListener("click", () => open(c));
        c.addEventListener("keydown", e => { if (e.key === "Enter") open(c); });
    });
}, 30);

function graph(ring, n) {
    const users = [...ring.users], prods = [...ring.products];
    const H = Math.max(users.length, prods.length) * 46 + 20, ux = 70, px = 250;
    const uy = i => 20 + i * ((H - 40) / Math.max(1, users.length - 1)) + (users.length === 1 ? (H - 40) / 2 : 0);
    const py = i => 20 + i * ((H - 40) / Math.max(1, prods.length - 1)) + (prods.length === 1 ? (H - 40) / 2 : 0);
    const edges = new Set();
    [...ring.reviews].forEach(i => { const r = AMZ_REVIEWS[i]; edges.add(r.user + "|" + r.product); });
    let s = `<svg class="ring-svg w-100" viewBox="0 0 330 ${H}" role="img" aria-label="Ring ${n + 1} graph">`;
    edges.forEach(e => {
        const [u, p] = e.split("|");
        s += `<line class="edge" data-u="${esc(u)}" x1="${ux}" y1="${uy(users.indexOf(u))}" x2="${px}" y2="${py(prods.indexOf(p))}"/>`;
    });
    users.forEach((u, i) => s += `<g class="acct" data-u="${esc(u)}"><circle cx="${ux}" cy="${uy(i)}" r="11"/><text x="${ux - 16}" y="${uy(i) + 4}" text-anchor="end">…${esc(u.slice(-4))}</text></g>`);
    prods.forEach((p, i) => s += `<g class="prod"><rect x="${px - 9}" y="${py(i) - 9}" width="18" height="18" rx="4"/><text x="${px + 14}" y="${py(i) + 4}">${esc((titleOf.get(p) || p).slice(0, 9))}…</text><title>${esc(titleOf.get(p) || p)}</title></g>`);
    return s + "</svg>";
}

function detail(ring, n) {
    const revs = [...ring.reviews].map(i => AMZ_REVIEWS[i]).sort((a, b) => a.product.localeCompare(b.product) || a.ts - b.ts);
    const byProd = new Map();
    revs.forEach(r => { if (!byProd.has(r.product)) byProd.set(r.product, []); byProd.get(r.product).push(r); });
    $("#detailTitle").textContent = `Ring ${n + 1}: who reviewed what, and when`;
    // one block per product, product cell spans its rows (rowspan)
    $("#detailBody").innerHTML = `<table class="table table-bordered table-sm align-middle small mb-0">
        <thead class="table-light"><tr><th>Product</th><th>Account</th><th>Date</th><th>Days after the first</th><th>Rating</th></tr></thead>
        <tbody>${[...byProd].map(([p, list]) => list.map((r, k) => `<tr>
            ${k === 0 ? `<td rowspan="${list.length}" class="fw-semibold"><a href="report.html?id=${p}">${esc((titleOf.get(p) || p).slice(0, 50))}</a></td>` : ""}
            <td class="mono"><a href="reviewers.html?u=${encodeURIComponent(r.user)}">…${esc(r.user)}</a></td>
            <td class="text-nowrap">${fmtDate(r.ts)}</td><td>${k === 0 ? "first" : "+" + Math.round((r.ts - list[0].ts) / 86400) + " days"}</td>
            <td>${starsHtml(r.rating)}</td></tr>`).join("")).join("")}</tbody>
      </table>`;
    $("#detail").hidden = false;
    $("#detail").scrollIntoView({ behavior: "smooth", block: "start" });
}
