import type { BoardData } from "@/lib/kanban";

export const SESSION_EXPIRED_EVENT = "pm:session-expired";

const request = async <T>(path: string, options: RequestInit = {}): Promise<T> => {
  const response = await fetch(path, {
    ...options,
    credentials: "same-origin",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  if (response.status === 401) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }

  if (!response.ok) {
    let message = "The request failed. Please try again.";
    try {
      // Validation errors send a list in detail, which is not readable text.
      const body = (await response.json()) as { detail?: unknown };
      if (typeof body.detail === "string") message = body.detail;
    } catch {
      // Use the fallback message when the server did not return JSON.
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
};

const send = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export type ChatMessage = { role: "user" | "assistant"; content: string };
export type AssistantResponse = { reply: string; board: BoardData | null };

export const getBoard = () =>
  request<BoardData>("/api/board", { cache: "no-store" });

export const renameColumn = (columnId: string, title: string) =>
  request<BoardData>(
    `/api/board/columns/${encodeURIComponent(columnId)}`,
    send("PUT", { title })
  );

export const createCard = (columnId: string, title: string, details: string) =>
  request<BoardData>(
    `/api/board/columns/${encodeURIComponent(columnId)}/cards`,
    send("POST", { title, details })
  );

export const editCard = (cardId: string, title: string, details: string) =>
  request<BoardData>(
    `/api/board/cards/${encodeURIComponent(cardId)}`,
    send("PUT", { title, details })
  );

export const deleteCard = (cardId: string) =>
  request<BoardData>(`/api/board/cards/${encodeURIComponent(cardId)}`, {
    method: "DELETE",
  });

export const moveCardRequest = (
  cardId: string,
  columnId: string,
  position: number
) =>
  request<BoardData>(
    `/api/board/cards/${encodeURIComponent(cardId)}/position`,
    send("PUT", { column_id: columnId, position })
  );

export const getAssistantHistory = () =>
  request<{ messages: ChatMessage[] }>("/api/assistant/history", { cache: "no-store" });

export const sendAssistantMessage = (message: string) =>
  request<AssistantResponse>("/api/assistant", send("POST", { message }));
