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

// 記録したら、その日の回数も進める(受け口と同じ順番)
function record(db: DatabaseSync, day: string, uid: string, { rowCap = 3, dailyBudget = 100 } = {}): number {
  const changes = Number(db.prepare(RECORD_METRIC_SQL).run(day, 'outbound', 'panel-button', uid, 'tech-mujin', rowCap, dailyBudget).changes);
  if (changes > 0) {
    db.prepare(COUNT_DAILY_WRITE_SQL).run(day);
  }
  return changes;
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

describe('1日の上限', () => {
  it('その日に記録した回数が上限に達したら、どの行も書き換えない。日が変われば、また記録できる', () => {
    const db = createDb();
    const limits = { rowCap: 10, dailyBudget: 3 };
    expect(['a', 'b', 'c', 'd', 'a'].map((uid) => record(db, '2027-01-02', `event_${uid}@connpass.com`, limits))).toEqual([1, 1, 1, 0, 0]);
    expect(dailyWrites(db, '2027-01-02')).toBe(3);
    expect(countOf(db, '2027-01-02', 'event_d@connpass.com')).toBe(0);
    expect(record(db, '2027-01-03', 'event_a@connpass.com', limits)).toBe(1);
  });

  it('行の上限に達して書き換えなかった送信では、その日の回数を進めない', () => {
    const db = createDb();
    const limits = { rowCap: 2, dailyBudget: 100 };
    for (let i = 0; i < 10; i++) {
      record(db, '2027-01-02', 'event_1@connpass.com', limits);
    }
    expect(countOf(db, '2027-01-02', 'event_1@connpass.com')).toBe(2);
    expect(dailyWrites(db, '2027-01-02')).toBe(2);
  });
});
