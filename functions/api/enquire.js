// Cloudflare Pages Function: POST /api/enquire
// Server-held secrets required in Cloudflare Pages Settings -> Environment Variables:
//   RESEND_API_KEY (required for confirmed email delivery; free tier: 3,000/mo, 100/day)
//   ENQUIRY_FROM   (optional, defaults to "ANEXTVID Website <onboarding@resend.dev>")
//   ENQUIRY_TO     (optional, defaults to "Anextvid@gmail.com")
//   TURNSTILE_SECRET (optional Cloudflare Turnstile secret)

export async function onRequestPost(context) {
  const { request, env } = context;
  const requestId = crypto.randomUUID();

  const json = (data, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });

  // Origin allowlist check for browser requests
  const isAllowedHost = (host) =>
    host === "anextvid.com" ||
    host === "www.anextvid.com" ||
    host === "studio.anextvid.com" ||
    host === "preview.anextpost.com" ||
    host === "studio.anextpost.com" ||
    host.endsWith(".pages.dev") ||
    host === "localhost" ||
    host === "127.0.0.1";

  const origin = request.headers.get("Origin");
  if (origin) {
    try {
      const originHost = new URL(origin).hostname.toLowerCase();
      if (!isAllowedHost(originHost)) {
        return json({ ok: false, error: "Origin not allowed.", requestId }, 403);
      }
    } catch {
      return json({ ok: false, error: "Invalid Origin header.", requestId }, 403);
    }
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON payload.", requestId }, 400);
  }

  // Honeypot spam trap
  if (body._gotcha && String(body._gotcha).trim() !== "") {
    return json({ ok: true, confirmed: true, spamFiltered: true }, 200);
  }

  const cleanLine = (val, maxLen) =>
    String(val || "").replace(/[\r\n]+/g, " ").trim().slice(0, maxLen);

  const name = cleanLine(body.name, 120);
  const email = cleanLine(body.email, 180);
  const service = cleanLine(body.service || body.package || "General Inquiry", 120) || "General Inquiry";
  const timeline = cleanLine(body.timeline || "Not specified", 80) || "Not specified";
  const message = String(body.message || "").trim();

  if (name.length < 2 || name.length > 120) {
    return json({ ok: false, error: "Please enter your name.", requestId }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180) {
    return json({ ok: false, error: "Please enter a valid email address.", requestId }, 400);
  }
  if (message.length < 5 || message.length > 4000) {
    return json({ ok: false, error: "Please share a short note about what you are working on.", requestId }, 400);
  }

  // Optional Turnstile verification
  if (env.TURNSTILE_SECRET) {
    const token = String(body.turnstileToken || "").trim();
    if (!token) {
      return json({ ok: false, error: "Verification check missing.", requestId }, 400);
    }
    try {
      const verifyParams = new URLSearchParams({
        secret: env.TURNSTILE_SECRET,
        response: token
      });
      const remoteIp = request.headers.get("CF-Connecting-IP");
      if (remoteIp) verifyParams.set("remoteip", remoteIp);

      const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: verifyParams
      });
      if (!verifyRes.ok) {
        console.error("[enquire] Turnstile siteverify HTTP error", { requestId, status: verifyRes.status });
        return json({ ok: false, error: "Verification service unavailable. Please try again.", requestId }, 502);
      }
      const verifyData = await verifyRes.json();
      if (!verifyData.success) {
        console.warn("[enquire] Turnstile verification failed", { requestId, codes: verifyData["error-codes"] || [] });
        return json({ ok: false, error: "Verification failed. Please try again.", requestId }, 400);
      }
    } catch (err) {
      console.error("[enquire] Turnstile siteverify exception", { requestId, message: err?.message });
      return json({ ok: false, error: "Verification service unavailable. Please try again.", requestId }, 502);
    }
  }

  if (!env.RESEND_API_KEY) {
    console.warn("[enquire] RESEND_API_KEY not configured", { requestId });
    return json({ ok: false, error: "Email delivery not configured yet.", fallback: true, requestId }, 503);
  }

  const rawAttr = body.attribution && typeof body.attribution === "object" ? body.attribution : body;
  const attribution = {
    landing_page: cleanLine(rawAttr.landing_page || body.landing_page || "/", 200) || "/",
    source_channel: cleanLine(rawAttr.source_channel || body.source_channel || "", 60),
    utm_source: cleanLine(rawAttr.utm_source || body.utm_source || "", 100),
    utm_medium: cleanLine(rawAttr.utm_medium || body.utm_medium || "", 100),
    utm_campaign: cleanLine(rawAttr.utm_campaign || body.utm_campaign || "", 100),
    utm_content: cleanLine(rawAttr.utm_content || body.utm_content || "", 100),
    referrer: cleanLine(rawAttr.referrer || body.referrer || "", 300)
  };

  const refLower = attribution.referrer.toLowerCase();
  const isLinkedInRef = refLower.includes("linkedin.com") || refLower.includes("lnkd.in");
  const sourceSummary =
    attribution.utm_source ||
    attribution.source_channel ||
    (isLinkedInRef ? "linkedin (referrer)" : attribution.referrer || "(direct)");

  const textBody = [
    `New ANEXTVID Project Enquiry`,
    `----------------------------`,
    `Name: ${name}`,
    `Email: ${email}`,
    `Service: ${service}`,
    `Timeline: ${timeline}`,
    ``,
    `Project Details:`,
    message,
    ``,
    `Attribution:`,
    `Source: ${sourceSummary}`,
    `Landing Page: ${attribution.landing_page}`,
    `Referrer: ${attribution.referrer || "-"}`,
    `UTM Source: ${attribution.utm_source || "-"}`,
    `UTM Medium: ${attribution.utm_medium || "-"}`,
    `UTM Campaign: ${attribution.utm_campaign || "-"}`,
    `UTM Content: ${attribution.utm_content || "-"}`
  ].join("\n");

  let resendRes;
  try {
    resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.ENQUIRY_FROM || "ANEXTVID Website <onboarding@resend.dev>",
        to: [(env.ENQUIRY_TO || "anextvid@gmail.com").toLowerCase()],
        reply_to: email,
        subject: `ANEXTVID Enquiry: ${service} — ${name}`,
        text: `${textBody}\n\nRequest ID: ${requestId}`
      })
    });
  } catch (err) {
    console.error("[enquire] Resend fetch exception", { requestId, message: err?.message });
    return json({ ok: false, error: "Upstream email provider error.", fallback: true, requestId }, 502);
  }

  if (!resendRes.ok) {
    const errText = await resendRes.text().catch(() => "");
    console.error("[enquire] Resend API error", {
      requestId,
      status: resendRes.status,
      detail: errText.slice(0, 500)
    });
    return json({ ok: false, error: "Upstream email provider error.", fallback: true, requestId }, 502);
  }

  const resendData = await resendRes.json().catch(() => ({}));

  // Best-effort client confirmation auto-reply (does not fail the enquiry if skipped/rejected)
  let clientConfirmationSent = false;
  if (env.RESEND_SEND_CONFIRMATION !== "false") {
    try {
      const confirmRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: env.ENQUIRY_FROM || "ANEXTVID <onboarding@resend.dev>",
          to: [email],
          reply_to: (env.ENQUIRY_TO || "anextvid@gmail.com").toLowerCase(),
          subject: `We received your ANEXTVID brief (${service})`,
          text: [
            `Hi ${name},`,
            ``,
            `Thanks for reaching out to ANEXTVID. We've received your project brief for ${service} (timeline: ${timeline}).`,
            ``,
            `Jahronimo will review your note and reply within 1 working day with clear next steps and scoping call times.`,
            ``,
            `Reference: ${requestId}`,
            `— ANEXTVID (London & Brighton)`
          ].join("\n")
        })
      });
      clientConfirmationSent = confirmRes.ok;
    } catch (err) {
      console.warn("[enquire] Client confirmation email failed", { requestId, message: err?.message });
    }
  }

  return json({ ok: true, confirmed: true, clientConfirmationSent, id: resendData.id || null, requestId }, 200);
}
