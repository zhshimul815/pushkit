-- Subscribe widget position (v1.1.0): the opt-in is now a floating bell
-- widget (bottom-left or bottom-right) whose card hands off to the
-- browser's native permission prompt. The legacy prompt_style /
-- prompt_delay_seconds / prompt_scroll_percent columns remain for
-- backward compatibility but no longer drive the SDK.
ALTER TABLE sites ADD COLUMN prompt_position TEXT NOT NULL DEFAULT 'left';
