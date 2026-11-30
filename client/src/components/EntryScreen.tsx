import {
  ArrowRight,
  Crown,
  Headphones,
  ListMusic,
  MessageCircle,
  Music2,
  Plus,
  Radio,
  Sparkles,
  Users,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface Props {
  connected: boolean;
  initialCode: string;
  onCreate: (name: string) => Promise<string | null>;
  onJoin: (code: string, name: string) => Promise<string | null>;
}

const FEATURES = [
  {
    icon: Radio,
    title: 'Perfect sync',
    text: 'A server clock keeps every listener on the same second, with drift correction built in.',
  },
  {
    icon: ListMusic,
    title: 'Shared queue',
    text: 'Anyone can add a link and vote. The host can drag to reorder what plays next.',
  },
  {
    icon: MessageCircle,
    title: 'Live chat',
    text: 'Talk while you listen. Every member gets their own color so messages are easy to follow.',
  },
  {
    icon: Crown,
    title: 'Host controls',
    text: 'Skip, pause, seek, and decide whether guests can skip or reorder the queue.',
  },
];

const STEPS = [
  { number: '01', title: 'Create a room', text: 'Pick a name and open a room in one click. No account needed.' },
  { number: '02', title: 'Share the code', text: 'Send the invite link or the six-character room code to your friends.' },
  { number: '03', title: 'Add and listen', text: 'Paste any YouTube link and everyone hears it together, in sync.' },
];

export function EntryScreen({ connected, initialCode, onCreate, onJoin }: Props) {
  const [name, setName] = useState(() => localStorage.getItem('boombox-name') ?? '');
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const storeName = () => localStorage.setItem('boombox-name', name.trim() || 'Guest');

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!connected || busy) return;
    setBusy(true);
    setError(null);
    storeName();
    const failure = await onCreate(name.trim());
    if (failure) setError(failure);
    setBusy(false);
  };

  const join = async (event: FormEvent) => {
    event.preventDefault();
    if (!connected || busy) return;
    const clean = code.trim();
    if (clean.length !== 6) {
      setError('Enter the six-character room code.');
      return;
    }
    setBusy(true);
    setError(null);
    storeName();
    const failure = await onJoin(clean, name.trim());
    if (failure) setError(failure);
    setBusy(false);
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <header className="sticky top-0 z-50 border-b border-white/5 bg-[#0a0a0a]/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1ed760] text-black">
              <Headphones className="h-4 w-4" />
            </div>
            <span className="text-sm font-black tracking-[0.25em] text-white">BOOMBOX</span>
          </div>

          <nav className="hidden items-center gap-8 text-[11px] font-bold uppercase tracking-[0.2em] text-white/40 md:flex">
            <a href="#features" className="transition hover:text-white">
              Features
            </a>
            <a href="#how" className="transition hover:text-white">
              How it works
            </a>
            <a href="#about" className="transition hover:text-white">
              About
            </a>
          </nav>

          <span
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em] ${
              connected ? 'border-[#1ed760]/30 text-[#1ed760]' : 'border-red-400/30 text-red-300'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-[#1ed760]' : 'bg-red-400'}`} />
            {connected ? 'Online' : 'Connecting'}
          </span>
        </div>
      </header>

      <main className="relative overflow-hidden">
        <div className="pointer-events-none absolute -left-40 top-0 h-[520px] w-[520px] rounded-full bg-[#1ed760]/10 blur-[130px]" />
        <div className="pointer-events-none absolute -right-40 top-1/3 h-[520px] w-[520px] rounded-full bg-emerald-900/20 blur-[150px]" />

        <section className="relative mx-auto grid max-w-6xl items-start gap-16 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pt-24">
          <div className="lg:pt-6">
            <p className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
              <Sparkles className="h-3 w-3 text-[#1ed760]" />
              Private listening rooms
            </p>

            <h1 className="text-[clamp(2.75rem,8vw,6rem)] font-black uppercase leading-[0.92] tracking-[-0.03em] text-white">
              Listen.
              <br />
              Together.
              <br />
              <span className="text-[#1ed760]">In sync.</span>
            </h1>

            <p className="mt-8 max-w-md text-base leading-relaxed text-white/50 sm:text-lg">
              Start a room, drop in YouTube links, and hear the same audio with your friends — audio only, no
              signup, no drift.
            </p>

            <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-[11px] font-bold uppercase tracking-[0.15em] text-white/40">
              <span className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-[#1ed760]" />
                Realtime sync
              </span>
              <span className="flex items-center gap-2">
                <ListMusic className="h-4 w-4 text-[#1ed760]" />
                Shared queue
              </span>
              <span className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-[#1ed760]" />
                Live chat
              </span>
            </div>
          </div>

          <div className="relative w-full max-w-md lg:mx-auto">
            <span className="absolute -left-12 top-1/2 hidden -translate-y-1/2 -rotate-90 whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.35em] text-white/25 lg:block">
              Live audio room
            </span>

            <div className="relative rounded-[28px] bg-[#1ed760] p-6 text-black shadow-[0_30px_90px_-25px_rgba(30,215,96,0.55)] sm:p-7">
              <p className="text-center text-[10px] font-black uppercase tracking-[0.35em] text-black/50">
                boombox.room
              </p>
              <h2 className="mt-2 text-center text-3xl font-black tracking-tight">Start a room</h2>
              <p className="mt-1 text-center text-sm font-medium text-black/60">Create one or join with a code</p>

              <form onSubmit={create} className="mt-6">
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.2em] text-black/55">
                  Your name
                </label>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="What should friends call you?"
                  maxLength={24}
                  className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-medium text-black outline-none transition placeholder:text-black/35 focus:border-black/30 focus:ring-4 focus:ring-black/10"
                />
                <button
                  type="submit"
                  disabled={!connected || busy}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3.5 text-sm font-black text-black shadow-sm transition hover:bg-black hover:text-[#1ed760] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Users className="h-4 w-4" />
                  {busy ? 'One moment...' : 'Create a room'}
                </button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 border-t border-dashed border-black/25" />
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-black/45">or</span>
                <span className="h-px flex-1 border-t border-dashed border-black/25" />
              </div>

              <form onSubmit={join} className="flex items-center gap-2">
                <input
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  placeholder="Room code"
                  maxLength={6}
                  className="min-w-0 flex-1 rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-black uppercase tracking-[0.25em] text-black outline-none transition placeholder:font-medium placeholder:tracking-normal placeholder:text-black/35 focus:border-black/30 focus:ring-4 focus:ring-black/10"
                />
                <button
                  type="submit"
                  disabled={!connected || busy || code.trim().length !== 6}
                  aria-label="Join room"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-black text-[#1ed760] transition hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
              </form>

              {error && (
                <p className="mt-4 rounded-xl bg-black/10 px-3 py-2 text-center text-xs font-bold text-black/75">
                  {error}
                </p>
              )}

              <p className="mt-4 flex items-center justify-center gap-2 text-[11px] font-semibold text-black/50">
                <Music2 className="h-3 w-3" />
                {connected ? 'No signup · just a name' : 'Connecting to server...'}
              </p>
            </div>

            <section id="about" className="mt-10 scroll-mt-24">
              <h2 className="text-2xl font-black tracking-tight text-white">About</h2>
              <p className="mt-4 text-sm leading-relaxed text-white/55">
                Boombox is a private listening room for friends. One person starts a room, everyone joins with a
                code, and the same audio plays for everyone at the same moment.
              </p>
              <p className="mt-3 text-xs leading-relaxed text-white/35">
                Audio only, no video, no signup. Built for small groups who want to share a queue without the
                noise.
              </p>

              <details className="group mt-6 border-t border-white/10 pt-4">
                <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-white/80">
                  See how it works
                  <Plus className="h-4 w-4 text-white/40 transition group-open:rotate-45" />
                </summary>
                <ol className="mt-4 space-y-3">
                  {STEPS.map((step) => (
                    <li key={step.number} className="flex gap-3">
                      <span className="text-[11px] font-black tracking-[0.2em] text-[#1ed760]">{step.number}</span>
                      <span>
                        <span className="block text-xs font-bold text-white/80">{step.title}</span>
                        <span className="block text-xs leading-relaxed text-white/40">{step.text}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </details>
            </section>
          </div>
        </section>

        <section id="features" className="relative mx-auto max-w-6xl scroll-mt-24 px-5 pb-20 sm:px-8">
          <div className="mb-8 flex items-end justify-between gap-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#1ed760]">Features</p>
              <h2 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-4xl">
                Built for listening together
              </h2>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <article
                key={title}
                className="rounded-2xl border border-white/5 bg-[#121212] p-5 transition hover:border-[#1ed760]/30 hover:bg-[#151515]"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1ed760]/10 text-[#1ed760]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-5 text-base font-bold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/45">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how" className="relative mx-auto max-w-6xl scroll-mt-24 px-5 pb-24 sm:px-8">
          <div className="rounded-3xl border border-white/5 bg-gradient-to-br from-[#151515] to-[#0f0f0f] p-7 sm:p-10">
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#1ed760]">How it works</p>
            <h2 className="mt-3 max-w-xl text-3xl font-black tracking-tight text-white sm:text-4xl">
              Three steps to a synced room
            </h2>

            <div className="mt-10 grid gap-8 sm:grid-cols-3">
              {STEPS.map((step) => (
                <div key={step.number} className="border-t border-white/10 pt-5">
                  <span className="text-xs font-black tracking-[0.25em] text-[#1ed760]">{step.number}</span>
                  <h3 className="mt-3 text-lg font-bold text-white">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/45">{step.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/5 px-5 py-8 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 text-xs text-white/30 sm:flex-row">
          <span className="flex items-center gap-2 font-black tracking-[0.2em] text-white/60">
            <Headphones className="h-4 w-4 text-[#1ed760]" />
            BOOMBOX
          </span>
          <span>Private rooms for friends · audio only</span>
        </div>
      </footer>
    </div>
  );
}
