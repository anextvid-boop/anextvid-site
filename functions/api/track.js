// Cloudflare Pages Function: POST /api/track
// Lightweight, zero-PII first-party event telemetry endpoint.
// Optional env vars in Cloudflare Pages Settings -> Environment Variables:
//   POSTHOG_PROJECT_API_KEY (optional; forwards events server-side to PostHog)
//   POSTHOG_HOST            (optional; defaults to "https://eu.i.posthog.com")

const ALLOWED_EVENTS = new Set([
  "$pageview",
  "hero_impression",
  "linkedin_landing",
  "share_open",
  "share_click",
  "cta_click",
  "video_milestone",
  "video_pause",
  "form_start",
  "form_accepted",
  "form_confirmed",
  "form_error",
  "form_validation_error",
  "page_active_time"
]);

const PII_KEYS = new Set([
  "name",
  "email",
  "phone",
  "message",
  "ip",
  "user_agent",
  "cookie",
  "authorization"
]);

const MAX_BODY_BYTES = 8192;

export async function onRequestPost(context) {
  const { request, env } = context;

  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength > MAX_BODY_BYTES) {
    return new Response(null, { status: 413 });
  }

  let rawText;
  try {
    rawText = await request.text();
  } catch {
    return new Response(null, { status: 400 });
  }

  if (!rawText || rawText.length > MAX_BODY_BYTES) {
    return new Response(null, { status: rawText ? 413 : 400 });
  }

  let body;
  try {
    body = JSON.parse(rawText);
  } catch {
    return new Response(null, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return new Response(null, { status: 400 });
  }

  const eventName = String(body.event || "").trim();
  if (!ALLOWED_EVENTS.has(eventName)) {
    return new Response(null, { status: 400 });
  }

  // Strip any accidental PII keys
  const cleanProps = {};
  for (const [k, v] of Object.entries(body)) {
    if (k === "event" || PII_KEYS.has(k.toLowerCase())) continue;
    if (typeof v === "string") {
      cleanProps[k] = v.slice(0, 300);
    } else if (typeof v === "number" || typeof v === "boolean") {
      cleanProps[k] = v;
    }
  }

  const cf = request.cf || {};
  const telemetry = {
    event: eventName,
    session_id: String(cleanProps.session_id || "anon").slice(0, 64),
    path: String(cleanProps.path || "/").slice(0, 200),
    country: cf.country || "",
    city: cf.city || "",
    props: cleanProps,
    received_at: new Date().toISOString()
  };

  // Structured zero-PII log visible in Cloudflare Pages Functions Logs / Logpush
  console.log(JSON.stringify(telemetry));

  // Optional non-blocking server-side forwarding to PostHog (bypasses client ad blockers)
  if (env.POSTHOG_PROJECT_API_KEY) {
    const host = (env.POSTHOG_HOST || "https://eu.i.posthog.com").replace(/\/+$/, "");
    const forward = fetch(`${host}/capture/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: env.POSTHOG_PROJECT_API_KEY,
        event: eventName,
        distinct_id: telemetry.session_id,
        properties: {
          ...cleanProps,
          $geoip_country_code: cf.country || undefined,
          $geoip_city_name: cf.city || undefined,
          $ip: null
        }
      })
    }).catch((err) => {
      console.error("PostHog forward failed:", err?.message || err);
    });
    if (typeof context.waitUntil === "function") {
      context.waitUntil(forward);
    }
  }

  return new Response(null, { status: 204 });
}
