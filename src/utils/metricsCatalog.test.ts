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
