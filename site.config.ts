import type { SiteConfig } from './shared/siteConfigType';

// 地域ごとに変わる設定。ほかの地域で使うときは、まずこのファイルを書き換える。
// 各項目の意味は shared/siteConfigType.ts、移植の進め方は docs/customize.ja.md を参照。
// ビルド用のスクリプト(Node.js)も直接読み込むため、型以外は import しないこと。
export const siteConfig: SiteConfig = {
  site: {
    name: 'Yamanashi Developer Hub',
    nameEmphasis: 'Yamanashi',
    shortName: '山梨イベント情報',
    url: 'https://hub.yamanashi.dev',
    firstEventYear: 2010,
  },
  region: {
    name: '山梨',
    prefecture: '山梨県',
    kana: 'やまなし',
    romaji: 'Yamanashi',
    areas: [
      {
        key: 'kofu',
        label: '甲府・峡中・峡東',
        municipalities: {
          甲府市: 'kofu',
          山梨市: null,
          笛吹市: 'fuefuki',
          甲州市: 'koshu',
          甲斐市: 'kai',
          中央市: 'chuo',
          昭和町: 'showa',
        },
      },
      {
        key: 'kyohoku-kyosai',
        label: '峡北・峡西',
        municipalities: {
          韮崎市: 'nirasaki',
          北杜市: 'hokuto',
          南アルプス市: 'minami-alps',
        },
      },
      {
        key: 'kyonan',
        label: '峡南',
        municipalities: {
          市川三郷町: 'ichikawamisato',
          早川町: 'hayakawa',
          身延町: 'minobu',
          南部町: 'nanbu',
          富士川町: 'fujikawa',
        },
      },
      {
        key: 'tobu-fujigoko',
        label: '東部・富士五湖',
        municipalities: {
          大月市: 'otsuki',
          都留市: 'tsuru',
          上野原市: 'uenohara',
          小菅村: 'kosuge',
          丹波山村: 'tabayama',
          西桂町: 'nishikatsura',
          道志村: 'doshi',
          富士吉田市: 'fujiyoshida',
          富士河口湖町: 'fujikawaguchiko',
          山中湖村: 'yamanakako',
          忍野村: 'oshino',
          鳴沢村: 'narusawa',
        },
      },
    ],
  },
  operator: {
    name: 'しみず ゆうき',
    profileUrl: 'https://maxio.jp/yuuki',
    xUrl: 'https://x.com/yuuki_maxio',
  },
  repositories: {
    frontend: 'yuukis/yamanashi-event-frontend',
    others: [
      'yuukis/yamanashi-event-api',
      'yuukis/yamanashi-event-icalendar',
      'yuukis/yamanashi-event-archive',
      'yuukis/yamanashi-event-notify-backend',
      'yuukis/yamanashi-event-sync-backend',
      'yuukis/yamanashi-event-feed',
      'yuukis/yamanashi-event-stream',
      'yuukis/yamanashi-event-stream-x',
    ],
  },
  apiOrigin: 'https://api.event.yamanashi.dev',
  features: {
    archiveSource: 'yamanashi-event-archive',
    icalUrl: 'https://hub.yamanashi.dev/event.ics',
    icalSourceUrl: 'https://calendar.yamanashi.dev/event.ics',
    feedOrigin: 'https://feed.event.yamanashi.dev',
    notifyOrigin: 'https://notify.event.yamanashi.dev',
    syncOrigin: 'https://sync.event.yamanashi.dev',
    xAccount: 'ymns_tech_event',
    analyticsToken: '121900ec892d4c00884f475dcdd8e5eb',
  },
  showFuji: true,
  extraImageHosts: ['dl.qloba.info', 'yuukis.github.io'],
};
