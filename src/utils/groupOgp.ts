import { countKeywords } from './eventKeywords';
import { isVisibleEvent } from './eventGroups';
import { hashOgpContent } from './ogpHash';
import type { ApiEvent, ApiGroup } from '../types/events';

// コミュニティごとの OGP 画像の決まりごと。コミュニティのページの案内(functions/_middleware.ts)、
// 画像を返す Pages Function(functions/ogp/group/[file].ts)、画像を作るサーバー(ogp/)と、
// ページの共有カードの見本(routes/Group.tsx)が使う。アプリからも読めるよう src/utils に置く。

// 画像を作るのに要る項目
export const GROUP_OGP_FIELDS = ['key', 'title', 'sub_title', 'image_url'] as const;
export type OgpGroup = Pick<ApiGroup, (typeof GROUP_OGP_FIELDS)[number]>;

// キーワードを数えるイベントの数と、画像に出す数。ページの帯と同じ。
// 数えるのは、新しい順の直近20件(中止を含めて数える)。ページ(routes/Group.tsx)が
// 1ページ目に持つ件数と同じにして、ページの共有カードの見本・ページの案内・画像サーバーが
// 同じイベントから同じ版を求められるようにする
export const GROUP_OGP_KEYWORD_SOURCE_COUNT = 20;
export const GROUP_OGP_KEYWORD_LIMIT = 5;
// 版に含める順位の数。どこにでも付く語を除いても、画像に出す5件が決まるだけの余裕を持たせる
const VERSIONED_KEYWORD_COUNT = 10;

// 画像のデザインを変えたら増やす。URL が変わり、保存済みの古い画像が使われなくなる。
// 2: キーワードの札と頭文字の色を、サイトと同じにした
const DESIGN_VERSION = 2;

const FILE_PATTERN = /^([\w-]{1,100})\.jpg$/;

// 直近20件のイベント(新しい順に渡す)に付くキーワードを、多い順に並べる。
// 20件を切り出してから中止のイベントを除くので、中止があると数える件数は20件より少なくなる
export function rankGroupKeywords(eventsNewestFirst: ApiEvent[]): string[] {
  const events = eventsNewestFirst.slice(0, GROUP_OGP_KEYWORD_SOURCE_COUNT).filter(isVisibleEvent);
  return countKeywords(events).map(([keyword]) => keyword);
}

// 画像に出すキーワード。どこにでも付く語(communityDirectory.ts の buildCommonKeywords)は、
// そのコミュニティらしさを表さないので除く
export function selectGroupOgpKeywords(rankedKeywords: string[], commonKeywords: ReadonlySet<string>): string[] {
  return rankedKeywords.filter((keyword) => !commonKeywords.has(keyword)).slice(0, GROUP_OGP_KEYWORD_LIMIT);
}

// 画像に出す内容から決まる版。ページの案内ではどこにでも付く語が分からないため、除く前の順位で決める。
// 除く語が変わったときは、画像を作るサーバーが保存の名前で見分けて作り直す。
export function getGroupOgpVersion(group: OgpGroup, rankedKeywords: string[]): string {
  return hashOgpContent(JSON.stringify([
    DESIGN_VERSION,
    group.title,
    group.sub_title ?? '',
    group.image_url ?? '',
    rankedKeywords.slice(0, VERSIONED_KEYWORD_COUNT),
  ]));
}

// 保存の名前に使う、実際に描く内容からの版
export function getGroupOgpContentVersion(group: OgpGroup, keywords: string[]): string {
  return hashOgpContent(JSON.stringify([DESIGN_VERSION, group.title, group.sub_title ?? '', group.image_url ?? '', keywords]));
}

export function buildGroupOgpPath(group: OgpGroup, rankedKeywords: string[]): string | null {
  return FILE_PATTERN.test(`${group.key}.jpg`)
    ? `/ogp/group/${group.key}.jpg?v=${getGroupOgpVersion(group, rankedKeywords)}`
    : null;
}

export function parseGroupOgpFile(file: string): { key: string } | null {
  const key = FILE_PATTERN.exec(file)?.[1];
  return key ? { key } : null;
}
