import { expect, test } from "@playwright/test";
import { initialData } from "../src/lib/kanban";

const signIn = async (page: import("@playwright/test").Page) => {
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: "Sign in" }).click();
};

test("keeps the board hidden until signed in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("shows an error for invalid credentials", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("incorrect");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.locator('p[role="alert"]')).toHaveText(
    "Username or password is incorrect."
  );
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("restores a session after reload and ends it on logout", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);

  await page.reload();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("loads the sign-in screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("adds and removes a card in a column", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();
  await firstColumn.locator('button[aria-label="Delete Playwright card"]').click();
  await expect(firstColumn.getByText("Playwright card")).toHaveCount(0);
});

test("renames a column and keeps the name after reload", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const title = page.getByTestId("column-col-backlog").getByLabel("Column title");
  await title.fill("Ready for planning");
  await title.press("Enter");
  await expect(title).toHaveValue("Ready for planning");
  await page.reload();
  await expect(page.getByTestId("column-col-backlog").getByLabel("Column title")).toHaveValue("Ready for planning");
});

test("edits a card and keeps the changes after reload", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const card = page.getByTestId("card-card-1");
  await card.getByRole("button", { name: /^Edit / }).click();
  await page.getByLabel("Edit card title").fill("Roadmap themes updated");
  await page.getByLabel("Edit card details").fill("Updated in the browser.");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByText("Roadmap themes updated")).toBeVisible();
  await page.reload();
  const reloadedCard = page.getByTestId("card-card-1");
  await expect(reloadedCard.getByText("Roadmap themes updated")).toBeVisible();
  await expect(reloadedCard.getByText("Updated in the browser.")).toBeVisible();
});

test("moves a card to Discovery on the selected side and keeps its position after reload", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const card = page.getByTestId("card-card-1");
  const targetCard = page.getByTestId("card-card-3");
  const targetColumn = page.getByTestId("column-col-discovery");
  await card.scrollIntoViewIfNeeded();
  await targetCard.scrollIntoViewIfNeeded();
  const cardBox = await card.boundingBox();
  const targetBox = await targetCard.boundingBox();
  if (!cardBox || !targetBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height * 0.8,
    { steps: 12 }
  );
  await page.mouse.up();
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();
  const order = () =>
    targetColumn.locator('[data-testid^="card-"]').evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-testid"))
    );
  await expect.poll(order).toEqual(["card-card-3", "card-card-1"]);
  await page.reload();
  const reloadedTargetColumn = page.getByTestId("column-col-discovery");
  await expect(reloadedTargetColumn.getByTestId("card-card-1")).toBeVisible();
  await expect.poll(() =>
    reloadedTargetColumn.locator('[data-testid^="card-"]').evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-testid"))
    )
  ).toEqual(["card-card-3", "card-card-1"]);
});

test("moves a card into Review when dropped on its column", async ({ page }) => {
  // Show the whole board, so auto-scroll cannot move the column away from the drop point.
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto("/");
  await signIn(page);
  const card = page.getByTestId("card-card-2");
  const targetColumn = page.getByTestId("column-col-review");
  await card.scrollIntoViewIfNeeded();
  await targetColumn.scrollIntoViewIfNeeded();
  const cardBox = await card.boundingBox();
  const columnBox = await targetColumn.boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    columnBox.x + columnBox.width / 2,
    columnBox.y + columnBox.height - 32,
    { steps: 12 }
  );
  await page.mouse.up();

  await expect(targetColumn.getByTestId("card-card-2")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("column-col-review").getByTestId("card-card-2")).toBeVisible();
});

test("assistant replies to a board question", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  await page.route("**/api/assistant", (route) =>
    route.fulfill({ json: { reply: "The board has five columns.", board: null } })
  );

  const input = page.getByRole("textbox", { name: "Ask the board assistant" });
  await input.fill("Summarize the board");
  await input.press("Enter");

  await expect(page.locator('[data-message-role="assistant"]')).toContainText("The board has five columns.");
  await expect(input).toHaveValue("");
});

test("assistant board updates appear immediately", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const board = structuredClone(initialData);
  board.cards["card-1"].title = "AI updated roadmap";
  await page.route("**/api/assistant", (route) =>
    route.fulfill({ json: { reply: "I updated the roadmap card.", board } })
  );

  await page.getByRole("textbox", { name: "Ask the board assistant" }).fill("Update the roadmap card");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByTestId("card-card-1").getByText("AI updated roadmap")).toBeVisible();
  await expect(page.locator('[data-message-role="assistant"]')).toContainText("I updated the roadmap card.");
});

test("assistant errors keep the draft and offer a dismiss action", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  await page.route("**/api/assistant", (route) =>
    route.fulfill({ status: 502, json: { detail: "Assistant unavailable" } })
  );
  const input = page.getByRole("textbox", { name: "Ask the board assistant" });
  await input.fill("Keep this request");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByTestId("assistant-error")).toContainText("Assistant unavailable");
  await expect(input).toHaveValue("Keep this request");
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByTestId("assistant-error")).toHaveCount(0);
});

test("chat remains usable at a narrow viewport without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await signIn(page);

  const input = page.getByRole("textbox", { name: "Ask the board assistant" });
  await input.scrollIntoViewIfNeeded();
  await expect(input).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await input.fill("Question");
  await expect(page.getByRole("button", { name: "Send" })).toBeEnabled();
});

const addCard = async (column: import("@playwright/test").Locator, title: string) => {
  await column.getByRole("button", { name: /add a card/i }).click();
  await column.getByPlaceholder("Card title").fill(title);
  await column.getByRole("button", { name: /add card/i }).click();
  const card = column.locator('article[data-testid^="card-"]').filter({ hasText: title });
  await expect(card).toBeVisible();
  return (await card.getAttribute("data-testid"))!;
};

const removeCard = async (page: import("@playwright/test").Page, title: string) => {
  await page.getByRole("button", { name: `Delete ${title}` }).click();
  await expect(page.getByRole("button", { name: `Delete ${title}` })).toHaveCount(0);
};

const cardOrder = (column: import("@playwright/test").Locator, ids: string[]) => () =>
  column
    .locator('article[data-testid^="card-"]')
    .evaluateAll(
      (nodes, wanted) =>
        nodes.map((node) => node.getAttribute("data-testid")!).filter((id) => wanted.includes(id)),
      ids
    );

test("saves a change made while another save is pending", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const column = page.getByTestId("column-col-done");
  const title = `Queued ${Date.now()}`;
  await addCard(column, title);
  await page.route("**/api/board/columns/col-done", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });

  await column.getByLabel("Column title").fill("Shipped");
  await removeCard(page, title);
  await page.reload();

  await expect(column.getByLabel("Column title")).toHaveValue("Shipped");
  await expect(column.getByText(title)).toHaveCount(0);
  await page.unroute("**/api/board/columns/col-done");
  await column.getByLabel("Column title").fill("Done");
  const restored = page.waitForResponse("**/api/board/columns/col-done");
  await column.getByLabel("Column title").press("Enter");
  await restored;
});

test("returns to sign-in when the session expires", async ({ page, context }) => {
  await page.goto("/");
  await signIn(page);
  const title = page.getByTestId("column-col-backlog").getByLabel("Column title");
  await expect(title).toBeVisible();
  await context.clearCookies();

  await title.fill("Never saved");
  await title.press("Enter");

  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.locator('p[role="alert"]')).toContainText("Your session has ended.");
});

test("moves a card with the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 2000 });
  await page.goto("/");
  await signIn(page);
  const backlog = page.getByTestId("column-col-backlog");
  const discovery = page.getByTestId("column-col-discovery");
  const stamp = Date.now();
  const first = await addCard(backlog, `Keys A ${stamp}`);
  const second = await addCard(backlog, `Keys B ${stamp}`);
  const handle = page.getByRole("button", { name: `Move Keys B ${stamp}` });
  const announcement = page.getByRole("status").filter({ hasText: "Draggable item" });
  const overId = (testId: string) => testId.replace("card-card-", "card-");

  const press = async (arrow: string, target: RegExp) => {
    // Let the previous move finish animating; the drag library measures cards on pick-up.
    await page.waitForTimeout(500);
    await handle.focus();
    await page.keyboard.press("Space");
    await expect(announcement).toContainText(`over droppable area ${overId(second)}`);
    // The drag library can ignore keys pressed within milliseconds of picking up a card.
    await page.waitForTimeout(250);
    await page.keyboard.press(arrow);
    await expect(announcement).toContainText(target);
    const saved = page.waitForResponse("**/position");
    await page.keyboard.press("Space");
    await saved;
  };

  await press("ArrowUp", new RegExp(`over droppable area ${overId(first)}`));
  await expect.poll(cardOrder(backlog, [first, second])).toEqual([second, first]);
  await press("ArrowDown", new RegExp(`over droppable area ${overId(first)}`));
  await expect.poll(cardOrder(backlog, [first, second])).toEqual([first, second]);
  await press("ArrowRight", new RegExp(`over droppable area (?!${overId(second)})`));
  await page.reload();
  await expect(discovery.getByTestId(second)).toBeVisible();

  await removeCard(page, `Keys A ${stamp}`);
  await removeCard(page, `Keys B ${stamp}`);
});

test.describe("touch screen", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("moves a card by dragging its handle", async ({ page }) => {
    await page.goto("/");
    await signIn(page);
    const backlog = page.getByTestId("column-col-backlog");
    const stamp = Date.now();
    const first = await addCard(backlog, `Touch A ${stamp}`);
    const second = await addCard(backlog, `Touch B ${stamp}`);
    const handle = page.getByRole("button", { name: `Move Touch B ${stamp}` });
    // Keep the drag away from the screen edges, where it would auto-scroll.
    await page.getByTestId(first).evaluate((node) => node.scrollIntoView({ block: "center" }));
    const from = (await handle.boundingBox())!;
    const to = (await page.getByTestId(first).boundingBox())!;
    const x = from.x + from.width / 2;
    const startY = from.y + from.height / 2;
    const endY = to.y + 15;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", y: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      });

    const saved = page.waitForResponse("**/position");
    await touch("touchStart", startY);
    for (let step = 1; step <= 15; step++) {
      await touch("touchMove", startY + ((endY - startY) * step) / 15);
      await page.waitForTimeout(30);
    }
    await touch("touchEnd", endY);
    await saved;

    await expect.poll(cardOrder(backlog, [first, second])).toEqual([second, first]);
    // The drag library ignores clicks for 50ms after a drag ends.
    await page.waitForTimeout(500);
    await removeCard(page, `Touch A ${stamp}`);
    await removeCard(page, `Touch B ${stamp}`);
  });
});

test("keeps a long chat inside the window and shows the newest message", async ({ page }) => {
  const messages = Array.from({ length: 12 }, (_, index) => ({
    role: index % 2 ? "assistant" : "user",
    content: `Message ${index + 1}. ${"A longer reply about the board and its cards. ".repeat(4)}`,
  }));
  await page.route("**/api/assistant/history", (route) => route.fulfill({ json: { messages } }));
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto("/");
  await signIn(page);
  const log = page.getByRole("log", { name: "Conversation" });
  await log.scrollIntoViewIfNeeded();

  await expect(log.getByText("Message 12.")).toBeInViewport();
  expect(await log.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
  expect((await page.locator("aside").boundingBox())!.height).toBeLessThanOrEqual(800);
});
