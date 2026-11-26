// Builds the parts every page shares: navbar, sign-in modal, account panel, footer.
// Each page only needs <div id="nav"></div> at the top and <div id="footer"></div> at the bottom.
// The site's name, colours and links come from js/site-config.js (window.SITE).

const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const param = name => new URLSearchParams(location.search).get(name);   // reads ?name=value from the URL
const num = n => Number(n).toLocaleString("en-US");
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

/* ---------- small storage layer (localStorage) ---------- */
const Store = {
    get(key, fallback) { try { return JSON.parse(localStorage.getItem(SITE.key + key)) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(SITE.key + key, JSON.stringify(value)); } catch { /* storage full or blocked */ } },
    user() { return this.get("user", null); },
    history() { return this.get("history", []); },
    addHistory(item) {
        const list = this.history().filter(h => h.id !== item.id);     // newest first, no duplicates
        list.unshift({ ...item, at: Date.now() });
        this.set("history", list.slice(0, 50));
    },
};

function buildNav() {
    const here = location.pathname.split("/").pop() || "index.html";
    const link = l => `<li class="nav-item"><a class="nav-link ${l.href === here ? "active" : ""}" href="${l.href}">${l.text}</a></li>`;
    const user = Store.user();
    $("#nav").outerHTML = `
    <nav class="navbar navbar-expand-lg sticky-top site-nav" aria-label="Main">
      <div class="container">
        <a class="navbar-brand" href="index.html"><span class="logo-mark"><i class="bi ${SITE.icon}"></i></span>${SITE.name}</a>
        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-controls="mainNav" aria-expanded="false" aria-label="Open menu">
          <span class="navbar-toggler-icon"></span>
        </button>
        <div class="collapse navbar-collapse" id="mainNav">
          <ul class="navbar-nav me-auto ms-lg-3 gap-lg-1">
            ${SITE.nav.map(link).join("")}
            <li class="nav-item dropdown">
              <a class="nav-link dropdown-toggle ${SITE.more.some(l => l.href === here) ? "active" : ""}" href="#" role="button" data-bs-toggle="dropdown" aria-expanded="false">More</a>
              <ul class="dropdown-menu shadow border-0">
                <li><h6 class="dropdown-header">Explore</h6></li>
                ${SITE.more.map(l => `<li><a class="dropdown-item ${l.href === here ? "active" : ""}" href="${l.href}"><i class="bi ${l.icon} me-2"></i>${l.text}</a></li>`).join("")}
                <li><hr class="dropdown-divider"></li>
                <li><a class="dropdown-item" href="about.html#contact"><i class="bi bi-envelope me-2"></i>Contact us</a></li>
              </ul>
            </li>
          </ul>
          <div class="d-flex align-items-center gap-2">
            <button class="btn btn-sm btn-outline-secondary rounded-circle" id="themeBtn" type="button" title="Switch light / dark"><i class="bi bi-moon-stars"></i></button>
            ${user
                ? `<button class="btn btn-sm btn-soft rounded-pill px-3" data-bs-toggle="offcanvas" data-bs-target="#account"><i class="bi bi-person-circle me-1"></i>${esc(user.name.split(" ")[0])}</button>`
                : `<button class="btn btn-sm btn-brand rounded-pill px-3" data-bs-toggle="modal" data-bs-target="#loginModal">Sign in</button>`}
          </div>
        </div>
      </div>
    </nav>`;
}

function buildModals() {
    const user = Store.user();
    document.body.insertAdjacentHTML("beforeend", `
    <div class="modal fade" id="loginModal" tabindex="-1" aria-labelledby="loginTitle" aria-hidden="true">
      <div class="modal-dialog modal-dialog-centered">
        <form class="modal-content needs-validation" id="loginForm" novalidate>
          <div class="modal-header border-0 pb-0">
            <h5 class="modal-title fw-bold" id="loginTitle">Sign in</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
          </div>
          <div class="modal-body">
            <p class="text-body-secondary small">Signing in keeps your checks in <b>My history</b>. Demo only: saved in this browser.</p>
            <div class="form-floating mb-3">
              <input type="email" class="form-control" id="loginEmail" placeholder="you@example.com" required>
              <label for="loginEmail">Email</label>
              <div class="invalid-feedback">Enter a valid email.</div>
            </div>
            <div class="form-floating">
              <input type="password" class="form-control" id="loginPass" placeholder="Password" minlength="6" required>
              <label for="loginPass">Password</label>
              <div class="invalid-feedback">At least 6 characters.</div>
            </div>
          </div>
          <div class="modal-footer border-0 pt-0">
            <a href="register.html" class="me-auto small">New here? Create an account</a>
            <button type="submit" class="btn btn-brand px-4">Sign in</button>
          </div>
        </form>
      </div>
    </div>
    ${user ? `
    <div class="offcanvas offcanvas-end" tabindex="-1" id="account" aria-labelledby="accountTitle">
      <div class="offcanvas-header">
        <h5 class="offcanvas-title fw-bold" id="accountTitle">My account</h5>
        <button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
      </div>
      <div class="offcanvas-body">
        <div class="d-flex align-items-center gap-3 mb-4">
          <div class="logo-mark rounded-circle fs-5" style="width:56px;height:56px">${esc(user.name[0] || "?").toUpperCase()}</div>
          <div><div class="fw-bold">${esc(user.name)}</div><div class="small text-body-secondary">${esc(user.email)}</div></div>
        </div>
        <div class="list-group mb-4">
          <a href="history.html" class="list-group-item list-group-item-action d-flex justify-content-between align-items-center">
            <span><i class="bi bi-clock-history me-2"></i>My history</span><span class="badge text-bg-primary rounded-pill">${Store.history().length}</span></a>
          ${SITE.nav.slice(0, 3).map(l => `<a href="${l.href}" class="list-group-item list-group-item-action">${l.text}</a>`).join("")}
        </div>
        <button class="btn btn-outline-danger w-100" id="logoutBtn"><i class="bi bi-box-arrow-right me-2"></i>Sign out</button>
      </div>
    </div>` : ""}`);

    $("#loginForm").addEventListener("submit", e => {
        e.preventDefault();
        const form = e.target;
        if (!form.checkValidity()) { form.classList.add("was-validated"); return; }
        const email = $("#loginEmail").value.trim();
        const known = Store.get("accounts", {})[email];
        Store.set("user", { name: known ? known.name : email.split("@")[0], email });
        location.reload();
    });
    $("#logoutBtn")?.addEventListener("click", () => { localStorage.removeItem(SITE.key + "user"); location.reload(); });
}

function buildFooter() {
    $("#footer").outerHTML = `
    <footer class="site-footer mt-5 py-5">
      <div class="container">
        <div class="row g-4">
          <div class="col-md-5">
            <a class="navbar-brand fw-bold d-flex align-items-center gap-2 mb-2 text-body text-decoration-none" href="index.html">
              <span class="logo-mark"><i class="bi ${SITE.icon}"></i></span>${SITE.name}</a>
            <p class="small text-body-secondary mb-0">${SITE.tagline}</p>
          </div>
          <div class="col-6 col-md-3">
            <h6 class="fw-bold">Pages</h6>
            <ul class="list-unstyled small mb-0">${SITE.nav.map(l => `<li class="mb-1"><a href="${l.href}">${l.text}</a></li>`).join("")}</ul>
          </div>
          <div class="col-6 col-md-4">
            <h6 class="fw-bold">More</h6>
            <ul class="list-unstyled small mb-0">${SITE.more.map(l => `<li class="mb-1"><a href="${l.href}">${l.text}</a></li>`).join("")}</ul>
          </div>
        </div>
        <hr>
        <div class="d-flex flex-wrap justify-content-between gap-2 small text-body-secondary">
          <span>Semester 3 project · FSD-1 + Python-1 · ${SITE.data}</span>
          <a href="#top"><i class="bi bi-arrow-up-circle me-1"></i>Back to top</a>
        </div>
      </div>
    </footer>`;
}

/* ---------- light / dark theme (Bootstrap 5.3 data-bs-theme) ---------- */
function applyTheme(theme) {
    document.documentElement.setAttribute("data-bs-theme", theme);
    const btn = $("#themeBtn");
    if (btn) btn.innerHTML = `<i class="bi ${theme === "dark" ? "bi-sun" : "bi-moon-stars"}"></i>`;
}

/* ---------- fade sections in as they scroll into view ---------- */
function watchReveals() {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { threshold: .12 });
    $$(".reveal").forEach(el => io.observe(el));
}

// brand colours for this site
document.documentElement.style.setProperty("--brand", SITE.brand);
document.documentElement.style.setProperty("--brand-2", SITE.brand2);
document.documentElement.style.setProperty("--brand-rgb", SITE.brandRgb);
applyTheme(Store.get("theme", "light"));

document.addEventListener("DOMContentLoaded", () => {
    document.body.id = "top";
    buildNav();
    buildModals();
    buildFooter();
    applyTheme(Store.get("theme", "light"));
    $("#themeBtn").addEventListener("click", () => {
        const next = document.documentElement.getAttribute("data-bs-theme") === "dark" ? "light" : "dark";
        Store.set("theme", next);
        applyTheme(next);
    });
    watchReveals();
});
