// Home page: search box, live preview of one report, the five habits, real cases carousel.

// search: product names go into a <datalist>; picking one fills the hidden ?id=
const products = AMAZON_DATA.products.filter(p => !p.title.startsWith("Test "));
$("#productList").innerHTML = products.map(p => `<option value="${esc(p.title)}"></option>`).join("");
$("#quickForm").addEventListener("submit", e => {
    const text = $("#quickInput").value.trim().toLowerCase();
    const hit = text.includes("helldivers") ? { asin: "steam" } : products.find(p => p.title.toLowerCase() === text) || products.find(p => p.title.toLowerCase().includes(text));
    if (!hit) { e.preventDefault(); $("#quickInput").setCustomValidity("Not found. Pick a product from the list."); $("#quickInput").reportValidity(); return; }
    $("#quickId").value = hit.asin;
});
$("#quickInput").addEventListener("input", () => $("#quickInput").setCustomValidity(""));

// the five habits
$("#habits").innerHTML = ["flood", "copies", "rings", "machines", "throwaway"].map((k, i) => `
    <div class="col reveal" style="transition-delay:${i * 70}ms">
      <a class="card card-lift h-100 text-decoration-none text-body" href="how-it-works.html#${k}">
        <div class="card-body">
          <div class="icon-tile mb-3"><i class="bi ${CHECK_INFO[k].icon}"></i></div>
          <h3 class="h6 fw-bold">${{ flood: "Review floods", copies: "Copied reviews", rings: "Review rings", machines: "Review machines", throwaway: "Throwaway accounts" }[k]}</h3>
          <p class="small text-body-secondary mb-0">${CHECK_INFO[k].what}</p>
        </div>
      </a>
    </div>`).join("");

// everything below needs the analysis, which takes a moment: let the page paint first
setTimeout(() => {
    const henty = amazonReport("B00PI7F5FU");
    $("#pvTitle").textContent = "In Freedom's Cause (audio drama)";
    $("#pvBadge").textContent = henty.verdict.headline;
    $("#pvShown").textContent = ratingText(henty.shown, "stars");
    $("#pvClean").textContent = ratingText(henty.cleanRating, "stars");
    $("#pvDial").innerHTML = dial(henty.verdict.score, "trust");
    $("#pvChecks").innerHTML = henty.checks.filter(c => c.status !== "clear").map(c =>
        `<li class="d-flex align-items-center gap-2 py-1">${pill(c.status)}<span><b>${c.name}:</b> ${esc(c.short)}</span></li>`).join("");

    const g = amazonGlobal();
    $("#statRings").dataset.count = g.rings.length; countUp($("#statRings"));
    $("#statCopies").dataset.count = g.copies.groups.length; countUp($("#statCopies"));

    // real cases, numbers computed from the data
    const steam = steamReport(), myth = amazonReport("B00DI8OLKG"), reeves = amazonReport("B00K3EWKLU");
    const cases = [
        { tag: "Review flood · Steam", big: `×${Math.round(steam.checks[0].peak.ratio)}`, title: "Helldivers 2, 6 May 2024",
          text: `${num(steam.checks[0].peak.total)} reviews in one day, when a normal day had about ${num(Math.round(steam.checks[0].peak.baseline))}.`, id: "steam" },
        { tag: "Review ring · Amazon", big: `${henty.rings[0].users.size} accounts`, title: "In Freedom's Cause",
          text: `Reviewed it within 3 days of each other, then did the same on another audio drama months later. ${henty.flagged} of ${henty.total} reviews flagged.`, id: "B00PI7F5FU" },
        { tag: "Copied reviews · Amazon", big: `${myth.groups[0].members.length}×`, title: "Mythology 1966-1967",
          text: `The same review text posted ${myth.groups[0].members.length} times across ${myth.groups[0].products} products.`, id: "B00DI8OLKG" },
        { tag: "Review ring · Amazon", big: `${reeves.rings[0]?.users.size || 0} accounts`, title: titleOf.get("B00K3EWKLU").slice(0, 60),
          text: reeves.checks.find(c => c.key === "rings").short + ".", id: "B00K3EWKLU" },
    ];
    $("#caseDots").innerHTML = cases.map((_, i) => `<button type="button" data-bs-target="#cases" data-bs-slide-to="${i}" ${i ? "" : 'class="active" aria-current="true"'} aria-label="Case ${i + 1}"></button>`).join("");
    $("#caseSlides").innerHTML = cases.map((c, i) => `
        <div class="carousel-item ${i ? "" : "active"}" data-bs-interval="6000">
          <div class="case-slide d-md-flex align-items-center gap-5">
            <div class="big mb-3 mb-md-0 text-nowrap">${c.big}</div>
            <div>
              <span class="badge bg-light text-dark mb-2">${c.tag}</span>
              <h3 class="h4 fw-bold">${esc(c.title)}</h3>
              <p class="opacity-75 mb-3">${esc(c.text)}</p>
              <a class="btn btn-light btn-sm fw-bold" href="report.html?id=${c.id}">Open report</a>
            </div>
          </div>
        </div>`).join("");
    bootstrap.Carousel.getOrCreateInstance("#cases").cycle();
}, 30);

// recent checks from this browser
const recent = Store.history().slice(0, 3);
if (recent.length) {
    $("#recentWrap").hidden = false;
    $("#recent").innerHTML = recent.map(h => `
        <div class="col"><a class="card card-lift h-100 text-decoration-none text-body" href="report.html?id=${h.id}">
          <div class="card-body"><div class="small text-body-secondary">${new Date(h.at).toLocaleString()}</div>
          <div class="fw-bold text-truncate">${esc(h.title)}</div><div class="small">${esc(h.verdict)}</div></div></a></div>`).join("");
}
