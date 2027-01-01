-- 1日に記録した回数。1日の上限を超えて記録しないために使う(shared/metrics.ts)。
CREATE TABLE IF NOT EXISTS daily_budget (
  -- 日本時間の日付(YYYY-MM-DD)
  day TEXT PRIMARY KEY NOT NULL,
  writes INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
