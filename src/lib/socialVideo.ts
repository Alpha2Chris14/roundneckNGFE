const VIDEO_ID = /^[a-zA-Z0-9_-]+$/;

export function getSocialVideoEmbedUrl(value: string): string | null {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:') {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, '');

  if (host === 'youtu.be') {
    const videoId = url.pathname.split('/').filter(Boolean)[0];
    return videoId && VIDEO_ID.test(videoId) ? `https://www.youtube-nocookie.com/embed/${videoId}` : null;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const videoId = url.searchParams.get('v')
      ?? url.pathname.match(/^\/(?:embed|shorts)\/([a-zA-Z0-9_-]+)/)?.[1];
    return videoId && VIDEO_ID.test(videoId) ? `https://www.youtube-nocookie.com/embed/${videoId}` : null;
  }

  if (host === 'instagram.com' || host === 'm.instagram.com') {
    const match = url.pathname.match(/^\/(reel|p|tv)\/([a-zA-Z0-9_-]+)\/?/);
    return match ? `https://www.instagram.com/${match[1]}/${match[2]}/embed/` : null;
  }

  if (host === 'tiktok.com' || host === 'm.tiktok.com') {
    const videoId = url.pathname.match(/^\/@[^/]+\/video\/(\d+)/)?.[1];
    return videoId ? `https://www.tiktok.com/embed/v2/${videoId}` : null;
  }

  return null;
}
