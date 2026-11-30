import { Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatMessage, Participant } from '../../../shared/types';
import { avatarTone } from '../lib/avatar';
import { initials } from '../lib/format';

interface Props {
  messages: ChatMessage[];
  participants: Participant[];
  onSend: (text: string) => void;
}

export function Chat({ messages, participants, onSend }: Props) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    onSend(clean);
    setText('');
  };

  return (
    <section className="flex min-h-[380px] flex-col rounded-2xl border border-white/5 bg-[#141414] p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold text-white">Chat</h3>
        <div className="flex -space-x-2">
          {participants.slice(0, 5).map((person) => (
            <div
              key={person.id}
              title={person.name}
              className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] font-bold ${
                person.isHost ? 'border-[#1ed760]' : 'border-[#141414]'
              } ${avatarTone(person.name)}`}
            >
              {initials(person.name)}
            </div>
          ))}
          {participants.length > 5 && (
            <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#141414] bg-[#2a2a2a] text-[10px] text-white/50">
              +{participants.length - 5}
            </div>
          )}
        </div>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto pr-1" style={{ maxHeight: '360px' }}>
        {messages.length === 0 && (
          <p className="py-12 text-center text-xs text-white/25">Say hi to your friends 👋</p>
        )}
        {messages.map((message) => {
          const isHost = participants.some((person) => person.id === message.authorId && person.isHost);
          return (
            <div key={message.id} className="flex gap-2.5">
              <div
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${avatarTone(
                  message.authorName,
                )} ${isHost ? 'ring-2 ring-[#1ed760]/80' : ''}`}
              >
                {initials(message.authorName)}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-white/40">{message.authorName}</p>
                <p className="break-words text-sm leading-snug text-white/85">{message.text}</p>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={submit} className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-[#0d0d0d] px-3 py-1.5 focus-within:border-[#1ed760]/50">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Message the room…"
          aria-label="Chat message"
          className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-white outline-none placeholder:text-white/25"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="rounded-lg p-1.5 text-[#1ed760] transition hover:bg-[#1ed760]/10 disabled:opacity-25"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}
