// Privacy-safe, zero-PII behavioural analytics for ANEXTVID
// Supports first-party /api/track beacons, optional PostHog (cookieless), and local debug buffer.
(function () {
  const OPTOUT_KEY = "anextvid_analytics_optout";
  const SESSION_ID_KEY = "anextvid_sid";
  const SESSION_ATTR_KEY = "anextvid_attr";
  const FIRST_ATTR_KEY = "anextvid_first_attr";
  const HERO_META_KEY = "anextvid_hero_meta";
  const FIRST_ATTR_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  const PII_KEYS = ["name", "email", "phone", "message", "ip", "user_agent"];

  window.__anextvidEvents = window.__anextvidEvents || [];
  let posthogFlushedIndex = 0;

  function isOptedOut() {
    try {
      if (navigator.doNotTrack === "1" || window.doNotTrack === "1") return true;
      return localStorage.getItem(OPTOUT_KEY) === "1";
    } catch {
      return false;
    }
  }

  function getSessionId() {
    try {
      let sid = sessionStorage.getItem(SESSION_ID_KEY);
      if (!sid) {
        sid = typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : "s_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
        sessionStorage.setItem(SESSION_ID_KEY, sid);
      }
      return sid;
    } catch {
      return "anon";
    }
  }

  function getExternalReferrer() {
    try {
      if (!document.referrer) return "";
      const refUrl = new URL(document.referrer);
      if (refUrl.hostname === window.location.hostname) return "";
      return document.referrer;
    } catch {
      return "";
    }
  }

  function isLinkedInReferrer(ref) {
    if (!ref) return false;
    try {
      const host = new URL(ref).hostname.toLowerCase();
      return host === "lnkd.in" || host === "linkedin.com" || host.endsWith(".linkedin.com");
    } catch {
      return false;
    }
  }

  function classifySourceChannel(utmSource, liFatId, initialReferrer) {
    const src = String(utmSource || "").trim().toLowerCase();
    if (src === "linkedin" || liFatId || isLinkedInReferrer(initialReferrer)) return "linkedin";
    if (src) return src;
    if (initialReferrer) return "referral";
    return "direct";
  }

  function getAttribution() {
    const params = new URLSearchParams(window.location.search);
    const current = {
      utm_source: params.get("utm_source") || "",
      utm_medium: params.get("utm_medium") || "",
      utm_campaign: params.get("utm_campaign") || "",
      utm_content: params.get("utm_content") || "",
      utm_term: params.get("utm_term") || "",
      li_fat_id: params.get("li_fat_id") || "",
      gclid: params.get("gclid") || ""
    };

    const extRef = getExternalReferrer();
    let sessionAttr = {
      landing_page: window.location.pathname,
      initial_referrer: extRef,
      ...current
    };

    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_ATTR_KEY) || "{}");
      sessionAttr = {
        landing_page: saved.landing_page || window.location.pathname,
        initial_referrer: saved.initial_referrer || extRef || "",
        utm_source: current.utm_source || saved.utm_source || "",
        utm_medium: current.utm_medium || saved.utm_medium || "",
        utm_campaign: current.utm_campaign || saved.utm_campaign || "",
        utm_content: current.utm_content || saved.utm_content || "",
        utm_term: current.utm_term || saved.utm_term || "",
        li_fat_id: current.li_fat_id || saved.li_fat_id || "",
        gclid: current.gclid || saved.gclid || ""
      };
      sessionAttr.source_channel = classifySourceChannel(
        sessionAttr.utm_source,
        sessionAttr.li_fat_id,
        sessionAttr.initial_referrer
      );
      sessionStorage.setItem(SESSION_ATTR_KEY, JSON.stringify(sessionAttr));
    } catch {
      sessionAttr.source_channel = classifySourceChannel(
        sessionAttr.utm_source,
        sessionAttr.li_fat_id,
        sessionAttr.initial_referrer
      );
    }

    let firstAttr = {};
    if (!isOptedOut()) {
      try {
        const storedFirst = JSON.parse(localStorage.getItem(FIRST_ATTR_KEY) || "null");
        if (storedFirst && storedFirst.expires_at > Date.now()) {
          firstAttr = storedFirst;
        } else {
          const hasCampaign = Boolean(
            sessionAttr.utm_source || sessionAttr.utm_campaign || sessionAttr.li_fat_id || sessionAttr.gclid || sessionAttr.initial_referrer
          );
          const seed = {
            first_landing_page: sessionAttr.landing_page,
            first_utm_source: sessionAttr.utm_source || (sessionAttr.source_channel === "linkedin" ? "linkedin" : (hasCampaign ? "" : "direct")),
            first_utm_campaign: sessionAttr.utm_campaign || "",
            expires_at: Date.now() + FIRST_ATTR_TTL_MS
          };
          localStorage.setItem(FIRST_ATTR_KEY, JSON.stringify(seed));
          firstAttr = seed;
        }
      } catch {}
    }

    return {
      ...sessionAttr,
      first_landing_page: firstAttr.first_landing_page || sessionAttr.landing_page,
      first_utm_source: firstAttr.first_utm_source || sessionAttr.utm_source || "",
      first_utm_campaign: firstAttr.first_utm_campaign || sessionAttr.utm_campaign || ""
    };
  }

  function getHeroMeta() {
    try {
      return JSON.parse(sessionStorage.getItem(HERO_META_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function stripPii(obj) {
    const clean = { ...obj };
    for (const key of PII_KEYS) delete clean[key];
    return clean;
  }

  function sendFirstPartyBeacon(payload) {
    const cfg = window.ANEXTVID_CONFIG || {};
    if (cfg.disableFirstPartyTrack) return;
    const body = JSON.stringify(payload);
    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon("/api/track", blob)) return;
      }
      fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true
      }).catch(() => {});
    } catch {}
  }

  function decorateWhatsAppLinks() {
    const attr = getAttribution();
    const refTag = `Hi ANEXTVID — enquiring from ${attr.landing_page} (${attr.utm_source || "direct"})`;
    document.querySelectorAll('a[href*="wa.me/"]').forEach((link) => {
      const href = link.getAttribute("href") || "";
      if (!href || href.includes("text=")) return;
      const sep = href.includes("?") ? "&" : "?";
      link.setAttribute("href", `${href}${sep}text=${encodeURIComponent(refTag)}`);
    });
  }

  window.ANEXTVID_ANALYTICS = {
    getAttribution,
    getSessionId,
    isOptedOut,
    decorateWhatsAppLinks,
    buildShareUrl(path, campaign, source) {
      const base = "https://anextvid.com";
      const target = String(path || window.location.pathname || "/");
      const url = new URL(target, base);
      const src = String(source || "linkedin").trim().toLowerCase() || "linkedin";
      url.searchParams.set("utm_source", src);
      url.searchParams.set("utm_medium", "social");
      url.searchParams.set("utm_campaign", String(campaign || "organic_post").trim() || "organic_post");
      return url.toString();
    },
    setOptOut(val) {
      try {
        if (val) {
          localStorage.setItem(OPTOUT_KEY, "1");
          localStorage.removeItem(FIRST_ATTR_KEY);
          sessionStorage.removeItem(SESSION_ATTR_KEY);
          sessionStorage.removeItem(SESSION_ID_KEY);
          sessionStorage.removeItem(HERO_META_KEY);
        } else {
          localStorage.removeItem(OPTOUT_KEY);
        }
      } catch {}
    },
    trackHeroVariant(meta) {
      if (!meta || typeof meta !== "object") return;
      const normalized = {
        hero_phrase_index: Number.isFinite(meta.phraseIndex) ? meta.phraseIndex : undefined,
        hero_anim_variant: meta.variant || ""
      };
      try {
        sessionStorage.setItem(HERO_META_KEY, JSON.stringify(normalized));
      } catch {}
      this.track("hero_impression", normalized);
    },
    track(eventName, props = {}) {
      if (isOptedOut()) return;
      const clean = stripPii(props);
      const attr = getAttribution();
      const heroMeta = getHeroMeta();

      const payload = {
        event: String(eventName || "custom_event").slice(0, 64),
        session_id: getSessionId(),
        path: window.location.pathname,
        referrer: document.referrer || "",
        landing_page: attr.landing_page,
        initial_referrer: attr.initial_referrer,
        source_channel: attr.source_channel,
        utm_source: attr.utm_source,
        utm_medium: attr.utm_medium,
        utm_campaign: attr.utm_campaign,
        utm_content: attr.utm_content,
        utm_term: attr.utm_term,
        first_utm_source: attr.first_utm_source,
        first_utm_campaign: attr.first_utm_campaign,
        ...heroMeta,
        ...clean,
        ts: Date.now()
      };

      window.__anextvidEvents.push(payload);
      sendFirstPartyBeacon(payload);

      if (window.posthog && typeof window.posthog.capture === "function") {
        window.posthog.capture(payload.event, payload);
        posthogFlushedIndex = window.__anextvidEvents.length;
      }
    }
  };

  // Optional PostHog init if key is provided in window.ANEXTVID_CONFIG
  const cfg = window.ANEXTVID_CONFIG || {};
  if (!isOptedOut() && cfg.posthogKey) {
    const s = document.createElement("script");
    s.async = true;
    s.src = (cfg.posthogHost || "https://eu.i.posthog.com") + "/static/array.js";
    s.onload = () => {
      if (window.posthog) {
        window.posthog.init(cfg.posthogKey, {
          api_host: cfg.posthogHost || "https://eu.i.posthog.com",
          persistence: "sessionStorage",
          autocapture: false,
          capture_pageview: false,
          disable_session_recording: true
        });
        window.ANEXTVID_ANALYTICS.track("$pageview");
        // Flush any events captured before PostHog finished loading
        const pending = window.__anextvidEvents.slice(posthogFlushedIndex);
        pending.forEach((ev) => {
          if (ev.event !== "$pageview") window.posthog.capture(ev.event, ev);
        });
        posthogFlushedIndex = window.__anextvidEvents.length;
      }
    };
    document.head.appendChild(s);
  } else {
    window.addEventListener("DOMContentLoaded", () => {
      window.ANEXTVID_ANALYTICS.track("$pageview");
    });
  }

  // On DOMContentLoaded: decorate WhatsApp links, fire linkedin_landing once per session, and capture kinetic hero variant
  window.addEventListener("DOMContentLoaded", () => {
    decorateWhatsAppLinks();
    try {
      const attr = getAttribution();
      if (attr.source_channel === "linkedin" && !sessionStorage.getItem("anextvid_li_landed")) {
        sessionStorage.setItem("anextvid_li_landed", "1");
        window.ANEXTVID_ANALYTICS.track("linkedin_landing", {
          landing_page: attr.landing_page,
          initial_referrer: attr.initial_referrer,
          utm_campaign: attr.utm_campaign
        });
      }
    } catch {}
    setTimeout(() => {
      const heroEl = document.querySelector(".js-kinetic-hero");
      if (!heroEl) return;
      try {
        const idx = parseInt(localStorage.getItem("anextvid_hero_idx") || "0", 10);
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const params = new URLSearchParams(window.location.search);
        const variant = reduceMotion || !window.gsap ? "reduced" : (params.get("anim") || "blur-rise");
        window.ANEXTVID_ANALYTICS.trackHeroVariant({
          phraseIndex: Number.isFinite(idx) ? idx : 0,
          variant
        });
      } catch {}
    }, 0);
  });

  // Active time on page (excludes background tabs)
  let visibleStart = document.visibilityState === "visible" ? performance.now() : null;
  let activeMs = 0;
  let maxScrollPct = 0;

  function updateScroll() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    if (max > 0) {
      const pct = Math.min(100, Math.round((window.scrollY / max) * 100));
      if (pct > maxScrollPct) maxScrollPct = pct;
    }
  }
  window.addEventListener("scroll", updateScroll, { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && visibleStart !== null) {
      activeMs += performance.now() - visibleStart;
      visibleStart = null;
    } else if (document.visibilityState === "visible" && visibleStart === null) {
      visibleStart = performance.now();
    }
  });

  window.addEventListener("pagehide", () => {
    if (visibleStart !== null) {
      activeMs += performance.now() - visibleStart;
      visibleStart = null;
    }
    window.ANEXTVID_ANALYTICS.track("page_active_time", {
      active_seconds: Math.round(activeMs / 1000),
      max_scroll_pct: maxScrollPct
    });
  });

  // Attribute-first CTA click tracking (honors data-track-cta, falls back to channel/legacy text)
  document.addEventListener("click", (e) => {
    const el = e.target.closest("a, button, [data-track-cta]");
    if (!el) return;
    if (el.tagName === "BUTTON" && el.type === "submit" && el.closest("form")) return;

    const ctaId = el.getAttribute("data-track-cta") || "";
    const href = el.getAttribute("href") || "";
    const text = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 80);

    if (href.startsWith("mailto:")) {
      window.ANEXTVID_ANALYTICS.track("cta_click", {
        cta_id: ctaId || "email_link",
        cta_label: "email",
        target: "mailto"
      });
    } else if (href.includes("wa.me/")) {
      window.ANEXTVID_ANALYTICS.track("cta_click", {
        cta_id: ctaId || "whatsapp_link",
        cta_label: "whatsapp",
        target: "whatsapp"
      });
    } else if (ctaId) {
      window.ANEXTVID_ANALYTICS.track("cta_click", {
        cta_id: ctaId,
        cta_label: text || ctaId,
        target: href || "action"
      });
    } else if (
      el.classList.contains("js-showreel-v2") ||
      el.classList.contains("js-play-card") ||
      text === "See the work" ||
      text === "See Selected Work" ||
      text === "Talk through a project" ||
      text === "Watch the showreel"
    ) {
      window.ANEXTVID_ANALYTICS.track("cta_click", {
        cta_id: "legacy_cta",
        cta_label: text,
        target: href || "modal"
      });
    }
  });

  // Form validation failure tracking (captures native/HTML5 or custom invalid events without PII)
  document.addEventListener("invalid", (e) => {
    const field = e.target;
    if (!field || !field.form) return;
    window.ANEXTVID_ANALYTICS.track("form_validation_error", {
      form_id: field.form.id || "contact",
      field_name: field.getAttribute("name") || field.id || "unknown"
    });
  }, true);

  // Deduplicated Video Milestone Tracker (ignores seek-jumps & replays)
  window.createVideoMilestoneTracker = function (videoId, playerType, context) {
    const reached = new Set();
    let watchedSeconds = 0;
    let lastTime = 0;

    const emit = (milestone) => {
      if (reached.has(milestone)) return;
      reached.add(milestone);
      window.ANEXTVID_ANALYTICS.track("video_milestone", {
        video_id: videoId,
        player_type: playerType,
        video_context: context || "",
        milestone,
        watch_seconds: Math.round(watchedSeconds)
      });
    };

    return {
      onPlay() {
        emit("start");
      },
      onPause(currentTime, duration) {
        if (!duration || duration <= 0) return;
        const pct = Math.min(100, Math.round((currentTime / duration) * 100));
        window.ANEXTVID_ANALYTICS.track("video_pause", {
          video_id: videoId,
          player_type: playerType,
          video_context: context || "",
          position_pct: pct,
          watch_seconds: Math.round(watchedSeconds)
        });
      },
      onComplete(duration) {
        if (duration && duration > 0 && watchedSeconds >= duration * 0.5) {
          emit("complete");
        }
      },
      onProgress(currentTime, duration) {
        if (!duration || duration <= 0) return;
        const delta = currentTime - lastTime;
        // Only accumulate watch time on normal forward playback (0 < delta <= 2.0s), ignore seek jumps
        if (delta > 0 && delta <= 2.0) {
          watchedSeconds += delta;
        }
        lastTime = currentTime;

        const pct = (currentTime / duration) * 100;
        const watchPct = (watchedSeconds / duration) * 100;
        // Require actual watched time >= milestone threshold so seeking to 90% doesn't fake 25/50/75
        [25, 50, 75, 95].forEach((m) => {
          const label = m === 95 ? "complete" : String(m);
          if (pct >= m && watchPct >= m * 0.7) {
            emit(label);
          }
        });
      }
    };
  };
})();
