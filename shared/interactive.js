/* Shared interactive behaviors for ANEXTVID Preview A & Preview B */
(function () {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

  // 1. Hero background video Pause / Play toggle
  window.initHeroMediaToggle = function (videoId, btnId) {
    const vid = document.getElementById(videoId);
    const btn = document.getElementById(btnId);
    if (!vid || !btn) return;
    const sync = () => {
      btn.textContent = vid.paused ? "Play background" : "Pause background";
      btn.setAttribute("aria-pressed", vid.paused ? "true" : "false");
    };
    if (reduceMotion) vid.pause();
    sync();
    vid.addEventListener("play", sync);
    vid.addEventListener("pause", sync);
    btn.addEventListener("click", () => {
      if (vid.paused) {
        vid.play().catch(() => {});
      } else {
        vid.pause();
      }
    });
  };

  // 2. Slow, pausable marquee that reacts to scroll velocity (replaces stationary scroll-only ticker)
  window.initPausableTicker = function (trackId, toggleBtnId) {
    const track = document.getElementById(trackId);
    const toggleBtn = document.getElementById(toggleBtnId);
    if (!track) return;

    let xPos = 0;
    let scrollBoost = 0;
    let userPaused = reduceMotion;
    let hoverPaused = false;
    const BASE_SPEED = 0.55; // calm continuous drift so banner never looks broken/stationary

    const syncBtn = () => {
      if (!toggleBtn) return;
      toggleBtn.textContent = userPaused ? "Play ticker" : "Pause ticker";
      toggleBtn.setAttribute("aria-pressed", userPaused ? "true" : "false");
    };
    syncBtn();

    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        userPaused = !userPaused;
        syncBtn();
      });
    }

    const band = track.closest(".ticker-band-wrap") || track.parentElement;
    if (band) {
      band.addEventListener("mouseenter", () => { hoverPaused = true; });
      band.addEventListener("mouseleave", () => { hoverPaused = false; });
      band.addEventListener("focusin", () => { hoverPaused = true; });
      band.addEventListener("focusout", () => { hoverPaused = false; });
    }

    if (window.ScrollTrigger) {
      window.ScrollTrigger.create({
        onUpdate(self) {
          const v = self.getVelocity() * 0.006;
          scrollBoost = Math.max(-10, Math.min(10, v));
        }
      });
    }

    let cachedWidth = track.firstElementChild ? track.firstElementChild.offsetWidth : 1000;
    const updateWidth = () => {
      if (track.firstElementChild) {
        const measured = track.firstElementChild.offsetWidth;
        if (measured > 0) cachedWidth = measured;
      }
    };

    if (typeof ResizeObserver === "function" && track.firstElementChild) {
      new ResizeObserver(updateWidth).observe(track.firstElementChild);
    } else {
      window.addEventListener("resize", updateWidth, { passive: true });
    }

    const tick = () => {
      scrollBoost *= 0.92;
      if (Math.abs(scrollBoost) < 0.02) scrollBoost = 0;

      if (!userPaused && !hoverPaused) {
        const delta = BASE_SPEED + scrollBoost;
        xPos -= delta;
        const w = cachedWidth;
        if (w > 0) xPos = ((xPos % w) - w) % w;
        if (window.gsap) {
          window.gsap.set(track, { x: xPos });
        } else {
          track.style.transform = `translate3d(${xPos}px, 0, 0)`;
        }
      }
      requestAnimationFrame(tick);
    };

    if (!reduceMotion) {
      requestAnimationFrame(tick);
    }
  };

  // 3. Founder portrait pointer-responsive depth (falls back to still on touch / reduced-motion)
  window.initFounderPortraitStudy = function (stageId) {
    const stage = document.getElementById(stageId);
    if (!stage || reduceMotion || coarsePointer) return;

    let rafId = null;
    let targetX = 0;
    let targetY = 0;

    const apply = () => {
      rafId = null;
      stage.style.setProperty("--px", targetX.toFixed(3));
      stage.style.setProperty("--py", targetY.toFixed(3));
    };

    stage.addEventListener("pointermove", (ev) => {
      if (ev.pointerType && ev.pointerType !== "mouse" && ev.pointerType !== "pen") return;
      const rect = stage.getBoundingClientRect();
      targetX = Math.max(-1, Math.min(1, ((ev.clientX - rect.left) / rect.width - 0.5) * 2));
      targetY = Math.max(-1, Math.min(1, ((ev.clientY - rect.top) / rect.height - 0.5) * 2));
      if (!rafId) rafId = requestAnimationFrame(apply);
    });

    stage.addEventListener("pointerleave", () => {
      targetX = 0;
      targetY = 0;
      if (!rafId) rafId = requestAnimationFrame(apply);
    });
  };

  // 4. Accessible mobile menu toggle (<840px)
  window.initMobileNav = function (toggleId, navId) {
    const btn = document.getElementById(toggleId);
    const nav = document.getElementById(navId);
    if (!btn || !nav) return;

    const setOpen = (open) => {
      nav.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.textContent = open ? "Close" : "Menu";
    };

    btn.addEventListener("click", () => setOpen(!nav.classList.contains("is-open")));
    nav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setOpen(false));
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        setOpen(false);
        btn.focus();
      }
    });
  };

  // 5. Interchangeable B2B hero headlines + tested text entrance animation
  const HERO_PHRASES = [
    ["Show the work", "you’re already doing.", "Build trust", "every month."],
    ["Turn real work", "into B2B video", "and LinkedIn", "authority."],
    ["One calm shoot.", "Months of video,", "stills and", "founder trust."],
    ["B2B video,", "product demos", "and LinkedIn", "that compounds."]
  ];

  window.initKineticHero = function (selector, defaultVariant) {
    const h1 = document.querySelector(selector);
    if (!h1) return { variant: "none", phraseIndex: 0 };

    let idx = 0;
    try {
      const prev = parseInt(localStorage.getItem("anextvid_hero_idx") || "-1", 10);
      idx = Number.isFinite(prev) ? (prev + 1) % HERO_PHRASES.length : 0;
      localStorage.setItem("anextvid_hero_idx", String(idx));
    } catch {}

    const lines = HERO_PHRASES[idx];
    h1.innerHTML = lines
      .map((line, i) =>
        i === lines.length - 1
          ? `<span class="word accent-word">${line}</span>`
          : `<span class="word">${line}</span>`
      )
      .join(" ");

    const params = new URLSearchParams(window.location.search);
    const variant = params.get("anim") || defaultVariant || "blur-rise";

    if (reduceMotion || !window.gsap) {
      return { variant: "reduced", phraseIndex: idx };
    }

    const words = h1.querySelectorAll(".word");
    // Keep opacity: 1 at all times so <h1> is never hidden on initial paint (preserves LCP)
    if (variant === "word-stagger") {
      window.gsap.fromTo(words,
        { y: 12 },
        { y: 0, stagger: 0.04, duration: 0.45, ease: "power2.out", clearProps: "transform" }
      );
    } else if (variant === "mask-wipe") {
      window.gsap.fromTo(words,
        { y: 10 },
        { y: 0, stagger: 0.05, duration: 0.48, ease: "power3.out", clearProps: "transform" }
      );
    } else {
      // blur-rise: crisp editorial micro-lift with zero opacity hiding or layout shift
      window.gsap.fromTo(words,
        { y: 8 },
        { y: 0, stagger: 0.04, duration: 0.45, ease: "power2.out", clearProps: "transform" }
      );
    }

    return { variant, phraseIndex: idx };
  };

  // 6. One-Button Share / Repost Widget
  window.initShareWidget = function () {
    if (window.__anextvidShareInit) return;
    window.__anextvidShareInit = true;

    const footerTarget =
      document.querySelector(".footer-links") ||
      document.querySelector(".foot-flex > div:last-child") ||
      document.querySelector(".foot-flex") ||
      document.querySelector(".footer-row");

    if (footerTarget && !footerTarget.querySelector("[data-share-trigger]")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "share-trigger-btn";
      btn.setAttribute("data-share-trigger", "");
      btn.setAttribute("aria-haspopup", "dialog");
      btn.setAttribute("aria-controls", "av-share-modal");
      btn.textContent = "Repost / Share";
      footerTarget.appendChild(btn);
    }

    const triggers = document.querySelectorAll("[data-share-trigger]");
    if (!triggers.length) return;

    const modal = document.createElement("div");
    modal.id = "av-share-modal";
    modal.className = "share-modal";
    modal.setAttribute("hidden", "");
    modal.innerHTML = `
      <div class="share-modal-backdrop" data-share-close="true"></div>
      <div class="share-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="av-share-title">
        <div class="share-modal-header">
          <div>
            <span class="eyebrow" style="margin-bottom:4px;">Share &amp; Repost</span>
            <h3 id="av-share-title">Share this page</h3>
          </div>
          <button type="button" class="share-modal-close" aria-label="Close share dialog">✕</button>
        </div>
        <p class="share-modal-sub">Repost to your network or copy a clean link.</p>
        <div class="share-grid">
          <a class="share-action share-action--linkedin" data-share-platform="linkedin" href="#" target="_blank" rel="noopener noreferrer">Repost on LinkedIn</a>
          <a class="share-action share-action--x" data-share-platform="x" href="#" target="_blank" rel="noopener noreferrer">Post on X</a>
          <a class="share-action share-action--whatsapp" data-share-platform="whatsapp" href="#" target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
          <a class="share-action share-action--email" data-share-platform="email" href="#">Share via Email</a>
          <button type="button" class="share-action share-action--copy" data-share-platform="copy">Copy Link</button>
        </div>
        <p class="share-feedback" role="status" aria-live="polite"></p>
      </div>
    `;
    document.body.appendChild(modal);

    const dialog = modal.querySelector(".share-modal-dialog");
    const closeBtn = modal.querySelector(".share-modal-close");
    const grid = modal.querySelector(".share-grid");
    const feedback = modal.querySelector(".share-feedback");
    const copyBtn = modal.querySelector('[data-share-platform="copy"]');

    if (typeof navigator.share === "function" && grid) {
      const nativeBtn = document.createElement("button");
      nativeBtn.type = "button";
      nativeBtn.className = "share-action share-action--native";
      nativeBtn.setAttribute("data-share-platform", "native");
      nativeBtn.textContent = "Device Share…";
      grid.appendChild(nativeBtn);
    }

    const getShareUrl = (platform) => {
      if (window.ANEXTVID_ANALYTICS && typeof window.ANEXTVID_ANALYTICS.buildShareUrl === "function") {
        return window.ANEXTVID_ANALYTICS.buildShareUrl(window.location.pathname, "site_repost", platform);
      }
      return window.location.href;
    };

    const trackShare = (eventName, platform) => {
      if (window.ANEXTVID_ANALYTICS && typeof window.ANEXTVID_ANALYTICS.track === "function") {
        const props = { page: window.location.pathname };
        if (platform) props.platform = platform;
        window.ANEXTVID_ANALYTICS.track(eventName, props);
      }
    };

    const syncLinks = () => {
      const title = document.title || "ANEXTVID";
      const li = modal.querySelector('[data-share-platform="linkedin"]');
      const x = modal.querySelector('[data-share-platform="x"]');
      const wa = modal.querySelector('[data-share-platform="whatsapp"]');
      const em = modal.querySelector('[data-share-platform="email"]');
      if (li) li.href = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(getShareUrl("linkedin"))}`;
      if (x) x.href = `https://twitter.com/intent/tweet?url=${encodeURIComponent(getShareUrl("x"))}&text=${encodeURIComponent(title)}`;
      if (wa) wa.href = `https://wa.me/?text=${encodeURIComponent(title + " — " + getShareUrl("whatsapp"))}`;
      if (em) em.href = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(title + "\n\n" + getShareUrl("email"))}`;
    };

    let lastTrigger = null;

    const open = (e) => {
      if (e) e.preventDefault();
      lastTrigger = e ? e.currentTarget : document.activeElement;
      syncLinks();
      if (feedback) feedback.textContent = "";
      if (copyBtn) copyBtn.textContent = "Copy Link";
      modal.removeAttribute("hidden");
      document.body.style.overflow = "hidden";
      trackShare("share_open");
      if (closeBtn) closeBtn.focus();
    };

    const close = () => {
      if (modal.hasAttribute("hidden")) return;
      modal.setAttribute("hidden", "");
      document.body.style.overflow = "";
      if (lastTrigger && typeof lastTrigger.focus === "function") {
        lastTrigger.focus();
      }
    };

    triggers.forEach((el) => {
      if (el.dataset.shareBound) return;
      el.dataset.shareBound = "1";
      el.addEventListener("click", open);
    });

    modal.querySelector(".share-modal-backdrop").addEventListener("click", close);
    closeBtn.addEventListener("click", close);

    document.addEventListener("keydown", (e) => {
      if (modal.hasAttribute("hidden")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === "Tab" && dialog) {
        const focusable = Array.from(
          dialog.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')
        ).filter((el) => !el.hasAttribute("hidden"));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    modal.addEventListener("click", async (e) => {
      const target = e.target.closest("[data-share-platform]");
      if (!target) return;
      const platform = target.getAttribute("data-share-platform");
      if (platform === "copy") {
        const url = getShareUrl("copy");
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(url);
          } else {
            const ta = document.createElement("textarea");
            ta.value = url;
            ta.setAttribute("readonly", "");
            ta.style.position = "absolute";
            ta.style.left = "-9999px";
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
          }
          if (copyBtn) copyBtn.textContent = "Copied!";
          if (feedback) feedback.textContent = "Link copied to clipboard.";
          setTimeout(() => {
            if (copyBtn) copyBtn.textContent = "Copy Link";
          }, 2000);
        } catch {
          if (feedback) feedback.textContent = url;
        }
        trackShare("share_click", "copy");
      } else if (platform === "native" && typeof navigator.share === "function") {
        const descEl = document.querySelector('meta[name="description"]');
        try {
          await navigator.share({
            title: document.title || "ANEXTVID",
            text: descEl ? descEl.getAttribute("content") || "" : "",
            url: getShareUrl("native")
          });
          trackShare("share_click", "native");
        } catch {}
      } else {
        trackShare("share_click", platform);
      }
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => window.initShareWidget());
  } else {
    window.initShareWidget();
  }
})();
