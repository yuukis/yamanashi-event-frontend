import { PREFECTURE_NAME, SITE_NAME, SITE_URL } from '../src/utils/site';
import { SEARCH_PATH } from '../src/utils/siteSearch';

// 検索ページ(/search)の URL を共有したときに出すタイトルと説明。
// 検索した言葉は入れない(好きな文言をサイトの名前で出せてしまうため)。
export const SEARCH_META = {
  title: `イベントを検索 - ${SITE_NAME}`,
  description: `${PREFECTURE_NAME}内で開催されるIT勉強会・イベントを、これからの予定から過去の開催までまとめて検索できます。`,
  ogUrl: `${SITE_URL}${SEARCH_PATH}`,
  // 言葉ごとに URL が増えるので、検索エンジンには載せない
  headExtraHtml: '<meta name="robots" content="noindex" />',
};

export function isSearchPath(pathname: string): boolean {
  return pathname === SEARCH_PATH || pathname === `${SEARCH_PATH}/`;
}
