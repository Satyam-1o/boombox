import { Link2, Loader2, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Ack, AddTracksResult } from '../../../shared/types';

interface Props {
  onAdd: (input: string) => Promise<Ack<AddTracksResult>>;
}

interface Feedback {
  error: boolean;
  text: string;
  details?: string[];
}

export function AddTrackForm({ onAdd }: Props) {
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = input.trim();
    if (!value || busy) return;
    setBusy(true);
    setFeedback(null);

    const res = await onAdd(value);
    if (!res.ok) {
      setFeedback({ error: true, text: res.error });
    } else if (res.data) {
      const { added, skipped, playlistTitle } = res.data;
      const count = `${added} ${added === 1 ? 'track' : 'tracks'}`;
      const head = playlistTitle ? `Added ${count} from “${playlistTitle}”` : `Added ${count}`;
      setFeedback({
        error: false,
        text: skipped.length ? `${head} · ${skipped.length} skipped.` : `${head}.`,
        details: skipped.map((item) => `${item.label} — ${item.reason}`),
      });
      setInput('');
    }

    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-line bg-panel p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-faint" />
          <textarea
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              setFeedback(null);
            }}
            rows={2}
            placeholder="Paste a YouTube link, a playlist, or up to 10 links (one per line)…"
            aria-label="YouTube links"
            className="w-full resize-y rounded-xl border border-line-strong bg-panel-2 py-3 pl-10 pr-3 text-sm text-ink outline-none transition placeholder:text-faint focus:border-accent focus:ring-2 focus:ring-accent/15"
          />
        </div>
        <button
          type="submit"
          disabled={!input.trim() || busy}
          className="flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-accent-contrast transition hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-30"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          {busy ? 'Adding…' : 'Add to queue'}
        </button>
      </div>

      {feedback && (
        <div className="anim-fade-in mt-2">
          <p className={`text-xs ${feedback.error ? 'text-danger' : 'text-accent-ink'}`}>{feedback.text}</p>
          {feedback.details && feedback.details.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-xs text-muted-2">
              {feedback.details.slice(0, 5).map((detail) => (
                <li key={detail} className="break-words">
                  {detail}
                </li>
              ))}
              {feedback.details.length > 5 && <li>…and {feedback.details.length - 5} more.</li>}
            </ul>
          )}
        </div>
      )}

      <p className="mt-2 text-xs text-faint">
        Playlists add up to 10 tracks. Everyone can add tracks; the first one starts automatically.
      </p>
    </form>
  );
}