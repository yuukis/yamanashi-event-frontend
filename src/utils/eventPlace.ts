import { getEventArea, getEventLocality } from './eventAreas';
import type { ApiEvent } from '../types/events';

// イベントの場所の書き方。カード・ブログパーツは placeText(「甲府市 · 会場名」、オンラインは「オンライン」)、
// 詳細パネルは venueText と venueAddress(会場名と住所を分けて並べる)を使う。
export function getEventPlace(event: ApiEvent) {
  const isOnline = getEventArea(event) === 'online';
  // 会場名がないときは住所をそのまま出す(県内も県外も)。地名は住所から取り出すので、
  // 前に添えると「甲府市 · 山梨県甲府市…」「東京都 · 東京都…」と重なってしまう。
  // 会場名が市町村名で始まる「富士吉田市 · 富士吉田市役所」は、会場名なのでそのまま出す。
  const locality = event.place ? getEventLocality(event) : null;
  const placeText = isOnline
    ? (event.place || 'オンライン')
    : [locality, event.place || event.address].filter(Boolean).join(' · ');
  // 詳細パネルは住所も並べる。地名は住所から取り出したものなので、会場名の前に添えると必ず重なる。
  const venueText = isOnline ? placeText : (event.place || event.address || '');
  const venueAddress = event.address && !venueText.includes(event.address) ? event.address : null;
  return { isOnline, placeText, venueText, venueAddress };
}
