import {
  ArrowRight,
  Crown,
  ListMusic,
  MessageCircle,
  Music2,
  Radio,
  Sparkles,
  Users,
} from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import type { RoomError } from '../hooks/useRoom';
import { AccentPicker } from './AccentPicker';
import { InstallButton } from './InstallButton';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';

interface Props {
  connected: boolean;
  initialCode: string;
  onCreate: (name: string) => Promise<RoomError | null>;
  onJoin: (code: string, name: string, passcode?: string) => Promise<RoomError | null>;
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
  const [passcode, setPasscode] = useState('');
  const [needsPasscode, setNeedsPasscode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const storeName = () => localStorage.setItem('boombox-name', name.trim() || 'Guest');

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!connected || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    storeName();
    const failure = await onCreate(name.trim());
    if (failure) setError(failure.message);
    busyRef.current = false;
    setBusy(false);
  };

  const join = async (event: FormEvent) => {
    event.preventDefault();
    if (!connected || busyRef.current) return;
    const clean = code.trim();
    if (clean.length !== 6) {
      setError('Enter the six-character room code.');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError(null);
    storeName();
    const failure = await onJoin(clean, name.trim(), needsPasscode ? passcode.trim() : undefined);
    if (failure) {
      if (failure.code === 'passcode') {
        if (!needsPasscode) {
          // First time we learn the room needs a passcode: reveal the field quietly.
          setError(null);
          setNeedsPasscode(true);
        } else if (passcode.trim()) {
          setError(failure.message);
        } else {
          // Entering with an empty passcode just keeps the field open.
          setError(null);
        }
      } else {
        setError(failure.message);
      }
    }
    busyRef.current = false;
    setBusy(false);
  };

  return (
    <div className="min-h-screen bg-app text-ink">
      <header className="sticky top-0 z-50 border-b border-line bg-app/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2.5">
            <Logo className="text-[22px]" />
          </div>

          <div className="flex items-center gap-2.5">
            <InstallButton compact />
            <AccentPicker />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="relative overflow-hidden">
        <section className="relative mx-auto grid max-w-6xl items-start gap-16 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pt-24">
          <div className="lg:pt-6">
            <p className="anim-rise-in mb-7 inline-flex items-center gap-2 rounded-full border border-line bg-ink/5 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
              <Sparkles className="h-3 w-3 text-accent-ink" />
              Private listening rooms
            </p>

            <h1 className="anim-rise-in font-display text-[clamp(2.75rem,8vw,5.75rem)] font-extrabold uppercase leading-[0.92] tracking-[-0.02em] text-ink" style={{ animationDelay: '60ms' }}>
              Listen
              <br />
              Together
              <br />
              <span className="block font-serif text-[1.06em] font-normal normal-case italic leading-[1.02] tracking-[-0.01em] text-accent-ink">
                in sync.
              </span>
            </h1>

            <p className="anim-rise-in mt-8 max-w-md text-base leading-relaxed text-muted sm:text-lg" style={{ animationDelay: '120ms' }}>
              Start a room, drop in YouTube links, and hear the same audio with your friends — audio only, no
              signup, no drift.
            </p>

            <div className="anim-rise-in mt-9 flex flex-wrap gap-x-6 gap-y-3 text-[11px] font-bold uppercase tracking-[0.15em] text-muted-2" style={{ animationDelay: '180ms' }}>
              <span className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-accent-ink" />
                Realtime sync
              </span>
              <span className="flex items-center gap-2">
                <ListMusic className="h-4 w-4 text-accent-ink" />
                Shared queue
              </span>
              <span className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-accent-ink" />
                Live chat
              </span>
            </div>
          </div>

          <div className="relative w-full max-w-md lg:mx-auto">
            <span className="absolute -left-12 top-1/2 hidden -translate-y-1/2 -rotate-90 whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.35em] text-faint lg:block">
              Live audio room
            </span>

            <div className="anim-rise-in relative rounded-[28px] border border-line bg-panel p-6 shadow-2xl shadow-black/30 sm:p-7" style={{ animationDelay: '120ms' }}>
              <p className="text-center text-[10px] font-black uppercase tracking-[0.35em] text-muted-2">
                boombox.room
              </p>
              <h2 className="mt-2 text-center text-3xl font-black tracking-tight text-ink">Start a room</h2>
              <p className="mt-1 text-center text-sm font-medium text-muted-2">
                Create one or join with a code
              </p>

              <form onSubmit={create} className="mt-6">
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.2em] text-muted-2">
                  Your name
                </label>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="What should friends call you?"
                  maxLength={24}
                  className="w-full rounded-xl border border-line-strong bg-panel-2 px-4 py-3 text-sm font-medium text-ink outline-none transition placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/15"
                />
                <button
                  type="submit"
                  disabled={!connected || busy}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-accent py-3.5 text-sm font-black text-accent-contrast shadow-sm transition hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Users className="h-4 w-4" />
                  {busy ? 'One moment...' : 'Create a room'}
                </button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 border-t border-dashed border-line-strong" />
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-2">or</span>
                <span className="h-px flex-1 border-t border-dashed border-line-strong" />
              </div>

              <form onSubmit={join} className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    value={code}
                    onChange={(event) => {
                      setCode(event.target.value.toUpperCase());
                      if (needsPasscode) {
                        setNeedsPasscode(false);
                        setPasscode('');
                      }
                    }}
                    placeholder="Room code"
                    maxLength={6}
                    className="min-w-0 flex-1 rounded-xl border border-line-strong bg-panel-2 px-4 py-3 text-sm font-black uppercase tracking-[0.25em] text-ink outline-none transition placeholder:font-medium placeholder:tracking-normal placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/15"
                  />
                  <button
                    type="submit"
                    disabled={!connected || busy || code.trim().length !== 6}
                    aria-label="Join room"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-line-strong bg-panel-2 text-accent-ink transition hover:border-accent hover:bg-accent hover:text-accent-contrast active:scale-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </div>
                {needsPasscode && (
                  <div className="anim-slide-down">
                    <input
                      value={passcode}
                      onChange={(event) => setPasscode(event.target.value)}
                      placeholder="Room passcode"
                      autoFocus
                      maxLength={24}
                      className="w-full rounded-xl border border-accent-line bg-panel-2 px-4 py-3 text-sm font-medium text-ink outline-none transition placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/15"
                    />
                    <p className="mt-1.5 pl-1 text-[11px] text-muted-2">
                      This room needs a passcode from the host.
                    </p>
                  </div>
                )}
              </form>

              {error && (
                <p className="anim-fade-in mt-4 rounded-xl border border-danger-line bg-danger-soft px-3 py-2 text-center text-xs font-bold text-danger">
                  {error}
                </p>
              )}

              <p className="mt-4 flex items-center justify-center gap-2 text-[11px] font-semibold text-muted-2">
                <Music2 className="h-3 w-3" />
                {connected ? 'No signup · just a name' : 'Connecting to server...'}
              </p>
            </div>

            <section id="about" className="anim-fade-in mt-10 scroll-mt-24" style={{ animationDelay: '240ms' }}>
              <h2 className="text-2xl font-black tracking-tight text-ink">About</h2>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                Boombox is a private listening room for friends. One person starts a room, everyone joins with a
                code, and the same audio plays for everyone at the same moment.
              </p>
              <p className="mt-3 text-xs leading-relaxed text-muted-2">
                Audio only, no video, no signup. Built for small groups who want to share a queue without the
                noise.
              </p>
            </section>
          </div>
        </section>

        <section id="features" className="relative border-t border-line">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <h2 className="text-4xl font-black tracking-tight text-ink sm:text-5xl">Features</h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">
              Everything you need for a shared listening room — without the video, accounts, or drift.
            </p>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map(({ icon: Icon, title, text }, index) => (
                <article
                  key={title}
                  className="anim-rise-in rounded-2xl border border-line bg-panel p-5 transition duration-300 hover:-translate-y-1 hover:border-accent-line hover:bg-panel-2 hover:shadow-lg hover:shadow-black/10"
                  style={{ animationDelay: `${index * 70}ms` }}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 text-base font-bold text-ink">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="relative border-t border-line">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <h2 className="text-4xl font-black tracking-tight text-ink sm:text-5xl">How it works</h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">Three steps to a synced room.</p>

            <div className="mt-12 grid gap-8 sm:grid-cols-3">
              {STEPS.map((step, index) => (
                <div
                  key={step.number}
                  className="anim-rise-in border-t border-line-strong pt-5"
                  style={{ animationDelay: `${index * 70}ms` }}
                >
                  <span className="text-xs font-black tracking-[0.25em] text-accent-ink">{step.number}</span>
                  <h3 className="mt-3 text-lg font-bold text-ink">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{step.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line px-5 py-8 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="grid grid-cols-3 items-center gap-4 text-xs text-muted-2">
            <div className="flex items-center gap-1 justify-self-start">
              <a
                href="https://x.com/satyam_o_"
                target="_blank"
                rel="noreferrer"
                aria-label="Satyam on X"
                title="@satyam_o_ on X"
                className="flex h-9 w-9 items-center justify-center rounded-full text-muted-2 transition hover:bg-ink/5 hover:text-ink"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-[18px] w-[18px]" aria-hidden="true">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a
                href="https://github.com/Satyam-1o"
                target="_blank"
                rel="noreferrer"
                aria-label="Satyam on GitHub"
                title="Satyam-1o on GitHub"
                className="flex h-9 w-9 items-center justify-center rounded-full text-muted-2 transition hover:bg-ink/5 hover:text-ink"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                  <path d="M12 .5C5.73.5.5 5.73.5 12a11.5 11.5 0 0 0 7.86 10.94c.58.1.79-.25.79-.56v-2.02c-3.2.7-3.88-1.54-3.88-1.54-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.77.12 3.06.74.81 1.18 1.84 1.18 3.1 0 4.43-2.69 5.4-5.26 5.69.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5Z" />
                </svg>
              </a>
            </div>

            <Logo className="justify-self-center text-lg" />

            <span className="hidden justify-self-end text-right sm:block">
              Private rooms for friends · audio only
            </span>
          </div>

          <span className="mt-3 block text-center text-xs text-muted-2 sm:hidden">
            Private rooms for friends · audio only
          </span>
        </div>
      </footer>
    </div>
  );
}
