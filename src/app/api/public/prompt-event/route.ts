import { corsHeaders, corsPreflight } from "@/lib/api";
import { clientIp, jsonError, originMatchesDomain, rateLimit } from "@/lib/security";
import { getStore } from "@/lib/store";

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

/**
 * POST /api/public/prompt-event — opt-in funnel telemetry from sdk.js.
 * Body: { siteId, event: "shown" | "dismissed" }. Counted into the
 * site's daily stats (batched counters, no per-event rows). The
 * "subscribed" side of the funnel is daily_stats.new_subscribers.
 */
export async function POST(request: Request) {
  if (!rateLimit(`prompt-event:${clientIp(request)}`, 60, 60_000)) {
    return jsonError("Rate limit exceeded", 429);
  }
  let body: { siteId?: string; event?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  if (!body.siteId || (body.event !== "shown" && body.event !== "dismissed")) {
    return jsonError("siteId and event (shown|dismissed) required", 400);
  }
  const store = await getStore();
  const site = await store.getSite(body.siteId);
  if (!site) return jsonError("Site not found", 404);
  if (!originMatchesDomain(request, site.domain)) {
    return jsonError("Origin does not match site domain", 403);
  }
  await store.bumpDaily(site.id, body.event === "shown" ? { promptShown: 1 } : { promptDismissed: 1 });
  return Response.json({ ok: true }, { headers: corsHeaders(request.headers.get("origin")) });
}
