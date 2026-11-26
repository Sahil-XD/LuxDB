// Screens: input -> checking -> result

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const defang = s => s.replace(/\./g, "[.]").replace(/^http/i, "hxxp");

// one real link from today's scam feed, shown defanged so nobody opens it by mistake
const REAL = SCAM_LIST.fresh.find(u => u.includes("roblox")) || SCAM_LIST.fresh[0];
const EXAMPLES = [
    ["A real scam (today's list)", defang(REAL)],
    ["Fake bank link", "http://sbi-kyc-update.xyz/login"],
    ["Hidden brand trick", "https://www.paypal.com.secure-check.top/"],
    ["Short link", "https://bit.ly/3abcXYZ"],
    ["Real site", "https://www.flipkart.com/"],
];

function show(name) {
    ["input", "analyzing", "results"].forEach(s => ($("screen-" + s).hidden = s !== name));
    scrollTo(0, 0);
}

$("try").innerHTML += EXAMPLES.map((e, i) => ` <button class="try-chip" data-i="${i}">${esc(e[0])}</button>`).join("");
$("try").addEventListener("click", e => {
    const b = e.target.closest(".try-chip");
    if (b) { $("link").value = EXAMPLES[b.dataset.i][1]; $("link").focus(); }
});
$("hint").textContent = `Checks against ${SCAM_LIST.count.toLocaleString()} known scam sites, collected on ${SCAM_LIST.updated}.`;

$("form").addEventListener("submit", e => {
    e.preventDefault();
    const L = parseLink($("link").value);
    if (!L) { $("hint").textContent = "That doesn't look like a link. Try something like example.com/page"; $("hint").classList.add("error"); return; }
    $("hint").classList.remove("error");
    run(L);
});
$("back").addEventListener("click", () => show("input"));

const STEPS = ["Reading the address", "Looking it up in the scam list", "Comparing with real brand names", "Looking for tricks"];

function run(L) {
    show("analyzing");
    $("analyzing-title").textContent = "Checking " + L.host;
    $("progress").innerHTML = STEPS.map(s => `<li><span class="ic"></span>${s}</li>`).join("");
    const items = [...$("progress").children];
    let i = 0;
    (function tick() {
        items.forEach((li, k) => { li.className = k < i ? "done" : k === i ? "running" : ""; if (k < i) li.firstChild.textContent = "✓"; });
        if (i++ < items.length) return setTimeout(tick, 320);
        render(L, checkLink(L));
        show("results");
    })();
}

function verdictOf(r) {
    if (r.listed) return ["red", "⛔", "Dangerous", "This site is on a list of known scam sites. Don't open it."];
    if (r.score >= 3) return ["red", "⛔", "Looks like a scam", "Several signs of a fake link. Don't open it."];
    if (r.score === 2) return ["amber", "⚠️", "Be careful", "Some signs of a fake link. Check where it came from before opening."];
    if (r.official) return ["green", "✓", "Looks safe", `This is the real ${r.official.name} website.`];
    return ["green", "✓", "Nothing serious found", "No scam signs. That doesn't prove it's safe, just that nothing matched."];
}

function render(L, r) {
    const [cls, icon, title, text] = verdictOf(r);
    const shown = r.listed ? defang(L.raw) : L.raw;
    const site = r.listed ? defang(L.site) : L.site;
    const at = shown.lastIndexOf(site);
    const urlHtml = at >= 0 ? esc(shown.slice(0, at)) + `<mark>${esc(site)}</mark>` + esc(shown.slice(at + site.length)) : esc(shown);

    $("results").innerHTML = `
        <div class="res-top">
            <div class="verdict ${cls}"><div class="vic">${icon}</div><div><h2>${title}</h2><p>${esc(text)}</p></div></div>
            <div class="box">
                <div class="label">This link really goes to</div>
                <div class="big">${esc(site)}</div>
                <div class="url-line">${urlHtml}</div>
            </div>
        </div>
        <div class="tiles">${r.checks.map((c, i) => `
            <div class="tile ${c.status}">
                <div class="tile-top"><span class="tile-num">${i + 1}</span><span class="status ${c.status}">${{ found: "Found", minor: "Weak sign", clear: "Clear" }[c.status]}</span></div>
                <div class="tile-name">${c.name}</div>
                <div class="tile-line">${esc(c.line)}</div>
            </div>`).join("")}
        </div>
        <p class="res-foot">Strong sign = 2 points, weak sign = 1. 3 or more points, or being on the scam list, means don't open it. The link was never opened.</p>`;
}
