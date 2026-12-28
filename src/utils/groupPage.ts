import { FEED_ORIGIN, SITE_URL } from './site';
import type { ApiGroupDetail } from '../types/events';
import { isHttpUrl } from './safeUrl';

export function buildGroupPagePath(groupKey: string): string {
  return `/groups/${encodeURIComponent(groupKey)}`;
}

export function buildGroupPageUrl(groupKey: string): string {
  return `${SITE_URL}${buildGroupPagePath(groupKey)}`;
}

// RSS を使わないときは null
export function buildGroupFeedUrl(groupKey: string): string | null {
  return FEED_ORIGIN && `${FEED_ORIGIN}/${encodeURIComponent(groupKey)}/feed.xml`;
}

export function buildGroupFeedTitle(groupTitle: string): string {
  return `${groupTitle} - 新着・更新イベント`;
}

export function buildXProfileUrl(username?: string | null): string | null {
  const trimmed = username?.trim().replace(/^@/, '');
  if (!trimmed) {
    return null;
  }
  return `https://x.com/${encodeURIComponent(trimmed)}`;
}

export type GroupExternalLink = {
  id: string;
  label: string;
  url: string;
  variant: 'primary' | 'guide';
  fontWeight: 'normal' | 'bold';
};

export function buildGroupExternalLinks(group: ApiGroupDetail): GroupExternalLink[] {
  const links: GroupExternalLink[] = [];
  if (group.url) {
    links.push({ id: 'group-url', label: 'イベントに参加する', url: group.url, variant: 'primary', fontWeight: 'bold' });
  }
  if (group.website_url) {
    links.push({ id: 'website', label: '公式サイト', url: group.website_url, variant: 'guide', fontWeight: 'normal' });
  }
  const xUrl = buildXProfileUrl(group.x_username);
  if (xUrl) {
    links.push({ id: 'x', label: 'X(Twitter)', url: xUrl, variant: 'guide', fontWeight: 'normal' });
  }
  if (group.facebook_url) {
    links.push({ id: 'facebook', label: 'Facebook', url: group.facebook_url, variant: 'guide', fontWeight: 'normal' });
  }
  if (group.archive_url) {
    links.push({
      id: 'archive',
      label: 'アーカイブ元',
      url: group.archive_url,
      variant: 'guide',
      fontWeight: 'normal',
    });
  }
  // APIから来るURLをそのまま<a href target="_blank">に流すため、http/https以外は表示しない
  return links.filter((link) => isHttpUrl(link.url));
}
