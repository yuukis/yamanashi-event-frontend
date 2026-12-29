import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { siteConfig } from '../../site.config';
import type { SiteConfig } from '../../shared/siteConfigType';
import type { ApiEvent } from '../types/events';

// ほかの地域の設定(site.config.ts)に差し替えても正しく動くかを確かめる。
function useConfig(overrides: Partial<SiteConfig>) {
  vi.resetModules();
  vi.doMock('../../site.config', () => ({ siteConfig: { ...siteConfig, ...overrides } }));
}

afterEach(() => {
  vi.doUnmock('../../site.config');
  vi.resetModules();
});

describe('areas of another region', () => {
  it.each([
    ['北海道', '札幌市', '北海道札幌市中央区北1条西2丁目'],
    ['北海道', '余市町', '〒046-8546 北海道余市郡余市町朝日町26'],
    ['東京都', '千代田区', '東京都千代田区丸の内1-9-1'],
    ['東京都', '町田市', '日本、〒194-8520 東京都町田市森野2-2-22'],
    ['大阪府', '大阪市', '大阪府大阪市北区中之島1-3-20'],
    ['三重県', '四日市市', '三重県四日市市諏訪町1-5'],
    ['三重県', '四日市市', '四日市市諏訪町1-5'],
  ])('finds the municipality in %s: %s', async (prefecture, municipality, address) => {
    useConfig({
      region: { ...siteConfig.region, prefecture, areas: [{ key: 'home', label: 'エリア', municipalities: { [municipality]: null } }] },
    });
    const { getEventArea, getEventLocality } = await import('./eventAreas');
    const event = { address } as ApiEvent;

    expect(getEventArea(event)).toBe('home');
    expect(getEventLocality(event)).toBe(municipality);
  });

  it('prefers the longest municipality name', async () => {
    useConfig({
      region: {
        ...siteConfig.region,
        prefecture: '北海道',
        areas: [
          { key: 'city', label: '市', municipalities: { 札幌市: null } },
          { key: 'ward', label: '区', municipalities: { 札幌市中央区: null } },
        ],
      },
    });
    const { getEventArea } = await import('./eventAreas');

    expect(getEventArea({ address: '北海道札幌市中央区北1条' } as ApiEvent)).toBe('ward');
    expect(getEventArea({ address: '北海道札幌市北区北8条' } as ApiEvent)).toBe('city');
  });
});

describe('closing slide', () => {
  it.each([
    [{}, ['プッシュ通知', 'カレンダーアプリ']],
    [{ icalUrl: null }, ['プッシュ通知']],
    [{ notifyOrigin: null }, ['カレンダーアプリ']],
    [{ icalUrl: null, notifyOrigin: null }, []],
  ])('mentions only the features in use: %o', async (features, expected) => {
    useConfig({ features: { ...siteConfig.features, ...features } });
    const { ClosingSlide } = await import('../components/slides/ClosingSlide');
    const html = renderToStaticMarkup(<ClosingSlide />);

    expect(['プッシュ通知', 'カレンダーアプリ'].filter((text) => html.includes(text))).toEqual(expected);
    expect(html.includes('<ul>')).toBe(expected.length > 0);
  });
});

describe('Content-Security-Policy', () => {
  it('allows the whole origin even when the API URL has a path', async () => {
    useConfig({ apiOrigin: 'https://example.com/api' });
    const { buildContentSecurityPolicy } = await import('../../shared/securityHeaders');
    const connectSrc = buildContentSecurityPolicy('/').split('; ').find((directive) => directive.startsWith('connect-src '));

    expect(connectSrc?.split(' ')).toContain('https://example.com');
    expect(connectSrc).not.toContain('https://example.com/api');
  });
});
