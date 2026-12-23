import type { NextRequest } from "next/server";

const allowed: Record<string, RegExp> = {
  GET: /^(workspace|telemetry|auth\/me)$/,
  POST: /^(auth\/(login|register|logout)|monitors(?:\/[1-9]\d{0,17}\/check)?|alerts\/read)$/,
  PUT: /^monitors\/[1-9]\d{0,17}$/,
  PATCH: /^incidents\/[1-9]\d{0,17}$/,
  DELETE: /^monitors\/[1-9]\d{0,17}$/,
};

async function relay(request: NextRequest, context: { params: Promise<{ segments: string[] }> }) {
  const path = (await context.params).segments.join("/");
  if (!allowed[request.method]?.test(path)) {
    return Response.json({ error: { message: "Endpoint not found" } }, { status: 404 });
  }

  let body: Uint8Array<ArrayBuffer> | undefined;
  if (request.body && request.method !== "GET") {
    const reader = request.body.getReader();
    const buffer = new Uint8Array(8192);
    let length = 0;
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      if (length + next.value.length > buffer.length) {
        await reader.cancel();
        return Response.json({ error: { message: "Request is too large" } }, { status: 413 });
      }
      buffer.set(next.value, length);
      length += next.value.length;
    }
    body = buffer.slice(0, length);
  }

  try {
    const origin = process.env.TRACEOPS_API_BASE_URL ?? "http://127.0.0.1:8000";
    const upstream = new URL("/v1/" + path, origin);
    const range = request.nextUrl.searchParams.get("range");
    if (path === "telemetry" && range) upstream.searchParams.set("range", range);
    const headers = new Headers({ accept: "application/json" });
    if (body?.length) headers.set("content-type", "application/json");
    const requestOrigin = request.headers.get("origin");
    if (requestOrigin) headers.set("origin", requestOrigin);
    const session = request.cookies.get("traceops_session")?.value;
    if (session && /^[A-Za-z0-9_-]{43}$/.test(session)) headers.set("cookie", "traceops_session=" + session);
    const response = await fetch(upstream, {
      method: request.method, headers, body: body?.length ? body : undefined,
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
    });
    const output = new Headers({ "cache-control": "no-store", "content-type": "application/json" });
    const cookie = response.headers.get("set-cookie");
    if (cookie && (path === "auth/login" || path === "auth/register" || path === "auth/logout")) output.set("set-cookie", cookie);
    const retry = response.headers.get("retry-after");
    if (retry) output.set("retry-after", retry);
    return new Response(response.status === 204 ? null : response.body, { status: response.status, headers: output });
  } catch {
    return Response.json({ error: { message: "The control API is unavailable" } }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

export { relay as GET, relay as POST, relay as PUT, relay as PATCH, relay as DELETE };
