"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { getAssistantHistory, sendAssistantMessage, type ChatMessage } from "@/lib/api";
import type { BoardData } from "@/lib/kanban";

type AssistantChatProps = {
  onBoardUpdate: (board: BoardData) => void;
};

export const AssistantChat = ({ onBoardUpdate }: AssistantChatProps) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, isSending]);

  useEffect(() => {
    let active = true;
    getAssistantHistory()
      .then(({ messages: history }) => {
        if (active) setMessages(history);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "Could not load conversation.");
        }
      })
      .finally(() => {
        if (active) setIsLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message || isSending || isLoadingHistory) return;
    setIsSending(true);
    setError("");
    try {
      const response = await sendAssistantMessage(message);
      setMessages((current) => [
        ...current,
        { role: "user", content: message },
        { role: "assistant", content: response.reply },
      ]);
      if (response.board) onBoardUpdate(response.board);
      setDraft("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Message failed. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <aside className="flex h-[640px] max-h-[calc(100dvh-3rem)] flex-col overflow-hidden rounded-[28px] border border-[var(--stroke)] bg-white/90 shadow-[var(--shadow)] xl:sticky xl:top-6">
      <header className="border-b border-[var(--stroke)] px-5 py-5">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--primary-blue)]">AI assistant</p>
        <h2 className="mt-2 font-display text-xl font-semibold text-[var(--navy-dark)]">Board chat</h2>
        <p className="mt-2 text-sm leading-5 text-[var(--gray-text)]">
          Ask questions or request card changes in plain language.
        </p>
      </header>

      <div ref={logRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4" role="log" aria-label="Conversation" aria-live="polite">
        {isLoadingHistory && <p className="text-sm text-[var(--gray-text)]" role="status">Loading conversation…</p>}
        {!isLoadingHistory && messages.length === 0 && (
          <p className="rounded-2xl bg-[var(--surface)] px-4 py-3 text-sm leading-5 text-[var(--gray-text)]">
            Try “Move the roadmap card to Review” or ask for a board summary.
          </p>
        )}
        {messages.map((item, index) => (
          <div
            key={`${index}-${item.role}`}
            className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-5 ${
              item.role === "user"
                ? "ml-auto bg-[var(--secondary-purple)] text-white"
                : "mr-auto border border-[var(--stroke)] bg-[var(--surface)] text-[var(--navy-dark)]"
            }`}
            data-message-role={item.role}
          >
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] opacity-70">
              {item.role === "user" ? "You" : "Assistant"}
            </p>
            <p className="whitespace-pre-wrap break-words">{item.content}</p>
          </div>
        ))}
        {isSending && <p className="text-sm text-[var(--gray-text)]" role="status">Assistant is thinking…</p>}
      </div>

      <div className="border-t border-[var(--stroke)] p-4">
        {error && (
          <div className="mb-3 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert" data-testid="assistant-error">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} className="font-semibold underline">Dismiss</button>
          </div>
        )}
        <form onSubmit={submit} className="space-y-3">
          <label htmlFor="assistant-message" className="sr-only">Ask the board assistant</label>
          <textarea
            id="assistant-message"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Ask or request a card change…"
            rows={3}
            maxLength={4000}
            disabled={isLoadingHistory || isSending}
            className="w-full resize-y rounded-2xl border border-[var(--stroke)] bg-[var(--surface)] px-4 py-3 text-sm outline-none transition focus:border-[var(--primary-blue)] focus:ring-2 focus:ring-[var(--primary-blue)]/20 disabled:opacity-60"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[var(--gray-text)]">Enter to send · Shift+Enter for a new line</span>
            <button
              type="submit"
              disabled={isLoadingHistory || isSending || !draft.trim()}
              className="rounded-full bg-[var(--secondary-purple)] px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-blue)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSending ? "Sending…" : "Send"}
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
};
