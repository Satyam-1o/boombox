import { Check, KeyRound, Lock, ShieldCheck, Unlock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface Props {
  locked: boolean;
  hasPasscode: boolean;
  onSetLocked: (locked: boolean) => Promise<string | null>;
  onSetPasscode: (passcode: string | null) => Promise<string | null>;
}

/** Host-only popover for room privacy: lock the room and set a join passcode. */
export function HostControls({ locked, hasPasscode, onSetLocked, onSetPasscode }: Props) {
  const [open, setOpen] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const flashSaved = () => {
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  const toggleLock = async () => {
    setBusy(true);
    setError(null);
    const failure = await onSetLocked(!locked);
    if (failure) setError(failure);
    else flashSaved();
    setBusy(false);
  };

  const savePasscode = async () => {
    const clean = passcode.trim();
    if (!clean) {
      setError('Enter a passcode first.');
      return;
    }
    setBusy(true);
    setError(null);
    const failure = await onSetPasscode(clean);
    if (failure) setError(failure);
    else {
      setPasscode('');
      flashSaved();
    }
    setBusy(false);
  };

  const clearPasscode = async () => {
    setBusy(true);
    setError(null);
    const failure = await onSetPasscode(null);
    if (failure) setError(failure);
    else flashSaved();
    setBusy(false);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label="Room privacy settings"
        title="Room privacy"
        className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
          locked || hasPasscode
            ? 'border-accent-line bg-accent-soft text-accent-ink'
            : 'border-line-strong bg-ink/5 text-muted hover:text-ink'
        }`}
      >
        {locked ? <Lock className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
        <span className="hidden sm:inline">Privacy</span>
      </button>

      {open && (
        <div className="anim-pop-in absolute right-0 top-11 z-50 w-72 origin-top-right rounded-2xl border border-line-strong bg-panel p-4 text-left shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Lock room</p>
              <p className="mt-0.5 text-xs text-muted-2">Stop anyone new from joining.</p>
            </div>
            <button
              type="button"
              onClick={toggleLock}
              disabled={busy}
              aria-pressed={locked}
              aria-label={locked ? 'Unlock room' : 'Lock room'}
              className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition disabled:opacity-50 ${
                locked ? 'bg-accent' : 'bg-ink/15'
              }`}
            >
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] text-black shadow transition-transform duration-200"
                style={{ transform: locked ? 'translateX(20px)' : 'translateX(0px)' }}
              >
                {locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              </span>
            </button>
          </div>

          <div className="mt-4 border-t border-line pt-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <KeyRound className="h-3.5 w-3.5 text-accent-ink" /> Room passcode
            </p>
            <p className="mt-0.5 text-xs text-muted-2">
              {hasPasscode
                ? 'A passcode is required to join. Clear it to open the room.'
                : 'Require a passcode before anyone can join.'}
            </p>

            <div className="mt-3 flex items-center gap-2">
              <input
                value={passcode}
                onChange={(event) => setPasscode(event.target.value)}
                placeholder={hasPasscode ? 'New passcode' : 'Set a passcode'}
                maxLength={24}
                className="min-w-0 flex-1 rounded-lg border border-line-strong bg-panel-2 px-3 py-2 text-sm text-ink outline-none transition placeholder:text-faint focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
              <button
                type="button"
                onClick={savePasscode}
                disabled={busy || !passcode.trim()}
                className="shrink-0 rounded-lg bg-accent px-3 py-2 text-xs font-bold text-accent-contrast transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                Set
              </button>
            </div>

            {hasPasscode && (
              <button
                type="button"
                onClick={clearPasscode}
                disabled={busy}
                className="mt-2 text-xs font-medium text-danger transition hover:underline disabled:opacity-50"
              >
                Remove passcode
              </button>
            )}
          </div>

          {error && (
            <p className="anim-fade-in mt-3 rounded-lg border border-danger-line bg-danger-soft px-2.5 py-1.5 text-xs font-medium text-danger">
              {error}
            </p>
          )}
          {saved && !error && (
            <p className="anim-fade-in mt-3 flex items-center gap-1.5 text-xs font-medium text-accent-ink">
              <Check className="anim-icon-swap h-3.5 w-3.5" /> Saved
            </p>
          )}
        </div>
      )}
    </div>
  );
}
