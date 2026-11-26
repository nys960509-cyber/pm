import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialData } from "@/lib/kanban";

const api = vi.hoisted(() => ({
  getAssistantHistory: vi.fn(),
  sendAssistantMessage: vi.fn(),
}));

vi.mock("@/lib/api", () => api);

import { AssistantChat } from "@/components/AssistantChat";

describe("AssistantChat", () => {
  beforeEach(() => {
    api.getAssistantHistory.mockReset().mockResolvedValue({
      messages: [{ role: "assistant", content: "Welcome back." }],
    });
    api.sendAssistantMessage.mockReset().mockResolvedValue({ reply: "I found two cards.", board: null });
  });

  it("renders session history and continues the conversation", async () => {
    render(<AssistantChat onBoardUpdate={vi.fn()} />);

    expect(await screen.findByText("Welcome back.")).toBeInTheDocument();
    const input = screen.getByRole("textbox", { name: "Ask the board assistant" });
    await userEvent.type(input, "Summarize the board");
    await userEvent.keyboard("{Enter}");

    expect(api.sendAssistantMessage).toHaveBeenCalledWith("Summarize the board");
    expect(await screen.findByText("Summarize the board")).toBeInTheDocument();
    expect(await screen.findByText("I found two cards.")).toBeInTheDocument();
  });

  it("refreshes the visible board when the assistant returns an update", async () => {
    const onBoardUpdate = vi.fn();
    api.sendAssistantMessage.mockResolvedValueOnce({ reply: "Moved it.", board: initialData });
    render(<AssistantChat onBoardUpdate={onBoardUpdate} />);

    await screen.findByText("Welcome back.");
    await userEvent.type(screen.getByRole("textbox", { name: "Ask the board assistant" }), "Move the card");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Moved it.")).toBeInTheDocument();
    expect(onBoardUpdate).toHaveBeenCalledWith(initialData);
  });

  it("shows a recoverable send error and retains the draft", async () => {
    api.sendAssistantMessage.mockRejectedValueOnce(new Error("Assistant unavailable"));
    render(<AssistantChat onBoardUpdate={vi.fn()} />);
    await screen.findByText("Welcome back.");
    const input = screen.getByRole("textbox", { name: "Ask the board assistant" });
    await userEvent.type(input, "Keep this request");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Assistant unavailable");
    expect(input).toHaveValue("Keep this request");
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
