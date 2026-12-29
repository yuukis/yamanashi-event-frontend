import { buildEventPagePath, getEventUidFromKey } from '../src/utils/eventPage';
import type { ApiEvent } from '../src/types/events';

// イベントごとの OGP 画像の決まりごと。共有カードの案内(shared/eventMeta.ts)、
// 画像を返す Pages Function(functions/ogp/event/[file].ts)、画像を作るサーバー(ogp/)が使う。

export const EVENT_OGP_WIDTH = 1200;
export const EVENT_OGP_HEIGHT = 630;

// 画像を作るのに要る項目
export const EVENT_OGP_FIELDS = [
  'uid',
  'title',
  'started_at',
  'ended_at',
  'open_status',
  'place',
  'address',
  'group_key',
  'group_name',
  'image_url',
] as const;

export type OgpEvent = Pick<ApiEvent, (typeof EVENT_OGP_FIELDS)[number]>;

// 画像のデザインを変えたら増やす。URL が変わり、保存済みの古い画像が使われなくなる。
// 2: フッターをサイトの地の色(生成り)にした
const DESIGN_VERSION = 2;

const FILE_PATTERN = /^([\w-]{1,100})\.jpg$/;
const VERSION_PATTERN = /^[0-9a-z]{1,7}$/;

// FNV-1a。中身が変わったことが分かればよく、推測されても困らない。コミュニティの画像(groupOgp.ts)でも使う
export function hashOgpContent(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

// 画像に出る内容から決まる版。タイトルや日時が変わると変わる。
export function getEventOgpVersion(event: OgpEvent, logoUrl = ''): string {
  return hashOgpContent(JSON.stringify([
    DESIGN_VERSION,
    event.title,
    event.started_at,
    event.ended_at,
    event.open_status === 'cancelled',
    event.place || event.address || '',
    event.group_name ?? '',
    event.image_url ?? '',
    logoUrl,
  ]));
}

export function buildEventOgpPath(event: OgpEvent): string | null {
  const key = buildEventPagePath(event.uid)?.replace('/event/', '');
  return key ? `/ogp/event/${key}.jpg?v=${getEventOgpVersion(event)}` : null;
}

export function parseEventOgpFile(file: string): { key: string; uid: string } | null {
  const key = FILE_PATTERN.exec(file)?.[1];
  const uid = key && getEventUidFromKey(key);
  return key && uid ? { key, uid } : null;
}

// 知らない形の版は捨てる。URL を変えて何度も取りに行かせられないように。
export function normalizeEventOgpVersion(version: string | null): string {
  return version && VERSION_PATTERN.test(version) ? version : '';
}
