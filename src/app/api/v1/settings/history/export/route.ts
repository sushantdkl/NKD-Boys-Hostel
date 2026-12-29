import { requirePermission } from "@/server/auth";
import { toFailure } from "@/server/result";
import { exportSettings } from "@/server/settings/service";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const session = await requirePermission("users.audit.view");
    const at = new URL(request.url).searchParams.get("at") || null;
    const csv = await exportSettings(session, at);
    return new Response(csv, {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="settings-${at ? "as-of" : "history"}.csv"`,
      },
    });
  } catch (error) {
    const { body, status } = toFailure(error);
    return Response.json(body, { status, headers });
  }
}
