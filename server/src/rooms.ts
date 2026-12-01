import type { ChatMessage, Participant, PlaybackState, RoomState, Track } from '../../shared/types.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_CHAT = 100;

/** Internal participant record; the token is never sent to clients. */
export interface Member extends Participant {
  token: string;
}

export interface Room {
  code: string;
  hostId: string;
  /** Token belonging to the host role, so a reconnecting host keeps control. */
  hostToken: string;
  allowGuestSkip: boolean;
  locked: boolean;
  passcode: string | null;
  /** Every token ever issued for this room while it lives, so members can reconnect. */
  tokens: Set<string>;
  participants: Member[];
  currentTrack: Track | null;
  queue: Track[];
  history: Track[];
  chat: ChatMessage[];
  playback: PlaybackState;
}

function makeCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export class RoomStore {
  private rooms = new Map<string, Room>();

  create(host: Member): Room {
    let code = makeCode();
    while (this.rooms.has(code)) code = makeCode();

    const room: Room = {
      code,
      hostId: host.id,
      hostToken: host.token,
      allowGuestSkip: false,
      locked: false,
      passcode: null,
      tokens: new Set([host.token]),
      participants: [host],
      currentTrack: null,
      queue: [],
      history: [],
      chat: [],
      playback: { trackId: null, isPlaying: false, position: 0, updatedAt: Date.now(), preparing: false },
    };
    this.rooms.set(code, room);
    return room;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  delete(code: string): void {
    this.rooms.delete(code);
  }

  all(): Room[] {
    return [...this.rooms.values()];
  }
}

/** Position in seconds at this instant, accounting for time spent playing. */
export function positionOf(room: Room): number {
  const { isPlaying, position, updatedAt } = room.playback;
  const duration = room.currentTrack?.duration ?? 0;
  if (!isPlaying) return position;
  const next = position + (Date.now() - updatedAt) / 1000;
  return duration > 0 ? Math.min(next, duration) : next;
}

export function syncPlayback(
  room: Room,
  isPlaying: boolean,
  position: number,
  preparing = false,
): void {
  room.playback.isPlaying = isPlaying;
  room.playback.position = position;
  room.playback.updatedAt = Date.now();
  room.playback.trackId = room.currentTrack?.id ?? null;
  room.playback.preparing = preparing;
}

export function pushChat(room: Room, message: ChatMessage): void {
  room.chat.push(message);
  if (room.chat.length > MAX_CHAT) room.chat.splice(0, room.chat.length - MAX_CHAT);
}

/** Move the next queued track into the player. Returns true if the track changed. */
export function advance(room: Room): boolean {
  if (room.currentTrack) {
    room.history.unshift(room.currentTrack);
    room.history = room.history.slice(0, 50);
  }

  const next = room.queue.shift();
  if (!next) {
    room.currentTrack = null;
    syncPlayback(room, false, 0);
    return false;
  }

  // The caller prepares the audio before flipping isPlaying, so the clock never runs ahead.
  room.currentTrack = next;
  syncPlayback(room, false, 0, true);
  return true;
}

/** Public snapshot. Queue order is the actual play order. */
export function snapshot(room: Room): RoomState {
  return {
    code: room.code,
    hostId: room.hostId,
    allowGuestSkip: room.allowGuestSkip,
    locked: room.locked,
    hasPasscode: Boolean(room.passcode),
    participants: room.participants.map(({ id, name, isHost }) => ({ id, name, isHost })),
    currentTrack: room.currentTrack ? { ...room.currentTrack } : null,
    queue: room.queue.map((t) => ({ ...t })),
    history: room.history.map((t) => ({ ...t })),
    chat: room.chat.map((m) => ({ ...m })),
    playback: { ...room.playback },
  };
}
