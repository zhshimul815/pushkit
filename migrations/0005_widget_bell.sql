-- v1.2.0: site owners can hide the floating bell button entirely
-- (the widget card can still auto-open on the delay/scroll trigger).
ALTER TABLE sites ADD COLUMN widget_bell INTEGER NOT NULL DEFAULT 1;
