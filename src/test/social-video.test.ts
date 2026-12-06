import { describe, expect, it } from 'vitest';
import { getSocialVideoEmbedUrl } from '@/lib/socialVideo';

describe('social video embeds', () => {
  it('converts supported Instagram, TikTok and YouTube links into player URLs', () => {
    expect(getSocialVideoEmbedUrl('https://www.instagram.com/reel/C0ffee_12/')).toBe('https://www.instagram.com/reel/C0ffee_12/embed/');
    expect(getSocialVideoEmbedUrl('https://www.tiktok.com/@roundneck/video/1234567890123456789')).toBe('https://www.tiktok.com/embed/v2/1234567890123456789');
    expect(getSocialVideoEmbedUrl('https://youtu.be/abC_123-XyZ?t=12')).toBe('https://www.youtube-nocookie.com/embed/abC_123-XyZ');
    expect(getSocialVideoEmbedUrl('https://www.youtube.com/shorts/abC_123-XyZ')).toBe('https://www.youtube-nocookie.com/embed/abC_123-XyZ');
  });

  it('rejects profile-only, unsupported, malformed and non-HTTPS URLs', () => {
    expect(getSocialVideoEmbedUrl('https://www.instagram.com/roundneckng/')).toBeNull();
    expect(getSocialVideoEmbedUrl('https://example.com/video/123')).toBeNull();
    expect(getSocialVideoEmbedUrl('http://youtu.be/abC_123-XyZ')).toBeNull();
    expect(getSocialVideoEmbedUrl('not a URL')).toBeNull();
  });
});
