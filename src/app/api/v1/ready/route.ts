import { config } from "@/server/config";
import { requestScope } from "@/server/platform/scope";


export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await requestScope();
    // Each throws when missing or invalid.
    void [config.numberScope, config.sessionSecret];
    return Response.json({ ok: true }, { headers });
  } catch {
    return Response.json({ ok: false, requestId: crypto.randomUUID() }, { status: 503, headers });
  }
}
