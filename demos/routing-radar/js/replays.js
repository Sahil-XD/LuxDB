// The two replays, drawn from data/replays.js (real RIPE RIS data, collector rrc00).

/* ---------- YouTube, 24 Feb 2008: longest prefix match ---------- */
const YT = REPLAYS.youtube;
const yAt = time => { let v = 0; for (const [t, n] of YT.toPakistan) if (t <= time) v = n; return v; };
const ROUTES = [
    { prefix: "208.65.152.0/22", who: 36561, from: 0 },
    { prefix: "208.65.153.0/24", who: 17557, from: 1, until: 3 },
    { prefix: "208.65.153.0/25", who: 36561, from: 2 },
    { prefix: "208.65.153.128/25", who: 36561, from: 2, noMatch: true },
    { prefix: "208.65.153.0/24", who: 36561, from: 3 },
];
const YT_STEPS = [
    { time: "Before 18:47", title: "Normal day", at: "18:40",
      say: "YouTube tells the internet: addresses 208.65.152.0 to 208.65.155.255 (a /22) are mine. Every network sends YouTube traffic to YouTube." },
    { time: "18:47 UTC", title: "Pakistan Telecom claims a piece", at: "18:49",
      say: "Pakistan Telecom announces a smaller, more exact piece: 208.65.153.0/24. It was meant to block YouTube inside Pakistan, but it leaked to the whole internet. Routers pick the longest match, so the /24 wins." },
    { time: "20:18 UTC", title: "YouTube fights back", at: "20:19",
      say: "YouTube announces two even smaller pieces (/25). Longer match wins again, so YouTube gets traffic back. But many networks ignore pieces smaller than /24, so not all switch." },
    { time: "21:01 UTC", title: "The fake route fades", at: "21:03",
      say: "Pakistan's route starts disappearing and YouTube's own /24 takes its place." },
];
let ytStep = 0;

function renderYouTube() {
    $("yt-steps").innerHTML = YT_STEPS.map((s, i) =>
        `<button class="stepbtn${i === ytStep ? " active" : ""}" data-i="${i}"><span class="t">${s.time}</span>${s.title}</button>`).join("");
    const s = YT_STEPS[ytStep];
    const live = ROUTES.filter(r => r.from <= ytStep);
    const usable = live.filter(r => !(r.until && ytStep >= r.until) && !r.noMatch);
    const win = usable.reduce((a, b) => (+b.prefix.split("/")[1] > +a.prefix.split("/")[1] ? b : a));
    const n = yAt(s.at);
    $("yt-table").innerHTML = `<tr><th>Route</th><th>Belongs to</th><th>Matches the address?</th></tr>` + live.map(r => {
        const gone = r.until && ytStep >= r.until;
        const cls = [r === win ? "win" : "", gone ? "gone" : "", r.from === ytStep ? "new" : ""].join(" ");
        const match = gone ? "removed" : r.noMatch ? "no" : `yes, ${r.prefix.split("/")[1]} bits` + (r === win ? ` <span class="tagw">longest: wins</span>` : "");
        return `<tr class="${cls}"><td class="mono">${r.prefix}</td><td>${esc(asName(r.who))}</td><td>${match}</td></tr>`;
    }).join("");
    $("yt-say").textContent = s.say;
    $("yt-out").className = "outcome " + (n ? "bad" : "ok");
    $("yt-out").innerHTML = n
        ? `<span class="big">${n}</span><span>networks seen by RIPE were sending YouTube traffic to Pakistan (at ${s.at} UTC)</span>`
        : `<span class="big">0</span><span>networks sent YouTube traffic to the wrong place</span>`;
}

/* ---------- Facebook, 4 Oct 2021: routes vanish ---------- */
const FB = REPLAYS.facebook;
function fbSeries(from, to) {
    const out = [];
    let v = FB.peers;
    const [fh, fm] = from.split(":").map(Number), [th, tm] = to.split(":").map(Number);
    for (let m = fh * 60 + fm; m <= th * 60 + tm; m++) {
        const t = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
        for (const [k, n] of FB.series) if (k === t) v = n;
        out.push([t, v]);
    }
    return out;
}

function fbChart(svg, pts, marks) {
    const W = 520, H = 210, L = 30, B = 22, T = 26, w = W - L - 8, h = H - T - B, max = FB.peers;
    const x = i => L + (i / (pts.length - 1)) * w, y = v => T + h - (v / max) * h;
    let d = `M${x(0)},${y(pts[0][1])}`;
    pts.forEach(([, v], i) => { if (i) d += `H${x(i)}V${y(v)}`; });
    let out = `<line x1="${L}" x2="${W - 8}" y1="${y(max)}" y2="${y(max)}" stroke="#E2E8F0"/><line x1="${L}" x2="${W - 8}" y1="${y(0)}" y2="${y(0)}" stroke="#E2E8F0"/>`;
    out += `<text x="${L - 6}" y="${y(max) + 4}" font-size="11" fill="#94A3B8" text-anchor="end">${max}</text><text x="${L - 6}" y="${y(0) + 4}" font-size="11" fill="#94A3B8" text-anchor="end">0</text>`;
    out += `<path d="${d}V${y(0)}H${x(0)}Z" fill="#EEF2FF"/><path d="${d}" fill="none" stroke="#4F46E5" stroke-width="2"/>`;
    pts.forEach(([t], i) => { if (i % 10 === 0) out += `<text x="${x(i)}" y="${H - 4}" font-size="11" fill="#94A3B8" text-anchor="middle">${t}</text>`; });
    for (const [t, label] of marks) {
        const i = pts.findIndex(p => p[0] === t);
        if (i < 0) continue;
        out += `<line x1="${x(i)}" x2="${x(i)}" y1="${T - 8}" y2="${y(0)}" stroke="#BE123C" stroke-dasharray="3 3"/>`;
        out += `<text x="${x(i) + 4}" y="${T - 12}" font-size="11" font-weight="700" fill="#BE123C">${label}</text>`;
    }
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = out;
}

function renderFacebook() {
    const low = Math.min(...fbSeries("15:30", "16:00").map(p => p[1]));
    $("fb-low").textContent = `${low} of ${FB.peers}`;
    fbChart($("fb-down"), fbSeries("15:30", "16:00"), [["15:42", "routes vanish"]]);
    fbChart($("fb-up"), fbSeries("20:50", "21:35"), [["21:00", "back"], ["21:14", "gone again"]]);
}
