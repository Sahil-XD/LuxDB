// Turning check results into words, scores and HTML. Used by home, report, bulk and history pages.

const defang = s => String(s).replace(/\./g, "[.]").replace(/^http/i, "hxxp");   // so nobody clicks a scam by mistake

const CHECK_ICON = { "Known scam list": "bi-list-check", "Fake brand name": "bi-tags", "Address tricks": "bi-incognito",
                     "Bait words": "bi-chat-square-quote", "Hidden or free host": "bi-eye-slash" };

// 0-100: how safe it looks (100 = official site, low = dangerous)
function trustScore(r) {
    if (r.listed) return 2;
    if (r.official) return 100;
    return [95, 80, 55, 35, 20][Math.min(r.score, 4)] ?? 10;
}

function verdictOf(r) {
    const score = trustScore(r);
    if (r.listed) return { level: "red", score, word: "Dangerous", icon: "bi-x-octagon-fill", text: "This site is on a list of known scam sites. Don't open it." };
    if (r.score >= 3) return { level: "red", score, word: "Looks like a scam", icon: "bi-x-octagon-fill", text: "Several signs of a fake link. Don't open it." };
    if (r.score === 2) return { level: "amber", score, word: "Be careful", icon: "bi-exclamation-triangle-fill", text: "Some signs of a fake link. Check where it came from before opening." };
    if (r.official) return { level: "green", score, word: "Looks safe", icon: "bi-shield-fill-check", text: `This is the real ${r.official.name} website.` };
    return { level: "green", score, word: "Nothing serious found", icon: "bi-shield-check", text: "No scam signs. That doesn't prove it's safe, only that nothing matched." };
}

const NEXT_STEPS = {
    red: ["Don't open the link, and don't enter any password or OTP.", "If it came from a 'bank' or 'company', call them on the number from their real website.", "Report it so others are warned."],
    amber: ["Check who sent it. Were you expecting it?", "Type the real website yourself instead of clicking.", "Never share OTPs or card details through a link."],
    green: ["Still look at the address before typing a password.", "Real companies never ask for your OTP or PIN."],
};

// the pieces of a URL, the way Module 1 names them
function urlParts(L) {
    const u = L.url, host = L.host;
    const sub = host.endsWith(L.site) ? host.slice(0, host.length - L.site.length).replace(/\.$/, "") : "";
    const tld = L.site.slice(L.site.indexOf(".") + 1);
    return [
        ["Scheme", u.protocol.replace(":", ""), u.protocol === "https:" ? "Encrypted (the lock icon). Scam sites have it too, so it proves nothing." : "Not encrypted. Never type a password here."],
        ["Before @", u.username ? u.username + (u.password ? ":" + u.password : "") : "", "Ignored by the browser. Used to show a fake name first."],
        ["Subdomain", sub, "Anyone who owns the site can write anything here, even \"paypal.com\"."],
        ["Real site", L.site, "This is who owns the page. The only part that matters."],
        ["Ending (TLD)", tld, ""],
        ["Port", u.port, "Normal sites don't show a port (80 / 443)."],
        ["Path", u.pathname === "/" ? "" : u.pathname, "Which page on that site."],
        ["Query", u.search, "Extra values after ?, joined with &."],
        ["Fragment", u.hash, "Jumps to a part of the page (#)."],
    ].filter(p => p[1]);
}

function verdictIcon(level) { return { red: "text-danger", amber: "text-warning", green: "text-success" }[level]; }

function saveCheck(L, r, v) {
    Store.addHistory({ id: L.raw, title: L.host, site: L.site, verdict: v.word, level: v.level, score: v.score, listed: r.listed });
}
