// Reusable pieces drawn with plain JS + SVG: score dial, bar chart, pagination, sortable tables.

/* ---------- score dial: a ring that fills up to `score` (0-100) ---------- */
function dial(score, label) {
    const r = 54, c = 2 * Math.PI * r, color = score >= 70 ? "var(--ok)" : score >= 40 ? "var(--warn)" : "var(--bad)";
    const id = "d" + Math.random().toString(36).slice(2);
    requestAnimationFrame(() => setTimeout(() => {               // animate from empty to the value
        const el = document.getElementById(id);
        if (el) el.style.strokeDashoffset = c * (1 - score / 100);
    }, 60));
    return `<svg class="dial" viewBox="0 0 140 140" role="img" aria-label="${label}: ${score} out of 100">
        <circle class="track" cx="70" cy="70" r="${r}" fill="none" stroke-width="12"/>
        <circle id="${id}" class="value" cx="70" cy="70" r="${r}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round"
                stroke-dasharray="${c}" stroke-dashoffset="${c}" transform="rotate(-90 70 70)"/>
        <text x="70" y="72" text-anchor="middle" font-size="34" font-weight="800">${score}</text>
        <text x="70" y="94" text-anchor="middle" font-size="11" opacity=".7">${label}</text>
    </svg>`;
}

/* ---------- up/down bar chart (positive up, negative down), flood bars shaded ----------
   points: [{label, up, down, flood, ratio}]  opts: {height, onPick(i)} */
function upDownChart(el, points, opts = {}) {
    const W = el.clientWidth || 800, H = opts.height || 240, L = 44, R = 10, T = 26, B = 24;
    const w = W - L - R, h = H - T - B;
    const maxUp = Math.max(1, ...points.map(p => p.up)), maxDown = Math.max(1, ...points.map(p => p.down));
    const sUp = h / (maxUp + maxDown), sDown = sUp, mid = T + maxUp * sUp;   // one scale for both, so bars are comparable
    const slot = w / points.length, bw = Math.max(2, Math.min(18, slot * .7));
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${opts.label || "Reviews over time"}">`;
    s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${mid}" y2="${mid}"/>`;
    s += `<text x="${L - 6}" y="${T + 4}" text-anchor="end">${num(maxUp)}</text><text x="${L - 6}" y="${mid + 4}" text-anchor="end">0</text>`;
    points.forEach((p, i) => {
        const x = L + i * slot;
        if (p.flood) s += `<rect x="${x}" y="${T - 14}" width="${slot + .5}" height="${h + 14}" fill="var(--warn)" opacity=".13"/>`;
        s += `<rect class="bar" x="${x + (slot - bw) / 2}" y="${mid - p.up * sUp}" width="${bw}" height="${Math.max(p.up ? 1 : 0, p.up * sUp)}" rx="2" fill="var(--brand)"><title>${p.label}: ${num(p.up)} positive</title></rect>`;
        s += `<rect class="bar" x="${x + (slot - bw) / 2}" y="${mid}" width="${bw}" height="${Math.max(p.down ? 1 : 0, p.down * sDown)}" rx="2" fill="var(--bad)"><title>${p.label}: ${num(p.down)} negative</title></rect>`;
        if (opts.onPick) s += `<rect data-i="${i}" x="${x}" y="${T - 14}" width="${slot}" height="${h + 14}" fill="transparent" style="cursor:pointer"/>`;
    });
    const peak = points.reduce((a, p, i) => (p.flood && (a < 0 || p.ratio > points[a].ratio) ? i : a), -1);
    if (peak >= 0) s += `<text x="${L + peak * slot + slot / 2}" y="${T - 4}" text-anchor="middle" font-weight="800" style="fill:var(--warn)">×${Math.round(points[peak].ratio)}</text>`;
    const every = Math.ceil(points.length / Math.max(2, Math.floor(w / 80)));
    points.forEach((p, i) => { if (i % every === 0) s += `<text x="${L + i * slot + slot / 2}" y="${H - 6}" text-anchor="middle">${p.label}</text>`; });
    el.innerHTML = s + "</svg>";
    if (opts.onPick) el.querySelectorAll("[data-i]").forEach(r => r.addEventListener("click", () => opts.onPick(+r.dataset.i)));
}

/* ---------- simple horizontal bars: rows [[label, value]] ---------- */
function hBars(rows, { color = "var(--brand)", suffix = "" } = {}) {
    const max = Math.max(1, ...rows.map(r => r[1]));
    return rows.map(([label, v]) => `
        <div class="d-flex align-items-center gap-2 mb-2 small">
          <div class="text-truncate" style="width:34%">${label}</div>
          <div class="flex-grow-1 bg-body-secondary rounded-pill" style="height:10px">
            <div class="rounded-pill" style="height:10px;width:${(v / max) * 100}%;background:${color};transition:width .8s"></div></div>
          <div class="text-end fw-semibold" style="width:64px">${num(v)}${suffix}</div>
        </div>`).join("");
}

/* ---------- pagination: shows one page of `items`, draws Bootstrap pagination ---------- */
function paginate({ items, perPage = 10, list, pager, render, page = 1 }) {
    const pages = Math.max(1, Math.ceil(items.length / perPage));
    const go = p => {
        page = Math.min(Math.max(1, p), pages);
        list.innerHTML = items.length ? items.slice((page - 1) * perPage, page * perPage).map(render).join("") : `<div class="text-body-secondary py-4 text-center">Nothing to show.</div>`;
        const nums = [];
        for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i); else if (nums[nums.length - 1] !== "…") nums.push("…");
        pager.innerHTML = pages < 2 ? "" : `
          <li class="page-item ${page === 1 ? "disabled" : ""}"><a class="page-link" href="#" data-p="${page - 1}">&laquo;</a></li>
          ${nums.map(n => n === "…" ? `<li class="page-item disabled"><span class="page-link">…</span></li>`
                : `<li class="page-item ${n === page ? "active" : ""}"><a class="page-link" href="#" data-p="${n}">${n}</a></li>`).join("")}
          <li class="page-item ${page === pages ? "disabled" : ""}"><a class="page-link" href="#" data-p="${page + 1}">&raquo;</a></li>`;
    };
    pager.onclick = e => { const a = e.target.closest("[data-p]"); if (a) { e.preventDefault(); go(+a.dataset.p); } };
    go(page);
}

/* ---------- sortable table: click a <th data-sort="key"> to sort ----------
   state = {key, desc}. Clicking a header changes state and calls onChange(). */
function sortableHeaders(table, state, onChange) {
    const carets = () => table.querySelectorAll("th[data-sort]").forEach(th => {
        th.querySelector(".bi")?.remove();
        if (th.dataset.sort === state.key) th.insertAdjacentHTML("beforeend", ` <i class="bi bi-caret-${state.desc ? "down" : "up"}-fill"></i>`);
    });
    table.querySelectorAll("th[data-sort]").forEach(th => th.addEventListener("click", () => {
        state.desc = state.key === th.dataset.sort ? !state.desc : true;
        state.key = th.dataset.sort;
        carets();
        onChange();
    }));
    carets();
}
function sortRows(rows, { key, desc }) {
    return rows.slice().sort((a, b) => (a[key] > b[key] ? 1 : a[key] < b[key] ? -1 : 0) * (desc ? -1 : 1));
}

/* ---------- count numbers up when they appear ---------- */
function countUp(el) {
    const end = Number(el.dataset.count), start = performance.now(), dur = 1200;
    const step = t => {
        const k = Math.min(1, (t - start) / dur), eased = 1 - Math.pow(1 - k, 3);
        el.textContent = num(Math.round(end * eased)) + (el.dataset.suffix || "");
        if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}
document.addEventListener("DOMContentLoaded", () => {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { countUp(e.target); io.unobserve(e.target); } }));
    document.querySelectorAll("[data-count]").forEach(el => io.observe(el));
});
