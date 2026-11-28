import { getEnv } from "./bindings";
import type { Store } from "./store";
import type { Site, WebhookEventMessage } from "./types";

/**
 * Outbound event webhooks (v1.3.0). When a site has an events webhook
 * URL, lifecycle events are delivered there as JSON, signed with the
 * site's webhook secret (HMAC-SHA256, hex) in the
 * `X-PushKit-Signature` header so receivers can verify authenticity.
 * Delivery rides the existing queue (no extra Cloudflare resource);
 * without a queue binding it degrades to a best-effort direct POST.
 */

type EventName = WebhookEventMessage["event"];

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function dispatchEvent(
  store: Store,
  site: Site,
  event: EventName,
  data: Record<string, unknown>,
): Promise<void> {
  if (!site.events_webhook_url) return;
  const message: WebhookEventMessage = { kind: "event", siteId: site.id, event, data };
  try {
    const env = await getEnv();
    if (env.PUSH_QUEUE) {
      await env.PUSH_QUEUE.send(message);
    } else {
      await deliverEventWebhook(store, message);
    }
  } catch {
    // Event delivery is best-effort; it must never break the main flow.
  }
}

export async function deliverEventWebhook(store: Store, message: WebhookEventMessage): Promise<void> {
  const site = await store.getSite(message.siteId);
  if (!site?.events_webhook_url) return;
  const body = JSON.stringify({
    event: message.event,
    siteId: message.siteId,
    occurredAt: new Date().toISOString(),
    data: message.data,
  });
  const signature = await hmacSha256Hex(site.webhook_secret, body);
  await fetch(site.events_webhook_url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-PushKit-Event": message.event,
      "X-PushKit-Signature": signature,
    },
    body,
  });
}
