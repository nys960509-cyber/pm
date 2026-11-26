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
