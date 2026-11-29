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
    <form onSubmit={submit} className="rounded-2xl border border-white/5 bg-[#161616] p-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <input
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              setError(null);
            }}
            placeholder="Paste a YouTube link…"
            aria-label="YouTube link"
            className="w-full rounded-xl border border-white/10 bg-[#0d0d0d] py-3 pl-10 pr-3 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-[#1ed760]/60 focus:ring-2 focus:ring-[#1ed760]/10"
          />
        </div>
        <button
          type="submit"
          disabled={!url.trim() || busy}
          className="flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black transition hover:bg-[#1ed760] disabled:cursor-not-allowed disabled:opacity-30"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Add to queue
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
      <p className="mt-2 text-xs text-white/30">Everyone in the room can add tracks. The first one starts automatically.</p>
    </form>
  );
}
