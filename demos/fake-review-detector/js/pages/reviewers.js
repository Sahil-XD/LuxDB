// Reviewer profile: reviewers.html?u=<account id>

setTimeout(() => {
    const notable = notableReviewers();
    const current = param("u") || notable[0].user;
    $("#notable").innerHTML = notable.map(n => `
        <a href="reviewers.html?u=${encodeURIComponent(n.user)}" class="list-group-item list-group-item-action d-flex justify-content-between align-items-center ${n.user === current ? "active" : ""}">
          <span class="mono">…${esc(n.user)}</span>
          <span class="small">${n.count} reviews <span class="badge ${n.user === current ? "text-bg-light" : "text-bg-danger"} ms-1">${n.flagged} flagged</span></span>
        </a>`).join("");
    show(current);
}, 30);

$("#findForm").addEventListener("submit", e => {
    e.preventDefault();
    const raw = $("#acct").value.trim().replace(/^…|^acct_/, "");
    const hit = [...byUser.keys()].find(u => u.toLowerCase() === raw.toLowerCase());
    if (!hit) { $("#findMsg").innerHTML = `<span class="text-danger">No account "${esc(raw)}" in the dataset.</span>`; return; }
    location.href = "reviewers.html?u=" + encodeURIComponent(hit);
});

function show(user) {
    const p = reviewerProfile(user);
    if (!p) { $("#profile").innerHTML = `<div class="alert alert-warning">No account "${esc(user)}" in the dataset.</div>`; return; }
    const maxDay = Math.max(...p.reviews.map(r => r.userDay));
    const level = p.flagged === p.reviews.length ? "danger" : p.flagged ? "warning" : "success";
    const signName = { copy: "Posts copied text", ring: "Part of a review ring", machine: "10+ reviews in a day", flood: "Posts during floods", throwaway: "One-time account" };

    $("#profile").innerHTML = `
      <div class="card mb-3">
        <div class="card-body d-sm-flex align-items-center gap-4">
          <div class="logo-mark rounded-circle fs-3 mb-3 mb-sm-0" style="width:72px;height:72px;flex:none">${esc(user[0])}</div>
          <div class="flex-grow-1">
            <h2 class="h4 fw-bold mb-1 mono">Account …${esc(user)}</h2>
            <div class="small text-body-secondary mb-2">Active ${fmtDate(p.first)} to ${fmtDate(p.last)}</div>
            <div>${p.signs.length ? p.signs.map(s => `<span class="pill ${s.pts >= 2 ? "pill-fail" : "pill-warn"} me-1">${signName[s.kind] || esc(s.text)}</span>`).join("") : `<span class="pill pill-pass">No warning signs</span>`}</div>
          </div>
          <span class="badge text-bg-${level} fs-6 mt-3 mt-sm-0">${p.flagged} of ${p.reviews.length} flagged</span>
        </div>
      </div>

      <div class="row row-cols-2 row-cols-md-4 g-3 mb-3 text-center">
        <div class="col"><div class="card h-100"><div class="card-body"><div class="stat-num">${p.reviews.length}</div><div class="small text-body-secondary">reviews here</div></div></div></div>
        <div class="col"><div class="card h-100"><div class="card-body"><div class="stat-num">${p.products}</div><div class="small text-body-secondary">products</div></div></div></div>
        <div class="col"><div class="card h-100"><div class="card-body"><div class="stat-num ${maxDay >= 10 ? "text-danger" : ""}">${maxDay}</div><div class="small text-body-secondary"><span data-tip="Counted over the whole Amazon dataset, not just this sample">most in one day</span></div></div></div></div>
        <div class="col"><div class="card h-100"><div class="card-body"><div class="stat-num">${pct(p.verified, p.reviews.length)}%</div><div class="small text-body-secondary">verified buyer</div></div></div></div>
      </div>

      ${p.ring ? `<div class="alert alert-danger d-flex gap-2 align-items-center"><i class="bi bi-diagram-3 fs-4"></i>
        <div>Part of a <b>review ring</b> with ${p.ring.users.size - 1} other account${p.ring.users.size > 2 ? "s" : ""} across ${p.ring.products.size} products.
        <a class="alert-link" href="rings.html">See the ring</a></div></div>` : ""}

      <div class="card mb-3">
        <div class="card-header bg-transparent fw-bold">Reviews per day</div>
        <div class="card-body"><div id="activity"></div></div>
      </div>

      <div class="card">
        <div class="card-header bg-transparent fw-bold d-flex justify-content-between">Every review <span class="small fw-normal text-body-secondary">newest first</span></div>
        <div class="card-body pt-0"><div id="revs"></div><nav><ul class="pagination pagination-sm justify-content-center mt-3 mb-0" id="revPager"></ul></nav></div>
      </div>`;

    // activity: one bar per active day (days with nothing are skipped to keep it readable)
    const draw = () => upDownChart($("#activity"), p.perDay.map(([d, n]) => ({ label: shortDay(d) + " " + d.slice(2, 4), up: n, down: 0 })), { height: 170, label: "Reviews per day" });
    draw();
    addEventListener("resize", draw);
    paginate({ items: p.reviews.slice().reverse(), perPage: 6, list: $("#revs"), pager: $("#revPager"), render: r => reviewItem(r, "stars", { showProduct: true }) });
}
