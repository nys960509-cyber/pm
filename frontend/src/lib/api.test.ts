import { afterEach, describe, expect, it, vi } from "vitest";
import { SESSION_EXPIRED_EVENT, createCard, deleteCard, editCard, getAssistantHistory, getBoard, moveCardRequest, renameColumn, sendAssistantMessage } from "@/lib/api";
import { initialData } from "@/lib/kanban";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("board API client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads board data from the authenticated API", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(initialData));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getBoard()).resolves.toEqual(initialData);
    expect(fetchMock).toHaveBeenCalledWith("/api/board", expect.objectContaining({ credentials: "same-origin" }));
  });

  it("loads session conversation history", async () => {
    const history = { messages: [{ role: "user", content: "Hello" }] };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(history));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getAssistantHistory()).resolves.toEqual(history);
    expect(fetchMock).toHaveBeenCalledWith("/api/assistant/history", expect.objectContaining({ credentials: "same-origin" }));
  });

  it("posts assistant messages with the session cookie", async () => {
    const result = { reply: "Done", board: initialData };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(result));
    vi.stubGlobal("fetch", fetchMock);

    await expect(sendAssistantMessage("Move this card")).resolves.toEqual(result);
    expect(fetchMock).toHaveBeenCalledWith("/api/assistant", expect.objectContaining({
      method: "POST",
      credentials: "same-origin",
      body: JSON.stringify({ message: "Move this card" }),
    }));
  });

  it.each([
    ["renames a column", () => renameColumn("col/backlog", "Ready"), "/api/board/columns/col%2Fbacklog", "PUT", { title: "Ready" }],
    ["creates a card", () => createCard("col-1", "Task", "Notes"), "/api/board/columns/col-1/cards", "POST", { title: "Task", details: "Notes" }],
    ["edits a card", () => editCard("card/1", "Task 2", "Updated"), "/api/board/cards/card%2F1", "PUT", { title: "Task 2", details: "Updated" }],
    ["deletes a card", () => deleteCard("card-1"), "/api/board/cards/card-1", "DELETE", undefined],
    ["moves a card", () => moveCardRequest("card-1", "col-done", 2), "/api/board/cards/card-1/position", "PUT", { column_id: "col-done", position: 2 }],
  ])("%s with the expected request", async (_label, call, url, method, body) => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(initialData));
    vi.stubGlobal("fetch", fetchMock);

    await call();

    expect(fetchMock).toHaveBeenCalledWith(url, expect.objectContaining({
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    }));
  });

  it("surfaces a server validation error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "Unknown card" }, 404)));
    await expect(deleteCard("missing")).rejects.toThrow("Unknown card");
  });

  it("does not show a validation error list as text", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: [{ msg: "Too long" }] }, 422)));
    await expect(editCard("card-1", "Task", "")).rejects.toThrow("The request failed. Please try again.");
  });

  it("announces an expired session", async () => {
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "Not signed in" }, 401)));

    await expect(getBoard()).rejects.toThrow("Not signed in");

    expect(listener).toHaveBeenCalledOnce();
    window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
  });

  it("uses a fallback message for non-JSON errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("unavailable", { status: 503 })));
    await expect(getBoard()).rejects.toThrow("The request failed. Please try again.");
  });
});
