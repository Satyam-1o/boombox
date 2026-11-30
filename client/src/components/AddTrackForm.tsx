import { Link2, Loader2, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface Props {
  onAdd: (url: string) => Promise<string | null>;
}

export function AddTrackForm({ onAdd }: Props) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = url.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    const failure = await onAdd(value);
    if (failure) setError(failure);
    else setUrl('');
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-line bg-panel p-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              setError(null);
            }}
            placeholder="Paste a YouTube link..."
            aria-label="YouTube link"
            className="w-full rounded-xl border border-line-strong bg-panel-2 py-3 pl-10 pr-3 text-sm text-ink outline-none transition placeholder:text-faint focus:border-accent focus:ring-2 focus:ring-accent/15"
          />
        </div>
        <button
          type="submit"
          disabled={!url.trim() || busy}
          className="flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-accent-contrast transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-30"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Add to queue
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      <p className="mt-2 text-xs text-faint">Everyone in the room can add tracks. The first one starts automatically.</p>
    </form>
  );
}
