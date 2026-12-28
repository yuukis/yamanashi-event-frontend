import { PREFECTURE_NAME, SITE_NAME, SITE_URL } from '../src/utils/site';
import { SLIDES_PATH } from '../src/utils/slides';

// スライドモード(/slides)の URL を共有したときに出す、タイトル・説明・画像。
// 絞り込み(?group= など)によらず同じにする(共有のたびに API を呼ばず、取得の失敗にも左右されないように)。
export const SLIDES_META_TITLE = `スライドモード - ${SITE_NAME}`;
export const SLIDES_META_DESCRIPTION =
  `${PREFECTURE_NAME}内で開催されるIT勉強会・イベントの開催予定を、自動で切り替わるスライドで表示します。` +
  'イベント会場のスクリーンに投影して、次のイベントの案内に使えます。';
export const SLIDES_META_IMAGE = `${SITE_URL}/ogp-slides.png`;

// 共有先が開く URL(og:url)に残すパラメーター。スライドの中身や見た目を決めるものだけで、
// 計測用(utm_ など)は落とす。
const SLIDES_URL_PARAMS = ['group', 'keyword', 'area', 'days', 'limit', 'interval', 'theme'];

export function isSlidesPath(pathname: string): boolean {
  return pathname === SLIDES_PATH || pathname === `${SLIDES_PATH}/`;
}

export function buildSlidesShareUrl(search: string): string {
  const source = new URLSearchParams(search);
  const params = new URLSearchParams();
  for (const name of SLIDES_URL_PARAMS) {
    const value = source.get(name);
    if (value) {
      params.set(name, value);
    }
  }
  const query = params.toString();
  return `${SITE_URL}${SLIDES_PATH}${query ? `?${query}` : ''}`;
}

// head に足すタグ。X(Twitter)で大きな画像のカードにし、検索結果には出さない
// (投影用のページなので。robots.txt で止めると、共有時のカードも作られなくなるため、noindex で止める)。
export const SLIDES_META_HEAD_HTML =
  '<meta name="twitter:card" content="summary_large_image" />' +
  '<meta name="robots" content="noindex" />';
