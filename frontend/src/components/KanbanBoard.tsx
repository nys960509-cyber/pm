"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { AssistantChat } from "@/components/AssistantChat";
import {
  createCard,
  deleteCard,
  editCard,
  getBoard,
  moveCardRequest,
  renameColumn,
} from "@/lib/api";
import { getCardMoveTarget, isEarlierInColumn, type BoardData } from "@/lib/kanban";

const messageFor = (error: unknown) =>
  error instanceof Error ? error.message : "The request failed. Please try again.";

const boardCollisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  if (!pointerHits.length) return closestCorners(args);

  const cardHits = pointerHits.filter((hit) =>
    args.droppableContainers.find((container) => container.id === hit.id)?.data
      .current?.sortable
  );
  return cardHits.length ? cardHits : pointerHits;
};

export const KanbanBoard = () => {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingSaves, setPendingSaves] = useState(0);
  const [error, setError] = useState("");
  const latestBoard = useRef<BoardData | null>(null);
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const cardsById = useMemo(() => board?.cards ?? {}, [board]);

  const showBoard = useCallback((nextBoard: BoardData) => {
    latestBoard.current = nextBoard;
    setBoard(nextBoard);
  }, []);

  const loadBoard = useCallback(
    () =>
      getBoard()
        .then(showBoard)
        .catch((requestError: unknown) => setError(messageFor(requestError)))
        .finally(() => setIsLoading(false)),
    [showBoard]
  );

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  const retryLoad = () => {
    setIsLoading(true);
    setError("");
    void loadBoard();
  };

  // Saves run one at a time, in the order they were made.
  const commit = (request: () => Promise<BoardData>): Promise<boolean> => {
    if (pendingSaves === 0) setError("");
    setPendingSaves((count) => count + 1);
    const result = saveQueue.current.then(async () => {
      try {
        showBoard(await request());
        return true;
      } catch (requestError) {
        setError(messageFor(requestError));
        return false;
      } finally {
        setPendingSaves((count) => count - 1);
      }
    });
    saveQueue.current = result;
    return result;
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveCardId(null);
    if (!event.over || event.active.id === event.over.id) return;

    const activeId = String(event.active.id);
    const overId = String(event.over.id);
    const byKeyboard = event.activatorEvent instanceof KeyboardEvent;
    const activeRect = event.active.rect.current.translated;
    const droppedBelow = activeRect
      ? activeRect.top + activeRect.height / 2 >
        event.over.rect.top + event.over.rect.height / 2
      : false;

    void commit(async () => {
      // Resolve the target when the save runs, after any earlier saves.
      const current = latestBoard.current!;
      const dropAfter = byKeyboard
        ? isEarlierInColumn(current.columns, activeId, overId)
        : droppedBelow;
      const target = getCardMoveTarget(current.columns, activeId, overId, dropAfter);
      return target
        ? moveCardRequest(activeId, target.columnId, target.position)
        : current;
    });
  };

  const handleRenameColumn = (columnId: string, title: string) =>
    commit(() => renameColumn(columnId, title));

  const handleAddCard = (columnId: string, title: string, details: string) =>
    commit(() => createCard(columnId, title, details || "No details yet."));

  const handleEditCard = (cardId: string, title: string, details: string) =>
    commit(() => editCard(cardId, title, details));

  const handleDeleteCard = (cardId: string) =>
    commit(() => deleteCard(cardId));

  const activeCard = activeCardId ? cardsById[activeCardId] : null;

  if (isLoading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center text-sm text-[var(--gray-text)]" role="status">
        Loading your board…
      </main>
    );
  }

  if (!board) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-sm text-red-700" role="alert">{error}</p>
        <button
          type="button"
          onClick={retryLoad}
          className="rounded-full bg-[var(--secondary-purple)] px-5 py-3 text-sm font-semibold text-white"
        >
          Retry loading board
        </button>
      </main>
    );
  }

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute left-0 top-0 h-[420px] w-[420px] -translate-x-1/3 -translate-y-1/3 rounded-full bg-[radial-gradient(circle,_rgba(32,157,215,0.25)_0%,_rgba(32,157,215,0.05)_55%,_transparent_70%)]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-[520px] w-[520px] translate-x-1/4 translate-y-1/4 rounded-full bg-[radial-gradient(circle,_rgba(117,57,145,0.18)_0%,_rgba(117,57,145,0.05)_55%,_transparent_75%)]" />

      <main className="relative mx-auto flex min-h-screen max-w-[1500px] flex-col gap-10 px-6 pb-16 pt-12">
        {error && (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} className="font-semibold underline">
              Dismiss
            </button>
          </div>
        )}
        {pendingSaves > 0 && <p className="sr-only" role="status">Saving board…</p>}
        <header className="flex flex-col gap-6 rounded-[32px] border border-[var(--stroke)] bg-white/80 p-8 shadow-[var(--shadow)] backdrop-blur">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[var(--gray-text)]">
                Single Board Kanban
              </p>
              <h1 className="mt-3 font-display text-4xl font-semibold text-[var(--navy-dark)]">
                Kanban Studio
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--gray-text)]">
                Keep momentum visible. Rename columns, drag cards between stages,
                and capture quick notes without getting buried in settings.
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--surface)] px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--gray-text)]">
                Focus
              </p>
              <p className="mt-2 text-lg font-semibold text-[var(--primary-blue)]">
                One board. Five columns. Zero clutter.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {board.columns.map((column) => (
              <div
                key={column.id}
                className="flex items-center gap-2 rounded-full border border-[var(--stroke)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--navy-dark)]"
              >
                <span className="h-2 w-2 rounded-full bg-[var(--accent-yellow)]" />
                {column.title}
              </div>
            ))}
          </div>
        </header>

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <DndContext
              sensors={sensors}
              collisionDetection={boardCollisionDetection}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <section className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-5">
                {board.columns.map((column) => (
                  <KanbanColumn
                    key={column.id}
                    column={column}
                    cards={column.cardIds.map((cardId) => board.cards[cardId])}
                    onRename={handleRenameColumn}
                    onAddCard={handleAddCard}
                    onEditCard={handleEditCard}
                    onDeleteCard={handleDeleteCard}
                  />
                ))}
              </section>
              <DragOverlay>
                {activeCard ? (
                  <div className="w-[260px]">
                    <KanbanCardPreview card={activeCard} />
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          </div>
          <AssistantChat onBoardUpdate={showBoard} />
        </div>
      </main>
    </div>
  );
};
