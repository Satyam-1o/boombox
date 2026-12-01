export type AudioStatus = 'ready' | 'loading' | 'error';

export interface Track {
  id: string;
  title: string;
  uploader: string;
  duration: number;
  thumbnail: string;
  url: string;
  addedById: string;
  addedByName: string;
  addedAt: number;
  votes: string[];
  /** Whether the server-side audio file is cached and playable. */
  audioStatus?: AudioStatus;
}

export interface Participant {
  id: string;
  name: string;
  isHost: boolean;
}

export interface ChatMessage {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  at: number;
}

export interface PlaybackState {
  trackId: string | null;
  isPlaying: boolean;
  position: number;
  updatedAt: number;
  preparing: boolean;
}

export interface RoomState {
  code: string;
  hostId: string;
  allowGuestSkip: boolean;
  /** When true, new listeners cannot join until the host unlocks the room. */
  locked: boolean;
  /** Whether the room currently requires a passcode to join (the value stays server-side). */
  hasPasscode: boolean;
  participants: Participant[];
  currentTrack: Track | null;
  queue: Track[];
  history: Track[];
  chat: ChatMessage[];
  playback: PlaybackState;
}

/** Credentials the server issues on create/join so a listener can reconnect to a locked room. */
export interface RoomCredentials {
  code: string;
  token: string;
}

export interface AddTrackSkip {
  label: string;
  reason: string;
}

export interface AddTracksResult {
  added: number;
  requested: number;
  playlistTitle: string | null;
  skipped: AddTrackSkip[];
}

export interface PlaybackSync {
  trackId: string | null;
  isPlaying: boolean;
  position: number;
  updatedAt: number;
  duration: number;
  preparing: boolean;
}

export type AckErrorCode = 'not-found' | 'locked' | 'passcode' | 'rate-limited';

export type Ack<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string; code?: AckErrorCode };

export type AckFn<T = undefined> = (res: Ack<T>) => void;

export interface ClientToServerEvents {
  'room:create': (name: string, ack: AckFn<RoomCredentials>) => void;
  'room:join': (
    payload: { code: string; name: string; passcode?: string; token?: string },
    ack: AckFn<RoomCredentials>,
  ) => void;
  'room:leave': () => void;
  'room:setGuestSkip': (allow: boolean, ack: AckFn) => void;
  'room:setLocked': (locked: boolean, ack: AckFn) => void;
  'room:setPasscode': (passcode: string | null, ack: AckFn) => void;
  'room:kick': (participantId: string, ack: AckFn) => void;
  'track:add': (input: string, ack: AckFn<AddTracksResult>) => void;
  'track:vote': (trackId: string) => void;
  'track:remove': (trackId: string, ack: AckFn) => void;
  'queue:reorder': (trackIds: string[], ack: AckFn) => void;
  'track:skip': (ack: AckFn) => void;
  'playback:toggle': () => void;
  'playback:seek': (position: number) => void;
  'playback:ended': (trackId: string) => void;
  'chat:send': (text: string) => void;
}

export interface ServerToClientEvents {
  'room:state': (state: RoomState) => void;
  'playback:sync': (sync: PlaybackSync) => void;
  'notice': (message: string) => void;
  /** Sent to a listener the host has removed from the room. */
  'room:kicked': (message: string) => void;
}

export function expectedPosition(sync: Pick<PlaybackSync, 'position' | 'updatedAt' | 'isPlaying' | 'duration'>): number {
  if (!sync.isPlaying) return sync.position;
  const elapsed = (Date.now() - sync.updatedAt) / 1000;
  const next = sync.position + elapsed;
  return sync.duration > 0 ? Math.min(next, sync.duration) : next;
}
