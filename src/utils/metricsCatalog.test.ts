import { describe, expect, it } from 'vitest';
import { getMetricPage, normalizeMetric } from './metricsCatalog';

describe('normalizeMetric', () => {
  it('一覧にある操作と場所なら、イベントの uid と一緒に返す', () => {
    expect(normalizeMetric({ action: 'outbound', place: 'panel-button', eventUid: 'event_415940@connpass.com' }))
      .toEqual({ action: 'outbound', place: 'panel-button', eventUid: 'event_415940@connpass.com' });
  });

  it('一覧にない操作や、操作に合わない場所は断る', () => {
    expect(normalizeMetric({ action: 'scroll', place: 'top' })).toBeNull();
    expect(normalizeMetric({ action: 'outbound', place: 'top', eventUid: 'event_1@connpass.com' })).toBeNull();
    expect(normalizeMetric({ action: 'panel-open', place: 'panel-button', eventUid: 'event_1@connpass.com' })).toBeNull();
    expect(normalizeMetric({ action: 'toString', place: 'top' })).toBeNull();
    expect(normalizeMetric({ action: 'outbound', place: 1 })).toBeNull();
  });

  it('画面に元ページへのリンクがない「面-リンク」の組み合わせは断る', () => {
    expect(normalizeMetric({ action: 'outbound', place: 'menu-image', eventUid: 'event_1@connpass.com' })).toBeNull();
    expect(normalizeMetric({ action: 'outbound', place: 'card-summary', eventUid: 'event_1@connpass.com' })).toBeNull();
    expect(normalizeMetric({ action: 'outbound', place: 'panel-direct', eventUid: 'event_1@connpass.com' })).toBeNull();
  });

  it('星・シェア・地図・AI 要約は、その操作を押せる面だけを受ける', () => {
    const uid = 'event_1@connpass.com';
    expect(normalizeMetric({ action: 'mark', place: 'card', eventUid: uid })).toEqual({ action: 'mark', place: 'card', eventUid: uid });
    expect(normalizeMetric({ action: 'share', place: 'menu-copy', eventUid: uid })).toEqual({ action: 'share', place: 'menu-copy', eventUid: uid });
    expect(normalizeMetric({ action: 'map', place: 'event', eventUid: uid })).toEqual({ action: 'map', place: 'event', eventUid: uid });
    // カードにはシェア・地図・AI 要約がなく、長押しメニューには地図・AI 要約がない
    expect(normalizeMetric({ action: 'share', place: 'card-x', eventUid: uid })).toBeNull();
    expect(normalizeMetric({ action: 'map', place: 'card', eventUid: uid })).toBeNull();
    expect(normalizeMetric({ action: 'summary', place: 'menu', eventUid: uid })).toBeNull();
    expect(normalizeMetric({ action: 'share', place: 'panel-line', eventUid: uid })).toBeNull();
    expect(normalizeMetric({ action: 'mark', place: 'card' })).toBeNull();
  });

  it('イベントのページの表示は、来かたを場所にし、イベントを付ける', () => {
    const uid = 'event_1@connpass.com';
    for (const place of ['external', 'widget', 'site']) {
      expect(normalizeMetric({ action: 'event-view', place, eventUid: uid })).toEqual({ action: 'event-view', place, eventUid: uid });
    }
    expect(normalizeMetric({ action: 'event-view', place: 'landing', eventUid: uid })).toBeNull();
    expect(normalizeMetric({ action: 'event-view', place: 'site' })).toBeNull();
  });

  it('絞り込み・カレンダー・通知は、イベントを付けずに記録する', () => {
    expect(normalizeMetric({ action: 'filter', place: 'top-group' })).toEqual({ action: 'filter', place: 'top-group', eventUid: null });
    expect(normalizeMetric({ action: 'filter', place: 'year-marked', eventUid: 'event_1@connpass.com' }))
      .toEqual({ action: 'filter', place: 'year-marked', eventUid: null });
    expect(normalizeMetric({ action: 'calendar', place: 'header-ical' })).toEqual({ action: 'calendar', place: 'header-ical', eventUid: null });
    expect(normalizeMetric({ action: 'notify', place: 'enable' })).toEqual({ action: 'notify', place: 'enable', eventUid: null });
    expect(normalizeMetric({ action: 'filter', place: 'group-keyword' })).toBeNull();
    expect(normalizeMetric({ action: 'calendar', place: 'sidebar-open' })).toBeNull();
  });

  it('イベントに関わる操作で、uid がないもの・形のおかしいものは断る', () => {
    expect(normalizeMetric({ action: 'panel-open', place: 'top' })).toBeNull();
    expect(normalizeMetric({ action: 'panel-open', place: 'top', eventUid: 'a b' })).toBeNull();
    expect(normalizeMetric({ action: 'panel-open', place: 'top', eventUid: 'x'.repeat(201) })).toBeNull();
    expect(normalizeMetric({ action: 'panel-open', place: 'top', eventUid: 123 })).toBeNull();
  });
});

describe('getMetricPage', () => {
  it('パスの形から、開いているページの種類を決める', () => {
    expect(getMetricPage('/')).toBe('top');
    expect(getMetricPage('/events/2026')).toBe('year');
    expect(getMetricPage('/groups')).toBe('groups');
    expect(getMetricPage('/groups/tech-mujin')).toBe('group');
    expect(getMetricPage('/search')).toBe('search');
    expect(getMetricPage('/event/415940')).toBe('event');
  });

  it('一覧のないページや知らないパスは other にする', () => {
    expect(getMetricPage('/events')).toBe('other');
    expect(getMetricPage('/guide')).toBe('other');
  });
});
