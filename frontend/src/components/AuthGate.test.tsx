import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { AuthGate } from "@/components/AuthGate";
import { initialData } from "@/lib/kanban";

const user = { id: "user", username: "user" };
const response = (status: number, body?: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: vi.fn().mockResolvedValue(body),
}) as unknown as Response;

describe("AuthGate", () => {
  it("keeps the board hidden while signed out", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(401)));
    render(<AuthGate />);

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();
  });

  it("shows a clear message when credentials are rejected", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(401));
    vi.stubGlobal("fetch", fetchMock);
    render(<AuthGate />);

    await screen.findByRole("button", { name: "Sign in" });
    await userEvent.type(screen.getByLabelText("Username"), "user");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Username or password is incorrect."
    );
    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();
  });

  it("shows the board after sign-in and hides it after logout", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200, user))
      .mockResolvedValueOnce(response(200, initialData))
      .mockResolvedValueOnce(response(200, { messages: [] }))
      .mockResolvedValueOnce(response(204));
    vi.stubGlobal("fetch", fetchMock);
    render(<AuthGate />);

    await screen.findByRole("button", { name: "Sign in" });
    await userEvent.type(screen.getByLabelText("Username"), "user");
    await userEvent.type(screen.getByLabelText("Password"), "password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Align roadmap themes")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();
  });

  it("returns to sign-in when the session expires", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(response(200, user))
      .mockResolvedValue(response(401, { detail: "Not signed in" })));
    render(<AuthGate />);

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Your session has ended.");
  });

  it("restores a valid server session on page load", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(response(200, user))
      .mockResolvedValueOnce(response(200, initialData))
      .mockResolvedValueOnce(response(200, { messages: [] })));
    render(<AuthGate />);

    expect(await screen.findByText("Align roadmap themes")).toBeInTheDocument();
    expect(screen.getByText("Signed in as user")).toBeInTheDocument();
  });

  it("lets the user retry when the session check cannot reach the server", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    render(<AuthGate />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not reach the server. Please try signing in again."
    );
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });
});
