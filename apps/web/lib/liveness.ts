export async function isApiLive(): Promise<boolean> {
  try {
    const origin = process.env.TRACEOPS_API_BASE_URL ?? "http://127.0.0.1:8000";
    const response = await fetch(new URL("/healthz", origin), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(1500),
    });

    if (!response.ok) return false;

    const body: unknown = await response.json();
    return typeof body === "object" && body !== null && "status" in body && body.status === "ok";
  } catch {
    return false;
  }
}
