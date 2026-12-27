import type { ApiEvent } from '../types/events';

export type AreaKey = 'kofu' | 'kyohoku-kyosai' | 'kyonan' | 'tobu-fujigoko' | 'online' | 'other';

export const AREA_LABELS: Record<AreaKey, string> = {
  kofu: '甲府・峡中・峡東',
  'kyohoku-kyosai': '峡北・峡西',
  kyonan: '峡南',
  'tobu-fujigoko': '東部・富士五湖',
  online: 'オンライン',
  other: 'その他',
};

export const AREA_ORDER: AreaKey[] = ['kofu', 'kyohoku-kyosai', 'kyonan', 'tobu-fujigoko', 'online', 'other'];

const MUNICIPALITY_AREA: Record<string, AreaKey> = {
  甲府市: 'kofu',
  山梨市: 'kofu',
  笛吹市: 'kofu',
  甲州市: 'kofu',
  甲斐市: 'kofu',
  中央市: 'kofu',
  昭和町: 'kofu',
  韮崎市: 'kyohoku-kyosai',
  北杜市: 'kyohoku-kyosai',
  南アルプス市: 'kyohoku-kyosai',
  市川三郷町: 'kyonan',
  早川町: 'kyonan',
  身延町: 'kyonan',
  南部町: 'kyonan',
  富士川町: 'kyonan',
  大月市: 'tobu-fujigoko',
  都留市: 'tobu-fujigoko',
  上野原市: 'tobu-fujigoko',
  小菅村: 'tobu-fujigoko',
  丹波山村: 'tobu-fujigoko',
  西桂町: 'tobu-fujigoko',
  道志村: 'tobu-fujigoko',
  富士吉田市: 'tobu-fujigoko',
  富士河口湖町: 'tobu-fujigoko',
  山中湖村: 'tobu-fujigoko',
  忍野村: 'tobu-fujigoko',
  鳴沢村: 'tobu-fujigoko',
};

// connpass の一部イベントはローマ字住所(例: "2-chōme-35-1 Marunouchi, Kofu
// Yamanashi")で登録されているため、末尾の「, <市区町村> Yamanashi」からも
// 判定できるようにする。
const ROMAJI_MUNICIPALITY: Record<string, string> = {
  kofu: '甲府市',
  fuefuki: '笛吹市',
  koshu: '甲州市',
  kai: '甲斐市',
  chuo: '中央市',
  showa: '昭和町',
  nirasaki: '韮崎市',
  hokuto: '北杜市',
  'minami-alps': '南アルプス市',
  ichikawamisato: '市川三郷町',
  hayakawa: '早川町',
  minobu: '身延町',
  nanbu: '南部町',
  fujikawa: '富士川町',
  otsuki: '大月市',
  tsuru: '都留市',
  uenohara: '上野原市',
  kosuge: '小菅村',
  tabayama: '丹波山村',
  nishikatsura: '西桂町',
  doshi: '道志村',
  fujiyoshida: '富士吉田市',
  fujikawaguchiko: '富士河口湖町',
  yamanakako: '山中湖村',
  oshino: '忍野村',
  narusawa: '鳴沢村',
};

// 「山梨県」等の都道府県名は市区町村名に連結してしまわないよう文字クラスから除外する。
const MUNICIPALITY_PATTERN = /(?:[^\s0-9〒\-,、県]+郡)?([^\s0-9〒\-,、県]+?(?:市|区|町|村))/;
const ROMAJI_PATTERN = /,\s*([A-Za-zĀ-ſ\- ]+?)\s+Yamanashi\b/i;
const ONLINE_PATTERN = /オンライン|リモート|zoom|discord|teams|meet|chatwork|cluster/i;

export function getEventMunicipality(event: ApiEvent): string | null {
  const address = event.address?.trim();
  if (!address) {
    return null;
  }
  const match = address.match(MUNICIPALITY_PATTERN);
  return match && MUNICIPALITY_AREA[match[1]] ? match[1] : null;
}

// ローマ字の住所にある市町村の、日本語での名前。
export function getRomajiMunicipality(event: ApiEvent): string | null {
  const name = event.address?.match(ROMAJI_PATTERN)?.[1].trim().toLowerCase();
  return (name && ROMAJI_MUNICIPALITY[name]) || null;
}

const HOME_PREFECTURE = '山梨県';

// 住所の先頭(郵便番号や「日本」の後ろ)にある都道府県名。途中の文字列まで
// 探すと、建物名などに含まれる地名を拾ってしまうため先頭に限る。
const PREFECTURE_PATTERN = new RegExp(
  '^(?:日本[、,\\s]*)?(?:〒?\\s*[0-9０-９]{3}[-－‐−ー]?[0-9０-９]{4}\\s*)?('
  + '北海道|東京都|京都府|大阪府'
  + '|(?:青森|岩手|宮城|秋田|山形|福島|茨城|栃木|群馬|埼玉|千葉|神奈川|新潟|富山|石川|福井|山梨|長野|岐阜'
  + '|静岡|愛知|三重|滋賀|兵庫|奈良|和歌山|鳥取|島根|岡山|広島|山口|徳島|香川|愛媛|高知|福岡|佐賀|長崎'
  + '|熊本|大分|宮崎|鹿児島|沖縄)県)',
);

// 山梨県外のイベントの都道府県名。県内や、住所から読み取れない場合は null。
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
    const match = address.match(MUNICIPALITY_PATTERN);
    if (match) {
      const area = MUNICIPALITY_AREA[match[1]];
      if (area) {
        return area;
      }
    }
    const romajiMunicipality = getRomajiMunicipality(event);
    if (romajiMunicipality) {
      return MUNICIPALITY_AREA[romajiMunicipality];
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
