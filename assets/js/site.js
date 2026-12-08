/* ==========================================================================
   Hesham Gamal — Portfolio interactions
   Vanilla JS, no dependencies. Every effect respects prefers-reduced-motion.
   ========================================================================== */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  let reduceMotion = motionQuery.matches;
  motionQuery.addEventListener?.("change", (e) => { reduceMotion = e.matches; });

  /* ---------- Entrance ---------- */
  window.__siteReady = true;
  requestAnimationFrame(() => document.body.classList.add("is-ready"));

  /* ---------- Scroll reveal ---------- */
  const revealEls = $$(".reveal, .role");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-in"));
  }

  /* ---------- Header state, back-to-top, parallax, timeline (one rAF-throttled scroll handler) ---------- */
  const header = $("[data-header]");
  const toTop = $("[data-to-top]");
  const parallaxEls = $$("[data-parallax]");
  const timeline = $("[data-timeline]");
  const timelineFill = $("[data-timeline-fill]");
  let ticking = false;

  const onScroll = () => {
    const y = window.scrollY;
    header.classList.toggle("is-scrolled", y > 12);
    toTop.classList.toggle("is-visible", y > window.innerHeight * 0.9);

    if (!reduceMotion) {
      parallaxEls.forEach((el) => {
        const speed = parseFloat(el.dataset.parallax) || 0.2;
        el.style.transform = `translate3d(0, ${y * speed}px, 0)`;
      });
    }

    if (timeline && timelineFill) {
      const rect = timeline.getBoundingClientRect();
      const start = window.innerHeight * 0.75;
      const progress = Math.min(1, Math.max(0, (start - rect.top) / rect.height));
      timelineFill.style.setProperty("--progress", progress.toFixed(3));
    }
    ticking = false;
  };
  window.addEventListener("scroll", () => {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();

  toTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    $("#top")?.focus?.({ preventScroll: true });
  });

  /* ---------- Active section + sliding nav indicator ---------- */
  const navLinks = $$(".nav-link");
  const indicator = $("[data-nav-indicator]");
  const navList = $("[data-nav-list]");
  const sectionMap = new Map(navLinks.map((a) => [a.getAttribute("href").slice(1), a]));
  // a link can also stand for other sections: <a href="#videos" data-also="linkedin facebook">Social</a>
  const alsoOf = (a) => (a.dataset.also || "").split(/\s+/).filter(Boolean);
  navLinks.forEach((a) => alsoOf(a).forEach((id) => sectionMap.set(id, a)));

  const moveIndicator = (link) => {
    if (!indicator || !navList) return;
    if (!link) { indicator.style.opacity = "0"; return; }
    const listRect = navList.getBoundingClientRect();
    const r = link.getBoundingClientRect();
    indicator.style.width = `${r.width}px`;
    indicator.style.transform = `translateX(${r.left - listRect.left}px)`;
    indicator.style.opacity = "1";
  };

  const setActive = (id) => {
    let active = null;
    navLinks.forEach((a) => {
      const on = a.getAttribute("href") === `#${id}` || alsoOf(a).includes(id);
      a.classList.toggle("is-active", on);
      if (on) { a.setAttribute("aria-current", "true"); active = a; } else { a.removeAttribute("aria-current"); }
    });
    moveIndicator(active);
  };

  // Map sub-sections (journey) onto their nearest nav entry
  const sections = $$("main section[id]");
  const aliases = { journey: "work", top: null };
  if ("IntersectionObserver" in window) {
    const visible = new Map();
    const sectionIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => visible.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0));
      let best = null;
      let bestRatio = 0;
      visible.forEach((ratio, id) => { if (ratio > bestRatio) { bestRatio = ratio; best = id; } });
      if (best === null) return;
      const target = best in aliases ? aliases[best] : best;
      setActive(sectionMap.has(target) ? target : null);
    }, { rootMargin: "-40% 0px -50% 0px", threshold: [0, 0.01, 0.25, 0.5, 0.75, 1] });
    sections.forEach((s) => sectionIO.observe(s));
  }
  window.addEventListener("resize", () => moveIndicator($(".nav-link.is-active")), { passive: true });

  /* ---------- Mobile menu ---------- */
  const menuBtn = $("[data-menu-toggle]");
  const menu = $("[data-mobile-menu]");

  const setMenu = (open) => {
    menuBtn.setAttribute("aria-expanded", String(open));
    $(".sr-only", menuBtn).textContent = open ? "Close menu" : "Open menu";
    document.body.classList.toggle("menu-open", open);
    if (open) {
      menu.hidden = false;
      menu.classList.add("is-open");
      $("a", menu)?.focus();
    } else {
      menu.classList.remove("is-open");
      menu.hidden = true;
    }
  };
  menuBtn.addEventListener("click", () => setMenu(menuBtn.getAttribute("aria-expanded") !== "true"));
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menuBtn.getAttribute("aria-expanded") === "true") { setMenu(false); menuBtn.focus(); }
    // Keep focus inside the open menu
    if (e.key === "Tab" && !menu.hidden) {
      const focusables = [menuBtn, ...$$("a, button", menu)];
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  window.matchMedia("(min-width: 1024px)").addEventListener?.("change", (e) => { if (e.matches) setMenu(false); });

  /* ---------- Pointer spotlight + hero tilt (fine pointers only) ---------- */
  if (finePointer.matches) {
    document.addEventListener("pointermove", (e) => {
      const card = e.target.closest?.(".spot");
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    }, { passive: true });

    const tilt = $("[data-tilt]");
    const tiltCard = tilt && $(".code-card", tilt);
    if (tiltCard) {
      tilt.addEventListener("pointermove", (e) => {
        if (reduceMotion) return;
        const r = tilt.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        tiltCard.style.setProperty("--ry", `${(px * 8).toFixed(2)}deg`);
        tiltCard.style.setProperty("--rx", `${(-py * 8).toFixed(2)}deg`);
      });
      tilt.addEventListener("pointerleave", () => {
        tiltCard.style.setProperty("--ry", "0deg");
        tiltCard.style.setProperty("--rx", "0deg");
      });
    }
  }

  /* ---------- Hero focus rotator ---------- */
  const rotator = $("[data-rotator]");
  if (rotator && !reduceMotion) {
    const words = ["Enterprise platforms", "Angular architecture", "Design systems", "Performance"];
    let i = 0;
    setInterval(() => {
      if (document.hidden) return;
      rotator.classList.add("is-swapping");
      setTimeout(() => {
        i = (i + 1) % words.length;
        rotator.textContent = words[i];
        rotator.classList.remove("is-swapping");
      }, 350);
    }, 2800);
  }

  /* ---------- Count-up stats ---------- */
  const counters = $$("[data-count]");
  if (counters.length && "IntersectionObserver" in window && !reduceMotion) {
    const countIO = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const end = parseInt(el.dataset.count, 10);
        const start = end > 1000 ? end - 10 : 0; // years count up briefly, numbers from zero
        const duration = 1400;
        const t0 = performance.now();
        const step = (t) => {
          const p = Math.min(1, (t - t0) / duration);
          const eased = 1 - Math.pow(1 - p, 4);
          el.textContent = String(Math.round(start + (end - start) * eased));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
        countIO.unobserve(el);
      });
    }, { threshold: 0.6 });
    counters.forEach((el) => countIO.observe(el));
  }

  /* ---------- Project filters ---------- */
  const filterGroup = $("[data-filters]");
  const workItems = $$("[data-work-grid] .work-item");
  const filterStatus = $("[data-filter-status]");
  if (filterGroup) {
    filterGroup.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-filter]");
      if (!btn) return;
      const f = btn.dataset.filter;
      $$("[data-filter]", filterGroup).forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      let shown = 0;
      workItems.forEach((item) => {
        const match = f === "all" || item.dataset.cats.split(" ").includes(f);
        item.classList.toggle("is-hidden", !match);
        item.classList.remove("is-entering");
        if (match) {
          shown += 1;
          if (!reduceMotion) {
            void item.offsetWidth; // restart animation
            item.style.animationDelay = `${Math.min(shown, 8) * 40}ms`;
            item.classList.add("is-entering");
          }
        }
      });
      if (filterStatus) filterStatus.textContent = `${shown} project${shown === 1 ? "" : "s"} shown`;
    });
  }

  /* ---------- Case study dialogs ---------- */
  const openCase = (id, opener) => {
    const dlg = document.getElementById(id);
    if (!dlg || dlg.open) return;
    if (typeof dlg.showModal !== "function") { dlg.setAttribute("open", ""); return; }
    dlg._opener = opener || null;
    dlg.showModal();
    document.body.style.overflow = "hidden";
    $(".case-dialog-inner", dlg).scrollTop = 0;
    if (history.replaceState) history.replaceState(null, "", `#${id}`);
  };

  // Idempotent cleanup; called directly and from the native "close" event as a fallback.
  const afterClose = (dlg) => {
    if (!$$(".case-dialog").some((d) => d.open)) document.body.style.overflow = "";
    if (history.replaceState && location.hash === `#${dlg.id}`) history.replaceState(null, "", "#case-studies");
    const opener = dlg._opener;
    dlg._opener = null;
    opener?.focus?.({ preventScroll: true });
  };

  const closeCase = (dlg) => {
    if (!dlg.open) return;
    const finish = () => {
      dlg.classList.remove("is-closing");
      dlg.close();
      afterClose(dlg);
    };
    if (reduceMotion) { finish(); return; }
    dlg.classList.add("is-closing");
    setTimeout(finish, 220);
  };

  $$("[data-case-open]").forEach((btn) => {
    btn.addEventListener("click", () => openCase(btn.dataset.caseOpen, btn));
  });

  $$(".case-dialog").forEach((dlg) => {
    $("[data-case-close]", dlg).addEventListener("click", () => closeCase(dlg));
    // Click on backdrop (outside the inner panel) closes
    dlg.addEventListener("click", (e) => { if (e.target === dlg) closeCase(dlg); });
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); closeCase(dlg); });
    dlg.addEventListener("close", () => {
      dlg.classList.remove("is-closing");
      afterClose(dlg);
    });
  });

  // Deep link: /#case-sdb opens that case study
  if (/^#case-/.test(location.hash) && document.getElementById(location.hash.slice(1))?.tagName === "DIALOG") {
    openCase(location.hash.slice(1));
  }

  /* ---------- Copy email ---------- */
  const toast = $("[data-toast]");
  let toastTimer;
  const showToast = (msg) => {
    toast.textContent = msg;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2200);
  };
  $$("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        showToast("Email address copied");
      } catch {
        showToast(btn.dataset.copy);
      }
    });
  });

  /* ---------- Theme toggle (light default, choice remembered) ---------- */
  const themeBtn = $("[data-theme-toggle]");
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const applyTheme = (t) => {
    document.documentElement.setAttribute("data-theme", t);
    const dark = t === "dark";
    if (themeBtn) {
      themeBtn.setAttribute("aria-pressed", String(dark));
      themeBtn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    }
    if (themeMeta) themeMeta.setAttribute("content", dark ? "#0b1120" : "#ffffff");
  };
  applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
  themeBtn?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.classList.add("theme-switching");
    applyTheme(next);
    try { localStorage.setItem("theme", next); } catch { /* storage unavailable: theme still applies for this visit */ }
    setTimeout(() => document.documentElement.classList.remove("theme-switching"), 400);
    moveIndicator($(".nav-link.is-active"));
  });

  /* ---------- Post sliders: LinkedIn + Facebook (scroll-snap + buttons + drag) ---------- */
  document.querySelectorAll("[data-slider]").forEach((slider) => {
  const sTrack = $("[data-slider-track]", slider);
  if (sTrack) {
    const prev = $("[data-slider-prev]", slider);
    const next = $("[data-slider-next]", slider);
    const bar = $("[data-slider-progress]", slider);
    const step = () => {
      const card = $(".post-card", sTrack);
      const gap = parseFloat(getComputedStyle(sTrack).columnGap) || 16;
      const w = card ? card.getBoundingClientRect().width + gap : 320;
      return Math.max(w, Math.floor(sTrack.clientWidth / w) * w);
    };
    const update = () => {
      const max = sTrack.scrollWidth - sTrack.clientWidth;
      const p = max > 0 ? sTrack.scrollLeft / max : 1;
      const visible = sTrack.scrollWidth > 0 ? sTrack.clientWidth / sTrack.scrollWidth : 1;
      if (bar) { bar.style.width = `${Math.max(visible, 0.08) * 100}%`; bar.style.left = `${p * (1 - Math.max(visible, 0.08)) * 100}%`; }
      if (prev) prev.disabled = sTrack.scrollLeft <= 2;
      if (next) next.disabled = sTrack.scrollLeft >= max - 2;
      slider.classList.toggle("is-static", max <= 2);
    };
    prev?.addEventListener("click", () => sTrack.scrollBy({ left: -step(), behavior: reduceMotion ? "auto" : "smooth" }));
    next?.addEventListener("click", () => sTrack.scrollBy({ left: step(), behavior: reduceMotion ? "auto" : "smooth" }));
    sTrack.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
    window.addEventListener("resize", update, { passive: true });
    sTrack.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); next?.click(); }
      if (e.key === "ArrowLeft") { e.preventDefault(); prev?.click(); }
    });
    // mouse drag (touch already scrolls natively)
    let down = false, startX = 0, startLeft = 0, moved = false;
    sTrack.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = true; moved = false; startX = e.clientX; startLeft = sTrack.scrollLeft;
    });
    window.addEventListener("pointermove", (e) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 5) { moved = true; sTrack.classList.add("is-dragging"); }
      if (moved) sTrack.scrollLeft = startLeft - dx;
    });
    window.addEventListener("pointerup", () => { down = false; sTrack.classList.remove("is-dragging"); });
    sTrack.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    sTrack.addEventListener("dragstart", (e) => e.preventDefault());
    update();
  }
  });

  /* ---------- Analytics events (GA4) ----------
     Sends nothing unless a real Measurement ID is set in index.html (window.gtag exists). */
  const track = (name, params = {}) => {
    if (typeof window.gtag === "function") window.gtag("event", name, params);
  };
  document.addEventListener("click", (e) => {
    const el = e.target.closest("a, button");
    if (!el) return;
    const href = el.getAttribute("href") || "";
    const where = el.closest("section, header, footer")?.id || el.closest("header, footer")?.tagName.toLowerCase() || "page";
    if (el.hasAttribute("download")) track("cv_download", { file_name: el.getAttribute("download"), location: where });
    else if (href.startsWith("mailto:")) track("contact_click", { method: "email", location: where });
    else if (href.startsWith("tel:")) track("contact_click", { method: "phone", location: where });
    else if (href.includes("wa.me")) track("contact_click", { method: "whatsapp", location: where });
    else if (href.includes("linkedin.com")) track("social_click", { network: "linkedin", location: where });
    else if (href.includes("github.com")) track("social_click", { network: "github", location: where });
    else if (el.dataset.caseOpen) track("case_study_open", { case_study: el.dataset.caseOpen, location: where });
    else if (el.dataset.filter) track("portfolio_filter", { filter: el.dataset.filter });
    else if (el.matches("[data-theme-toggle]")) track("theme_change", { theme: document.documentElement.getAttribute("data-theme") });
    else if (el.matches("a.work-card")) track("project_click", { project: el.querySelector(".work-title")?.textContent.trim(), link_url: href, outbound: !href.includes("hesham-gamal.com") });
    else if (href.startsWith("#")) track("nav_click", { target: href.slice(1), location: where });
  });

  /* ---------- Footer year ---------- */
  const yearEl = $("[data-year]");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------- Hero ambient canvas (constellation) ---------- */
  const canvas = $("[data-hero-canvas]");
  if (canvas && canvas.getContext) {
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, dpr = 1, points = [], raf = 0, running = false;
    const mouse = { x: -9999, y: -9999 };

    const build = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width; h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(70, Math.max(24, (w * h) / 22000)));
      points = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.18,
        vy: (Math.random() - 0.5) * 0.18,
        r: Math.random() * 1.2 + 0.4,
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const maxDist = 130;
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        if (running) {
          p.x += p.vx; p.y += p.vy;
          if (p.x < 0 || p.x > w) p.vx *= -1;
          if (p.y < 0 || p.y > h) p.vy *= -1;
          // gentle pull toward the pointer
          const mdx = mouse.x - p.x, mdy = mouse.y - p.y;
          const md = Math.hypot(mdx, mdy);
          if (md < 160) { p.x += mdx * 0.002; p.y += mdy * 0.002; }
        }
        for (let j = i + 1; j < points.length; j++) {
          const q = points[j];
          const dx = p.x - q.x, dy = p.y - q.y;
          const d = dx * dx + dy * dy;
          if (d < maxDist * maxDist) {
            const a = (1 - Math.sqrt(d) / maxDist) * 0.16;
            ctx.strokeStyle = `rgba(140, 170, 255, ${a})`;
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          }
        }
        ctx.fillStyle = "rgba(190, 205, 255, 0.55)";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    };

    const loop = () => { draw(); if (running) raf = requestAnimationFrame(loop); };
    const start = () => { if (running || reduceMotion) return; running = true; raf = requestAnimationFrame(loop); };
    const stop = () => { running = false; cancelAnimationFrame(raf); };

    build();
    draw();

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop())).observe(canvas);
    } else { start(); }
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
    motionQuery.addEventListener?.("change", (e) => (e.matches ? stop() : start()));

    let resizeTimer;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { build(); draw(); }, 150);
    }, { passive: true });

    if (finePointer.matches) {
      const hero = canvas.parentElement;
      hero.addEventListener("pointermove", (e) => {
        const r = canvas.getBoundingClientRect();
        mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
      }, { passive: true });
      hero.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });
    }
  }
})();
