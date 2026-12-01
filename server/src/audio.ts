import { createReadStream, existsSync } from 'node:fs';
import { mkdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Request, Response } from 'express';
import { ytdlp, ytdlpOptions } from './ytdlp.js';

const CACHE_DIR = fileURLToPath(new URL('../.cache/audio/', import.meta.url));
const pending = new Map<string, Promise<string>>();

function audioPath(id: string): string {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) throw new Error('Invalid video id');
  return join(CACHE_DIR, `${id}.mp3`);
}

async function ensureAudio(id: string): Promise<string> {
  const target = audioPath(id);
  if (existsSync(target)) return target;

  const existing = pending.get(id);
  if (existing) return existing;

  const task = (async () => {
    await mkdir(CACHE_DIR, { recursive: true });
    try {
      await ytdlp(
        `https://www.youtube.com/watch?v=${id}`,
        ytdlpOptions({
          format: 'bestaudio/best',
          extractAudio: true,
          audioFormat: 'mp3',
          audioQuality: '3',
          output: join(CACHE_DIR, `${id}.%(ext)s`),
          noPlaylist: true,
          noWarnings: true,
          retries: 2,
        }),
      );
      if (!existsSync(target)) throw new Error('Extraction finished without an audio file.');
      return target;
    } catch (error) {
      // A failed extraction may have left a partial file behind.
      if (existsSync(target)) await unlink(target).catch(() => {});
      throw error;
    }
  })();

  pending.set(id, task);
  try {
    return await task;
  } finally {
    pending.delete(id);
  }
}

/** Whether a playable MP3 already exists in the cache. */
export function isAudioCached(id: string): boolean {
  try {
    return existsSync(audioPath(id));
  } catch {
    return false;
  }
}

/** Warm the cache before playback starts, so clients never wait for extraction. */
export async function prepareAudio(id: string): Promise<string> {
  return ensureAudio(id);
}

/** Serve a cached/transcoded audio file with byte-range support for seeking. */
export async function streamAudio(id: string, req: Request, res: Response): Promise<void> {
  let path: string;
  try {
    path = await ensureAudio(id);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[audio] failed for ${id}:`, message);
    if (!res.headersSent) {
      res.status(502).json({ error: 'Could not load audio for this video.' });
    }
    return;
  }

  const file = await stat(path);
  const size = file.size;
  const range = req.headers.range;

  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('Content-Disposition', 'inline');

  if (!range) {
    res.setHeader('Content-Length', size);
    res.status(200);
    createReadStream(path).pipe(res);
    return;
  }

  const match = /bytes=(\d*)-(\d*)/.exec(range);
  if (!match) {
    res.status(416).setHeader('Content-Range', `bytes */${size}`).end();
    return;
  }

  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;

  if (start > end || start >= size) {
    res.status(416).setHeader('Content-Range', `bytes */${size}`).end();
    return;
  }

  res.status(206);
  res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
  res.setHeader('Content-Length', end - start + 1);
  createReadStream(path, { start, end }).pipe(res);
}
