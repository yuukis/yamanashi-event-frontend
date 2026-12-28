import { siteConfig } from '../../site.config';

// site.config.ts の値を、画面・Pages Functions・OGP画像サーバーから使う形にしたもの。
const { site, region, operator, repositories, features } = siteConfig;

export const SITE_URL = site.url;
export const SITE_HOST = new URL(site.url).host;
export const SITE_NAME = site.name;
// ロゴで太字にする部分と、その残り
export const SITE_NAME_EMPHASIS = site.name.startsWith(site.nameEmphasis) ? site.nameEmphasis : '';
export const SITE_NAME_REST = site.name.slice(SITE_NAME_EMPHASIS.length);
export const FIRST_EVENT_YEAR = site.firstEventYear;

export const REGION_NAME = region.name;
export const REGION_KANA = region.kana;
export const REGION_ROMAJI = region.romaji;
export const PREFECTURE_NAME = region.prefecture;

export const API_ORIGIN = siteConfig.apiOrigin;

// 使わない機能は null
export const ARCHIVE_SOURCE = features.archiveSource;
export const ICAL_URL = features.icalUrl;
export const ICAL_SOURCE_URL = features.icalSourceUrl;
export const FEED_ORIGIN = features.feedOrigin;
export const NOTIFY_ORIGIN = features.notifyOrigin;
export const SYNC_ORIGIN = features.syncOrigin;
export const X_ACCOUNT = features.xAccount;
export const X_ACCOUNT_URL = X_ACCOUNT && `https://x.com/${X_ACCOUNT}`;
export const SHOW_FUJI = siteConfig.showFuji;

export const OPERATOR_NAME = operator.name;
export const OPERATOR_PROFILE_URL = operator.profileUrl;
export const OPERATOR_X_URL = operator.xUrl;
export const REPOSITORIES = [repositories.frontend, ...repositories.others];
export const SOURCE_REPOSITORY_URL = `https://github.com/${repositories.frontend}`;
export const CUSTOMIZE_GUIDE_URL = `${SOURCE_REPOSITORY_URL}/blob/main/docs/customize.ja.md`;

// 「はじめての方へ」の、星の引き継ぎがある行のアンカー。年のまとめなど他のページから直接飛べるようにする。
export const GUIDE_SYNC_ANCHOR = 'sync';
export const GUIDE_SYNC_PATH = `/guide#${GUIDE_SYNC_ANCHOR}`;
