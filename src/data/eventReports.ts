// 開催レポート(/reports)に載せる記事。追加するときは1件足すだけでよく、
// 書く順番は問わない(表示側で公開日の新しい順に並べる)。
export type EventReport = {
  url: string;
  // 記事のタイトル。og:title の末尾に付くサイト名や著者名は除く。
  title: string;
  // 日本時間の公開日(YYYY-MM-DD)
  publishedAt: string;
  // 開催したコミュニティの表示名
  community: string;
  // コミュニティのページ(/groups/{key})の key。そのページに出すレポートを選ぶのに使う
  communityKey: string;
  // 掲載元の表示名
  source: string;
  // 個人のブログに載った記事だけ、著者名を添える
  author?: string;
  // 記事の OGP 画像。コピーは配信せず、掲載元の URL を直接読み込む。
  imageUrl?: string;
};

export const EVENT_REPORTS: readonly EventReport[] = [
  {
    url: 'https://www.kintonecafe.com/activities/20392',
    title: 'kintone Café 山梨 Vol.3を開催しました',
    publishedAt: '2026-12-27',
    community: 'kintone Café 山梨',
    communityKey: 'kintone-cafe-yamanashi',
    source: 'kintone Café',
    imageUrl: 'https://dl.qloba.info/uploads/projects/activity_eyecatch/image/12256/a156be26-b242-45ff-a994-1b18058f93c1.jpg',
  },
  {
    url: 'https://note.com/techmujin/n/n79c7cabe5f91',
    title: '【初開催】テック無尽2026 開催レポート',
    publishedAt: '2026-11-30',
    community: 'テック無尽',
    communityKey: 'techmujin',
    source: 'note',
    imageUrl: 'https://assets.st-note.com/production/uploads/images/342492985/rectangle_large_type_2_b69198b0f53753c6c47905f6edc590fd.jpeg?width=800',
  },
  {
    url: 'https://note.com/numa08_itdevelop/n/n6591f7bd82a9',
    title: '夏休み明けの裏テック無尽を開催しました！',
    publishedAt: '2026-09-02',
    community: '裏テック無尽',
    communityKey: 'ura-techmujin',
    source: 'note',
    author: 'numa08@開発とか',
    imageUrl: 'https://assets.st-note.com/production/uploads/images/308940091/rectangle_large_type_2_8f39667dd26accd06afa5062b67adc90.jpeg?width=800',
  },
  {
    url: 'https://note.com/numa08_itdevelop/n/n13dbb10a3744',
    title: '初夏の裏テック無尽を開催しました',
    publishedAt: '2026-07-07',
    community: '裏テック無尽',
    communityKey: 'ura-techmujin',
    source: 'note',
    author: 'numa08@開発とか',
    imageUrl: 'https://d2l930y2yx77uc.cloudfront.net/production/social_images/538feb9256fa29a9e6879222a332175241c36a30.png',
  },
  {
    url: 'https://note.com/numa08_itdevelop/n/n1579c41e3cd7',
    title: '「春の裏テック無尽」を開催しました！！',
    publishedAt: '2026-04-30',
    community: '裏テック無尽',
    communityKey: 'ura-techmujin',
    source: 'note',
    author: 'numa08@開発とか',
    imageUrl: 'https://assets.st-note.com/production/uploads/images/271836104/rectangle_large_type_2_8aeadcc3a9f836d8d35f15db7e55998d.png?width=800',
  },
  {
    url: 'https://houtoupm.hatenablog.com/entry/2025/09/01/093049',
    title: 'Kofu.なんか #1 ~Drinkup & TechTalk~を開催しました',
    publishedAt: '2025-09-01',
    community: 'Houtou.pm',
    communityKey: 'houtoupm',
    source: 'はてなブログ',
    imageUrl: 'https://cdn.image.st-hatena.com/image/scale/402571d01a3d1e7658a843dc4c85bab963de7cca/backend=imagemagick;version=1;width=1300/https%3A%2F%2Fcdn-ak.f.st-hatena.com%2Fimages%2Ffotolife%2Fa%2Fanatofuz%2F20250901%2F20250901085020.png',
  },
  {
    url: 'https://houtoupm.hatenablog.com/entry/2025/06/02/185526',
    title: 'Houtou.pm #1 を開催しました',
    publishedAt: '2025-06-02',
    community: 'Houtou.pm',
    communityKey: 'houtoupm',
    source: 'はてなブログ',
    imageUrl: 'https://cdn.image.st-hatena.com/image/scale/686c7942c947b84b85eaafa3d6fff04ac42e00de/backend=imagemagick;version=1;width=1300/https%3A%2F%2Fcdn-ak.f.st-hatena.com%2Fimages%2Ffotolife%2Fa%2Fanatofuz%2F20250602%2F20250602183757.jpg',
  },
  {
    url: 'https://kintonecafe-yamanashi.qloba.com/activities/15139',
    title: 'よっちゃばれっkintone無尽！Vol.0@開催報告',
    publishedAt: '2023-09-16',
    community: 'kintone Café 山梨',
    communityKey: 'kintone-cafe-yamanashi',
    source: '公式サイト',
    imageUrl: 'https://dl.qloba.info/uploads/projects/activity_eyecatch/image/6452/f4ea5b40-8367-4c67-a4d9-5588a4d0eba0.jpeg',
  },
  {
    url: 'https://kintonecafe-yamanashi.qloba.com/activities/14663',
    title: 'kintone Café 山梨 Vol.1 @開催報告',
    publishedAt: '2023-06-10',
    community: 'kintone Café 山梨',
    communityKey: 'kintone-cafe-yamanashi',
    source: '公式サイト',
    imageUrl: 'https://dl.qloba.info/uploads/projects/activity_eyecatch/image/5895/ee35c2a5-f589-41d6-9eee-22ec280dbd08.jpg',
  },
];
