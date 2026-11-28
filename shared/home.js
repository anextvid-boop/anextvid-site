/* ANEXTVID Homepage Orchestration, Intake Wizard, Filters, 3D Tilt, Magnetic Cursor & Sound UX */
(function () {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

  // --- Optional Studio Sound UX (Web Audio API, off by default until toggled) ---
  const SoundFX = (() => {
    let enabled = false;
    let ctx = null;
    try {
      enabled = localStorage.getItem("anextvid_sound") === "on";
    } catch {}

    const ensureCtx = () => {
      if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
      }
      if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    };

    const playTone = (freq, duration, gainVal) => {
      if (!enabled || reduceMotion) return;
      const audio = ensureCtx();
      if (!audio) return;
      try {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, audio.currentTime);
        gain.gain.setValueAtTime(gainVal, audio.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start();
        osc.stop(audio.currentTime + duration);
      } catch {}
    };

    return {
      isEnabled: () => enabled,
      toggle: () => {
        enabled = !enabled;
        try { localStorage.setItem("anextvid_sound", enabled ? "on" : "off"); } catch {}
        if (enabled) playTone(520, 0.08, 0.035);
        return enabled;
      },
      click: () => playTone(440, 0.055, 0.025),
      hover: () => playTone(620, 0.035, 0.012)
    };
  })();

  function initHeaderUtilities() {
    const soundBtn = document.getElementById("sound-toggle");
    if (soundBtn) {
      const syncSound = () => {
        const on = SoundFX.isEnabled();
        soundBtn.textContent = on ? "Sound: On" : "Sound: Off";
        soundBtn.setAttribute("aria-pressed", on ? "true" : "false");
      };
      syncSound();
      soundBtn.addEventListener("click", () => {
        SoundFX.toggle();
        syncSound();
      });
    }

    const themeBtn = document.getElementById("theme-toggle");
    const THEMES = ["rich-purple", "blue-dark", "blue-light"];
    const LABELS = { "rich-purple": "Violet", "blue-dark": "Cobalt", "blue-light": "Daylight" };
    if (themeBtn) {
      let current = "rich-purple";
      try {
        const saved = localStorage.getItem("anextvid_theme");
        if (saved && THEMES.includes(saved)) current = saved;
      } catch {}
      const applyTheme = (t) => {
        document.documentElement.setAttribute("data-anext-theme", t);
        themeBtn.textContent = `Theme: ${LABELS[t] || t}`;
        try { localStorage.setItem("anextvid_theme", t); } catch {}
      };
      applyTheme(current);
      themeBtn.addEventListener("click", () => {
        const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
        current = next;
        applyTheme(current);
        SoundFX.click();
      });
    }

    document.querySelectorAll(".btn, .filter-pill, .wizard-pill").forEach((el) => {
      el.addEventListener("click", () => SoundFX.click());
    });
  }

  // --- 3D Perspective Tilt & Cursor-Tracking 1px Spotlight Border ---
  function initSpotlightAndTilt(selector) {
    if (reduceMotion || coarsePointer) return;
    document.querySelectorAll(selector).forEach((card) => {
      if (card.dataset.tiltBound) return;
      card.dataset.tiltBound = "1";
      card.addEventListener("pointermove", (e) => {
        if (e.pointerType && e.pointerType !== "mouse") return;
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const rx = ((y / rect.height) - 0.5) * -5.5;
        const ry = ((x / rect.width) - 0.5) * 5.5;
        card.style.setProperty("--mx", `${x}px`);
        card.style.setProperty("--my", `${y}px`);
        card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-3px)`;
      });
      card.addEventListener("pointerleave", () => {
        card.style.transform = "";
      });
    });
  }

  // --- Magnetic "PLAY REEL" Cursor ---
  function initMagneticCursor() {
    if (reduceMotion || coarsePointer) return;
    const cursor = document.createElement("div");
    cursor.className = "av-mag-cursor";
    cursor.setAttribute("aria-hidden", "true");
    cursor.textContent = "PLAY REEL";
    document.body.appendChild(cursor);

    let cx = -200, cy = -200, tx = -200, ty = -200;
    let active = false;
    let raf = null;

    const tick = () => {
      cx += (tx - cx) * 0.22;
      cy += (ty - cy) * 0.22;
      cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0) scale(${active ? 1 : 0.6})`;
      if (active || Math.abs(tx - cx) > 0.5) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = null;
      }
    };

    document.addEventListener("pointermove", (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      const target = e.target.closest("#v2-hero-feature, .yt-thumb");
      if (target && !target.dataset.playing) {
        active = true;
        cursor.classList.add("is-active");
        tx = e.clientX;
        ty = e.clientY;
        if (!raf) raf = requestAnimationFrame(tick);
      } else if (active) {
        active = false;
        cursor.classList.remove("is-active");
      }
    }, { passive: true });
  }

  // --- Selected Work Grid + URL-Synced Category Filter ---
  async function initSelectedWork() {
    const ytEl = document.getElementById("yt-v2");
    if (!ytEl) return;

    let projects = [];
    try {
      const res = await fetch("./shared/projects.json");
      if (res.ok) projects = await res.json();
    } catch {}

    if (!Array.isArray(projects) || !projects.length) {
      if (window.ANEXTVID_DATA?.videos?.youtube) {
        projects = [
          { ...window.ANEXTVID_DATA.videos.youtube[2], filterKey: "b2b", url: "./work/founder-b2b-system/", mediaId: window.ANEXTVID_DATA.videos.youtube[2].id },
          { ...window.ANEXTVID_DATA.videos.youtube[1], filterKey: "commercial", url: "./work/commercial-social-campaign/", mediaId: window.ANEXTVID_DATA.videos.youtube[1].id },
          { ...window.ANEXTVID_DATA.videos.youtube[3], filterKey: "production", url: "./work/founder-b2b-system/", mediaId: window.ANEXTVID_DATA.videos.youtube[3].id },
          { ...window.ANEXTVID_DATA.videos.youtube[4], filterKey: "post", url: "./work/commercial-social-campaign/", mediaId: window.ANEXTVID_DATA.videos.youtube[4].id }
        ];
      }
    }

    const filterBtns = document.querySelectorAll("[data-work-filter]");
    const params = new URLSearchParams(window.location.search);
    let activeFilter = params.get("cat") || "all";

    const render = (cat) => {
      activeFilter = cat;
      filterBtns.forEach((btn) => {
        const isMatch = btn.dataset.workFilter === cat;
        btn.classList.toggle("is-active", isMatch);
        btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
      });

      const visible = cat === "all" ? projects : projects.filter((p) => p.filterKey === cat);
      ytEl.innerHTML = visible.map((p) => {
        const vidId = p.mediaId || p.id;
        const href = p.url && p.url.startsWith("/") ? `.${p.url}` : (p.url || "./work/founder-b2b-system/");
        return `
          <article class="yt-card spotlight-card" data-cat="${p.filterKey || "all"}">
            <a href="${href}" class="yt-thumb" style="display:block;text-decoration:none;">
              <img src="https://i.ytimg.com/vi/${vidId}/hqdefault.jpg" alt="${p.title}" width="480" height="360" loading="lazy" />
              <span class="yt-play" aria-hidden="true">→</span>
            </a>
            <div class="yt-meta">
              <span class="yt-cat">${p.category}</span>
              <h3>${p.title}</h3>
              ${p.brief ? `<p class="yt-brief">${p.brief}</p>` : ""}
              <div class="yt-card-actions">
                <button type="button" class="yt-action-btn yt-action-btn--play js-play-card" data-yt-id="${vidId}" data-title="${p.title}">Watch film</button>
                <a href="${href}" class="yt-action-btn yt-action-btn--case">Read case study →</a>
              </div>
            </div>
          </article>
        `;
      }).join("");

      ytEl.querySelectorAll(".js-play-card").forEach((btn) => {
        btn.addEventListener("click", () => {
          SoundFX.click();
          const card = btn.closest(".yt-card");
          const thumb = card.querySelector(".yt-thumb");
          if (window.mountTrackedYouTube) window.mountTrackedYouTube(thumb, btn.dataset.ytId, btn.dataset.title);
        });
      });

      initSpotlightAndTilt(".yt-card");
    };

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextCat = btn.dataset.workFilter || "all";
        const url = new URL(window.location.href);
        if (nextCat === "all") url.searchParams.delete("cat");
        else url.searchParams.set("cat", nextCat);
        window.history.replaceState({}, "", url.toString());
        render(nextCat);
        SoundFX.click();
      });
    });

    render(activeFilter);
  }

  // --- 3-Step Branched Project Intake Wizard ---
  function initIntakeWizard() {
    const form = document.getElementById("contact-v2");
    if (!form) return;

    const steps = Array.from(form.querySelectorAll(".wizard-step"));
    const dots = Array.from(form.querySelectorAll("[data-step-dot]"));
    if (!steps.length) return;

    let currentStep = 1;
    const pkgSelect = form.querySelector("#package");
    const timelineInput = form.querySelector("#c-timeline");
    const budgetInput = form.querySelector("#c-budget");
    const summaryEl = form.querySelector("#wizard-summary");

    const showStep = (n) => {
      currentStep = Math.max(1, Math.min(steps.length, n));
      steps.forEach((s) => {
        const idx = parseInt(s.dataset.step, 10);
        s.hidden = idx !== currentStep;
      });
      dots.forEach((d) => {
        const idx = parseInt(d.dataset.stepDot, 10);
        d.classList.toggle("is-active", idx === currentStep);
        d.classList.toggle("is-done", idx < currentStep);
      });
      if (currentStep === 3 && summaryEl) {
        const pkgLabel = pkgSelect?.options[pkgSelect.selectedIndex]?.text || "Not selected";
        const tl = timelineInput?.value || "Flexible";
        const bg = budgetInput?.value || "To scope";
        summaryEl.textContent = `${pkgLabel} • ${tl} • ${bg}`;
      }
    };

    form.querySelectorAll("[data-pkg-pick]").forEach((pill) => {
      pill.addEventListener("click", () => {
        form.querySelectorAll("[data-pkg-pick]").forEach((p) => p.classList.remove("is-selected"));
        pill.classList.add("is-selected");
        if (pkgSelect) pkgSelect.value = pill.dataset.pkgPick;
        SoundFX.click();
      });
    });

    form.querySelectorAll("[data-timeline-pick]").forEach((pill) => {
      pill.addEventListener("click", () => {
        form.querySelectorAll("[data-timeline-pick]").forEach((p) => p.classList.remove("is-selected"));
        pill.classList.add("is-selected");
        if (timelineInput) timelineInput.value = pill.dataset.timelinePick;
        SoundFX.click();
      });
    });

    form.querySelectorAll("[data-budget-pick]").forEach((pill) => {
      pill.addEventListener("click", () => {
        form.querySelectorAll("[data-budget-pick]").forEach((p) => p.classList.remove("is-selected"));
        pill.classList.add("is-selected");
        if (budgetInput) budgetInput.value = pill.dataset.budgetPick;
        SoundFX.click();
      });
    });

    form.querySelectorAll("[data-wizard-next]").forEach((btn) => {
      btn.addEventListener("click", () => {
        showStep(currentStep + 1);
        SoundFX.click();
      });
    });

    form.querySelectorAll("[data-wizard-prev]").forEach((btn) => {
      btn.addEventListener("click", () => {
        showStep(currentStep - 1);
        SoundFX.click();
      });
    });

    showStep(1);
  }

  // --- Boot ---
  window.addEventListener("DOMContentLoaded", () => {
    if (window.initMobileNav) window.initMobileNav("menu-toggle", "primary-nav");
    if (window.initKineticHero) window.initKineticHero(".js-kinetic-hero", "blur-rise");
    if (window.initHeroMediaToggle) window.initHeroMediaToggle("v2-hero-video", "hero-video-toggle");
    if (window.initPausableTicker) window.initPausableTicker("v2-ticker-track", "ticker-toggle");
    if (window.initFounderPortraitStudy) window.initFounderPortraitStudy("founder-portrait-stage");
    if (window.initContactForm) window.initContactForm("#contact-v2");

    initHeaderUtilities();
    initIntakeWizard();
    initSelectedWork();
    initSpotlightAndTilt(".step-card, .bento-card");
    initMagneticCursor();

    const feat = document.getElementById("v2-hero-feature");
    if (feat) {
      const playFeat = () => {
        if (feat.dataset.playing) return;
        feat.dataset.playing = "1";
        if (window.mountTrackedYouTube) window.mountTrackedYouTube(feat, feat.dataset.ytId, "ANEXTVID Featured Showreel");
      };
      feat.addEventListener("click", playFeat);
      feat.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); playFeat(); } });
    }

    // Terms & Privacy dialog
    const dialog = document.getElementById("legal-dialog");
    const dTitle = document.getElementById("legal-dialog-title");
    const dBody = document.getElementById("legal-dialog-body");
    const dClose = document.getElementById("legal-dialog-close");
    if (dialog && dClose) dClose.addEventListener("click", () => dialog.close());
    const termsBtn = document.getElementById("terms-open-btn");
    const privacyBtn = document.getElementById("privacy-open-btn");
    if (termsBtn && dialog && window.ANEXTVID_DATA) {
      termsBtn.addEventListener("click", () => {
        dTitle.textContent = "Terms & Conditions";
        dBody.innerHTML = window.ANEXTVID_DATA.termsHtml;
        dialog.showModal();
      });
    }
    if (privacyBtn && dialog) {
      privacyBtn.addEventListener("click", () => {
        dTitle.textContent = "Privacy & Cookieless Analytics";
        dBody.innerHTML = "<p>ANEXTVID uses privacy-first, cookieless behavioural analytics (no tracking cookies, no PII). You can opt out anytime.</p>";
        dialog.showModal();
      });
    }

    if (!reduceMotion && window.gsap && window.ScrollTrigger) {
      window.gsap.registerPlugin(window.ScrollTrigger);

      // Lenis smooth scroll synced 1:1 with GSAP ScrollTrigger
      if (typeof window.Lenis === "function") {
        const lenis = new window.Lenis({
          duration: 1.15,
          easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
          smoothWheel: true
        });
        lenis.on("scroll", window.ScrollTrigger.update);
        window.gsap.ticker.add((time) => lenis.raf(time * 1000));
        window.gsap.ticker.lagSmoothing(0);

        document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
          anchor.addEventListener("click", (e) => {
            const href = anchor.getAttribute("href");
            if (href && href.length > 1) {
              const target = document.querySelector(href);
              if (target) {
                e.preventDefault();
                lenis.scrollTo(target, { offset: -76 });
              }
            }
          });
        });
      }

      // Live SMPTE Timecode HUD driven by scroll progress
      const tcEl = document.getElementById("hero-timecode");
      if (tcEl) {
        window.addEventListener("scroll", () => {
          const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          const totalFrames = Math.floor((window.scrollY / maxScroll) * 720);
          const f = String(totalFrames % 24).padStart(2, "0");
          const s = String(Math.floor(totalFrames / 24) % 60).padStart(2, "0");
          const m = String(Math.floor(totalFrames / 1440) % 60).padStart(2, "0");
          tcEl.textContent = `00:${m}:${s}:${f} • 24FPS`;
        }, { passive: true });
      }

      if (feat) {
        window.gsap.fromTo(feat,
          { width: "92%", borderRadius: "24px", boxShadow: "0 20px 50px rgba(0, 0, 0, 0.55)" },
          { width: "100%", borderRadius: "10px", boxShadow: "0 28px 80px rgba(124, 58, 237, 0.35)", ease: "none",
            scrollTrigger: { trigger: "#hero-feature", start: "top 88%", end: "center 52%", scrub: 0.55 } }
        );
      }
      window.gsap.utils.toArray(".js-mask-heading .mask-inner").forEach((el) => {
        window.gsap.fromTo(el, { yPercent: 105, clipPath: "inset(0 0 100% 0)" }, {
          yPercent: 0, clipPath: "inset(0 0 0% 0)", duration: 0.7, ease: "power3.out",
          scrollTrigger: { trigger: el.closest("h2"), start: "top 88%", toggleActions: "play none none reverse" }
        });
      });
      const assembleItems = window.gsap.utils.toArray(".js-assemble-item");
      const drawEls = window.gsap.utils.toArray("#v2-assemble .js-draw");
      drawEls.forEach((el) => {
        if (typeof el.getTotalLength === "function") {
          const len = Math.ceil(el.getTotalLength());
          el.style.strokeDasharray = len;
          el.style.strokeDashoffset = len;
        }
      });
      if (assembleItems.length) {
        const tl = window.gsap.timeline({ scrollTrigger: { trigger: "#v2-assemble", start: "top 86%", end: "center 48%", scrub: 0.7 } });
        tl.from(assembleItems, { y: 36, opacity: 0.25, scale: 0.95, stagger: 0.08 }, 0);
        if (drawEls.length) tl.to(drawEls, { strokeDashoffset: 0, stagger: 0.015, ease: "none" }, 0.05);
      }
      window.gsap.to("#v2-progress", { scaleX: 1, ease: "none", scrollTrigger: { trigger: document.documentElement, start: "top top", end: "bottom bottom", scrub: true } });

      // Full-page Scroll Choreography: 3D perspective card entrances + footer wordmark parallax
      const stepCards = window.gsap.utils.toArray("#who-how .step-card");
      if (stepCards.length) {
        window.gsap.fromTo(stepCards,
          { y: 40, rotateX: 10, opacity: 0.35, scale: 0.96 },
          { y: 0, rotateX: 0, opacity: 1, scale: 1, stagger: 0.1, duration: 0.75, ease: "power3.out", clearProps: "transform",
            scrollTrigger: { trigger: "#who-how", start: "top 80%", toggleActions: "play none none reverse" } }
        );
      }

      const workCards = window.gsap.utils.toArray("#selected-work .yt-card");
      if (workCards.length) {
        window.gsap.fromTo(workCards,
          { y: 44, rotateX: 8, opacity: 0.3 },
          { y: 0, rotateX: 0, opacity: 1, stagger: 0.08, duration: 0.7, ease: "power3.out", clearProps: "transform",
            scrollTrigger: { trigger: "#selected-work", start: "top 82%", toggleActions: "play none none reverse" } }
        );
      }

      const faqItems = window.gsap.utils.toArray("#faq .faq-item");
      if (faqItems.length) {
        window.gsap.fromTo(faqItems,
          { x: -18, opacity: 0.45 },
          { x: 0, opacity: 1, stagger: 0.06, duration: 0.55, ease: "power2.out", clearProps: "transform",
            scrollTrigger: { trigger: "#faq", start: "top 82%", toggleActions: "play none none reverse" } }
        );
      }

      const wordmark = document.querySelector(".js-footer-wordmark");
      if (wordmark) {
        window.gsap.fromTo(wordmark,
          { yPercent: 25, letterSpacing: "0.14em", opacity: 0.25 },
          { yPercent: 0, letterSpacing: "-0.02em", opacity: 1, ease: "none",
            scrollTrigger: { trigger: "#v2-footer", start: "top 95%", end: "bottom bottom", scrub: 0.6 } }
        );
      }
    }

    // --- Tap-to-Animate: Radial Shockwave Ripple, Spring Pop & Scramble-Decode ---
    const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/•#";
    const scrambleText = (el) => {
      if (!el || el.dataset.scrambling || reduceMotion) return;
      const orig = el.textContent;
      if (!orig || orig.length > 48) return;
      el.dataset.scrambling = "1";
      let frame = 0;
      const total = 10;
      const timer = setInterval(() => {
        frame++;
        el.textContent = orig
          .split("")
          .map((ch, idx) => {
            if (ch === " ") return " ";
            if (idx < (frame / total) * orig.length) return orig[idx];
            return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
          })
          .join("");
        if (frame >= total) {
          clearInterval(timer);
          el.textContent = orig;
          delete el.dataset.scrambling;
        }
      }, 28);
    };

    const spawnTapRipple = (el, clientX, clientY) => {
      if (reduceMotion) return;
      const rect = el.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 1.4;
      const rip = document.createElement("span");
      rip.className = "av-tap-ripple";
      rip.style.width = `${size}px`;
      rip.style.height = `${size}px`;
      rip.style.left = `${(clientX ? clientX - rect.left : rect.width / 2) - size / 2}px`;
      rip.style.top = `${(clientY ? clientY - rect.top : rect.height / 2) - size / 2}px`;
      el.appendChild(rip);
      rip.addEventListener("animationend", () => rip.remove());
    };

    document.addEventListener("pointerdown", (e) => {
      const target = e.target.closest(".clarity-box, .step-card, .bento-card, .yt-card, .btn, .filter-pill, .wizard-pill, .skip-anim-btn");
      if (!target) return;
      spawnTapRipple(target, e.clientX, e.clientY);
      target.classList.remove("is-tapped");
      void target.offsetWidth;
      target.classList.add("is-tapped");

      const scrambleTarget = target.querySelector("strong, h3, .eyebrow") || (target.classList.contains("btn") ? null : target);
      if (scrambleTarget && target.matches(".clarity-box, .step-card, .bento-card")) {
        scrambleText(scrambleTarget);
      }
      SoundFX.click();
    });

    // Magnetic Pull on Primary CTAs & Skip Animation Pill
    if (!reduceMotion && !coarsePointer) {
      document.querySelectorAll(".btn-neon, .skip-anim-btn").forEach((btn) => {
        btn.addEventListener("pointermove", (e) => {
          const rect = btn.getBoundingClientRect();
          const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.18;
          const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.22;
          btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        });
        btn.addEventListener("pointerleave", () => {
          btn.style.transform = "";
        });
      });
    }
  });
})();
