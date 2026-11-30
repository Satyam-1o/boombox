interface Props {
  className?: string;
}

/** Boombox wordmark, styled after a lowercase geometric logotype. */
export function Logo({ className = '' }: Props) {
  return (
    <span className={`font-display font-extrabold lowercase tracking-[-0.03em] text-ink ${className}`}>
      boombox<span className="text-accent-ink">.</span>
    </span>
  );
}