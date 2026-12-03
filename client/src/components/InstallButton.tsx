import { Download } from 'lucide-react';
import { useInstallPrompt } from '../hooks/usePwa';

interface Props {
  /** Compact shows only the icon; default shows the label on wider screens. */
  compact?: boolean;
  className?: string;
}

/** Offers the browser install prompt when the PWA can be installed. */
export function InstallButton({ compact = false, className = '' }: Props) {
  const { canInstall, promptInstall } = useInstallPrompt();
  if (!canInstall) return null;

  if (compact) {
    return (
      <button
        type="button"
        onClick={promptInstall}
        aria-label="Install app"
        title="Install Boombox"
        className={`flex h-8 w-8 items-center justify-center rounded-full border border-line bg-ink/5 text-accent-ink transition hover:border-accent active:scale-90 ${className}`}
      >
        <Download className="h-4 w-4" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={promptInstall}
      className={`flex items-center gap-1.5 rounded-xl border border-line-strong bg-ink/5 px-3 py-2 text-xs font-medium text-muted transition hover:border-accent hover:text-ink active:scale-95 ${className}`}
    >
      <Download className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">Install app</span>
    </button>
  );
}
