import { expect, test } from "@playwright/test";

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
