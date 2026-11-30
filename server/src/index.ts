import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { createServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/types.js';
import { prepareAudio, streamAudio } from './audio.js';
import { advance, positionOf, pushChat, snapshot, syncPlayback, RoomStore, type Room } from './rooms.js';
import { getVideoInfo } from './youtube.js';

const PORT = Number(process.env.PORT) || 3001;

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
type SocketData = { roomCode?: string };
const dataOf = (socket: AppSocket) => socket.data as SocketData;

function cleanName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim().slice(0, 24) : '';
  return name || 'Guest';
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
      syncPlayback(current, false, 0, false);
      io.to(room.code).emit('notice', 'Could not load audio for this track. Try another link.');
      broadcast(current);
    }
    return;
  }

  const current = store.get(room.code);
  if (!current || current.currentTrack?.id !== trackId) return;
  syncPlayback(current, true, 0, false);
  broadcast(current);
}

/** Warm a queued track's cache in the background so skips feel instant. */
function warmTrack(roomCode: string, trackId: string): void {
  void prepareAudio(trackId).catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    const room = store.get(roomCode);
    if (room) console.error(`[audio] warm failed for ${trackId} in ${roomCode}:`, message);
  });
}

function joinRoom(socket: AppSocket, room: Room): void {
  leaveRoom(socket);
  keepRoomAlive(room.code);
  dataOf(socket).roomCode = room.code;
  socket.join(room.code);
  if (!room.participants.some((p) => p.id === socket.id)) {
    room.participants.push({ id: socket.id, name: cleanName(socket.data.name), isHost: room.hostId === socket.id });
  }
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
    room.participants[0].isHost = true;
    io.to(code).emit('notice', `${room.participants[0].name} is now the host.`);
  }
  broadcast(room);
}

io.on('connection', (socket) => {
  socket.on('room:create', (name, ack) => {
    socket.data.name = cleanName(name);
    const room = store.create({
      id: socket.id,
      name: socket.data.name,
      isHost: true,
    });
    joinRoom(socket, room);
    ack({ ok: true, data: room.code });
    broadcast(room);
  });

  socket.on('room:join', ({ code, name }, ack) => {
    const room = store.get(code ?? '');
    if (!room) {
      ack({ ok: false, error: 'No room found with that code.' });
      return;
    }
    socket.data.name = cleanName(name);
    joinRoom(socket, room);
    ack({ ok: true, data: room.code });
    broadcast(room);
    io.to(room.code).emit('notice', `${socket.data.name} joined the room.`);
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

  socket.on('track:add', async (url, ack) => {
    const room = roomFor(socket);
    if (!room) {
      ack({ ok: false, error: 'Join a room first.' });
      return;
    }
    try {
      const info = await getVideoInfo(url);
      const participant = room.participants.find((p) => p.id === socket.id);
      let preparingId: string | null = null;
      if (!room.currentTrack && room.queue.length === 0) {
        room.currentTrack = {
          ...info,
          addedById: socket.id,
          addedByName: participant?.name ?? 'Guest',
          addedAt: Date.now(),
          votes: [],
        };
        syncPlayback(room, false, 0, true);
        preparingId = info.id;
      } else {
        if (room.currentTrack?.id === info.id || room.queue.some((t) => t.id === info.id)) {
          ack({ ok: false, error: 'That track is already in the room.' });
          return;
        }
        if (room.queue.length >= 100) {
          ack({ ok: false, error: 'The queue is full.' });
          return;
        }
        room.queue.push({
          ...info,
          addedById: socket.id,
          addedByName: participant?.name ?? 'Guest',
          addedAt: Date.now(),
          votes: [],
        });
        warmTrack(room.code, info.id);
      }
      broadcast(room);
      ack({ ok: true });
      if (preparingId) void startPreparedTrack(room, preparingId);
    } catch (error) {
      ack({ ok: false, error: error instanceof Error ? error.message : 'Failed to add track.' });
    }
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

  socket.on('disconnect', () => leaveRoom(socket));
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
