// Cloudflare Pages Function: GET /api/health
export async function onRequestGet(context) {
  const { env } = context;
  return new Response(
    JSON.stringify({
      ok: true,
      service: "anextvid-site",
      timestamp: new Date().toISOString(),
      emailConfigured: Boolean(env.RESEND_API_KEY),
      turnstileConfigured: Boolean(env.TURNSTILE_SECRET)
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      }
    }
  );
}
