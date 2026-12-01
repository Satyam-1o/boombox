import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { createServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import type { AddTrackSkip, AudioStatus, ClientToServerEvents, ServerToClientEvents } from '../../shared/types.js';
import { isAudioCached, prepareAudio, streamAudio } from './audio.js';
import { advance, positionOf, pushChat, snapshot, syncPlayback, RoomStore, type Member, type Room } from './rooms.js';
import { getPlaylistInfo, getVideoInfo, isPlaylistUrl, type VideoInfo } from './youtube.js';

const PORT = Number(process.env.PORT) || 3001;
const MAX_LINKS = 10;
const MAX_PLAYLIST_TRACKS = 10;
const MAX_PASSCODE = 24;
// Per-participant throttles to keep one person from flooding the room.
const ADD_RATE_LIMIT = { limit: 4, windowMs: 30_000 };
const CHAT_RATE_LIMIT = { limit: 8, windowMs: 10_000 };

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/audio/:id', async (req, res, next) => {
  try {
    await streamAudio(req.params.id, req, res);
  } catch (error) {
    next(error);
  }
});

const clientDist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => res.sendFile(`${clientDist}index.html`));
}

const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: true, credentials: true },
});

const store = new RoomStore();
// Rooms linger briefly after everyone disconnects so a flaky connection can rejoin.
const emptyTimers = new Map<string, NodeJS.Timeout>();

function keepRoomAlive(code: string): void {
  const timer = emptyTimers.get(code);
  if (timer) {
    clearTimeout(timer);
    emptyTimers.delete(code);
  }
}

type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type SocketData = { roomCode?: string; name?: string; token?: string };
const dataOf = (socket: AppSocket) => socket.data as SocketData;

function cleanName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim().slice(0, 24) : '';
  return name || 'Guest';
}

/** Sliding-window throttle keyed by socket, e.g. "abc:chat". */
const rateBuckets = new Map<string, number[]>();

function underRateLimit(socketId: string, kind: string, limit: number, windowMs: number): boolean {
  const key = `${socketId}:${kind}`;
  const now = Date.now();
  const hits = (rateBuckets.get(key) ?? []).filter((at) => now - at < windowMs);
  if (hits.length >= limit) {
    rateBuckets.set(key, hits);
    return false;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return true;
}

function clearRateLimits(socketId: string): void {
  for (const key of rateBuckets.keys()) {
    if (key.startsWith(`${socketId}:`)) rateBuckets.delete(key);
  }
}

function broadcast(room: Room): void {
  io.to(room.code).emit('room:state', snapshot(room));
}

function roomFor(socket: AppSocket): Room | undefined {
  const code = dataOf(socket).roomCode;
  return code ? store.get(code) : undefined;
}

/** Start the playback clock only once the audio file is actually available. */
async function startPreparedTrack(room: Room, trackId: string): Promise<void> {
  try {
    await prepareAudio(trackId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[audio] prepare failed for ${trackId}:`, message);
    const current = store.get(room.code);
    if (current?.currentTrack?.id === trackId) {
      current.currentTrack.audioStatus = 'error';
      syncPlayback(current, false, 0, false);
      io.to(room.code).emit('notice', 'Could not load audio for this track. Try another link.');
      broadcast(current);
    }
    return;
  }

  const current = store.get(room.code);
  if (!current || current.currentTrack?.id !== trackId) return;
  current.currentTrack.audioStatus = 'ready';
  syncPlayback(current, true, 0, false);
  broadcast(current);
}

/** Update a track's audio status wherever it appears in the room. */
function setAudioStatus(roomCode: string, trackId: string, status: AudioStatus): void {
  const room = store.get(roomCode);
  if (!room) return;
  let changed = false;
  for (const track of [room.currentTrack, ...room.queue, ...room.history]) {
    if (track?.id === trackId && track.audioStatus !== status) {
      track.audioStatus = status;
      changed = true;
    }
  }
  if (changed) broadcast(room);
}

/**
 * Warm queued tracks one at a time in the background, updating their status as
 * each file finishes. Serialising avoids a burst of yt-dlp downloads on playlists.
 */
let warmQueue: Promise<void> = Promise.resolve();
const warming = new Set<string>();

function warmTrack(roomCode: string, trackId: string): void {
  if (warming.has(trackId)) return;
  warming.add(trackId);
  warmQueue = warmQueue.then(async () => {
    try {
      await prepareAudio(trackId);
      setAudioStatus(roomCode, trackId, 'ready');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[audio] warm failed for ${trackId} in ${roomCode}:`, message);
      setAudioStatus(roomCode, trackId, 'error');
    } finally {
      warming.delete(trackId);
    }
  });
}

/** Split pasted text into individual links (one per line, or whitespace/comma separated). */
function splitLinks(input: string): string[] {
  return input
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function shortLink(url: string): string {
  return url.length > 48 ? `${url.slice(0, 45)}…` : url;
}

/** Resolve several video links with limited concurrency, collecting failures instead of aborting. */
async function resolveVideos(
  urls: string[],
): Promise<{ infos: VideoInfo[]; skipped: AddTrackSkip[] }> {
  const results = new Array<VideoInfo | { error: string; url: string }>(urls.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(3, urls.length) }, async () => {
    while (cursor < urls.length) {
      const index = cursor++;
      const url = urls[index];
      try {
        results[index] = await getVideoInfo(url);
      } catch (error) {
        results[index] = {
          error: error instanceof Error ? error.message : 'Could not read that link.',
          url,
        };
      }
    }
  });
  await Promise.all(workers);

  const infos: VideoInfo[] = [];
  const skipped: AddTrackSkip[] = [];
  for (const result of results) {
    if ('error' in result) skipped.push({ label: shortLink(result.url), reason: result.error });
    else infos.push(result);
  }
  return { infos, skipped };
}

function joinRoom(socket: AppSocket, room: Room, token: string, name: string): void {
  leaveRoom(socket);
  keepRoomAlive(room.code);
  dataOf(socket).roomCode = room.code;
  dataOf(socket).name = name;
  dataOf(socket).token = token;
  socket.join(room.code);

  // A reconnecting member keeps their slot: drop any stale entry for this token.
  const previous = room.participants.find((p) => p.token === token && p.id !== socket.id);
  if (previous && room.hostId === previous.id) room.hostId = socket.id;
  // The host token always maps back to the host role, so a returning host keeps control.
  if (token === room.hostToken) room.hostId = socket.id;
  room.participants = room.participants.filter((p) => p.id !== socket.id && p.token !== token);
  room.participants.push({ id: socket.id, name, isHost: room.hostId === socket.id, token });
}

function leaveRoom(socket: AppSocket): void {
  const code = dataOf(socket).roomCode;
  if (!code) return;
  dataOf(socket).roomCode = undefined;
  socket.leave(code);

  const room = store.get(code);
  if (!room) return;
  room.participants = room.participants.filter((p) => p.id !== socket.id);

  if (room.participants.length === 0) {
    const timer = setTimeout(() => {
      if (store.get(code)?.participants.length === 0) store.delete(code);
      emptyTimers.delete(code);
    }, 60_000);
    emptyTimers.set(code, timer);
    return;
  }

  if (room.hostId === socket.id) {
    room.hostId = room.participants[0].id;
    room.hostToken = room.participants[0].token;
    room.participants[0].isHost = true;
    io.to(code).emit('notice', `${room.participants[0].name} is now the host.`);
  }
  broadcast(room);
}

io.on('connection', (socket) => {
  socket.on('room:create', (name, ack) => {
    const clean = cleanName(name);
    const token = randomUUID();
    const host: Member = { id: socket.id, name: clean, isHost: true, token };
    const room = store.create(host);
    joinRoom(socket, room, token, clean);
    ack({ ok: true, data: { code: room.code, token } });
    broadcast(room);
  });

  socket.on('room:join', ({ code, name, passcode, token }, ack) => {
    const room = store.get(code ?? '');
    if (!room) {
      ack({ ok: false, error: 'No room found with that code.', code: 'not-found' });
      return;
    }

    const clean = cleanName(name);
    // A valid token means this is a returning member, who may bypass lock/passcode.
    const returning = typeof token === 'string' && room.tokens.has(token);
    if (!returning) {
      if (room.locked) {
        ack({ ok: false, error: 'This room is locked by the host.', code: 'locked' });
        return;
      }
      if (room.passcode && room.passcode !== (typeof passcode === 'string' ? passcode.trim() : '')) {
        ack({ ok: false, error: 'That passcode is not correct.', code: 'passcode' });
        return;
      }
    }

    const effectiveToken = returning ? (token as string) : randomUUID();
    room.tokens.add(effectiveToken);
    joinRoom(socket, room, effectiveToken, clean);
    ack({ ok: true, data: { code: room.code, token: effectiveToken } });
    broadcast(room);
    io.to(room.code).emit('notice', `${clean} joined the room.`);
  });

  socket.on('room:leave', () => leaveRoom(socket));

  socket.on('room:setGuestSkip', (allow, ack) => {
    const room = roomFor(socket);
    if (!room) {
      ack({ ok: false, error: 'Join a room first.' });
      return;
    }
    if (room.hostId !== socket.id) {
      ack({ ok: false, error: 'Only the host can change this setting.' });
      return;
    }
    room.allowGuestSkip = Boolean(allow);
    broadcast(room);
    io.to(room.code).emit(
      'notice',
      room.allowGuestSkip
        ? 'The host allowed everyone to skip and reorder tracks.'
        : 'Only the host can skip or reorder tracks now.',
    );
    ack({ ok: true });
  });

  socket.on('room:setLocked', (locked, ack) => {
    const room = roomFor(socket);
    if (!room) {
      ack({ ok: false, error: 'Join a room first.' });
      return;
    }
    if (room.hostId !== socket.id) {
      ack({ ok: false, error: 'Only the host can lock the room.' });
      return;
    }
    room.locked = Boolean(locked);
    broadcast(room);
    io.to(room.code).emit(
      'notice',
      room.locked
        ? 'The host locked the room. New listeners cannot join with the code or link.'
        : 'The room is open again for new listeners.',
    );
    ack({ ok: true });
  });

  socket.on('room:setPasscode', (passcode, ack) => {
    const room = roomFor(socket);
    if (!room) {
      ack({ ok: false, error: 'Join a room first.' });
      return;
    }
    if (room.hostId !== socket.id) {
      ack({ ok: false, error: 'Only the host can set a passcode.' });
      return;
    }
    const clean = typeof passcode === 'string' ? passcode.trim().slice(0, MAX_PASSCODE) : '';
    room.passcode = clean || null;
    broadcast(room);
    io.to(room.code).emit(
      'notice',
      room.passcode ? 'The host set a room passcode.' : 'The room passcode was removed.',
    );
    ack({ ok: true });
  });

  socket.on('room:kick', (participantId, ack) => {
    const room = roomFor(socket);
    if (!room) {
      ack({ ok: false, error: 'Join a room first.' });
      return;
    }
    if (room.hostId !== socket.id) {
      ack({ ok: false, error: 'Only the host can remove listeners.' });
      return;
    }
    if (participantId === socket.id) {
      ack({ ok: false, error: 'You are the host of this room.' });
      return;
    }
    const member = room.participants.find((p) => p.id === participantId);
    if (!member) {
      ack({ ok: false, error: 'That listener already left.' });
      return;
    }

    room.participants = room.participants.filter((p) => p.id !== participantId);
    // Revoke the token so a removed listener cannot slip back in through a locked room.
    room.tokens.delete(member.token);

    const target = io.sockets.sockets.get(participantId);
    if (target) {
      const targetData = dataOf(target as AppSocket);
      targetData.roomCode = undefined;
      target.leave(room.code);
      target.emit('room:kicked', 'The host removed you from the room.');
    }

    broadcast(room);
    io.to(room.code).emit('notice', `${member.name} was removed from the room.`);
    ack({ ok: true });
  });

  socket.on('track:add', async (input, ack) => {
    const room = roomFor(socket);
    if (!room) {
      ack({ ok: false, error: 'Join a room first.' });
      return;
    }

    const tokens = splitLinks(input);
    if (tokens.length === 0) {
      ack({ ok: false, error: 'Paste a YouTube link first.' });
      return;
    }

    if (room.hostId !== socket.id && !underRateLimit(socket.id, 'add', ADD_RATE_LIMIT.limit, ADD_RATE_LIMIT.windowMs)) {
      ack({ ok: false, error: 'Take a breather — you are adding links very quickly.', code: 'rate-limited' });
      return;
    }

    const participant = room.participants.find((p) => p.id === socket.id);
    const addedByName = participant?.name ?? 'Guest';

    let infos: VideoInfo[] = [];
    let skipped: AddTrackSkip[] = [];
    let playlistTitle: string | null = null;
    let requested = tokens.length;

    try {
      if (tokens.length === 1 && isPlaylistUrl(tokens[0])) {
        const playlist = await getPlaylistInfo(tokens[0], MAX_PLAYLIST_TRACKS);
        playlistTitle = playlist.title;
        requested = playlist.videos.length;
        infos = playlist.videos;
        skipped = playlist.skipped;
        if (infos.length === 0) {
          ack({ ok: false, error: 'That playlist has no playable tracks.' });
          return;
        }
      } else {
        if (tokens.length > MAX_LINKS) {
          ack({ ok: false, error: `Paste up to ${MAX_LINKS} links at a time.` });
          return;
        }
        const resolved = await resolveVideos(tokens);
        infos = resolved.infos;
        skipped = resolved.skipped;
      }
    } catch (error) {
      ack({ ok: false, error: error instanceof Error ? error.message : 'Failed to add tracks.' });
      return;
    }

    let added = 0;
    let preparingId: string | null = null;

    for (const info of infos) {
      if (room.currentTrack?.id === info.id || room.queue.some((t) => t.id === info.id)) {
        skipped.push({ label: info.title, reason: 'Already in the room.' });
        continue;
      }

      const track = {
        ...info,
        addedById: socket.id,
        addedByName,
        addedAt: Date.now(),
        votes: [] as string[],
        audioStatus: (isAudioCached(info.id) ? 'ready' : 'loading') as AudioStatus,
      };

      if (!room.currentTrack && room.queue.length === 0) {
        room.currentTrack = track;
        syncPlayback(room, false, 0, true);
        preparingId = info.id;
        added++;
        continue;
      }

      if (room.queue.length >= 100) {
        skipped.push({ label: info.title, reason: 'The queue is full.' });
        continue;
      }

      room.queue.push(track);
      added++;
      if (track.audioStatus === 'loading') warmTrack(room.code, info.id);
    }

    if (added === 0) {
      const reasons = [...new Set(skipped.map((item) => item.reason))];
      const reason =
        skipped.length === 1
          ? skipped[0].reason
          : reasons.length > 0
            ? `None of those tracks could be added. ${reasons.slice(0, 2).join(' ')}`
            : 'No tracks were added.';
      ack({ ok: false, error: reason });
      return;
    }

    broadcast(room);
    ack({ ok: true, data: { added, requested, playlistTitle, skipped } });
    if (preparingId) void startPreparedTrack(room, preparingId);
  });

  socket.on('track:vote', (trackId) => {
    const room = roomFor(socket);
    if (!room) return;
    const track = room.queue.find((t) => t.id === trackId);
    if (!track) return;
    track.votes = track.votes.includes(socket.id)
      ? track.votes.filter((id) => id !== socket.id)
      : [...track.votes, socket.id];
    broadcast(room);
  });

  socket.on('track:remove', (trackId, ack) => {
    const room = roomFor(socket);
    if (!room) {
      ack({ ok: false, error: 'Join a room first.' });
      return;
    }
    const index = room.queue.findIndex((t) => t.id === trackId);
    if (index === -1) {
      ack({ ok: false, error: 'Track is no longer in the queue.' });
      return;
    }
    const track = room.queue[index];
    const isHost = room.hostId === socket.id;
    if (!isHost && track.addedById !== socket.id) {
      ack({ ok: false, error: 'Only the host or the person who added it can remove a track.' });
      return;
    }
    room.queue.splice(index, 1);
    broadcast(room);
    ack({ ok: true });
  });

  socket.on('queue:reorder', (trackIds, ack) => {
    const room = roomFor(socket);
    if (!room) {
      ack({ ok: false, error: 'Join a room first.' });
      return;
    }
    if (room.hostId !== socket.id && !room.allowGuestSkip) {
      ack({ ok: false, error: 'Only the host can reorder the queue right now.' });
      return;
    }
    if (
      !Array.isArray(trackIds) ||
      trackIds.length !== room.queue.length ||
      trackIds.some((id) => typeof id !== 'string') ||
      new Set(trackIds).size !== trackIds.length
    ) {
      ack({ ok: false, error: 'The queue changed. Try again.' });
      return;
    }
    const byId = new Map(room.queue.map((track) => [track.id, track]));
    const ordered: typeof room.queue = [];
    for (const id of trackIds) {
      const track = byId.get(id);
      if (!track) {
        ack({ ok: false, error: 'The queue changed. Try again.' });
        return;
      }
      ordered.push(track);
    }
    room.queue = ordered;
    broadcast(room);
    ack({ ok: true });
  });

  socket.on('track:skip', (ack) => {
    const room = roomFor(socket);
    if (!room) {
      ack({ ok: false, error: 'Join a room first.' });
      return;
    }
    if (room.hostId !== socket.id && !room.allowGuestSkip) {
      ack({ ok: false, error: 'Only the host can skip right now.' });
      return;
    }
    const next = room.queue[0];
    advance(room);
    broadcast(room);
    ack({ ok: true });
    if (next && room.currentTrack?.id === next.id) void startPreparedTrack(room, next.id);
  });

  socket.on('playback:toggle', () => {
    const room = roomFor(socket);
    if (!room) return;
    if (!room.currentTrack) {
      const next = room.queue[0];
      if (!next) return;
      if (!advance(room)) return;
      broadcast(room);
      const nextId = next.id;
      const current = room.currentTrack as typeof next | null;
      if (current && current.id === nextId) void startPreparedTrack(room, nextId);
      return;
    } else if (room.playback.preparing) {
      // The track is still loading; don't start the clock ahead of the audio file.
      return;
    } else {
      syncPlayback(room, !room.playback.isPlaying, positionOf(room));
    }
    broadcast(room);
  });

  socket.on('playback:seek', (position) => {
    const room = roomFor(socket);
    if (!room || !room.currentTrack || !Number.isFinite(position)) return;
    const clamped = Math.max(0, Math.min(position, room.currentTrack.duration || position));
    syncPlayback(room, room.playback.isPlaying, clamped);
    broadcast(room);
  });

  // Fallback for tracks whose duration could not be resolved: the client reports the real end.
  socket.on('playback:ended', (trackId) => {
    const room = roomFor(socket);
    if (!room || room.currentTrack?.id !== trackId || !room.playback.isPlaying) return;
    if (advance(room)) broadcast(room);
  });

  socket.on('chat:send', (text) => {
    const room = roomFor(socket);
    if (!room) return;
    const clean = typeof text === 'string' ? text.trim().slice(0, 300) : '';
    if (!clean) return;
    if (!underRateLimit(socket.id, 'chat', CHAT_RATE_LIMIT.limit, CHAT_RATE_LIMIT.windowMs)) {
      socket.emit('notice', 'You are sending messages a little too quickly.');
      return;
    }
    const author = room.participants.find((p) => p.id === socket.id);
    pushChat(room, {
      id: `${Date.now()}-${socket.id}`,
      authorId: socket.id,
      authorName: author?.name ?? 'Guest',
      text: clean,
      at: Date.now(),
    });
    broadcast(room);
  });

  socket.on('disconnect', () => {
    leaveRoom(socket);
    clearRateLimits(socket.id);
  });
});

setInterval(() => {
  for (const room of store.all()) {
    if (room.participants.length === 0) continue;
    const position = positionOf(room);
    const duration = room.currentTrack?.duration ?? 0;

    if (room.playback.isPlaying && duration > 0 && position >= duration - 0.05) {
      const next = room.queue[0];
      advance(room);
      broadcast(room);
      if (next && room.currentTrack?.id === next.id) void startPreparedTrack(room, next.id);
      continue;
    }

    io.to(room.code).emit('playback:sync', {
      trackId: room.currentTrack?.id ?? null,
      isPlaying: room.playback.isPlaying,
      position,
      updatedAt: Date.now(),
      duration,
      preparing: room.playback.preparing,
    });
  }
}, 1000).unref();

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Boombox server listening on http://localhost:${PORT}`);
});
