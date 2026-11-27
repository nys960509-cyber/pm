import { useState, type FormEvent } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import { LIMITS, type Card } from "@/lib/kanban";

type KanbanCardProps = {
  card: Card;
  onDelete: (cardId: string) => Promise<boolean>;
  onEdit: (cardId: string, title: string, details: string) => Promise<boolean>;
};

export const KanbanCard = ({ card, onDelete, onEdit }: KanbanCardProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.id });
  const [isBusy, setIsBusy] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(card.title);
  const [details, setDetails] = useState(card.details);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) return;
    setIsBusy(true);
    const saved = await onEdit(card.id, title.trim(), details.trim());
    setIsBusy(false);
    if (saved) setIsEditing(false);
  };

  const handleDelete = async () => {
    setIsBusy(true);
    await onDelete(card.id);
    setIsBusy(false);
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={clsx(
        "min-w-0 rounded-2xl border border-transparent bg-white px-4 py-4 shadow-[0_12px_24px_rgba(3,33,71,0.08)]",
        "transition-all duration-150",
        isDragging && "opacity-60 shadow-[0_18px_32px_rgba(3,33,71,0.16)]"
      )}
      {...(isEditing ? {} : listeners)}
      data-testid={`card-${card.id}`}
    >
      <div className="flex min-w-0 flex-col gap-3">
        {isEditing ? (
          <form className="w-full" onSubmit={handleSubmit}>
            <fieldset className="min-w-0 space-y-3" disabled={isBusy}>
            <input
              aria-label="Edit card title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              pattern=".*\S.*"
              title="Enter a title"
              maxLength={LIMITS.cardTitle}
              className="w-full rounded-lg border border-[var(--stroke)] px-3 py-2 text-sm font-semibold text-[var(--navy-dark)] outline-none focus:border-[var(--primary-blue)]"
            />
            <textarea
              aria-label="Edit card details"
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              rows={3}
              maxLength={LIMITS.cardDetails}
              className="w-full resize-none rounded-lg border border-[var(--stroke)] px-3 py-2 text-sm text-[var(--gray-text)] outline-none focus:border-[var(--primary-blue)]"
            />
            <div className="flex gap-2">
              <button type="submit" className="rounded-full bg-[var(--secondary-purple)] px-3 py-2 text-xs font-semibold text-white">
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setTitle(card.title);
                  setDetails(card.details);
                  setIsEditing(false);
                }}
                className="rounded-full border border-[var(--stroke)] px-3 py-2 text-xs font-semibold text-[var(--gray-text)]"
              >
                Cancel
              </button>
            </div>
            </fieldset>
          </form>
        ) : (
          <>
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              aria-label={`Move ${card.title}`}
              className="-mt-2 flex h-5 w-full cursor-grab touch-none items-center justify-center rounded-full text-[var(--gray-text)] hover:bg-[var(--surface)]"
            >
              <span className="h-1 w-8 rounded-full bg-current opacity-50" />
            </button>
            <div className="min-w-0 flex-1">
              <h4 className="break-words font-display text-base font-semibold text-[var(--navy-dark)]">
                {card.title}
              </h4>
              <p className="mt-2 break-words text-sm leading-6 text-[var(--gray-text)]">
                {card.details}
              </p>
            </div>
            <div className="flex shrink-0 items-start gap-1 self-end">
              <button
                type="button"
                onClick={() => {
                  setTitle(card.title);
                  setDetails(card.details);
                  setIsEditing(true);
                }}
                onPointerDown={(event) => event.stopPropagation()}
                disabled={isBusy}
                className="rounded-full border border-transparent px-2 py-1 text-xs font-semibold text-[var(--primary-blue)] transition hover:border-[var(--stroke)]"
                aria-label={`Edit ${card.title}`}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                onPointerDown={(event) => event.stopPropagation()}
                disabled={isBusy}
                className="rounded-full border border-transparent px-2 py-1 text-xs font-semibold text-[var(--gray-text)] transition hover:border-[var(--stroke)] hover:text-[var(--navy-dark)]"
                aria-label={`Delete ${card.title}`}
              >
                Remove
              </button>
            </div>
          </>
        )}
      </div>
    </article>
  );
};
