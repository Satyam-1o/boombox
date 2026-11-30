import { Crown, X } from 'lucide-react';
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

  const join = async (code: string, name: string) => {
    const error = await room.joinRoom(code, name);
    if (!error) setInRoom(true);
    return error;
  };

  if (!inRoom || !room.state) {
    return <EntryScreen connected={room.connected} initialCode={initialCode} onCreate={create} onJoin={join} />;
  }

  const state = room.state;
  const isHost = room.socketId === state.hostId;
  const canSkip = isHost || state.allowGuestSkip;
  const canReorder = isHost || state.allowGuestSkip;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <RoomHeader
        code={state.code}
        participants={state.participants}
        hostId={state.hostId}
        isHost={isHost}
        allowGuestSkip={state.allowGuestSkip}
        connected={room.connected}
        onToggleGuestSkip={room.setGuestSkip}
        onLeave={room.leaveRoom}
      />

      <main className="mx-auto grid max-w-6xl gap-5 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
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
          <AddTrackForm onAdd={room.addTrack} />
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

        <aside className="space-y-5">
          <Chat messages={state.chat} participants={state.participants} onSend={room.sendChat} />
          <section className="rounded-2xl border border-white/5 bg-[#141414] p-4 sm:p-5">
            <h3 className="mb-4 text-base font-semibold text-white">Listening ({state.participants.length})</h3>
            <ul className="space-y-2">
              {state.participants.map((person) => (
                <li key={person.id} className="flex items-center gap-3">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold ${avatarTone(
                      person.name,
                    )} ${
                      person.id === state.hostId
                        ? 'ring-2 ring-[#1ed760]/80 ring-offset-2 ring-offset-[#141414]'
                        : ''
                    }`}
                  >
                    {initials(person.name)}
                  </div>
                  <span className="flex-1 truncate text-sm text-white/75">{person.name}</span>
                  {person.id === state.hostId && (
                    <span className="flex items-center gap-1 rounded-full bg-[#1ed760]/10 px-2 py-0.5 text-[10px] font-medium text-[#1ed760]">
                      <Crown className="h-3 w-3" /> Host
                    </span>
                  )}
                  {person.id === room.socketId && <span className="text-[10px] text-white/30">you</span>}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </main>

      {room.notice && (
        <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-white/10 bg-[#222] px-4 py-3 text-sm text-white shadow-2xl">
          {room.notice}
          <button type="button" onClick={room.clearNotice} className="text-white/40 hover:text-white" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
