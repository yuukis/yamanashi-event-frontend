import type { ApiEvent } from '../types/events';
import { siteConfig } from '../../site.config';

const { areas, prefecture: HOME_PREFECTURE, romaji: HOME_ROMAJI } = siteConfig.region;

// site.config.ts のエリアの key か、'online' / 'other'
export type AreaKey = string;

export const AREA_LABELS: Record<AreaKey, string> = {
  ...Object.fromEntries(areas.map(({ key, label }) => [key, label])),
  online: 'オンライン',
  other: 'その他',
};

export const AREA_ORDER: AreaKey[] = [...areas.map(({ key }) => key), 'online', 'other'];

const MUNICIPALITY_AREA: Record<string, AreaKey> = Object.fromEntries(
  areas.flatMap(({ key, municipalities }) => Object.keys(municipalities).map((name) => [name, key])),
);

// connpass の一部イベントはローマ字住所(例: "2-chōme-35-1 Marunouchi, Kofu
// Yamanashi")で登録されているため、末尾の「, <市区町村> Yamanashi」からも
// 判定できるようにする。
const ROMAJI_MUNICIPALITY: Record<string, string> = Object.fromEntries(
  areas.flatMap(({ municipalities }) => (
    Object.entries(municipalities).flatMap(([name, romaji]) => (romaji ? [[romaji, name]] : []))
  )),
);

// 「山梨県」等の都道府県名は市区町村名に連結してしまわないよう文字クラスから除外する。
const MUNICIPALITY_PATTERN = /(?:[^\s0-9〒\-,、県]+郡)?([^\s0-9〒\-,、県]+?(?:市|区|町|村))/;
// 設定にある市町村名。「札幌市」と「札幌市中央区」の両方があるときに詳しいほうを取れるよう、長い順に見る
const MUNICIPALITY_NAMES = Object.keys(MUNICIPALITY_AREA).sort((a, b) => b.length - a.length);
// 住所の先頭の、国名・郵便番号・地元の都道府県名
const ADDRESS_HEAD_PATTERN = new RegExp(
  `^(?:日本[、,\\s]*)?(?:〒?\\s*[0-9０-９]{3}[-－‐−ー]?[0-9０-９]{4}\\s*)?(?:${HOME_PREFECTURE}\\s*)?`,
);
const DISTRICT_PATTERN = /^[^\s0-9,、]+?郡\s*/;
const ROMAJI_PATTERN = new RegExp(`,\\s*([A-Za-zĀ-ſ\\- ]+?)\\s+${HOME_ROMAJI}\\b`, 'i');
const ONLINE_PATTERN = /オンライン|リモート|zoom|discord|teams|meet|chatwork|cluster/i;

export function getEventMunicipality(event: ApiEvent): string | null {
  const address = event.address?.trim();
  if (!address) {
    return null;
  }
  // まず設定の市町村名と照らし合わせる。「北海道札幌市」のように県の付かない都道府県や、
  // 「四日市市」「町田市」のように名前の途中に市・町などがある市町村は、下の一般的な形では読み取れない
  const rest = address.replace(ADDRESS_HEAD_PATTERN, '');
  for (const candidate of [rest, rest.replace(DISTRICT_PATTERN, '')]) {
    const name = MUNICIPALITY_NAMES.find((municipality) => candidate.startsWith(municipality));
    if (name) {
      return name;
    }
  }
  const match = address.match(MUNICIPALITY_PATTERN);
  return match && MUNICIPALITY_AREA[match[1]] ? match[1] : null;
}

// ローマ字の住所にある市町村の、日本語での名前。
export function getRomajiMunicipality(event: ApiEvent): string | null {
  const name = event.address?.match(ROMAJI_PATTERN)?.[1].trim().toLowerCase();
  return (name && ROMAJI_MUNICIPALITY[name]) || null;
}

// 住所の先頭(郵便番号や「日本」の後ろ)にある都道府県名。途中の文字列まで
// 探すと、建物名などに含まれる地名を拾ってしまうため先頭に限る。
const PREFECTURE_PATTERN = new RegExp(
  '^(?:日本[、,\\s]*)?(?:〒?\\s*[0-9０-９]{3}[-－‐−ー]?[0-9０-９]{4}\\s*)?('
  + '北海道|東京都|京都府|大阪府'
  + '|(?:青森|岩手|宮城|秋田|山形|福島|茨城|栃木|群馬|埼玉|千葉|神奈川|新潟|富山|石川|福井|山梨|長野|岐阜'
  + '|静岡|愛知|三重|滋賀|兵庫|奈良|和歌山|鳥取|島根|岡山|広島|山口|徳島|香川|愛媛|高知|福岡|佐賀|長崎'
  + '|熊本|大分|宮崎|鹿児島|沖縄)県)',
);

// 県外のイベントの都道府県名。県内や、住所から読み取れない場合は null。
export function getOutsidePrefecture(event: ApiEvent): string | null {
  const prefecture = event.address?.trim().match(PREFECTURE_PATTERN)?.[1];
  return prefecture && prefecture !== HOME_PREFECTURE ? prefecture : null;
}

// カードで会場名に添える地名。県内は市町村名、県外は都道府県名。
// 県外を先に見るのは、南部町のように県外にも同名の町村があるため。
export function getEventLocality(event: ApiEvent): string | null {
  return getOutsidePrefecture(event) ?? getEventMunicipality(event);
}

export function getEventArea(event: ApiEvent): AreaKey {
  const address = event.address?.trim();
  if (address) {
    const municipality = getEventMunicipality(event) ?? getRomajiMunicipality(event);
    if (municipality) {
      return MUNICIPALITY_AREA[municipality];
    }
  }

  const place = event.place?.trim();
  if (ONLINE_PATTERN.test(address ?? '') || (!address && place && ONLINE_PATTERN.test(place))) {
    return 'online';
  }

  return 'other';
}

// エリアタブは対象0件でもボタン自体は常に表示するため、件数0のエリアも
// 省略せず全エリア分(AREA_ORDER)を返す。
export function countAreas(events: ApiEvent[]): [AreaKey, number][] {
  const counts = new Map<AreaKey, number>(AREA_ORDER.map((area) => [area, 0]));
  for (const event of events) {
    const area = getEventArea(event);
    counts.set(area, (counts.get(area) ?? 0) + 1);
  }
  return AREA_ORDER.map((area) => [area, counts.get(area)!]);
}

export function filterEventsByArea<T extends ApiEvent>(
  events: T[],
  area: AreaKey | null,
): T[] {
  if (!area) {
    return events;
  }
  return events.filter((event) => getEventArea(event) === area);
}
