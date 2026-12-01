import { io, type Socket } from 'socket.io-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Ack,
  AddTracksResult,
  ClientToServerEvents,
  PlaybackSync,
  RoomState,
  ServerToClientEvents,
} from '../../../shared/types';

type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const socket: AppSocket = io({
  autoConnect: true,
  reconnection: true,
  reconnectionDelay: 500,
  reconnectionDelayMax: 3000,
});

function request<T = undefined>(event: keyof ClientToServerEvents, ...args: unknown[]): Promise<Ack<T>> {
  return new Promise((resolve) => {
    const emit = socket.emit as unknown as (this: AppSocket, ...params: unknown[]) => void;
    emit.call(socket, event, ...args, resolve);
  });
}

function errorMessage(res: Ack<unknown>): string | null {
  return res.ok ? null : res.error;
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
        socket.emit(
          'room:join',
          { code: lastRoom.current.code, name: lastRoom.current.name },
          () => {},
        );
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

    socket.on('connect', onConnectionChange);
    socket.on('disconnect', onConnectionChange);
    // The singleton socket may already be connected before React mounts its listeners.
    onConnectionChange();
    socket.on('room:state', onState);
    socket.on('playback:sync', onSync);
    socket.on('notice', onNotice);

    return () => {
      socket.off('connect', onConnectionChange);
      socket.off('disconnect', onConnectionChange);
      socket.off('room:state', onState);
      socket.off('playback:sync', onSync);
      socket.off('notice', onNotice);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const createRoom = useCallback(async (name: string) => {
    const res = await request<string>('room:create', name);
    if (res.ok && res.data) lastRoom.current = { code: res.data, name };
    return errorMessage(res);
  }, []);

  const joinRoom = useCallback(async (code: string, name: string) => {
    const res = await request<string>('room:join', { code, name });
    if (res.ok && res.data) lastRoom.current = { code: res.data, name };
    return errorMessage(res);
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
