import { describe, it, expect } from 'vitest';
import { makeEvent } from '../src/test/fixtures';
import { buildEventMeta, isLinkPreviewUserAgent } from './eventMeta';

const event = makeEvent({
  uid: 'event_415940@connpass.com',
  title: '忘年会2026',
  catch: 'ビール片手に',
  place: 'オビナ・エールハウス',
  group_name: 'テック無尽',
  image_url: 'https://media.connpass.com/a.png',
  // 日本時間では27日だが、UTC では26日
  started_at: '2026-12-27T08:30:00+09:00',
  ended_at: '2026-12-27T19:30:00+09:00',
});

describe('buildEventMeta', () => {
  it('日本時間の日時・会場・コミュニティ・キャッチコピーを説明にする', () => {
    expect(buildEventMeta(event)).toMatchObject({
      title: '忘年会2026 - Yamanashi Developer Hub',
      ogTitle: '忘年会2026',
      description: '2026年12月27日(日) 8:30〜19:30 ／ オビナ・エールハウス ／ テック無尽 ／ ビール片手に',
      ogUrl: 'https://hub.yamanashi.dev/event/415940',
      ogImage: 'https://media.connpass.com/a.png',
    });
  });

  it('検索結果に出さず、画像があるときだけ大きなカードにする', () => {
    expect(buildEventMeta(event).headExtraHtml).toContain('noindex');
    expect(buildEventMeta(event).headExtraHtml).toContain('summary_large_image');
    const withoutImage = buildEventMeta({ ...event, image_url: null });
    expect(withoutImage.ogImage).toBeUndefined();
    expect(withoutImage.headExtraHtml).not.toContain('summary_large_image');
  });

  it('中止になったイベントは、タイトルで分かるようにする', () => {
    expect(buildEventMeta({ ...event, open_status: 'cancelled' }).ogTitle).toBe('【中止】忘年会2026');
  });
});

describe('isLinkPreviewUserAgent', () => {
  it.each(['Bluesky Cardyb/1.1', 'Mozilla/5.0 (Windows NT 6.1; WOW64) SkypeUriPreview Preview/0.5', ''])('%s はカードを作るもの', (ua) => {
    expect(isLinkPreviewUserAgent(ua)).toBe(true);
  });

  it('ブラウザは含めない', () => {
    expect(isLinkPreviewUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1')).toBe(false);
  });
});
