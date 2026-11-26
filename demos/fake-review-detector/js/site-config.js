// Everything that makes this site "the fake review site": name, colours, menu.
window.SITE = {
    key: "frd.",                       // prefix for localStorage keys
    name: "Fake Review Detector",
    icon: "bi-patch-check-fill",
    brand: "#4F46E5", brand2: "#06B6D4", brandRgb: "79, 70, 229",
    tagline: "Finds suspicious reviews by how reviewers behave, not what they write. A student project, not a verdict on any seller.",
    data: "Data: Amazon Reviews 2023 (UCSD), Steam reviews API",
    nav: [
        { text: "Home", href: "index.html" },
        { text: "Check", href: "check.html" },
        { text: "Rankings", href: "rankings.html" },
        { text: "Reviewers", href: "reviewers.html" },
        { text: "Rings", href: "rings.html" },
        { text: "How it works", href: "how-it-works.html" },
    ],
    more: [
        { text: "Compare products", href: "compare.html", icon: "bi-layout-split" },
        { text: "My history", href: "history.html", icon: "bi-clock-history" },
        { text: "About & FAQ", href: "about.html", icon: "bi-people" },
        { text: "Create account", href: "register.html", icon: "bi-person-plus" },
    ],
};
