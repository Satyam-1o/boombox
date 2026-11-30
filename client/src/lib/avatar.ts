const AVATAR_TONES = [
  'bg-rose-500/15 text-rose-300',
  'bg-orange-500/15 text-orange-300',
  'bg-amber-500/15 text-amber-300',
  'bg-yellow-500/15 text-yellow-300',
  'bg-cyan-500/15 text-cyan-300',
  'bg-sky-500/15 text-sky-300',
  'bg-blue-500/15 text-blue-300',
  'bg-indigo-500/15 text-indigo-300',
  'bg-violet-500/15 text-violet-300',
  'bg-fuchsia-500/15 text-fuchsia-300',
  'bg-pink-500/15 text-pink-300',
] as const;

/** Pick a stable color for a member based on their name. */
export function avatarTone(name: string): string {
  const seed = name.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}
