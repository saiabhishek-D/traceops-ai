export const dynamic = "force-dynamic";

const seconds = 1000;
const headers = { "Cache-Control": "no-store" };

export async function GET() {
  // Opt-in, single scheduled drill. Once its window ends it stays unavailable.
  const start = Date.parse(process.env.TRACEOPS_RELEASE_FIXTURE_START ?? "");
  const elapsed = (Date.now() - start) / seconds;
  if (!Number.isFinite(start) || elapsed < -150 || elapsed >= 360) {
    return new Response(null, { status: 404, headers });
  }

  if (elapsed >= 0 && elapsed < 58) {
    await new Promise<void>((resolve) => setTimeout(resolve, 1450));
    return Response.json({ scenario: "controlled latency spike" }, { headers });
  }
  if (elapsed >= 58 && elapsed < 140) {
    return Response.json({ scenario: "controlled availability failure" }, { status: 500, headers });
  }
  return Response.json({ scenario: "controlled healthy response" }, { headers });
}
