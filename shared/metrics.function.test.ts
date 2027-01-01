import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost } from '../functions/api/metrics';
import { clearKnownEventsMemory } from './metrics';

type MetricsContext = Parameters<typeof onRequestPost>[0];

describe('functions/api/metrics', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearKnownEventsMemory();
  });

  it('つないだ D1 に記録し、応答のあとに書き込むよう waitUntil に渡す', async () => {
    vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => {} } });
    vi.stubGlobal('fetch', vi.fn(async () => Response.json([{ uid: 'event_1@connpass.com', group_key: 'tech-mujin' }])));
    const run = vi.fn(async () => ({ success: true, meta: { changes: 1 } }));
    const bind = vi.fn(() => ({ run }));
    const budget = vi.fn(() => ({ first: async () => null, run: async () => ({ success: true }) }));
    const db = { prepare: vi.fn((sql: string) => (sql.startsWith('INSERT INTO daily_budget') ? { bind: budget } : { bind })) };
    const pending: Promise<unknown>[] = [];
    const waitUntil = vi.fn((p: Promise<unknown>) => pending.push(p));
    const body = JSON.stringify({ a: 'menu-open', p: 'group', e: 'event_1@connpass.com' });
    const request = new Request('https://hub.yamanashi.dev/api/metrics', {
      method: 'POST',
      headers: { origin: 'https://hub.yamanashi.dev', 'content-length': String(body.length) },
      body,
    });

    const response = await onRequestPost({ request, env: { METRICS_DB: db, METRICS_ROW_CAP: '7', METRICS_DAILY_BUDGET: '300' }, waitUntil } as unknown as MetricsContext);
    while (pending.length > 0) {
      await Promise.all(pending.splice(0));
    }

    expect(response.status).toBe(204);
    expect(bind).toHaveBeenCalledWith(expect.any(String), 'menu-open', 'group', 'event_1@connpass.com', 'tech-mujin', expect.any(Number), expect.any(Number));
    expect(run).toHaveBeenCalledOnce();
  });
});
