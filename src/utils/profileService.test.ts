import { describe, it, expect } from 'vitest';
import { getProfileService } from './profileService';

describe('getProfileService', () => {
  it('tells the service from the host', () => {
    expect(getProfileService('https://github.com/yamanashi')).toBe('github');
    expect(getProfileService('https://www.github.com/yamanashi')).toBe('github');
    expect(getProfileService('https://connpass.com/user/yamanashi/')).toBe('connpass');
    expect(getProfileService('https://x.com/yamanashi')).toBe('x');
    expect(getProfileService('https://twitter.com/yamanashi')).toBe('x');
    expect(getProfileService('https://www.facebook.com/yamanashi')).toBe('facebook');
    expect(getProfileService('https://example.com/')).toBeNull();
    expect(getProfileService('not a url')).toBeNull();
  });
});
