import { io, type Socket } from 'socket.io-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Ack,
  AckErrorCode,
  AddTracksResult,
  ClientToServerEvents,
  PlaybackSync,
  RoomCredentials,
  RoomState,
  ServerToClientEvents,
} from '../../../shared/types';

type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface RoomError {
  message: string;
  code?: AckErrorCode;
}

const socket: AppSocket = io({
  autoConnect: true,
  reconnection: true,
  reconnectionDelay: 500,
  reconnectionDelayMax: 3000,
});

/** Member tokens let a listener reconnect to a locked room; scoped to the browser tab. */
const TOKEN_PREFIX = 'boombox-token:';

function readToken(code: string): string | undefined {
  try {
    return sessionStorage.getItem(TOKEN_PREFIX + code) ?? undefined;
  } catch {
    return undefined;
  }
}

function writeToken(code: string, token: string): void {
  try {
    sessionStorage.setItem(TOKEN_PREFIX + code, token);
  } catch {
    /* Storage can be unavailable in private modes; reconnect just falls back to a fresh identity. */
  }
}

function clearToken(code: string): void {
  try {
    sessionStorage.removeItem(TOKEN_PREFIX + code);
  } catch {
    /* ignore */
  }
}

function request<T = undefined>(event: keyof ClientToServerEvents, ...args: unknown[]): Promise<Ack<T>> {
  return new Promise((resolve) => {
    const emit = socket.emit as unknown as (this: AppSocket, ...params: unknown[]) => void;
    emit.call(socket, event, ...args, resolve);
  });
}

function errorMessage(res: Ack<unknown>): string | null {
  return res.ok ? null : res.error;
}

function roomError(res: Ack<unknown>): RoomError | null {
  return res.ok ? null : { message: res.error, code: res.code };
}

export function useRoom() {
  const [connected, setConnected] = useState(socket.connected);
  const [state, setState] = useState<RoomState | null>(null);
  const [sync, setSync] = useState<PlaybackSync | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const lastRoom = useRef<{ code: string; name: string } | null>(null);

  useEffect(() => {
    const onConnectionChange = () => {
      setConnected(socket.connected);
      if (socket.connected && lastRoom.current) {
        const { code, name } = lastRoom.current;
        socket.emit('room:join', { code, name, token: readToken(code) }, () => {});
      }
    };
    const onState = (next: RoomState) => {
      setState(next);
      const me = next.participants.find((p) => p.id === socket.id);
      if (me) {
        lastRoom.current = { code: next.code, name: me.name };
        setSync({
          trackId: next.playback.trackId,
          isPlaying: next.playback.isPlaying,
          position: next.playback.position,
          updatedAt: next.playback.updatedAt,
          duration: next.currentTrack?.duration ?? 0,
          preparing: next.playback.preparing,
        });
      }
    };
    const onSync = (next: PlaybackSync) => setSync(next);
    const onNotice = (message: string) => setNotice(message);
    const onKicked = (message: string) => {
      if (lastRoom.current) clearToken(lastRoom.current.code);
      lastRoom.current = null;
      setState(null);
      setSync(null);
      setNotice(message);
    };

    socket.on('connect', onConnectionChange);
    socket.on('disconnect', onConnectionChange);
    // The singleton socket may already be connected before React mounts its listeners.
    onConnectionChange();
    socket.on('room:state', onState);
    socket.on('playback:sync', onSync);
    socket.on('notice', onNotice);
    socket.on('room:kicked', onKicked);

    return () => {
      socket.off('connect', onConnectionChange);
      socket.off('disconnect', onConnectionChange);
      socket.off('room:state', onState);
      socket.off('playback:sync', onSync);
      socket.off('notice', onNotice);
      socket.off('room:kicked', onKicked);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const createRoom = useCallback(async (name: string) => {
    const res = await request<RoomCredentials>('room:create', name);
    if (res.ok && res.data) {
      lastRoom.current = { code: res.data.code, name };
      writeToken(res.data.code, res.data.token);
    }
    return roomError(res);
  }, []);

  const joinRoom = useCallback(async (code: string, name: string, passcode?: string) => {
    const clean = code.trim().toUpperCase();
    const res = await request<RoomCredentials>('room:join', {
      code: clean,
      name,
      passcode,
      token: readToken(clean),
    });
    if (res.ok && res.data) {
      lastRoom.current = { code: res.data.code, name };
      writeToken(res.data.code, res.data.token);
    }
    return roomError(res);
  }, []);

  const leaveRoom = useCallback(() => {
    socket.emit('room:leave');
    lastRoom.current = null;
    setState(null);
    setSync(null);
  }, []);

  const addTracks = useCallback(
    async (input: string) => request<AddTracksResult>('track:add', input),
    [],
  );
  const addTrack = useCallback(
    async (url: string) => {
      const res = await addTracks(url);
      return res.ok ? null : res.error;
    },
    [addTracks],
  );
  const setGuestSkip = useCallback(
    async (allow: boolean) => errorMessage(await request('room:setGuestSkip', allow)),
    [],
  );
  const setLocked = useCallback(
    async (locked: boolean) => errorMessage(await request('room:setLocked', locked)),
    [],
  );
  const setPasscode = useCallback(
    async (passcode: string | null) => errorMessage(await request('room:setPasscode', passcode)),
    [],
  );
  const kick = useCallback(
    async (participantId: string) => errorMessage(await request('room:kick', participantId)),
    [],
  );
  const vote = useCallback((trackId: string) => socket.emit('track:vote', trackId), []);
  const removeTrack = useCallback(async (trackId: string) => errorMessage(await request('track:remove', trackId)), []);
  const reorderQueue = useCallback(
    async (trackIds: string[]) => errorMessage(await request('queue:reorder', trackIds)),
    [],
  );
  const skip = useCallback(async () => errorMessage(await request('track:skip')), []);
  const toggle = useCallback(() => socket.emit('playback:toggle'), []);
  const seek = useCallback((position: number) => socket.emit('playback:seek', position), []);
  const trackEnded = useCallback((trackId: string) => socket.emit('playback:ended', trackId), []);
  const sendChat = useCallback((text: string) => socket.emit('chat:send', text), []);

  return {
    socketId: socket.id,
    connected,
    state,
    sync,
    notice,
    clearNotice: () => setNotice(null),
    createRoom,
    joinRoom,
    leaveRoom,
    addTrack,
    addTracks,
    setGuestSkip,
    setLocked,
    setPasscode,
    kick,
    vote,
    removeTrack,
    reorderQueue,
    skip,
    toggle,
    seek,
    trackEnded,
    sendChat,
  };
}
