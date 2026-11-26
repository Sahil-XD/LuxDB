// Small SVG bar chart: stacked positive/negative bars, flood days shaded, one label on the peak.

function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function fmt(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + "k";
    return String(Math.round(n));
}

const tipEl = () => document.getElementById("tip");
function showTip(html, e) { const t = tipEl(); t.innerHTML = html; t.hidden = false; moveTip(e); }
function moveTip(e) {
    const t = tipEl();
    t.style.left = Math.min(e.clientX + 14, window.innerWidth - t.offsetWidth - 8) + "px";
    t.style.top = (e.clientY + 14) + "px";
}
function hideTip() { tipEl().hidden = true; }

// points: [{label, up, down, burst, ratio}] ; opts: {tip(i)}
function barChart(el, points, opts = {}) {
    const W = el.clientWidth || 800, H = el.clientHeight || 220;
    const L = 40, R = 8, T = 22, B = 22;
    const w = W - L - R, h = H - T - B;
    const totals = points.map(p => p.up + p.down);
    const max = Math.max(1, ...totals);
    const y = v => (v / max) * h;
    const slot = w / points.length;
    const bw = Math.max(2, Math.min(22, slot * 0.7));

    let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`;
    for (const t of [max / 2, max]) {
        const ty = T + h - y(t);
        svg += `<line x1="${L}" x2="${W - R}" y1="${ty}" y2="${ty}" stroke="#E2E8F0"/>`;
        svg += `<text x="${L - 6}" y="${ty + 4}" font-size="11" fill="#94A3B8" text-anchor="end">${fmt(t)}</text>`;
    }
    points.forEach((p, i) => {
        if (p.burst) svg += `<rect x="${L + i * slot}" y="${T - 18}" width="${slot + 0.5}" height="${h + 18}" fill="var(--burst)" opacity="0.5"/>`;
    });
    points.forEach((p, i) => {
        const x = L + i * slot + (slot - bw) / 2;
        const hd = y(p.down), hu = y(p.up);
        svg += `<rect x="${x}" y="${T + h - hd}" width="${bw}" height="${p.down ? Math.max(hd, 1) : 0}" fill="var(--down)" rx="1"/>`;
        svg += `<rect x="${x}" y="${T + h - hd - hu}" width="${bw}" height="${p.up ? Math.max(hu, 1) : 0}" fill="var(--up)" rx="1"/>`;
        svg += `<rect class="hit" data-i="${i}" x="${L + i * slot}" y="${T - 18}" width="${slot}" height="${h + 18}" fill="transparent"/>`;
    });

    // one label only: the biggest flood
    const peak = totals.indexOf(Math.max(...totals));
    if (points[peak].burst && points[peak].ratio) {
        svg += `<text x="${L + peak * slot + slot / 2}" y="${T - 6}" font-size="11" font-weight="700" fill="#92400E" text-anchor="middle">×${Math.round(points[peak].ratio)}</text>`;
    }

    const every = Math.ceil(points.length / Math.max(2, Math.floor(w / 70)));
    points.forEach((p, i) => {
        if (i % every === 0) svg += `<text x="${L + i * slot + slot / 2}" y="${H - 5}" font-size="11" fill="#94A3B8" text-anchor="middle">${esc(p.label)}</text>`;
    });
    svg += `</svg>`;
    el.innerHTML = svg;

    el.querySelectorAll(".hit").forEach(r => {
        const i = Number(r.dataset.i);
        r.addEventListener("mouseenter", e => opts.tip && showTip(opts.tip(i), e));
        r.addEventListener("mousemove", moveTip);
        r.addEventListener("mouseleave", hideTip);
    });
}
