import type { AddTrackSkip } from '../../shared/types.js';
import { ytdlp, ytdlpOptions } from './ytdlp.js';

export interface VideoInfo {
  id: string;
  title: string;
  uploader: string;
  duration: number;
  thumbnail: string;
  url: string;
}

export interface PlaylistInfo {
  title: string;
  videos: VideoInfo[];
  skipped: AddTrackSkip[];
}

const YOUTUBE_HOSTS = [
  'youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'youtu.be',
];

function parseYoutubeUrl(input: string): URL {
  const raw = input.trim();
  let parsed: URL;
  try {
    parsed = new URL(raw.includes('://') ? raw : `https://${raw}`);
  } catch {
    throw new Error('That does not look like a valid URL.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!YOUTUBE_HOSTS.includes(host)) {
    throw new Error('Please paste a YouTube link (youtube.com or youtu.be).');
  }
  return parsed;
}

/** Extract a video id from the YouTube link formats people actually paste. */
export function parseVideoId(input: string): string {
  const parsed = parseYoutubeUrl(input);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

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
    throw new Error('Could not find a video ID in that link.');
  }

  return id;
}

/** True when the link is a playlist rather than a specific video. */
export function isPlaylistUrl(input: string): boolean {
  try {
    parseVideoId(input);
    return false;
  } catch {
    try {
      parsePlaylistId(input);
      return true;
    } catch {
      return false;
    }
  }
}

export function parsePlaylistId(input: string): string {
  const parsed = parseYoutubeUrl(input);
  const id = parsed.searchParams.get('list') ?? '';
  if (!/^[a-zA-Z0-9_-]{10,}$/.test(id)) {
    throw new Error('Could not find a playlist in that link.');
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
    info = await ytdlp(
      videoUrl(id),
      ytdlpOptions({
        dumpSingleJson: true,
        skipDownload: true,
        noWarnings: true,
        noCheckCertificate: true,
        preferFreeFormats: true,
        noPlaylist: true,
      }),
    );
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
  if (lower.includes('does not exist')) return 'That playlist or video does not exist.';
  if (lower.includes('sign in') || lower.includes('bot')) return 'YouTube is blocking this request right now. Try another link.';
  if (lower.includes('not found')) return 'Video not found.';
  return 'Could not read that link. Check it and try again.';
}

/** Read up to `limit` tracks from a playlist in a single flat extraction. */
export async function getPlaylistInfo(input: string, limit: number): Promise<PlaylistInfo> {
  const listId = parsePlaylistId(input);
  let info: Record<string, unknown>;
  try {
    info = await ytdlp(
      `https://www.youtube.com/playlist?list=${listId}`,
      ytdlpOptions({
        dumpSingleJson: true,
        skipDownload: true,
        flatPlaylist: true,
        playlistEnd: limit,
        noWarnings: true,
        noCheckCertificate: true,
        preferFreeFormats: true,
      }),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(friendlyError(message));
  }

  const entries = Array.isArray(info.entries) ? (info.entries as Array<Record<string, unknown>>) : [];
  const videos: VideoInfo[] = [];
  const skipped: AddTrackSkip[] = [];

  for (const entry of entries) {
    const rawTitle = typeof entry.title === 'string' ? entry.title.trim() : '';
    const title = rawTitle || 'Untitled video';

    if (/^\[(private|deleted|unavailable) video\]$/i.test(title)) {
      skipped.push({ label: title, reason: 'Private or unavailable.' });
      continue;
    }

    const id = typeof entry.id === 'string' ? entry.id : '';
    if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) {
      skipped.push({ label: title, reason: 'Video unavailable.' });
      continue;
    }

    videos.push({
      id,
      title,
      uploader:
        (typeof entry.uploader === 'string' && entry.uploader) ||
        (typeof entry.channel === 'string' && entry.channel) ||
        'YouTube',
      duration: Math.max(0, Math.round(Number(entry.duration) || 0)),
      thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      url: videoUrl(id),
    });

    if (videos.length >= limit) break;
  }

  return {
    title: typeof info.title === 'string' && info.title.trim() ? info.title.trim() : 'Playlist',
    videos,
    skipped,
  };
}
