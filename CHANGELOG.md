# Changelog

All notable changes to PushKit are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [Semantic Versioning](https://semver.org/).
Every release gets an entry in this file in the same commit that ships it.

## [Unreleased]

## [1.3.0] — 2026-11-29

The Webpushr gap-analysis release (see `docs/WEBPUSHR-GAP-ANALYSIS.md`).
Two requested exclusions: no WordPress plugin work, and no
recent-notifications inbox — the bell stays subscribe + preferences.

### Added
- **Page-view trigger** for the widget card: open after N page views
  (owner-set per site), taking priority over the scroll and delay
  triggers.
- **Reader topics**: owners define topics per site; readers pick theirs
  in the widget right after subscribing and can change them (or
  unsubscribe) from the bell later. Choices are stored as
  `topic:<name>` tags, so the existing tag audience targets a topic.
- **Opt-in funnel analytics**: the SDK reports card shown / dismissed
  to a new public endpoint; Overview gains a 30-day funnel card
  (shown → subscribed → dismissed, opt-in rate). Batched daily
  counters — no per-event rows. The rate only counts days with
  recorded card shows, so subscriber history from before the upgrade
  can't inflate it.
- **Subscriber timezone capture** (IANA zone + UTC offset) at
  subscribe time, via the SDK.
- **Local-time scheduling**: a campaign can be scheduled for a
  wall-clock time in each subscriber's own timezone; cron fans the
  parent out to one child campaign per timezone.
- **Per-campaign delivery lifetime (TTL)**: 1 hour – 4 weeks
  (previously fixed at 24 hours), plus a **keep-on-screen**
  (`requireInteraction`) option.
- **Personalisation tokens** in title / body / link:
  `{{tag:key}}`, `{{country}}`, `{{browser}}`, `{{os}}`, `{{device}}`,
  `{{language}}`, `{{timezone}}`, replaced per subscriber at send time.
- **Single-subscriber sends** through the campaigns API
  (`audience.subscriberId`) for transactional messages.
- **Outbound event webhooks** per site: `subscriber.created`,
  `campaign.clicked`, `campaign.sent`, delivered via the queue and
  signed with the site's webhook secret (HMAC-SHA256,
  `X-PushKit-Signature` header).

### Fixed
- Campaign creation without an explicit TTL failed with a D1 type
  error (an `undefined` bind); the default now applies correctly.
- Scheduled-campaign sweep no longer treats local-time parent
  campaigns as ordinary due campaigns (they are fanned out per
  timezone by their own cron pass).

### Changed
- Migration `0006_v130_features.sql` adds the columns and counters
  above. SDK is 11.2 KB minified (was 6.9 KB) — the growth is the
  topics/preferences UI and funnel events.
- Public site: documentation hub (`/docs` with API, WordPress and
  OneSignal-migration guides), `/roadmap` and `/changelog` pages,
  sitemap and robots, Open Graph image. Repository: GitHub Actions
  CI, issue templates, CONTRIBUTING.md and SECURITY.md.
- R2 is now optional: the deploy works card-free with notification
  images as public URLs; enable R2 only if you want uploads.
- Composer icon/hero fields are URL-only (matching the optional R2).
- Hardening merged from the deployed site's fixes: CORS headers on
  public-API error responses, batched subscriber import, single-query
  tag loading, defensive dashboard overview, queue sendBatch chunked
  at 100 messages.

## [1.2.0] — 2026-11-29

### Added
- **The floating bell button is now optional, per site** (Dashboard →
  Site Settings → Subscribe Widget → "Show floating bell button",
  migration `0005_widget_bell.sql`). With the bell hidden, the widget
  card still opens on the owner-set delay / scroll trigger — the
  timed-prompt-only setup. Bell position (bottom-left / bottom-right)
  was already configurable and is unchanged.

## [1.1.0] — 2026-11-29

### Changed
- **Subscribe widget replaces the custom opt-in prompts.** The SDK no
  longer draws banner / top-bar popups. Readers now see a floating bell
  button (bottom-left or bottom-right, per site) that opens a small card
  with the site's own title, message and button label; clicking the
  button shows the **browser's native permission prompt** — its wording
  and design belong to the browser and are not restyled. Only the card
  texts are editable, per site, as before (including per-language
  overrides and the A/B variant).
- Dashboard site settings: the "Prompt Style" picker, trigger delay and
  scroll-trigger fields are replaced by **Widget position** and plain
  widget text fields, with an explanation of what is and is not
  editable.
- The widget card can also open automatically, once per reader, after
  an owner-set delay in seconds or at a scroll depth — the trigger
  settings from the old prompts now drive the widget. Closing the card
  stops all future automatic openings for that reader; the bell stays.
- SDK is 6.9 KB minified (was 7.1 KB).

### Added
- `prompt_position` site setting (`left` | `right`), migration `0004`.
- This changelog.

### Deprecated
- The `prompt_style` site setting remains in the database for backward
  compatibility; the SDK always renders the bell widget.

## [1.0.1] — 2026-11-21

### Security
- Production-readiness audit fixes: site secrets (VAPID private key,
  webhook secret) are stripped from every non-owner API response;
  login `next` parameter can no longer redirect off-site; metadata and
  RSS fetchers reject private/reserved network targets (SSRF guard),
  including across redirects; uploaded media is served with
  `Content-Security-Policy: sandbox`; login codes are generated with
  cryptographic randomness; webhook Bearer comparison is timing-safe;
  login requests are throttled per email address as well as per IP.

### Added
- `docs/API.md` — complete API reference for all routes.
- `docs/LAUNCH.md` — step-by-step go-live checklist.

## [1.0.0] — 2026-11-21

First public release.

### Added
- Self-hosted web push platform on Cloudflare free tier: Next.js
  dashboard (Overview, Sites, Campaigns, Composer, Subscribers,
  Templates, Settings), D1 + R2 + Queues + Cron in a single Worker.
- Push engine on native Web Crypto (RFC 8291 `aes128gcm` + VAPID ES256),
  batched fan-out tuned to the free tier: ≈130,000 pushes/day,
  ≈4,000,000/month, 1,000,000+ subscribers stored, unlimited sites.
- Passwordless owner/staff auth (email code + magic link via Resend;
  the Resend API key can also be saved, encrypted, in Settings).
- Segmentation (country, browser, OS, device, tags), engaged-only and
  win-back audiences, per-site send pacing, campaign statistics page
  with clicks-by-day and gone-vs-error delivery split.
- RSS/Atom auto-push, publish webhook (Bearer or HMAC-SHA256),
  per-site VAPID keys, automatic dead-endpoint cleanup.
- Subscriber migration: CSV import (OneSignal / PushEngage / generic)
  with silent re-subscription of returning visitors under your VAPID
  key, tracked in the dashboard.
- Opt-in prompt with per-language texts (built-in Bangla, Hindi,
  Spanish, Portuguese) and A/B text variants; welcome push on first
  subscribe.
- WordPress plugin (auto-push on publish, root service worker).
- Landing page with live read-only dashboard demo, `/compare` page
  (vs OneSignal, PushEngage, LaraPush, Webpushr) and `/deploy` guide
  with the full free-tier capacity math.
