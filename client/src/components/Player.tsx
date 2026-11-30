import { Headphones, Pause, Play, SkipForward, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PlaybackState, PlaybackSync, Track } from '../../../shared/types';
import { expectedPosition } from '../../../shared/types';
import { formatTime } from '../lib/format';

interface Props {
  track: Track | null;
  playback: PlaybackState;
  sync: PlaybackSync | null;
  isHost: boolean;
  onToggle: () => void;
  onSkip: () => void;
  onSeek: (position: number) => void;
  onEnded: (trackId: string) => void;
}

export function Player({ track, playback, sync, isHost, onToggle, onSkip, onSeek, onEnded }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const seekRef = useRef(0);
  const [display, setDisplay] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [blocked, setBlocked] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const effective = useMemo<PlaybackSync>(() => {
    const fromState: PlaybackSync = {
      trackId: playback.trackId,
      isPlaying: playback.isPlaying,
      position: playback.position,
      updatedAt: playback.updatedAt,
      duration: track?.duration ?? 0,
      preparing: playback.preparing,
    };
    if (!sync || sync.trackId !== fromState.trackId) return fromState;
    return sync.updatedAt >= fromState.updatedAt ? sync : fromState;
  }, [playback, sync, track]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    setDisplay(0);
    setMediaDuration(0);
    setLoadFailed(false);
    if (!track) {
      audio.removeAttribute('src');
      audio.load();
      return;
    }
    audio.src = `/api/audio/${track.id}`;
    audio.load();
  }, [track?.id]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !track || effective.trackId !== track.id) return;

    const target = expectedPosition(effective);
    const tolerance = effective.isPlaying ? 2 : 0.5;
    if (Math.abs(audio.currentTime - target) > tolerance) {
      try {
        audio.currentTime = target;
      } catch {
        // Metadata may not be loaded yet; onLoadedMetadata will retry.
      }
    }
    setDisplay(target);

    if (effective.isPlaying) {
      audio.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
    } else {
      audio.pause();
      if (!effective.preparing) setBlocked(false);
    }
  }, [effective.trackId, effective.isPlaying, effective.position, effective.updatedAt, track?.id]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const alignToServer = () => {
    const audio = audioRef.current;
    if (!audio || !track || effective.trackId !== track.id) return;
    const target = expectedPosition(effective);
    if (Math.abs(audio.currentTime - target) > 0.5) {
      try {
        audio.currentTime = target;
      } catch {
        /* ignore */
      }
    }
  };

  const total = track?.duration || mediaDuration || 0;
  const progress = total > 0 ? Math.min(100, (display / total) * 100) : 0;

  return (
    <section className="relative overflow-hidden rounded-3xl border border-white/5 bg-gradient-to-br from-[#232323] via-[#171717] to-[#101010] p-5 shadow-2xl sm:p-7">
      <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#1ed760]/10 blur-3xl" />

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-[#2a2a2a] shadow-lg sm:h-32 sm:w-32">
          {track?.thumbnail ? (
            <img src={track.thumbnail} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[#1ed760]">
              <Headphones className="h-10 w-10" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#1ed760]">
            {effective.preparing && track
              ? 'Preparing audio…'
              : effective.isPlaying && track
                ? 'Now playing'
                : track
                  ? 'Paused'
                  : 'Nothing playing'}
          </p>
          <h2 className="truncate text-2xl font-bold text-white sm:text-3xl">
            {track?.title ?? 'Add a link to start the boombox'}
          </h2>
          <p className="mt-1 truncate text-sm text-white/50">
            {track
              ? effective.preparing
                ? `${track.uploader} · added by ${track.addedByName} · loading audio`
                : `${track.uploader} · added by ${track.addedByName}`
              : 'Paste a YouTube link below and everyone will hear it in sync.'}
          </p>
        </div>
      </div>

      <div className="relative mt-6">
        <div className="flex items-center gap-3">
          <span className="w-10 text-right text-xs tabular-nums text-white/40">{formatTime(display)}</span>
          <div className="relative flex-1">
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-[#1ed760] transition-[width] duration-300" style={{ width: `${progress}%` }} />
            </div>
            <input
              type="range"
              min={0}
              max={total || 1}
              step={1}
              value={Math.min(display, total || 1)}
              disabled={!track}
              aria-label="Seek"
              className="absolute -top-3 h-7 w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
              onChange={(event) => {
                const value = Number(event.target.value);
                seekRef.current = value;
                setDisplay(value);
              }}
              onPointerUp={() => track && onSeek(seekRef.current)}
              onKeyUp={() => track && onSeek(seekRef.current)}
            />
          </div>
          <span className="w-10 text-xs tabular-nums text-white/40">{formatTime(total)}</span>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="hidden items-center gap-2 text-white/40 sm:flex">
            <Volume2 className="h-4 w-4" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(event) => setVolume(Number(event.target.value))}
              aria-label="Volume"
              className="h-1 w-24 cursor-pointer accent-[#1ed760]"
            />
          </div>

          <div className="mx-auto flex items-center gap-4">
            <button
              type="button"
              onClick={onToggle}
              disabled={!track}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[#1ed760] text-black transition hover:scale-105 hover:bg-[#3be477] disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={effective.isPlaying ? 'Pause' : 'Play'}
            >
              {effective.isPlaying ? (
                <Pause className="h-6 w-6 fill-current" />
              ) : (
                <Play className="ml-0.5 h-6 w-6 fill-current" />
              )}
            </button>
            {isHost && (
              <button
                type="button"
                onClick={onSkip}
                disabled={!track}
                className="flex h-10 w-10 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white disabled:opacity-25"
                aria-label="Skip track"
                title="Skip (host only)"
              >
                <SkipForward className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="hidden w-24 sm:block" />
        </div>

        {blocked && track && !loadFailed && (
          <button
            type="button"
            onClick={() => audioRef.current?.play().then(() => setBlocked(false)).catch(() => {})}
            className="mt-4 w-full rounded-xl border border-[#1ed760]/40 bg-[#1ed760]/10 px-4 py-2 text-sm font-medium text-[#1ed760] hover:bg-[#1ed760]/20"
          >
            Tap here to enable audio
          </button>
        )}
        {loadFailed && (
          <p className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2 text-sm text-red-300">
            Audio could not be loaded for this video. It may be unavailable — try a different link.
          </p>
        )}
      </div>

      <audio
        ref={audioRef}
        preload="auto"
        onTimeUpdate={(event) => setDisplay(event.currentTarget.currentTime)}
        onLoadedMetadata={() => {
          setMediaDuration(audioRef.current?.duration || 0);
          alignToServer();
        }}
        onCanPlay={() => {
          const audio = audioRef.current;
          if (!audio || !track || effective.trackId !== track.id || !effective.isPlaying) return;
          if (audio.paused) audio.play().then(() => setBlocked(false)).catch(() => {});
        }}
        onEnded={() => {
          setDisplay(total);
          if (track) onEnded(track.id);
        }}
        onError={() => {
          if (track) setLoadFailed(true);
        }}
      />

    </section>
  );
}
