import { ArrowRight, Headphones, Link2, Music2, Radio, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface Props {
  connected: boolean;
  initialCode: string;
  onCreate: (name: string) => Promise<string | null>;
  onJoin: (code: string, name: string) => Promise<string | null>;
}

export function EntryScreen({ connected, initialCode, onCreate, onJoin }: Props) {
  const [mode, setMode] = useState<'create' | 'join'>(initialCode ? 'join' : 'create');
  const [name, setName] = useState(() => localStorage.getItem('boombox-name') ?? '');
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!connected || busy) return;
    setBusy(true);
    setError(null);
    localStorage.setItem('boombox-name', name.trim() || 'Guest');
    const failure = mode === 'create'
      ? await onCreate(name.trim())
      : await onJoin(code.trim(), name.trim());
    if (failure) setError(failure);
    setBusy(false);
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080808] px-4 py-12">
      <div className="pointer-events-none absolute -left-40 top-0 h-[520px] w-[520px] rounded-full bg-[#1ed760]/15 blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-[520px] w-[520px] rounded-full bg-emerald-900/20 blur-[130px]" />

      <div className="relative w-full max-w-5xl">
        <div className="mb-10 flex items-center gap-2.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1ed760] text-black">
            <Headphones className="h-6 w-6" />
          </div>
          <span className="text-lg font-extrabold tracking-tight text-white">BOOMBOX</span>
        </div>

        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <h1 className="text-5xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl">
              One queue.
              <br />
              <span className="text-[#1ed760]">Everyone in sync.</span>
            </h1>
            <p className="mt-6 max-w-md text-base leading-relaxed text-white/50">
              Start a room, drop in YouTube links, and listen together — just audio, perfectly synced with your friends.
            </p>
            <div className="mt-8 flex flex-wrap gap-5 text-xs text-white/40">
              <span className="flex items-center gap-2"><Link2 className="h-4 w-4 text-[#1ed760]" /> Paste any YouTube link</span>
              <span className="flex items-center gap-2"><Radio className="h-4 w-4 text-[#1ed760]" /> Realtime sync</span>
              <span className="flex items-center gap-2"><Users className="h-4 w-4 text-[#1ed760]" /> Vote on the queue</span>
            </div>
          </div>

          <form onSubmit={submit} className="rounded-3xl border border-white/10 bg-[#141414]/90 p-6 shadow-2xl backdrop-blur sm:p-8">
            <div className="mb-6 flex rounded-xl bg-black/40 p-1">
              <button
                type="button"
                onClick={() => { setMode('create'); setError(null); }}
                className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition ${
                  mode === 'create' ? 'bg-[#1ed760] text-black' : 'text-white/50 hover:text-white'
                }`}
              >
                Create a room
              </button>
              <button
                type="button"
                onClick={() => { setMode('join'); setError(null); }}
                className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition ${
                  mode === 'join' ? 'bg-[#1ed760] text-black' : 'text-white/50 hover:text-white'
                }`}
              >
                Join a room
              </button>
            </div>

            <label className="mb-1.5 block text-xs font-medium text-white/50">Your name</label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="What should friends call you?"
              maxLength={24}
              className="mb-4 w-full rounded-xl border border-white/10 bg-[#0d0d0d] px-4 py-3 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-[#1ed760]/60 focus:ring-2 focus:ring-[#1ed760]/10"
            />

            {mode === 'join' && (
              <>
                <label className="mb-1.5 block text-xs font-medium text-white/50">Room code</label>
                <input
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  placeholder="ABC123"
                  maxLength={6}
                  className="mb-4 w-full rounded-xl border border-white/10 bg-[#0d0d0d] px-4 py-3 text-sm font-bold uppercase tracking-[0.2em] text-white outline-none transition placeholder:tracking-normal placeholder:text-white/25 focus:border-[#1ed760]/60 focus:ring-2 focus:ring-[#1ed760]/10"
                />
              </>
            )}

            {error && <p className="mb-3 text-sm text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={!connected || busy || (mode === 'join' && code.length !== 6)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1ed760] py-3.5 text-sm font-bold text-black transition hover:bg-[#3be477] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? 'One moment…' : mode === 'create' ? 'Start the party' : 'Join the room'}
              {!busy && <ArrowRight className="h-4 w-4" />}
            </button>
            <p className="mt-4 flex items-center justify-center gap-2 text-[11px] text-white/25">
              <Music2 className="h-3 w-3" />
              {connected ? 'No signup needed' : 'Connecting to server…'}
            </p>
          </form>
        </div>
      </div>
    </main>
  );
}
