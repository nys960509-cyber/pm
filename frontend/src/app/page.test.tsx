import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
import Home from "@/app/page";

describe("home page", () => {
  it("shows sign-in before the board", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    render(<Home />);

    expect(await screen.findByRole("heading", { name: "Kanban Studio" })).toBeInTheDocument();
    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();
  });
});
