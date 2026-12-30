// 自己紹介カードのプロフィールの URL が、どのサービスのものか。リンクにマークを添えるのに使う(Issue #224)
export type ProfileService = 'github' | 'connpass' | 'x' | 'facebook';

export function getProfileService(profileUrl: string): ProfileService | null {
  let host: string;
  try {
    host = new URL(profileUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
  if (host === 'github.com') {
    return 'github';
  }
  if (host === 'connpass.com' || host.endsWith('.connpass.com')) {
    return 'connpass';
  }
  if (host === 'x.com' || host === 'twitter.com') {
    return 'x';
  }
  if (host === 'facebook.com' || host === 'm.facebook.com' || host === 'fb.com') {
    return 'facebook';
  }
  return null;
}
