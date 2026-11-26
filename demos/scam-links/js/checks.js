// The five checks. Everything works on the text of the link: the link itself is never opened.

const LIST = new Set(SCAM_LIST.domains.split("\n"));
const FREE_HOSTS = Object.keys(SCAM_LIST.freeHosts);

// endings that take two parts, like sbi.co.in
const SUFFIX2 = new Set(["co.in", "org.in", "net.in", "gov.in", "ac.in", "edu.in", "res.in", "co.uk", "org.uk", "ac.uk",
    "gov.uk", "com.au", "net.au", "org.au", "com.br", "com.cn", "com.pk", "co.jp", "co.kr", "com.sg", "com.my", "co.za",
    "com.mx", "com.tr", "com.kz", "com.ng", "com.bd", "com.np", "com.ar", "co.id", "com.vn", "com.ua"]);

const SHORTENERS = new Set(["bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "cutt.ly", "rb.gy", "shorturl.at", "ow.ly",
    "buff.ly", "rebrand.ly", "t.ly", "tiny.cc", "s.id", "v.gd", "lnkd.in", "qrco.de", "shorturl.gg", "u.to"]);

const BAIT = ["kyc", "verify", "verification", "update", "login", "signin", "secure", "account", "reward", "refund", "bonus",
    "gift", "claim", "otp", "blocked", "suspend", "suspended", "prize", "lucky", "winner", "wallet", "unlock", "appeal", "recover", "support", "helpdesk", "payment", "invoice", "delivery", "parcel"];

const BRANDS = [
    ["Google", "google", ["google.com", "google.co.in", "gmail.com", "youtube.com", "googleusercontent.com", "googleapis.com", "gstatic.com"]], ["Gmail", "gmail", ["gmail.com", "google.com"]],
    ["YouTube", "youtube", ["youtube.com", "youtu.be"]], ["Amazon", "amazon", ["amazon.in", "amazon.com", "amazonaws.com", "media-amazon.com", "amazon.co.uk"]],
    ["Flipkart", "flipkart", ["flipkart.com"]], ["Paytm", "paytm", ["paytm.com"]], ["PhonePe", "phonepe", ["phonepe.com"]],
    ["SBI", "sbi", ["sbi.co.in", "onlinesbi.sbi", "sbi.bank.in", "sbicard.com", "sbilife.co.in"]], ["HDFC Bank", "hdfc", ["hdfcbank.com", "hdfc.bank.in"]],
    ["ICICI Bank", "icici", ["icicibank.com", "icici.bank.in"]], ["Axis Bank", "axisbank", ["axisbank.com", "axis.bank.in"]],
    ["Kotak", "kotak", ["kotak.com", "kotak.bank.in"]], ["IRCTC", "irctc", ["irctc.co.in"]], ["WhatsApp", "whatsapp", ["whatsapp.com"]],
    ["Instagram", "instagram", ["instagram.com"]], ["Facebook", "facebook", ["facebook.com"]], ["Netflix", "netflix", ["netflix.com"]], ["Microsoft", "microsoft", ["microsoft.com", "live.com", "office.com", "microsoftonline.com", "sharepoint.com"]],
    ["Outlook", "outlook", ["outlook.com", "live.com"]], ["Apple", "apple", ["apple.com"]], ["iCloud", "icloud", ["icloud.com"]],
    ["PayPal", "paypal", ["paypal.com"]], ["GitHub", "github", ["github.com"]], ["LinkedIn", "linkedin", ["linkedin.com"]],
    ["Telegram", "telegram", ["telegram.org"]], ["Myntra", "myntra", ["myntra.com"]], ["Swiggy", "swiggy", ["swiggy.com"]],
    ["Zomato", "zomato", ["zomato.com"]], ["Jio", "jio", ["jio.com", "jiomart.com", "jiosaavn.com", "jiocinema.com"]], ["Airtel", "airtel", ["airtel.in"]],
    ["Aadhaar (UIDAI)", "uidai", ["uidai.gov.in"]], ["Income Tax", "incometax", ["incometax.gov.in"]],
    ["India Post", "indiapost", ["indiapost.gov.in"]], ["DHL", "dhl", ["dhl.com"]], ["FedEx", "fedex", ["fedex.com"]],
    ["Binance", "binance", ["binance.com"]], ["Coinbase", "coinbase", ["coinbase.com"]], ["Roblox", "roblox", ["roblox.com"]],
    ["Steam", "steamcommunity", ["steamcommunity.com", "steampowered.com"]], ["Steam", "steampowered", ["steampowered.com"]],
].map(([name, key, sites]) => ({ name, key, sites }));

/* ---------- BK-tree: finds words within a few typos, without comparing against every word ---------- */
function editDistance(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        const cur = [i];
        for (let j = 1; j <= b.length; j++)
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = cur;
    }
    return prev[b.length];
}

class BKTree {
    constructor() { this.root = null; }
    add(word, item) {
        if (!this.root) { this.root = { word, items: [item], kids: new Map() }; return; }
        let node = this.root;
        for (;;) {
            const d = editDistance(word, node.word);
            if (d === 0) { node.items.push(item); return; }
            if (!node.kids.has(d)) { node.kids.set(d, { word, items: [item], kids: new Map() }); return; }
            node = node.kids.get(d);
        }
    }
    // every word at distance <= tol; only branches that can still match are visited
    search(word, tol) {
        const out = [], stack = this.root ? [this.root] : [];
        while (stack.length) {
            const node = stack.pop(), d = editDistance(word, node.word);
            if (d <= tol) node.items.forEach(item => out.push({ item, d }));
            for (const [k, kid] of node.kids) if (k >= d - tol && k <= d + tol) stack.push(kid);
        }
        return out.sort((a, b) => a.d - b.d);
    }
}
const BRAND_TREE = new BKTree();
BRANDS.forEach(b => BRAND_TREE.add(b.key, b));

/* ---------- reading the link ---------- */
function parseLink(raw) {
    let s = raw.trim().replace(/^hxxp/i, "http").replace(/\[\.\]|\(\.\)|\[dot\]/gi, ".").replace(/\s+/g, "");
    if (!s) return null;
    if (!/^[a-z]+:\/\//i.test(s)) s = "http://" + s;
    let url;
    try { url = new URL(s); } catch { return null; }
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (!host.includes(".") && !host.startsWith("[")) return null;
    return { raw: s, url, host, site: siteOf(host), isIP: /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith("[") };
}

// the part of the address the owner actually registered, e.g. www.paypal.com.secure-check.top -> secure-check.top
function siteOf(host) {
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return host;
    const free = FREE_HOSTS.find(h => host.endsWith("." + h));
    const parts = host.split(".");
    if (free) return parts.slice(-(free.split(".").length + 1)).join(".");
    const last2 = parts.slice(-2).join(".");
    return parts.slice(SUFFIX2.has(last2) ? -3 : -2).join(".");
}

const officialFor = site => BRANDS.find(b => b.sites.includes(site));

// 0 -> o, 1 -> l ... so amaz0n reads as amazon
function unLeet(t) {
    return t.replace(/0/g, "o").replace(/1/g, "l").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s")
        .replace(/7/g, "t").replace(/rn/g, "m").replace(/vv/g, "w");
}

/* ---------- 1. known scam list (hash set, walking up the parent domains) ---------- */
function checkList(L) {
    const parts = L.host.split(".");
    for (let i = 0; i < parts.length - 1; i++) {
        const name = parts.slice(i).join(".");
        if (LIST.has(name)) return { status: "found", pts: 99, line: "On the list of known scam sites", hit: name };
    }
    return { status: "clear", pts: 0, line: "Not on the list" };
}

/* ---------- 2. fake brand name (BK-tree) ---------- */
// "paypal-secure" or "sbionline": a brand name glued to a filler word
const FILLER = new Set([...BAIT, "online", "web", "app", "india", "in", "pay", "help", "care", "service", "services", "official",
    "team", "center", "centre", "customer", "bank", "net", "my", "get", "now", "offer", "offers", "sale", "shop", "store",
    "deal", "deals", "free", "new", "user", "id", "auth", "check", "safe", "alert", "notice", "info", "portal", "www"]);

function checkBrand(L) {
    const official = officialFor(L.site);
    if (official) return { status: "clear", pts: 0, line: `This is the real ${official.name} site`, official };
    if (L.isIP) return { status: "clear", pts: 0, line: "No brand name copied" };
    const suffix = L.site.slice(L.site.indexOf(".") + 1);
    const tokens = L.host.slice(0, -(suffix.length + 1)).split(/[.\-_]+/).filter(Boolean);
    for (const raw of tokens) {
        const t = unLeet(raw);
        for (const b of BRANDS) {
            if (!t.includes(b.key)) continue;
            const rest = t.replace(b.key, "");
            if (rest === "" || FILLER.has(rest)) return found(b, raw, t);
        }
        if (t.length >= 6) {
            const near = BRAND_TREE.search(t, t.length >= 8 ? 2 : 1).filter(m => m.item.key.length >= 6 && m.item.key[0] === t[0]);
            if (near.length) return found(near[0].item, raw, t);
        }
    }
    return { status: "clear", pts: 0, line: "No brand name copied" };

    function found(b, raw, t) {
        const how = raw !== t ? ` ("${raw}" reads as "${t}")` : "";
        return { status: "found", pts: 2, line: `Uses the name ${b.name}, but isn't ${b.sites[0]}${how}`, brand: b };
    }
}

/* ---------- 3. address tricks ---------- */
function checkTricks(L) {
    const found = [];
    if (L.url.username || L.url.password) found.push(`Text before "@" is ignored, the real site is ${L.site}`);
    if (L.isIP) found.push("Uses a number instead of a name");
    if (L.host.includes("xn--")) found.push("Uses look-alike letters from another alphabet");
    for (const b of BRANDS) for (const d of b.sites)
        if (L.site !== d && (L.host.startsWith(d + ".") || L.host.includes("." + d + ".")) && !found.some(f => f.includes(d)))
            found.push(`Looks like ${d}, but the real site is ${L.site}`);
    if (L.host.split(".").length >= 5) found.push("Very long address that hides the real name");
    return found.length ? { status: "found", pts: 2, line: found[0], all: found } : { status: "clear", pts: 0, line: "None" };
}

/* ---------- 4. bait words ---------- */
function checkBait(L, brand) {
    if (brand.official) return { status: "clear", pts: 0, line: "None" };
    const words = (L.host + " " + L.url.pathname).toLowerCase().split(/[^a-z]+/);
    const hits = [...new Set(words.filter(w => BAIT.includes(w)))];
    return hits.length ? { status: "minor", pts: 1, line: `"${hits.slice(0, 3).join('", "')}"` } : { status: "clear", pts: 0, line: "None" };
}

/* ---------- 5. hidden or throwaway host ---------- */
function checkHost(L) {
    if (SHORTENERS.has(L.site) || SHORTENERS.has(L.host))
        return { status: "minor", pts: 1, line: "Short link: the real site is hidden" };
    const free = FREE_HOSTS.find(h => L.host.endsWith("." + h));
    if (free) return { status: "minor", pts: 1, line: `Free site on ${free}. ${SCAM_LIST.freeHosts[free].toLocaleString()} scam sites use it too` };
    return { status: "clear", pts: 0, line: "Normal website" };
}

function checkLink(L) {
    const list = checkList(L), brand = checkBrand(L);
    const checks = [
        { name: "Known scam list", ...list },
        { name: "Fake brand name", ...brand },
        { name: "Address tricks", ...checkTricks(L) },
        { name: "Bait words", ...checkBait(L, brand) },
        { name: "Hidden or free host", ...checkHost(L) },
    ];
    const score = checks.reduce((s, c) => s + c.pts, 0);
    return { checks, score, listed: list.status === "found", official: brand.official };
}
