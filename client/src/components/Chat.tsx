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
    <section className="flex min-h-[380px] flex-col rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold text-ink">Chat</h3>
        <div className="flex -space-x-2">
          {participants.slice(0, 5).map((person) => (
            <div
              key={person.id}
              title={person.name}
              className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-panel text-[10px] font-bold ${avatarTone(
                person.name,
              )}`}
            >
              {initials(person.name)}
            </div>
          ))}
          {participants.length > 5 && (
            <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-panel bg-panel-3 text-[10px] text-muted">
              +{participants.length - 5}
            </div>
          )}
        </div>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto pr-1" style={{ maxHeight: '360px' }}>
        {messages.length === 0 && (
          <p className="py-12 text-center text-xs text-faint">Say hi to your friends 👋</p>
        )}
        {messages.map((message) => (
          <div key={message.id} className="anim-chat-in flex gap-2.5">
            <div
              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${avatarTone(
                message.authorName,
              )}`}
            >
              {initials(message.authorName)}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-2">{message.authorName}</p>
              <p className="break-words text-sm leading-snug text-ink/85">{message.text}</p>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={submit} className="mt-4 flex items-center gap-2 rounded-xl border border-line-strong bg-panel-2 px-3 py-1.5 focus-within:border-accent/50">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Message the room..."
          aria-label="Chat message"
          className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-ink outline-none placeholder:text-faint"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="rounded-lg p-1.5 text-accent-ink transition hover:bg-accent-soft active:scale-90 disabled:opacity-25"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}
