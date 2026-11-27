import {
  createId,
  getCardMoveTarget, isEarlierInColumn,
  moveCard,
  type Column,
} from "@/lib/kanban";

describe("moveCard", () => {
  const baseColumns: Column[] = [
    { id: "col-a", title: "A", cardIds: ["card-1", "card-2"] },
    { id: "col-b", title: "B", cardIds: ["card-3"] },
  ];

  it("reorders cards in the same column", () => {
    const result = moveCard(baseColumns, "card-2", "card-1");
    expect(result[0].cardIds).toEqual(["card-2", "card-1"]);
  });

  it("moves cards to another column", () => {
    const result = moveCard(baseColumns, "card-2", "card-3");
    expect(result[0].cardIds).toEqual(["card-1"]);
    expect(result[1].cardIds).toEqual(["card-2", "card-3"]);
  });

  it("drops cards to the end of a column", () => {
    const result = moveCard(baseColumns, "card-1", "col-b");
    expect(result[0].cardIds).toEqual(["card-2"]);
    expect(result[1].cardIds).toEqual(["card-3", "card-1"]);
  });

  it("moves a card to the end when dropped on its own column", () => {
    const result = moveCard(baseColumns, "card-1", "col-a");
    expect(result[0].cardIds).toEqual(["card-2", "card-1"]);
  });

  it("leaves the columns unchanged for unknown cards", () => {
    expect(moveCard(baseColumns, "missing", "card-3")).toBe(baseColumns);
    expect(moveCard(baseColumns, "card-1", "missing")).toBe(baseColumns);
  });

  it("leaves the columns unchanged when the card is already over itself", () => {
    expect(moveCard(baseColumns, "card-1", "card-1")).toBe(baseColumns);
  });

  it("handles a column identifier that is not also a card identifier", () => {
    expect(moveCard(baseColumns, "col-a", "card-3")).toBe(baseColumns);
  });

  it("returns a stable prefixed identifier", () => {
    const id = createId("card");
    expect(id).toMatch(/^card-[a-z0-9]+$/);
  });
});

describe("getCardMoveTarget", () => {
  const columns: Column[] = [
    { id: "col-a", title: "A", cardIds: ["card-1", "card-2"] },
    { id: "col-b", title: "B", cardIds: ["card-3"] },
  ];

  it("computes same-column reorder position", () => {
    expect(getCardMoveTarget(columns, "card-2", "card-1")).toEqual({
      columnId: "col-a",
      position: 0,
    });
  });

  it("computes cross-column insert position", () => {
    expect(getCardMoveTarget(columns, "card-1", "card-3")).toEqual({
      columnId: "col-b",
      position: 0,
    });
  });

  it("inserts after the hovered card when dropped in its lower half", () => {
    expect(getCardMoveTarget(columns, "card-1", "card-3", true)).toEqual({
      columnId: "col-b",
      position: 1,
    });
    expect(getCardMoveTarget(columns, "card-1", "card-2", true)).toEqual({
      columnId: "col-a",
      position: 1,
    });
  });

  it("moves to the end when dropped on a column", () => {
    expect(getCardMoveTarget(columns, "card-1", "col-b")).toEqual({
      columnId: "col-b",
      position: 1,
    });
    expect(getCardMoveTarget(columns, "card-1", "col-a")).toEqual({
      columnId: "col-a",
      position: 1,
    });
  });

  it("ignores identical or unknown drag targets", () => {
    expect(getCardMoveTarget(columns, "card-1", "card-1")).toBeNull();
    expect(getCardMoveTarget(columns, "missing", "card-1")).toBeNull();
    expect(getCardMoveTarget(columns, "card-1", "missing")).toBeNull();
  });
});

describe("isEarlierInColumn", () => {
  const columns = [{ id: "col-a", title: "A", cardIds: ["card-1", "card-2"] }];

  it("is true only when the first card sits above the second in one column", () => {
    expect(isEarlierInColumn(columns, "card-1", "card-2")).toBe(true);
    expect(isEarlierInColumn(columns, "card-2", "card-1")).toBe(false);
    expect(isEarlierInColumn(columns, "card-1", "col-a")).toBe(false);
    expect(isEarlierInColumn(columns, "missing", "card-2")).toBe(false);
  });
});
