export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ mode: process.env.TRACEOPS_DATA_MODE === "demo" ? "demo" : "live" }, {
    headers: { "Cache-Control": "no-store" },
  });
}
