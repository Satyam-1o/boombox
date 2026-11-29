import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export type Ytdlp = (
  url: string,
  options: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

export const ytdlp = require('yt-dlp-exec') as Ytdlp;

/** Apply optional YouTube credentials/routing to every yt-dlp invocation. */
export function ytdlpOptions(options: Record<string, unknown>): Record<string, unknown> {
  const cookies = process.env.YOUTUBE_COOKIES_FILE?.trim();
  const proxy = process.env.YOUTUBE_PROXY?.trim();
  return {
    ...options,
    // YouTube's signature/n challenges need a JS runtime; Node is always installed.
    jsRuntimes: 'node',
    ...(cookies ? { cookies } : {}),
    ...(proxy ? { proxy } : {}),
  };
}
