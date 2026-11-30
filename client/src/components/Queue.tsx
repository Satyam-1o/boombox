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
import { Check, GripVertical, History, ListMusic, RotateCcw, SkipForward, ThumbsUp, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Track } from '../../../shared/types';
import { formatTime } from '../lib/format';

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

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5 transition hover:bg-white/[0.06] ${
        isDragging ? 'relative z-10 opacity-80 shadow-2xl' : ''
      }`}
    >
      {canReorder && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="shrink-0 cursor-grab touch-none rounded p-0.5 text-white/25 transition hover:text-white/60 active:cursor-grabbing"
          aria-label={`Reorder ${track.title}`}
          title="Drag to reorder"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      )}
      <span className="w-5 shrink-0 text-center text-xs tabular-nums text-white/25">{index + 1}</span>
      <img src={track.thumbnail} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white/90">{track.title}</p>
        <p className="truncate text-xs text-white/35">
          {track.uploader} · {track.addedByName} · {formatTime(track.duration)}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onVote(track.id)}
        className={`flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs transition ${
          voted ? 'bg-[#1ed760]/15 text-[#1ed760]' : 'text-white/40 hover:bg-white/10 hover:text-white'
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
          className="shrink-0 rounded-lg p-1.5 text-white/25 transition hover:bg-red-500/10 hover:text-red-400"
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

  return (
    <section className="rounded-2xl border border-white/5 bg-[#141414] p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ListMusic className="h-5 w-5 text-[#1ed760]" />
          <h3 className="text-base font-semibold text-white">Up next</h3>
          <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-white/40">{queue.length}</span>
        </div>
        {canSkip && queue.length > 0 && (
          <button
            type="button"
            onClick={onSkip}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/50 transition hover:bg-white/10 hover:text-white"
          >
            <SkipForward className="h-3.5 w-3.5" /> Skip
          </button>
        )}
      </div>

      {queue.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/10 py-10 text-center">
          <ListMusic className="h-7 w-7 text-white/20" />
          <p className="text-sm text-white/40">The queue is empty.</p>
          <p className="text-xs text-white/25">Add a link above to keep the music going.</p>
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
        <div className="mt-5 border-t border-white/5 pt-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-white/30" />
              <h3 className="text-sm font-semibold text-white/55">Played previously</h3>
              <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-white/35">{history.length}</span>
            </div>
            {history.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllHistory((value) => !value)}
                className="text-xs text-white/35 transition hover:text-white"
              >
                {showAllHistory ? 'Show less' : `Show all (${history.length})`}
              </button>
            )}
          </div>

          <ul className="space-y-1.5">
            {visibleHistory.map((track, index) => (
              <li
                key={`${track.id}-${index}`}
                className="flex items-center gap-3 rounded-xl bg-white/[0.015] px-3 py-2 opacity-70 transition hover:opacity-100"
              >
                <Check className="h-3.5 w-3.5 shrink-0 text-white/25" />
                <img src={track.thumbnail} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover grayscale" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-white/60">{track.title}</p>
                  <p className="truncate text-xs text-white/30">
                    Played · {track.addedByName} · {formatTime(track.duration)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => readd(track)}
                  title="Add back to the queue"
                  className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-white/40 transition hover:bg-white/10 hover:text-[#1ed760]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Replay</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <p className="mt-3 text-xs text-red-400">{error}</p>}
    </section>
  );
}
