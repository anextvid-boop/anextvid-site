const API_SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cache-Control": "no-store"
};

export async function onRequest(context) {
  const response = await context.next();
  const url = new URL(context.request.url);
  const isPagesDev = url.hostname.endsWith(".pages.dev");
  const isApi = url.pathname.startsWith("/api/");

  if (!isPagesDev && !isApi) {
    return response;
  }

  const body = response.status === 204 || response.status === 304 ? null : response.body;
  const res = new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers
  });

  if (isPagesDev) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  if (isApi) {
    for (const [key, value] of Object.entries(API_SECURITY_HEADERS)) {
      if (!res.headers.has(key)) {
        res.headers.set(key, value);
      }
    }
  }

  return res;
}
