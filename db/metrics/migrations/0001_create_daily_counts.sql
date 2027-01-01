-- 使われ方の計測(#158)。日ごとの合計回数だけを残す。
-- 列の意味と、管理用ダッシュボード(yamanashi-event-admin)との約束は docs/metrics.ja.md。
CREATE TABLE IF NOT EXISTS daily_counts (
  -- 日本時間の日付(YYYY-MM-DD)
  day TEXT NOT NULL,
  -- 操作(src/utils/metricsCatalog.ts の METRIC_ACTIONS)
  action TEXT NOT NULL,
  -- 場所(同じく、操作ごとの places)
  place TEXT NOT NULL,
  -- イベントに関わる操作だけ。ないときは空文字
  event_uid TEXT NOT NULL DEFAULT '',
  group_key TEXT NOT NULL DEFAULT '',
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, action, place, event_uid, group_key)
) WITHOUT ROWID;

-- コミュニティごとの送客数を期間で数えるため
CREATE INDEX IF NOT EXISTS daily_counts_group ON daily_counts (group_key, day);
