import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { COUNT_DAILY_WRITE_SQL, READ_DAILY_WRITES_SQL, RECORD_METRIC_SQL } from './metrics';

// 記録の SQL を、マイグレーションで作ったテーブルに実際に流して確かめる(D1 は SQLite)。
// テストの環境(jsdom)では import.meta.url がファイルの URL にならないので、リポジトリの直下から読む
const MIGRATIONS_DIR = resolve(process.cwd(), 'db/metrics/migrations');

function createDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync(MIGRATIONS_DIR).filter((name) => name.endsWith('.sql')).sort()) {
    db.exec(readFileSync(resolve(MIGRATIONS_DIR, file), 'utf8'));
  }
  return db;
}

function record(db: DatabaseSync, day: string, uid: string, rowCap = 3): number {
  return Number(db.prepare(RECORD_METRIC_SQL).run(day, 'outbound', 'panel-button', uid, 'tech-mujin', rowCap).changes);
}

function countOf(db: DatabaseSync, day: string, uid: string): number {
  const row = db.prepare('SELECT count FROM daily_counts WHERE day = ? AND event_uid = ?').get(day, uid) as { count: number } | undefined;
  return row?.count ?? 0;
}

function dailyWrites(db: DatabaseSync, day: string): number {
  const row = db.prepare(READ_DAILY_WRITES_SQL).get(day) as { writes: number } | undefined;
  return row?.writes ?? 0;
}

describe('RECORD_METRIC_SQL', () => {
  it('同じ日・操作・場所・イベントは1行にまとめて数える', () => {
    const db = createDb();
    record(db, '2027-01-02', 'event_1@connpass.com');
    record(db, '2027-01-02', 'event_1@connpass.com');
    record(db, '2027-01-03', 'event_1@connpass.com');
    expect(countOf(db, '2027-01-02', 'event_1@connpass.com')).toBe(2);
    expect(countOf(db, '2027-01-03', 'event_1@connpass.com')).toBe(1);
    expect((db.prepare('SELECT COUNT(*) AS n FROM daily_counts').get() as { n: number }).n).toBe(2);
  });

  it('1つの行は上限までしか数えず、上限に達したあとは行を書き換えない', () => {
    const db = createDb();
    expect([1, 2, 3, 4].map(() => record(db, '2027-01-02', 'event_1@connpass.com'))).toEqual([1, 1, 1, 0]);
    expect(countOf(db, '2027-01-02', 'event_1@connpass.com')).toBe(3);
    // ほかのイベントや次の日には影響しない
    expect(record(db, '2027-01-02', 'event_2@connpass.com')).toBe(1);
    expect(record(db, '2027-01-03', 'event_1@connpass.com')).toBe(1);
  });
});

describe('READ_DAILY_WRITES_SQL・COUNT_DAILY_WRITE_SQL', () => {
  it('その日に記録した回数を数え、日ごとに分ける', () => {
    const db = createDb();
    expect(dailyWrites(db, '2027-01-02')).toBe(0);
    db.prepare(COUNT_DAILY_WRITE_SQL).run('2027-01-02');
    db.prepare(COUNT_DAILY_WRITE_SQL).run('2027-01-02');
    db.prepare(COUNT_DAILY_WRITE_SQL).run('2027-01-03');
    expect(dailyWrites(db, '2027-01-02')).toBe(2);
    expect(dailyWrites(db, '2027-01-03')).toBe(1);
  });
});
