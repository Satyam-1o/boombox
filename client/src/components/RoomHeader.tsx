import { Check, Copy, KeyRound, Lock, LogOut, SkipForward, Users } from 'lucide-react';
import { useState } from 'react';
import type { Participant } from '../../../shared/types';
import { avatarTone } from '../lib/avatar';
import { initials } from '../lib/format';
import { AccentPicker } from './AccentPicker';
import { HostControls } from './HostControls';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';

interface Props {
  code: string;
  participants: Participant[];
  hostId: string;
  isHost: boolean;
  allowGuestSkip: boolean;
  locked: boolean;
  hasPasscode: boolean;
  connected: boolean;
  onToggleGuestSkip: (allow: boolean) => void;
  onSetLocked: (locked: boolean) => Promise<string | null>;
  onSetPasscode: (passcode: string | null) => Promise<string | null>;
  onLeave: () => void;
}

export function RoomHeader({
  code,
  participants,
  hostId,
  isHost,
  allowGuestSkip,
  locked,
  hasPasscode,
  connected,
  onToggleGuestSkip,
  onSetLocked,
  onSetPasscode,
  onLeave,
}: Props) {
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?room=${code}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <header className="relative z-40 border-b border-line bg-app/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="leading-tight">
            <Logo className="text-xl" />
            <p className={`text-[10px] ${connected ? 'text-accent-ink' : 'text-danger'}`}>
              {connected ? '● Connected' : '● Reconnecting...'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={copyLink}
          title="Copy invite link"
          className="ml-auto flex items-center gap-2 rounded-xl border border-line-strong bg-ink/5 px-3 py-2 text-sm font-medium text-muted transition hover:border-accent hover:text-ink"
        >
          <span className="text-xs tracking-[0.15em] text-faint">ROOM</span>
          <span className="font-bold tracking-[0.2em]">{code}</span>
          {copied ? (
            <Check key="copied" className="anim-icon-swap h-3.5 w-3.5 text-accent-ink" />
          ) : (
            <Copy key="copy" className="h-3.5 w-3.5 text-faint" />
          )}
        </button>

        {(locked || hasPasscode) && (
          <div
            className="anim-pop-in flex items-center gap-1.5 rounded-xl border border-accent-line bg-accent-soft px-2.5 py-2 text-accent-ink"
            title={locked ? 'Room locked — no new listeners' : 'Passcode required to join'}
          >
            {locked ? <Lock className="h-3.5 w-3.5" /> : <KeyRound className="h-3.5 w-3.5" />}
            <span className="hidden text-[10px] font-bold uppercase tracking-[0.12em] sm:inline">
              {locked ? 'Locked' : 'Private'}
            </span>
          </div>
        )}

        {isHost && (
          <HostControls
            locked={locked}
            hasPasscode={hasPasscode}
            onSetLocked={onSetLocked}
            onSetPasscode={onSetPasscode}
          />
        )}

        {isHost && (
          <button
            type="button"
            onClick={() => onToggleGuestSkip(!allowGuestSkip)}
            aria-pressed={allowGuestSkip}
            title={allowGuestSkip ? 'Guests can skip and reorder tracks' : 'Only the host can skip or reorder'}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition active:scale-95 ${
              allowGuestSkip
                ? 'border-accent-line bg-accent-soft text-accent-ink'
                : 'border-line-strong bg-ink/5 text-muted hover:text-ink'
            }`}
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Guests can manage</span>
            <span className="font-bold">{allowGuestSkip ? 'On' : 'Off'}</span>
          </button>
        )}

        <div className="hidden items-center gap-1.5 text-faint sm:flex" title={`${participants.length} listeners`}>
          <Users className="h-4 w-4" />
          <span className="text-xs">{participants.length}</span>
        </div>

        <div className="flex -space-x-2">
          {participants.slice(0, 4).map((person) => (
            <div
              key={person.id}
              title={`${person.name}${person.id === hostId ? ' (host)' : ''}`}
              className={`anim-fade-in flex h-8 w-8 items-center justify-center rounded-full border-2 text-[10px] font-bold ${
                person.id === hostId ? 'border-accent' : 'border-app'
              } ${avatarTone(person.name)}`}
            >
              {initials(person.name)}
            </div>
          ))}
        </div>

        <AccentPicker />
        <ThemeToggle />

        <button
          type="button"
          onClick={onLeave}
          className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs text-muted-2 transition hover:bg-ink/5 hover:text-ink active:scale-95"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Leave</span>
        </button>
      </div>
    </header>
  );
}