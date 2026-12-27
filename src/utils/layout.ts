// リニューアル後のページ(トップ・年別・コミュニティ詳細)で共通の本文幅。
export const CONTENT_MAX_W = '1120px';

// 本文 + 右サイドバー(lg 以上)の2カラム。サイドバー幅はトップページの
// カレンダーパネルが収まる幅に合わせる。
export const SIDEBAR_GRID_COLUMNS = { base: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 18.75rem' };

// 固定ヘッダーに隠れないよう、アンカー移動の着地位置を下げる量。
export const ANCHOR_SCROLL_MARGIN_TOP = { base: '4.5rem', md: '5.5rem' };

// スキップリンクの移動先にする、各ページの本文(<main>)の id。
export const MAIN_CONTENT_ID = 'main-content';
