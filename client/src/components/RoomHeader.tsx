import { Check, Copy, Headphones, LogOut, SkipForward, Users } from 'lucide-react';
import { useState } from 'react';
import type { Participant } from '../../../shared/types';
import { avatarTone } from '../lib/avatar';
import { initials } from '../lib/format';

interface Props {
  code: string;
  participants: Participant[];
  hostId: string;
  isHost: boolean;
  allowGuestSkip: boolean;
  connected: boolean;
  onToggleGuestSkip: (allow: boolean) => void;
  onLeave: () => void;
}

export function RoomHeader({
  code,
  participants,
  hostId,
  isHost,
  allowGuestSkip,
  connected,
  onToggleGuestSkip,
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
    <header className="border-b border-white/5 bg-[#0d0d0d]/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1ed760] text-black">
            <Headphones className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-tight text-white">BOOMBOX</p>
            <p className={`text-[10px] ${connected ? 'text-[#1ed760]' : 'text-red-400'}`}>
              {connected ? '● Connected' : '● Reconnecting…'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={copyLink}
          title="Copy invite link"
          className="ml-auto flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-white/80 transition hover:border-[#1ed760]/40 hover:text-white"
        >
          <span className="text-xs tracking-[0.15em] text-white/40">ROOM</span>
          <span className="font-bold tracking-[0.2em]">{code}</span>
          {copied ? <Check className="h-3.5 w-3.5 text-[#1ed760]" /> : <Copy className="h-3.5 w-3.5 text-white/40" />}
        </button>

        {isHost && (
          <button
            type="button"
            onClick={() => onToggleGuestSkip(!allowGuestSkip)}
            aria-pressed={allowGuestSkip}
            title={allowGuestSkip ? 'Guests can skip and reorder tracks' : 'Only the host can skip or reorder'}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              allowGuestSkip
                ? 'border-[#1ed760]/40 bg-[#1ed760]/10 text-[#1ed760]'
                : 'border-white/10 bg-white/5 text-white/50 hover:text-white'
            }`}
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Guests can manage</span>
            <span className="font-bold">{allowGuestSkip ? 'On' : 'Off'}</span>
          </button>
        )}

        <div className="hidden items-center gap-1.5 text-white/35 sm:flex" title={`${participants.length} listeners`}>
          <Users className="h-4 w-4" />
          <span className="text-xs">{participants.length}</span>
        </div>

        <div className="flex -space-x-2">
          {participants.slice(0, 4).map((person) => (
            <div
              key={person.id}
              title={`${person.name}${person.id === hostId ? ' (host)' : ''}`}
              className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-[10px] font-bold ${
                person.id === hostId ? 'border-[#1ed760]' : 'border-[#0d0d0d]'
              } ${avatarTone(person.name)}`}
            >
              {initials(person.name)}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onLeave}
          className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs text-white/40 transition hover:bg-white/5 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Leave</span>
        </button>
      </div>
    </header>
  );
}
