import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ytdlp = require('yt-dlp-exec') as (
  url: string,
  options: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

export interface VideoInfo {
  id: string;
  title: string;
  uploader: string;
  duration: number;
  thumbnail: string;
  url: string;
}

/** Extract a video id from the YouTube link formats people actually paste. */
export function parseVideoId(input: string): string {
  const raw = input.trim();
  let parsed: URL;
  try {
    parsed = new URL(raw.includes('://') ? raw : `https://${raw}`);
  } catch {
    throw new Error('That does not look like a valid URL.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const allowed = ['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'youtu.be'];
  if (!allowed.includes(host)) {
    throw new Error('Please paste a YouTube link (youtube.com or youtu.be).');
  }

  let id = '';
  if (host === 'youtu.be') {
    id = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
  } else if (parsed.pathname.startsWith('/shorts/') || parsed.pathname.startsWith('/embed/')) {
    id = parsed.pathname.split('/').filter(Boolean)[1] ?? '';
  } else {
    id = parsed.searchParams.get('v') ?? '';
  }

  id = id.split(/[?&#]/)[0];
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) {
    if (parsed.searchParams.has('list')) {
      throw new Error('Playlists are not supported yet — paste a single video link.');
    }
    throw new Error('Could not find a video ID in that link.');
  }

  return id;
}

export function videoUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

/** Ask yt-dlp for metadata only — no download. */
export async function getVideoInfo(input: string): Promise<VideoInfo> {
  const id = parseVideoId(input);
  let info: Record<string, unknown>;
  try {
    info = await ytdlp(videoUrl(id), {
      dumpSingleJson: true,
      skipDownload: true,
      noWarnings: true,
      noCheckCertificate: true,
      preferFreeFormats: true,
      noPlaylist: true,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(friendlyError(message));
  }

  const thumbnails = info.thumbnails as Array<{ url?: string }> | undefined;
  const thumbnail =
    (info.thumbnail as string | undefined) ??
    thumbnails?.at(-1)?.url ??
    `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

  return {
    id,
    title: (info.title as string) || 'Untitled',
    uploader: (info.uploader as string) || (info.channel as string) || 'Unknown',
    duration: Math.max(0, Math.round(Number(info.duration) || 0)),
    thumbnail,
    url: videoUrl(id),
  };
}

function friendlyError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('private') || lower.includes('unavailable')) return 'This video is unavailable or private.';
  if (lower.includes('sign in') || lower.includes('bot')) return 'YouTube is blocking this request right now. Try another link.';
  if (lower.includes('not found')) return 'Video not found.';
  return 'Could not read that video. Check the link and try again.';
}
