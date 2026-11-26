// Rankings: every Amazon product with its verdict, as a sortable, searchable, paged table.

const LEVELS = { red: ["Don't trust", "danger", "var(--bad)"], amber: ["Be careful", "warning", "var(--warn)"], green: ["Looks honest", "success", "var(--ok)"] };

setTimeout(() => {
    const rows = datasetRows().filter(r => !r.title.startsWith("Test ")).map(r => ({ ...r, level: amazonReport(r.asin).verdict.level }));
    $("#loadingNote").innerHTML = `<i class="bi bi-check-circle text-success me-1"></i>${rows.length} products · ${num(rows.reduce((s, r) => s + r.reviews, 0))} reviews`;

    // verdict mix as a CSS conic-gradient pie
    const count = l => rows.filter(r => r.level === l).length;
    let at = 0;
    const slices = ["red", "amber", "green"].map(l => { const from = at; at += (count(l) / rows.length) * 360; return `${LEVELS[l][2]} ${from}deg ${at}deg`; });
    $("#pie").style.background = `conic-gradient(${slices.join(",")})`;
    $("#pie").dataset.label = rows.length;
    $("#pieLegend").innerHTML = ["red", "amber", "green"].map(l => `<li class="mb-2"><span class="legend-dot" style="background:${LEVELS[l][2]}"></span>${LEVELS[l][0]}: <b>${count(l)}</b></li>`).join("");

    const item = r => `<li class="list-group-item list-group-item-action d-flex justify-content-between align-items-center gap-2" role="button" onclick="location.href='report.html?id=${r.asin}'">
        <span class="text-truncate me-auto ms-1">${esc(r.title)}</span><span class="badge text-bg-${LEVELS[r.level][1]}">${r.share}%</span></li>`;
    $("#worst").innerHTML = rows.filter(r => r.reviews >= 10).sort((a, b) => b.share - a.share || b.reviews - a.reviews).slice(0, 5).map(item).join("");
    $("#best").innerHTML = rows.filter(r => r.reviews >= 30).sort((a, b) => a.share - b.share || b.reviews - a.reviews).slice(0, 5).map(item).join("");

    // table: filter -> sort -> page
    const render = r => `<tr role="button" onclick="location.href='report.html?id=${r.asin}'">
        <td class="text-truncate" style="max-width:340px">${esc(r.title)}</td><td class="text-end">${num(r.reviews)}</td>
        <td class="text-end"><div class="d-flex align-items-center justify-content-end gap-2"><div class="progress" style="width:60px;height:6px"><div class="progress-bar bg-danger" style="width:${r.share}%"></div></div>${r.share}%</div></td>
        <td class="text-end">★ ${r.shown.toFixed(1)}</td><td class="text-end fw-semibold">${r.clean == null ? "–" : "★ " + r.clean.toFixed(1)}</td>
        <td><span class="badge text-bg-${LEVELS[r.level][1]}">${LEVELS[r.level][0]}</span></td></tr>`;
    const sort = { key: "share", desc: true };
    const draw = () => {
        const q = $("#q").value.trim().toLowerCase(), lv = $("#level").value, min = +$("#minRev").value;
        const list = rows.filter(r => r.title.toLowerCase().includes(q) && (!lv || r.level === lv) && r.reviews >= min);
        $("#minRevOut").textContent = min;
        const total = list.reduce((s, r) => s + r.reviews, 0), flagged = list.reduce((s, r) => s + r.flagged, 0);
        $("#totals").innerHTML = `<th>${list.length} products</th><th class="text-end">${num(total)}</th><th class="text-end">${pct(flagged, total)}%</th><th colspan="3"></th>`;
        paginate({ items: sortRows(list, sort), perPage: 12, list: $("#table").tBodies[0], pager: $("#pager"), render });
    };
    sortableHeaders($("#table"), sort, draw);
    ["input", "change"].forEach(ev => $("#filters").addEventListener(ev, draw));
    $("#filters").addEventListener("submit", e => e.preventDefault());
    draw();
}, 30);
