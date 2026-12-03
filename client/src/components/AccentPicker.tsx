import { useEffect, useRef, useState } from 'react';
import { animateThemeChange } from '../lib/motion';

const ACCENTS = [
  { id: 'purple', label: 'Purple', color: '#7c3aed' },
  { id: 'green', label: 'Spotify green', color: '#1db954' },
  { id: 'blue', label: 'Blue', color: '#2563eb' },
  { id: 'orange', label: 'Orange', color: '#f97316' },
] as const;

type AccentId = (typeof ACCENTS)[number]['id'];

function readAccent(): AccentId {
  const value = document.documentElement.dataset.accent;
  return ACCENTS.find((accent) => accent.id === value)?.id ?? 'purple';
}

export function AccentPicker() {
  const [accent, setAccent] = useState<AccentId>(readAccent);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = ACCENTS.find((item) => item.id === accent) ?? ACCENTS[0];

  useEffect(() => {
    document.documentElement.dataset.accent = accent;
    localStorage.setItem('boombox-accent', accent);
  }, [accent]);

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

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Change accent color"
        aria-expanded={open}
        title={`Accent: ${active.label}`}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-ink/5 transition hover:border-line-strong"
      >
        <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: active.color }} />
      </button>

      {open && (
        <div className="anim-pop-in absolute right-0 top-10 z-50 flex origin-top-right items-center gap-2 rounded-full border border-line-strong bg-panel p-2 shadow-xl">
          {ACCENTS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id !== accent) animateThemeChange();
                setAccent(item.id);
                setOpen(false);
              }}
              aria-label={item.label}
              aria-pressed={accent === item.id}
              title={item.label}
              className={`h-7 w-7 rounded-full ring-2 ring-offset-2 ring-offset-panel transition hover:scale-110 ${
                accent === item.id ? 'ring-ink' : 'ring-transparent'
              }`}
              style={{ backgroundColor: item.color }}
            />
          ))}
        </div>
      )}
    </div>
  );
}