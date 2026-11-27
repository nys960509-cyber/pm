import { beforeEach, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { initialData, type BoardData } from "@/lib/kanban";

const api = vi.hoisted(() => ({
  board: null as BoardData | null,
  getBoard: vi.fn(),
  renameColumn: vi.fn(),
  createCard: vi.fn(),
  editCard: vi.fn(),
  deleteCard: vi.fn(),
  moveCardRequest: vi.fn(),
  getAssistantHistory: vi.fn(),
  sendAssistantMessage: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  getBoard: () => api.getBoard(),
  renameColumn: (...args: unknown[]) => api.renameColumn(...args),
  createCard: (...args: unknown[]) => api.createCard(...args),
  editCard: (...args: unknown[]) => api.editCard(...args),
  deleteCard: (...args: unknown[]) => api.deleteCard(...args),
  moveCardRequest: (...args: unknown[]) => api.moveCardRequest(...args),
  getAssistantHistory: (...args: unknown[]) => api.getAssistantHistory(...args),
  sendAssistantMessage: (...args: unknown[]) => api.sendAssistantMessage(...args),
}));

import { KanbanBoard } from "@/components/KanbanBoard";

const cloneBoard = (): BoardData => structuredClone(initialData);
describe("KanbanBoard", () => {
  beforeEach(() => {
    api.board = cloneBoard();
    api.getBoard.mockReset().mockImplementation(async () => structuredClone(api.board));
    api.renameColumn.mockReset().mockImplementation(async (id: string, title: string) => {
      const column = api.board!.columns.find((item) => item.id === id)!;
      column.title = title;
      return structuredClone(api.board);
    });
    api.createCard.mockReset().mockImplementation(async (columnId: string, title: string, details: string) => {
      const id = "card-new";
      api.board!.cards[id] = { id, title, details };
      api.board!.columns.find((item) => item.id === columnId)!.cardIds.push(id);
      return structuredClone(api.board);
    });
    api.editCard.mockReset().mockImplementation(async (id: string, title: string, details: string) => {
      api.board!.cards[id] = { ...api.board!.cards[id], title, details };
      return structuredClone(api.board);
    });
    api.deleteCard.mockReset().mockImplementation(async (id: string) => {
      delete api.board!.cards[id];
      api.board!.columns.forEach((column) => {
        column.cardIds = column.cardIds.filter((cardId) => cardId !== id);
      });
      return structuredClone(api.board);
    });
    api.moveCardRequest.mockReset();
    api.getAssistantHistory.mockReset().mockResolvedValue({ messages: [] });
    api.sendAssistantMessage.mockReset().mockResolvedValue({ reply: "I can help with the board.", board: null });
  });

  it("loads and renders the board returned by the API", async () => {
    render(<KanbanBoard />);
    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
    expect(api.getBoard).toHaveBeenCalledOnce();
  });

  it("shows a recoverable error when board loading fails", async () => {
    api.getBoard.mockRejectedValueOnce(new Error("Server unavailable"));
    render(<KanbanBoard />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Server unavailable");
    await userEvent.click(screen.getByRole("button", { name: "Retry loading board" }));
    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("renames a column through the API on Enter", async () => {
    render(<KanbanBoard />);
    const column = await screen.findByTestId("column-col-backlog");
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name{Enter}");
    expect(api.renameColumn).toHaveBeenCalledWith("col-backlog", "New Name");
    expect(await within(column).findByDisplayValue("New Name")).toBeInTheDocument();
  });

  it("creates and deletes a card through the API", async () => {
    render(<KanbanBoard />);
    const column = await screen.findByTestId("column-col-backlog");
    await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
    await userEvent.type(within(column).getByPlaceholderText(/card title/i), "New card");
    await userEvent.type(within(column).getByPlaceholderText(/details/i), "Notes");
    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));
    expect(api.createCard).toHaveBeenCalledWith("col-backlog", "New card", "Notes");
    expect(await within(column).findByText("New card")).toBeInTheDocument();
    await userEvent.click(within(column).getByRole("button", { name: "Delete New card" }));
    expect(api.deleteCard).toHaveBeenCalledWith("card-new");
    expect(within(column).queryByText("New card")).not.toBeInTheDocument();
  });

  it("edits card title and details through the API", async () => {
    render(<KanbanBoard />);
    const column = await screen.findByTestId("column-col-backlog");
    await userEvent.click(within(column).getByRole("button", { name: "Edit Align roadmap themes" }));
    await userEvent.clear(within(column).getByLabelText("Edit card title"));
    await userEvent.type(within(column).getByLabelText("Edit card title"), "Updated roadmap");
    await userEvent.clear(within(column).getByLabelText("Edit card details"));
    await userEvent.type(within(column).getByLabelText("Edit card details"), "New details");
    await userEvent.click(within(column).getByRole("button", { name: "Save" }));
    expect(api.editCard).toHaveBeenCalledWith("card-1", "Updated roadmap", "New details");
    expect(await within(column).findByText("Updated roadmap")).toBeInTheDocument();
    expect(within(column).getByText("New details")).toBeInTheDocument();
  });

  it("keeps the add form open and reports the error when save fails", async () => {
    api.createCard.mockRejectedValueOnce(new Error("Save failed"));
    render(<KanbanBoard />);
    const column = await screen.findByTestId("column-col-backlog");
    await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
    const title = within(column).getByPlaceholderText(/card title/i);
    await userEvent.type(title, "Keep this draft");
    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Save failed");
    expect(title).toHaveValue("Keep this draft");
  });

  it("saves a change made while another save is pending", async () => {
    let finishRename = () => {};
    api.renameColumn.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRename = () => resolve(structuredClone(api.board));
        })
    );
    render(<KanbanBoard />);
    const column = await screen.findByTestId("column-col-backlog");
    await userEvent.type(within(column).getByLabelText("Column title"), " next{Enter}");
    await userEvent.click(within(column).getByRole("button", { name: "Delete Align roadmap themes" }));
    expect(api.deleteCard).not.toHaveBeenCalled();

    await act(async () => finishRename());

    await waitFor(() => expect(api.deleteCard).toHaveBeenCalledWith("card-1"));
    await waitFor(() => expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument());
  });

  it("keeps an earlier error visible when a queued save succeeds", async () => {
    let failRename = () => {};
    api.renameColumn.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          failRename = () => reject(new Error("Rename failed"));
        })
    );
    render(<KanbanBoard />);
    const column = await screen.findByTestId("column-col-backlog");
    await userEvent.type(within(column).getByLabelText("Column title"), " next{Enter}");
    await userEvent.click(within(column).getByRole("button", { name: "Delete Align roadmap themes" }));

    await act(async () => failRename());

    await waitFor(() => expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument());
    expect(screen.getByRole("alert")).toHaveTextContent("Rename failed");
  });

  it("does not save a card title made of spaces", async () => {
    render(<KanbanBoard />);
    const column = await screen.findByTestId("column-col-backlog");
    await userEvent.click(within(column).getByRole("button", { name: "Edit Align roadmap themes" }));
    await userEvent.clear(within(column).getByLabelText("Edit card title"));
    await userEvent.type(within(column).getByLabelText("Edit card title"), "   ");
    await userEvent.click(within(column).getByRole("button", { name: "Save" }));
    expect(api.editCard).not.toHaveBeenCalled();
  });

  it("sends chat messages and replaces the board with the returned update", async () => {
    const updatedBoard = cloneBoard();
    updatedBoard.cards["card-1"].title = "AI updated roadmap";
    api.sendAssistantMessage.mockResolvedValueOnce({
      reply: "I updated the roadmap card.",
      board: updatedBoard,
    });
    render(<KanbanBoard />);

    const message = await screen.findByRole("textbox", { name: "Ask the board assistant" });
    await waitFor(() => expect(message).toBeEnabled());
    await userEvent.type(message, "Rename the roadmap card");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(api.sendAssistantMessage).toHaveBeenCalledWith("Rename the roadmap card");
    expect(await screen.findByText("I updated the roadmap card.")).toBeInTheDocument();
    expect(await screen.findByText("AI updated roadmap")).toBeInTheDocument();
  });
});
