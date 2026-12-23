import { isApiLive } from "../../../lib/liveness";

export async function GET() {
  return Response.json({ reachable: await isApiLive() }, { headers: { "Cache-Control": "no-store" } });
}
