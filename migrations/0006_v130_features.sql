-- v1.3.0 feature batch (Webpushr gap analysis, docs/WEBPUSHR-GAP-ANALYSIS.md)

-- Subscriber timezone: enables local-time scheduling + richer analytics.
ALTER TABLE subscribers ADD COLUMN timezone TEXT;
ALTER TABLE subscribers ADD COLUMN tz_offset INTEGER;

-- Widget: page-view-count trigger + reader topics (preference centre).
ALTER TABLE sites ADD COLUMN prompt_pageviews INTEGER;
ALTER TABLE sites ADD COLUMN topics TEXT;

-- Outbound event webhooks (subscriber.created / campaign.clicked / campaign.sent).
ALTER TABLE sites ADD COLUMN events_webhook_url TEXT;

-- Campaigns: per-campaign push lifetime, keep-on-screen, local-time
-- scheduling (parent campaign fans out to per-timezone child campaigns).
ALTER TABLE campaigns ADD COLUMN ttl_seconds INTEGER NOT NULL DEFAULT 86400;
ALTER TABLE campaigns ADD COLUMN require_interaction INTEGER NOT NULL DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN local_time INTEGER NOT NULL DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN local_target TEXT;
ALTER TABLE campaigns ADD COLUMN local_sent_zones TEXT;
ALTER TABLE campaigns ADD COLUMN parent_id TEXT;

-- Opt-in funnel counters (batched daily, same pattern as sent/clicks).
ALTER TABLE daily_stats ADD COLUMN prompt_shown INTEGER NOT NULL DEFAULT 0;
ALTER TABLE daily_stats ADD COLUMN prompt_dismissed INTEGER NOT NULL DEFAULT 0;
