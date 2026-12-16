(() => {
  const path = location.pathname;

  // Detect language based on URL folder
  // (404.html is served at any URL, so there the language comes from <html lang>)
  const is404 = document.documentElement.hasAttribute("data-404");
  const isEN = is404 ? document.documentElement.lang === "en" : path.includes("/en/");
  const lang = isEN ? "en" : "es";

  // Detect if current page is language index
  // /en/, /en/index.html, /es/, /es/index.html
  const isLangIndex = /\/(en|es)\/(?:index\.html)?$/.test(path);

  // Case-study pages live one level deeper: /es/work/x.html, /en/work/x.html
  const isWork = /\/(en|es)\/work\//.test(path);

  // ROOT = prefix to reach the /es|/en folder's parent (site root); PAGES = prefix to reach the language folder
  const ROOT = isWork ? "../../" : "../";
  const PAGES = isWork ? "../" : "./";

  // Known pages (same file names in /es and /en)
  const KNOWN_PAGES = ["index", "services", "about-us", "contact", "demo"];
  const KNOWN_WORK = ["index", "adia", "cinemark-ticketing", "fintech-lending", "latin-energy-invoices"];

  // Path of the equivalent page inside the other language folder (relative to that folder)
  function switchTarget(p) {
    // /es/work/ (no file) -> work/index.html
    if (/\/(?:en|es)\/work\/$/.test(p)) return "work/index.html";
    const m = p.match(/\/(?:en|es)\/(work\/)?([a-z0-9-]+)\.html$/i);
    if (!m) return "index.html";
    const known = m[1] ? KNOWN_WORK : KNOWN_PAGES;
    return known.includes(m[2]) ? `${m[1] || ""}${m[2]}.html` : "index.html";
  }

  // Relative paths (GitHub Pages safe)
  const P = {
    // ✅ Language-specific partials (same structure/classes, only copy changes)
    partialHeader: `${ROOT}partials/${lang}/header.html`,
    partialFooter: `${ROOT}partials/${lang}/footer.html`,

    logo: `${ROOT}assets/img/orugga_logo_header.png`,

    // Language switch goes to the SAME page in the other language (same file name,
    // same work/ subfolder if applicable). Unknown paths fall back to that language's index.html.
    switchTo: `${ROOT}${isEN ? "es" : "en"}/${switchTarget(path)}`,
  };

  /**
   * ROUTING RULES
   *
   * - Home        → index.html
   * - Services    → services.html (ALWAYS, hero at top)
   * - About us    → about-us.html (ALWAYS, hero at top)
   * - Contact     → contact.html (both languages)
   */
  function getRoutes(language) {
    // Work index: from /work/* pages it is a sibling file; from the rest it is inside work/
    const WORK = isWork ? "./index.html" : `${PAGES}work/index.html`;

    if (language === "en") {
      return {
        home: `${PAGES}index.html`,
        services: `${PAGES}services.html`, // ✅ ALWAYS PAGE
        work: WORK,
        about: `${PAGES}about-us.html`,    // ✅ ALWAYS PAGE
        contact: `${PAGES}contact.html`,   // ✅ CONTACT PAGE
      };
    }

    // Spanish: same page structure as English.
    return {
      home: `${PAGES}index.html`,
      services: `${PAGES}services.html`,
      work: WORK,
      about: `${PAGES}about-us.html`,
      contact: `${PAGES}contact.html`,
    };
  }

  // Header shrink on scroll
  function initHeaderShrink() {
    const header = document.querySelector(".header");
    if (!header) return;

    const THRESHOLD = 12;

    const apply = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      header.classList.toggle("is-scrolled", y > THRESHOLD);

      const h = header.getBoundingClientRect().height;
      document.documentElement.style.setProperty("--header-h", `${Math.round(h)}px`);
    };

    apply();
    window.addEventListener("scroll", apply, { passive: true });
    window.addEventListener("resize", apply, { passive: true });
  }

  // Mobile nav toggle (robust, no CSS dependency)
  function initMobileNav() {
    const btn = document.querySelector("[data-mobile-toggle]");
    const panel = document.querySelector("[data-mobile-panel]");
    if (!btn || !panel) return;

    if (btn.dataset.bound === "1") return;
    btn.dataset.bound = "1";

    const setOpen = (open) => {
      panel.classList.toggle("hidden", !open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    };

    setOpen(false);

    btn.addEventListener("click", () => {
      setOpen(panel.classList.contains("hidden"));
    });

    panel.addEventListener("click", (e) => {
      const a = e.target.closest("a");
      if (!a) return;
      setOpen(false);
    });
  }

  /* =====================================================
     Reveal on scroll (for [data-reveal])
     - visible animation on scroll-in
     - safe to call multiple times (guarded)
     - works even if header/footer are not injected
  ====================================================== */
  function initRevealOnScroll() {
    if (window.__oruggaRevealInit) return;
    window.__oruggaRevealInit = true;

    const items = document.querySelectorAll("[data-reveal]");
    if (!items.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.2 }
    );

    items.forEach((el) => observer.observe(el));
  }

  async function injectPartials() {
    const headerHost = document.getElementById("siteHeader");
    const footerHost = document.getElementById("siteFooter");

    // Even if a page doesn't use partials, we still want reveal-on-scroll.
    // We'll init reveal below on DOMContentLoaded too; this is an extra safety net.
    if (!headerHost || !footerHost) {
      return;
    }

    const [headerHTML, footerHTML] = await Promise.all([
      fetch(P.partialHeader).then((r) => {
        if (!r.ok) throw new Error("Header partial not found");
        return r.text();
      }),
      fetch(P.partialFooter).then((r) => {
        if (!r.ok) throw new Error("Footer partial not found");
        return r.text();
      }),
    ]);

    headerHost.innerHTML = headerHTML;
    footerHost.innerHTML = footerHTML;

    const routes = getRoutes(lang);

    /* ================= HEADER ================= */

    const logo = headerHost.querySelector("[data-logo]");
    if (logo) {
      logo.src = P.logo;
      logo.alt = lang === "en" ? "Orugga logo" : "Logo de Orugga";
    }

    headerHost.querySelectorAll("[data-home]").forEach((a) => { a.href = routes.home; });

    // Desktop + mobile nav links (several elements share each data-nav value)
    headerHost.querySelectorAll("[data-nav]").forEach((a) => {
      const key = a.getAttribute("data-nav");
      if (routes[key]) a.href = routes[key];
    });

    // Work index and case-study pages all highlight "work"
    const currentPage =
      is404 ? null :
      isWork ? "work" :
      path.includes("/services.html") ? "services" :
      path.includes("/about-us.html") ? "about" :
      path.includes("/contact.html") ? "contact" :
      path.includes("/demo.html") ? "" :
      "home";

    headerHost.querySelectorAll("[data-nav]").forEach((link) => {
      if (currentPage && link.getAttribute("data-nav") === currentPage) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });

    headerHost.querySelectorAll("[data-cta]").forEach((cta) => { cta.href = routes.contact; });

    headerHost.querySelectorAll("[data-lang-switch]").forEach((langSwitch) => {
      langSwitch.href = P.switchTo;
      langSwitch.textContent = lang === "en" ? "ES" : "EN";
      langSwitch.setAttribute(
        "aria-label",
        lang === "en" ? "Switch site language to Spanish" : "Cambiar el idioma del sitio a inglés"
      );
    });

    headerHost.querySelectorAll("[data-lang-current]").forEach((badge) => {
      badge.textContent = lang === "en" ? "EN" : "ES";
      badge.setAttribute("aria-label", lang === "en" ? "Current language English" : "Idioma actual español");
      badge.setAttribute("aria-current", "true");
    });

    /* ================= FOOTER ================= */

    footerHost.querySelectorAll("[data-foot]").forEach((a) => {
      const key = a.getAttribute("data-foot");
      if (routes[key]) a.href = routes[key];
    });

    /* ================= INIT ================= */

    initHeaderShrink();
    initMobileNav();

    // If this page has reveal sections, initialize after partials too.
    initRevealOnScroll();
  }

  // Init reveal as soon as DOM is ready (works even without header/footer)
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initRevealOnScroll, { once: true });
  } else {
    initRevealOnScroll();
  }

  injectPartials().catch((err) => {
    console.error("Failed to inject partials:", err);
  });
})();
