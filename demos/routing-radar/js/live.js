// Live mode: BGP messages from RIPE RIS Live (free, no key), counted and summarised as they arrive.

const AS_NAMES = {
    15169: "Google", 13335: "Cloudflare", 32934: "Facebook", 16509: "Amazon", 14618: "Amazon", 8075: "Microsoft",
    36561: "YouTube", 17557: "Pakistan Telecom", 3491: "PCCW", 174: "Cogent", 3356: "Lumen", 1299: "Arelion",
    2914: "NTT", 6939: "Hurricane Electric", 3257: "GTT", 6453: "Tata Communications", 4755: "Tata Communications",
    9498: "Bharti Airtel", 55836: "Reliance Jio", 9829: "BSNL", 7018: "AT&T", 701: "Verizon", 3549: "Level 3",
    20940: "Akamai", 54113: "Fastly", 714: "Apple", 2906: "Netflix", 4134: "China Telecom", 4837: "China Unicom",
};
const asName = asn => AS_NAMES[asn] ? `${AS_NAMES[asn]} (AS${asn})` : `AS${asn}`;

const Live = {
    ws: null, total: 0, perSec: [], cur: 0, origins: new Map(), perSecOrigins: [], feed: [], lastFeed: 0, timer: null,

    start() {
        if (this.ws) return;
        this.total = 0; this.perSec = []; this.cur = 0; this.origins = new Map(); this.perSecOrigins = []; this.feed = [];
        setStatus("Connecting…", false);
        const ws = new WebSocket("wss://ris-live.ripe.net/v1/ws/?client=student-demo");
        this.ws = ws;
        ws.onopen = () => {
            ws.send(JSON.stringify({ type: "ris_subscribe", data: { type: "UPDATE", host: "rrc00" } }));
            setStatus("Live from RIPE collector rrc00", true);
            this.timer = setInterval(() => this.everySecond(), 1000);
        };
        ws.onmessage = e => this.onMessage(JSON.parse(e.data));
        ws.onerror = () => { this.stop(); setStatus("Couldn't connect. Live mode needs internet; the replays work offline.", false); };
        ws.onclose = () => { if (this.ws === ws) this.stop(); };
    },

    stop() {
        clearInterval(this.timer);
        if (this.ws) { const ws = this.ws; this.ws = null; ws.close(); }
        setStatus("Stopped", false);
        $("live-btn").textContent = "Start listening";
    },

    onMessage(m) {
        if (m.type !== "ris_message") return;
        const d = m.data, origin = d.path && d.path.length ? d.path[d.path.length - 1] : null;
        const ann = (d.announcements || []).flatMap(a => a.prefixes);
        const wd = d.withdrawals || [];
        const n = ann.length + wd.length;
        this.cur += n; this.total += n;
        if (origin && ann.length && typeof origin === "number") {
            // hash map: origin network -> how many of its routes changed this minute
            this.origins.set(origin, (this.origins.get(origin) || 0) + ann.length);
        }
        const now = Date.now();
        if (now - this.lastFeed > 700) {        // keep the feed readable: about one line a second
            this.lastFeed = now;
            const v4 = p => !p.includes(":");
            if (ann.find(v4) && origin) this.addFeed(`<span class="a">Announced</span> <span class="mono">${ann.find(v4)}</span> by ${esc(asName(origin))}, ${d.path.length - 1} networks away`);
            else if (wd.find(v4)) this.addFeed(`<span class="w">Withdrawn</span> <span class="mono">${wd.find(v4)}</span>: this route is gone`);
        }
    },

    addFeed(html) {
        this.feed.unshift(html);
        this.feed = this.feed.slice(0, 6);
        $("feed").innerHTML = this.feed.map(f => `<li>${f}</li>`).join("");
    },

    everySecond() {
        this.perSec.push(this.cur); this.cur = 0;
        this.perSecOrigins.push(this.origins); this.origins = new Map();
        if (this.perSec.length > 60) { this.perSec.shift(); this.perSecOrigins.shift(); }
        this.render();
    },

    render() {
        const s = this.perSec, last = s[s.length - 1] || 0;
        $("rate").textContent = last.toLocaleString();
        $("total").textContent = this.total.toLocaleString();

        // spike: this second vs the median of the 30 before it (sliding window)
        const win = s.slice(-31, -1).slice().sort((a, b) => a - b);
        const median = win.length ? win[Math.floor(win.length / 2)] : 0;
        const hot = win.length >= 10 && last >= 3 * Math.max(median, 1);
        $("spike").className = "spike" + (hot ? " hot" : "");
        $("spike").innerHTML = hot
            ? `<b>Spike: ${(last / Math.max(median, 1)).toFixed(1)}× normal</b><span class="small">Normal right now is about ${median.toLocaleString()} a second.</span>`
            : `<b>Calm</b><span class="small">${win.length >= 10 ? `Normal right now is about ${median.toLocaleString()} changes a second.` : "Learning what normal looks like…"}</span>`;

        spark($("spark"), s, median);

        // top 5 busiest origin networks
        const minute = new Map();
        for (const sec of this.perSecOrigins) for (const [asn, c] of sec) minute.set(asn, (minute.get(asn) || 0) + c);
        const top = [...minute].sort((a, b) => b[1] - a[1]).slice(0, 5);
        $("top").innerHTML = top.length ? top.map(([asn, c]) => `<li><span class="k">${esc(asName(asn))}</span><span class="v">${c.toLocaleString()} routes</span></li>`).join("")
            : `<li class="muted">Waiting for data…</li>`;
    },
};

function setStatus(text, on) {
    $("live-status").className = "live-dot" + (on ? " on" : "");
    $("live-status").lastChild.textContent = " " + text;
}

function spark(svg, s, median) {
    const W = 600, H = 90, n = 60, bw = W / n, max = Math.max(1, ...s);
    let out = "";
    s.forEach((v, i) => {
        const h = Math.max(1, (v / max) * (H - 4)), x = (n - s.length + i) * bw;
        const hot = median && v >= 3 * median;
        out += `<rect x="${x + 1}" y="${H - h}" width="${bw - 2}" height="${h}" rx="2" fill="${hot ? "#BE123C" : "#4F46E5"}" opacity="${hot ? 1 : .75}"/>`;
    });
    if (median) { const y = H - (median / max) * (H - 4); out += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#94A3B8" stroke-dasharray="4 4"/>`; }
    svg.innerHTML = out;
}
