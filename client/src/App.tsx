import { Crown, UserMinus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AddTrackForm } from './components/AddTrackForm';
import { Chat } from './components/Chat';
import { EntryScreen } from './components/EntryScreen';
import { Player } from './components/Player';
import { Queue } from './components/Queue';
import { RoomHeader } from './components/RoomHeader';
import { useRoom } from './hooks/useRoom';
import { avatarTone } from './lib/avatar';
import { initials } from './lib/format';

export default function App() {
  const room = useRoom();
  const [inRoom, setInRoom] = useState(false);
  const [kickError, setKickError] = useState<string | null>(null);
  const initialCode = new URLSearchParams(window.location.search).get('room') ?? '';

  useEffect(() => {
    setInRoom(Boolean(room.state?.participants.some((p) => p.id === room.socketId)));
  }, [room.state, room.socketId]);

  useEffect(() => {
    if (!inRoom || !room.state) return;
    if (new URLSearchParams(window.location.search).get('room') !== room.state.code) {
      window.history.replaceState({}, '', `/?room=${room.state.code}`);
    }
  }, [inRoom, room.state]);

  const create = async (name: string) => {
    const error = await room.createRoom(name);
    if (!error) setInRoom(true);
    return error;
  };

  const join = async (code: string, name: string, passcode?: string) => {
    const error = await room.joinRoom(code, name, passcode);
    if (!error) setInRoom(true);
    return error;
  };

  const kick = async (participantId: string) => {
    const failure = await room.kick(participantId);
    if (failure) {
      setKickError(failure);
      window.setTimeout(() => setKickError(null), 4000);
    }
  };

  if (!inRoom || !room.state) {
    return <EntryScreen connected={room.connected} initialCode={initialCode} onCreate={create} onJoin={join} />;
  }

  const state = room.state;
  const isHost = room.socketId === state.hostId;
  const canSkip = isHost || state.allowGuestSkip;
  const canReorder = isHost || state.allowGuestSkip;

  return (
    <div className="anim-fade-in min-h-screen bg-app text-ink">
      <RoomHeader
        code={state.code}
        participants={state.participants}
        hostId={state.hostId}
        isHost={isHost}
        allowGuestSkip={state.allowGuestSkip}
        locked={state.locked}
        hasPasscode={state.hasPasscode}
        connected={room.connected}
        onToggleGuestSkip={room.setGuestSkip}
        onSetLocked={room.setLocked}
        onSetPasscode={room.setPasscode}
        onLeave={room.leaveRoom}
      />

      <main className="mx-auto grid max-w-6xl gap-5 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5">
          <Player
            track={state.currentTrack}
            playback={state.playback}
            sync={room.sync}
            canSkip={canSkip}
            onToggle={room.toggle}
            onSkip={room.skip}
            onSeek={room.seek}
            onEnded={room.trackEnded}
          />
          <AddTrackForm onAdd={room.addTracks} />
          <Queue
            queue={state.queue}
            history={state.history}
            socketId={room.socketId}
            hostId={state.hostId}
            canSkip={canSkip}
            canReorder={canReorder}
            onVote={room.vote}
            onRemove={room.removeTrack}
            onReorder={room.reorderQueue}
            onSkip={room.skip}
            onReadd={room.addTrack}
          />
        </div>

        <aside className="min-w-0 space-y-5">
          <Chat messages={state.chat} participants={state.participants} onSend={room.sendChat} />
          <section className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
            <h3 className="mb-4 text-base font-semibold text-ink">Listening ({state.participants.length})</h3>
            <ul className="space-y-2">
              {state.participants.map((person) => (
                <li key={person.id} className="anim-fade-in group flex items-center gap-3">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold ${avatarTone(
                      person.name,
                    )} ${
                      person.id === state.hostId
                        ? 'ring-2 ring-accent ring-offset-2 ring-offset-panel'
                        : ''
                    }`}
                  >
                    {initials(person.name)}
                  </div>
                  <span className="flex-1 truncate text-sm text-muted">{person.name}</span>
                  {person.id === state.hostId && (
                    <span className="flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent-ink">
                      <Crown className="h-3 w-3" /> Host
                    </span>
                  )}
                  {person.id === room.socketId && <span className="text-[10px] text-faint">you</span>}
                  {isHost && person.id !== state.hostId && (
                    <button
                      type="button"
                      onClick={() => kick(person.id)}
                      title={`Remove ${person.name} from the room`}
                      aria-label={`Remove ${person.name} from the room`}
                      className="rounded-lg p-1.5 text-faint opacity-60 transition hover:bg-danger-soft hover:text-danger hover:opacity-100 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {kickError && <p className="anim-fade-in mt-3 text-xs text-danger">{kickError}</p>}
          </section>
        </aside>
      </main>

      {room.notice && (
        <div className="anim-toast-in fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-line-strong bg-panel-3 px-4 py-3 text-sm text-ink shadow-2xl">
          {room.notice}
          <button type="button" onClick={room.clearNotice} className="text-muted-2 hover:text-ink" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
