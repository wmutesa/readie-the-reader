document.getElementById("year").textContent = String(new Date().getFullYear());
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Every link to the reader points at the address on <body data-reader>.
    for (const link of document.querySelectorAll("a[data-reader]")) { link.href = document.body.dataset.reader; link.target = "_blank"; link.rel = "noopener"; }

    // Desktop downloads are on hold: the card has no buttons. (The buttons come back with the desktop apps.)
    if (document.querySelector('a[data-download$=".exe"]') && /Windows/.test(navigator.userAgent)) {
      const win = document.querySelector('a[data-download$=".exe"]'), mac = document.querySelector('a[data-download$=".dmg"]');
      win.className = "btn btn--solid"; mac.className = "btn btn--line"; win.parentElement.prepend(win);
    }

    // Install: the steps for this device come first.
    const ua = navigator.userAgent;
    const platform = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "ios"
      : /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua) ? "mac-safari"
      : /Chrome|Chromium|Edg/.test(ua) ? "chromium" : null;
    const steps = document.getElementById("steps");
    const mine = platform && steps.querySelector(`[data-platform="${platform}"]`);
    if (mine) { mine.classList.add("here"); steps.prepend(mine); }

    // Install Readie from this page. Chrome and Edge offer an install prompt; Safari (Mac, iPad, iPhone)
    // has no prompt, so the button points to the one step that does it there.
    let installPrompt = null;
    const installButton = document.getElementById("install-button");
    const installNote = document.getElementById("install-note");
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; installNote.textContent = "Ready to install on this device."; });
    addEventListener("appinstalled", () => { installPrompt = null; installButton.lastChild.textContent = "Installed"; installNote.textContent = "Readie is installed. Open it from your Dock, Start menu or Home Screen."; });
    if (standalone) { installButton.lastChild.textContent = "Installed"; }
    document.querySelectorAll("[data-install]").forEach((el) => el.addEventListener("click", async (e) => {
      if (installPrompt) {
        e.preventDefault();
        installPrompt.prompt();
        const { outcome } = await installPrompt.userChoice;
        installPrompt = null;
        installNote.textContent = outcome === "accepted" ? "Installing Readie…" : "No problem — you can install it any time.";
        return;
      }
      if (el.tagName === "BUTTON" || el.getAttribute("href") === "#install-title") {
        e.preventDefault();
        document.getElementById("install-title").scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
        const step = document.querySelector("#steps li");
        step?.classList.remove("flash"); void step?.offsetWidth; step?.classList.add("flash");
        installNote.textContent = platform === "mac-safari" ? "In Safari: File → Add to Dock." : platform === "ios" ? "Tap Share, then Add to Home Screen." : "Use your browser's Install option (in the address bar or menu).";
      }
    }));

    // Source link: switched on by data-public="true" on the #source section.
    const source = document.getElementById("source");
    if (source.dataset.public === "true") {
      const link = document.getElementById("repo-link");
      link.href = source.dataset.repo;
      link.removeAttribute("aria-disabled");
      link.removeAttribute("tabindex");
      link.textContent = "View on GitHub";
      link.target = "_blank";
      link.rel = "noopener";
      document.getElementById("repo-status").textContent = "Read the code, report a problem or suggest an idea.";
    }

    document.documentElement.classList.add("js");

    // Phone menu: opens below the button; closes on a choice, a click outside or Escape.
    const menuButton = document.querySelector(".menu-button");
    const menu = document.getElementById("site-menu");
    const setMenu = (open) => { menu.hidden = !open; menuButton.setAttribute("aria-expanded", String(open)); if (open) menu.querySelector("a")?.focus({ preventScroll: true }); };
    menuButton.addEventListener("click", () => setMenu(menu.hidden));
    menu.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
    document.addEventListener("pointerdown", (e) => { if (!menu.hidden && !e.target.closest(".nav-end")) setMenu(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { setMenu(false); menuButton.focus(); } });

    // Product menu: opens on hover or click (a click right after hovering keeps it open); Escape or a click outside closes it.
    const megaWrap = document.querySelector(".has-mega");
    const megaButton = megaWrap.querySelector("button");
    const mega = document.getElementById("mega-features");
    let megaTimer = 0, hoverOpened = 0;
    const setMega = (open) => { clearTimeout(megaTimer); mega.hidden = !open; megaButton.setAttribute("aria-expanded", String(open)); };
    megaButton.addEventListener("click", () => setMega(mega.hidden || Date.now() - hoverOpened < 600));
    megaWrap.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { if (mega.hidden) hoverOpened = Date.now(); setMega(true); } });
    megaWrap.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") megaTimer = setTimeout(() => setMega(false), 160); });
    mega.addEventListener("click", (e) => { if (e.target.closest("a")) setMega(false); });
    document.addEventListener("pointerdown", (e) => { if (!mega.hidden && !e.target.closest(".has-mega")) setMega(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !mega.hidden) { setMega(false); megaButton.focus(); } });

    // Theme: the switch in the top bar and the Light / Dark buttons in the footer (light by default).
    const switchButton = document.querySelector(".theme-switch");
    const choices = document.querySelectorAll("[data-theme-choice]");
    const syncTheme = () => {
      const dark = document.documentElement.dataset.theme === "dark";
      switchButton.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      choices.forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.themeChoice === "dark") === dark)));
    };
    const setTheme = (dark) => {
      if (dark) document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
      try { localStorage.setItem("readie-site-theme", dark ? "dark" : "light"); } catch { /* storage can be blocked; the default look still works */ }
      syncTheme();
    };
    syncTheme();
    switchButton.addEventListener("click", () => setTheme(document.documentElement.dataset.theme !== "dark"));
    choices.forEach((b) => b.addEventListener("click", () => setTheme(b.dataset.themeChoice === "dark")));

    // Reveal on scroll, with a small stagger inside each group; drawings draw themselves in.
    const groups = [".step", ".feature", ".card", ".faq details", "section h2", "section .lede", ".repo", ".facts li", ".cta h2"];
    for (const sel of groups) document.querySelectorAll(sel).forEach((el, i) => { el.classList.add("reveal"); el.style.setProperty("--i", String(i % 6)); });
    document.querySelectorAll(".doodle").forEach((el) => el.classList.add("reveal"));
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    document.querySelectorAll(".reveal").forEach((el) => seen.observe(el));

    // Reading progress along the top.
    const progress = document.querySelector(".progress");
    let ticking = false;
    const onScroll = () => { ticking = false; const max = document.documentElement.scrollHeight - innerHeight; progress.style.setProperty("--p", String(max > 0 ? scrollY / max : 0)); };
    addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    onScroll();
