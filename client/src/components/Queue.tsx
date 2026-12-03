import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, GripVertical, History, ListMusic, Loader2, RotateCcw, SkipForward, ThumbsUp, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Track } from '../../../shared/types';
import { formatDurationShort, formatTime } from '../lib/format';

interface Props {
  queue: Track[];
  history: Track[];
  socketId?: string;
  hostId: string;
  canSkip: boolean;
  canReorder: boolean;
  onVote: (trackId: string) => void;
  onRemove: (trackId: string) => Promise<string | null>;
  onReorder: (trackIds: string[]) => Promise<string | null>;
  onSkip: () => void;
  onReadd: (url: string) => Promise<string | null>;
}

interface SortableTrackProps {
  track: Track;
  index: number;
  canReorder: boolean;
  voted: boolean;
  removable: boolean;
  onVote: (trackId: string) => void;
  onRemove: (track: Track) => void;
}

function SortableTrack({ track, index, canReorder, voted, removable, onVote, onRemove }: SortableTrackProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: track.id,
    disabled: !canReorder,
  });

  const audioStatus = track.audioStatus;
  const statusLabel = audioStatus === 'ready' ? 'Ready' : audioStatus === 'error' ? 'Failed' : 'Loading';
  const statusTitle =
    audioStatus === 'ready'
      ? 'Ready to play'
      : audioStatus === 'error'
        ? 'Audio failed to load'
        : 'Preparing audio…';
  const statusClass =
    audioStatus === 'ready'
      ? 'bg-accent-soft text-accent-ink'
      : audioStatus === 'error'
        ? 'bg-danger-soft text-danger'
        : 'bg-ink/5 text-muted-2';

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`anim-fade-in group flex items-center gap-3 rounded-xl bg-ink/[0.04] px-3 py-2.5 transition duration-200 hover:bg-ink/[0.07] ${
        isDragging ? 'relative z-10 opacity-80 shadow-2xl' : ''
      }`}
    >
      {canReorder && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="shrink-0 cursor-grab touch-none rounded p-0.5 text-faint transition hover:text-muted active:cursor-grabbing"
          aria-label={`Reorder ${track.title}`}
          title="Drag to reorder"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      )}
      <span className="w-5 shrink-0 text-center text-xs tabular-nums text-faint">{index + 1}</span>
      <img src={track.thumbnail} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink/90">{track.title}</p>
        <p className="truncate text-xs text-faint">
          {track.uploader} · {track.addedByName} · {formatTime(track.duration)}
        </p>
      </div>
      {audioStatus && (
        <span
          className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium ${statusClass}`}
          title={statusTitle}
          aria-label={statusTitle}
        >
          {audioStatus === 'loading' ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : audioStatus === 'error' ? (
            <TriangleAlert className="h-3 w-3" />
          ) : (
            <Check className="h-3 w-3" />
          )}
          <span className="hidden sm:inline">{statusLabel}</span>
        </span>
      )}
      <button
        type="button"
        onClick={() => onVote(track.id)}
        className={`flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs transition active:scale-90 ${
          voted ? 'bg-accent-soft text-accent-ink' : 'text-muted-2 hover:bg-ink/10 hover:text-ink'
        }`}
        aria-label={voted ? 'Remove vote' : 'Upvote track'}
      >
        <ThumbsUp className={`h-3.5 w-3.5 ${voted ? 'fill-current' : ''}`} />
        {track.votes.length > 0 && <span className="tabular-nums">{track.votes.length}</span>}
      </button>
      {removable && (
        <button
          type="button"
          onClick={() => onRemove(track)}
          className="shrink-0 rounded-lg p-1.5 text-faint transition hover:bg-danger-soft hover:text-danger active:scale-90"
          aria-label="Remove track"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </li>
  );
}

export function Queue({
  queue,
  history,
  socketId,
  hostId,
  canSkip,
  canReorder,
  onVote,
  onRemove,
  onReorder,
  onSkip,
  onReadd,
}: Props) {
  const [error, setError] = useState<string | null>(null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [items, setItems] = useState(queue);
  const draggingRef = useRef(false);
  const isHost = socketId === hostId;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    if (!draggingRef.current) setItems(queue);
  }, [queue]);

  const showError = (message: string) => {
    setError(message);
    window.setTimeout(() => setError(null), 4000);
  };

  const remove = async (track: Track) => {
    const failure = await onRemove(track.id);
    if (failure) showError(failure);
  };

  const readd = async (track: Track) => {
    const failure = await onReadd(track.url);
    if (failure) showError(failure);
  };

  const reorder = async (event: DragEndEvent) => {
    draggingRef.current = false;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = items.findIndex((track) => track.id === active.id);
    const newIndex = items.findIndex((track) => track.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const next = arrayMove(items, oldIndex, newIndex);
    setItems(next);
    const failure = await onReorder(next.map((track) => track.id));
    if (failure) {
      setItems(queue);
      showError(failure);
    }
  };

  const visibleHistory = showAllHistory ? history : history.slice(0, 3);

  const totalSeconds = queue.reduce((sum, track) => sum + (track.duration || 0), 0);
  const loadingCount = queue.filter((track) => !track.audioStatus || track.audioStatus === 'loading').length;
  const failedCount = queue.filter((track) => track.audioStatus === 'error').length;
  const readiness =
    loadingCount === 0 && failedCount === 0
      ? 'all ready'
      : [loadingCount > 0 ? `${loadingCount} loading` : null, failedCount > 0 ? `${failedCount} failed` : null]
          .filter(Boolean)
          .join(' · ');

  return (
    <section className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <div className="mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListMusic className="h-5 w-5 text-accent-ink" />
            <h3 className="text-base font-semibold text-ink">Up next</h3>
            <span className="rounded-full bg-ink/5 px-2 py-0.5 text-xs text-muted-2">{queue.length}</span>
          </div>
          {canSkip && queue.length > 0 && (
            <button
              type="button"
              onClick={onSkip}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition hover:bg-ink/10 hover:text-ink"
            >
              <SkipForward className="h-3.5 w-3.5" /> Skip
            </button>
          )}
        </div>
        {queue.length > 0 && (
          <p className="mt-1.5 text-xs text-muted-2">
            {queue.length} {queue.length === 1 ? 'track' : 'tracks'} · {formatDurationShort(totalSeconds)} · {readiness}
          </p>
        )}
      </div>

      {queue.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong py-10 text-center">
          <ListMusic className="h-7 w-7 text-faint" />
          <p className="text-sm text-muted-2">The queue is empty.</p>
          <p className="text-xs text-faint">Add a link above to keep the music going.</p>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={() => {
            draggingRef.current = true;
          }}
          onDragCancel={() => {
            draggingRef.current = false;
          }}
          onDragEnd={reorder}
        >
          <SortableContext items={items.map((track) => track.id)} strategy={verticalListSortingStrategy}>
            <ul className="space-y-1.5">
              {items.map((track, index) => {
                const voted = socketId ? track.votes.includes(socketId) : false;
                const removable = isHost || track.addedById === socketId;
                return (
                  <SortableTrack
                    key={track.id}
                    track={track}
                    index={index}
                    canReorder={canReorder}
                    voted={voted}
                    removable={removable}
                    onVote={onVote}
                    onRemove={remove}
                  />
                );
              })}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      {history.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-faint" />
              <h3 className="text-sm font-semibold text-muted">Played previously</h3>
              <span className="rounded-full bg-ink/5 px-2 py-0.5 text-xs text-faint">{history.length}</span>
            </div>
            {history.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllHistory((value) => !value)}
                className="text-xs text-faint transition hover:text-ink"
              >
                {showAllHistory ? 'Show less' : `Show all (${history.length})`}
              </button>
            )}
          </div>

          <ul className="space-y-1.5">
            {visibleHistory.map((track, index) => (
              <li
                key={`${track.id}-${index}`}
                className="anim-fade-in flex items-center gap-3 rounded-xl bg-ink/[0.02] px-3 py-2 opacity-70 transition hover:opacity-100"
              >
                <Check className="h-3.5 w-3.5 shrink-0 text-faint" />
                <img src={track.thumbnail} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover grayscale" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-muted">{track.title}</p>
                  <p className="truncate text-xs text-faint">
                    Played · {track.addedByName} · {formatTime(track.duration)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => readd(track)}
                  title="Add back to the queue"
                  className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-muted-2 transition hover:bg-ink/10 hover:text-accent-ink active:scale-95"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Replay</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <p className="anim-fade-in mt-3 text-xs text-danger">{error}</p>}
    </section>
  );
}
