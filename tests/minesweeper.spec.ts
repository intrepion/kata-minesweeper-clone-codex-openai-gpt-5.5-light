import { expect, test } from "@playwright/test";
import { createGame, revealCell, toggleFlag } from "../src/game/engine";

test("player can reveal a first safe cell and flag a hidden cell", async ({ page }) => {
  await page.goto("/vite.html?difficulty=beginner&seed=101");

  await page.getByTestId("cell-4-4").click();
  await expect(page.getByTestId("cell-4-4")).not.toHaveText("*");
  await expect(page.getByTestId("timer")).not.toHaveText("000");

  await page.getByTestId("cell-0-0").click({ button: "right" });
  await expect(page.getByTestId("cell-0-0")).toHaveText("F");
  await expect(page.getByTestId("mine-counter")).toHaveText("009");
});

test("keyboard controls move focus, flag, and reset", async ({ page }) => {
  await page.goto("/vite.html?difficulty=beginner&seed=102");

  await page.getByTestId("cell-0-0").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("cell-1-0")).toBeFocused();

  await page.keyboard.press("f");
  await expect(page.getByTestId("cell-1-0")).toHaveText("F");

  await page.keyboard.press("r");
  await expect(page.getByTestId("cell-1-0")).toHaveText("");
  await expect(page.getByTestId("mine-counter")).toHaveText("010");
});

test("loss reveals mines and marks the exploded mine", async ({ page }) => {
  const seed = 103;
  const firstReveal = { x: 0, y: 0 };
  const game = revealCell(createGame({ difficulty: "beginner", seed }), firstReveal, 0);
  const mine = game.board.find((cell) => cell.hasMine);

  expect(mine).toBeDefined();

  await page.goto(`/vite.html?difficulty=beginner&seed=${seed}`);
  await page.getByTestId("cell-0-0").click();
  await page.getByTestId(`cell-${mine!.x}-${mine!.y}`).click();

  await expect(page.getByTestId("status")).toContainText("Lost after");
  await expect(page.getByTestId("reset")).toHaveText("X(");
  await expect(page.getByTestId(`cell-${mine!.x}-${mine!.y}`)).toHaveText("!");
});

test("player can chord from a satisfied number", async ({ page }) => {
  const seed = 20;
  let game = revealCell(createGame({ difficulty: "beginner", seed }), { x: 0, y: 0 }, 0);
  const numbered = game.board.find((cell) => cell.revealed && cell.adjacentMines > 0);

  expect(numbered).toBeDefined();

  const hiddenMineNeighbor = game.board.find(
    (cell) =>
      !cell.revealed &&
      cell.hasMine &&
      Math.abs(cell.x - numbered!.x) <= 1 &&
      Math.abs(cell.y - numbered!.y) <= 1
  );

  expect(hiddenMineNeighbor).toBeDefined();

  game = toggleFlag(game, hiddenMineNeighbor!);
  const before = game.revealedSafeCells;

  await page.goto(`/vite.html?difficulty=beginner&seed=${seed}`);
  await page.getByTestId("cell-0-0").click();
  await page.getByTestId(`cell-${hiddenMineNeighbor!.x}-${hiddenMineNeighbor!.y}`).click({ button: "right" });
  await page.getByTestId(`cell-${numbered!.x}-${numbered!.y}`).click();

  await expect.poll(() => page.locator(".cell-revealed").count()).toBeGreaterThan(before);
});

test("winning freezes the board and shows the result summary", async ({ page }) => {
  const seed = 111;
  let game = revealCell(createGame({ difficulty: "beginner", seed }), { x: 0, y: 0 }, 0);

  await page.goto(`/vite.html?difficulty=beginner&seed=${seed}`);
  await page.getByTestId("cell-0-0").click();

  for (const cell of game.board) {
    if (!cell.hasMine && !cell.revealed) {
      await page.getByTestId(`cell-${cell.x}-${cell.y}`).click();
      game = revealCell(game, cell, 1000);
    }
  }

  await expect(page.getByTestId("status")).toContainText("Won in");
  await expect(page.getByTestId("reset")).toHaveText("B)");
});

test("expert board keeps its settled dimensions on mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/vite.html?difficulty=expert&seed=104");

  await expect(page.getByTestId("board")).toHaveCSS("grid-template-columns", /.+/);
  await expect(page.getByTestId("cell-29-15")).toBeVisible();
  await expect(page.getByTestId("status")).toContainText("30 x 16, 99 mines");
});

test("difficulty persists with an invalid query and the reset button restores the board", async ({ page }) => {
  await page.goto("/vite.html?difficulty=bogus&seed=0");
  await expect(page.getByTestId("status")).toContainText("9 x 9, 10 mines");
  await page.getByTestId("difficulty").selectOption("intermediate");
  await expect(page.getByTestId("cell-15-15")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("difficulty")).toHaveValue("intermediate");
  await expect(page.getByTestId("status")).toContainText("16 x 16, 40 mines");

  const first = page.getByTestId("cell-0-0");
  await first.focus();
  await page.keyboard.press("ArrowUp");
  await expect(first).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const next = page.getByTestId("cell-0-1");
  await expect(next).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(next).toHaveClass(/cell-revealed/);
  await page.getByTestId("reset").click();
  await expect(next).toHaveClass(/cell-hidden/);
  await expect(page.getByTestId("mine-counter")).toHaveText("040");
  await expect(page.getByTestId("timer")).toHaveText("000");
});

test("touch hold flags a cell, while moving out cancels the hold", async ({ page }) => {
  await page.clock.install();
  await page.goto("/vite.html?difficulty=beginner&seed=178");
  const reset = page.getByTestId("reset");
  const hold = page.getByTestId("cell-2-2");
  const cancel = page.getByTestId("cell-3-2");
  const touch = { pointerId: 1, pointerType: "touch", isPrimary: true };

  await hold.dispatchEvent("pointerdown", touch);
  await expect(reset).toHaveText(":O");
  await page.clock.fastForward(500);
  await expect(hold).toHaveText("F");
  await expect(hold).toHaveAttribute("aria-label", "Cell 3, 3, flagged");
  await expect(page.getByTestId("mine-counter")).toHaveText("009");

  await cancel.dispatchEvent("pointerdown", touch);
  await expect(reset).toHaveText(":O");
  await cancel.dispatchEvent("pointerleave", touch);
  await expect(reset).toHaveText(":)");
  await page.clock.fastForward(500);
  await expect(cancel).not.toHaveAttribute("aria-label", /flagged/);
  await expect(page.getByTestId("mine-counter")).toHaveText("009");
});

test("an incorrect flag can satisfy the count but keyboard chording still loses and labels the error", async ({ page }) => {
  const seed = 20;
  const game = revealCell(createGame({ difficulty: "beginner", seed }), { x: 0, y: 0 }, 0);
  const example = game.board.flatMap(number => {
    if (!number.revealed || number.adjacentMines !== 1) return [];
    const wrong = game.board.find(cell => !cell.revealed && !cell.hasMine
      && Math.abs(cell.x - number.x) <= 1 && Math.abs(cell.y - number.y) <= 1);
    return wrong ? [{ number, wrong }] : [];
  })[0];
  expect(example).toBeDefined();
  const { number, wrong } = example!;
  await page.goto(`/vite.html?difficulty=beginner&seed=${seed}`);
  await page.getByTestId("cell-0-0").click();
  const wrongCell = page.getByTestId(`cell-${wrong.x}-${wrong.y}`);
  await wrongCell.click({ button: "right" });
  const numberCell = page.getByTestId(`cell-${number.x}-${number.y}`);
  await numberCell.focus();
  await page.keyboard.press("a");
  await expect(numberCell).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("status")).toContainText("Lost after");
  await expect(wrongCell).toHaveText("X");
  await expect(wrongCell).toHaveAttribute("aria-label", /incorrectly flagged/);
  await expect(page.locator(".cell-exploded")).toHaveCount(1);
});

test("entry with a missing app root reports the launch error clearly", async ({ page }) => {
  await page.route("**/vite.html?missing-root=1", async (route) => {
    const response = await route.fetch();
    const contents = await response.text();
    expect(contents).toContain('id="app"');
    await route.fulfill({response, body:contents.replace('id="app"','id="missing-app"')});
  });
  const error = page.waitForEvent("pageerror");
  await page.goto("/vite.html?missing-root=1");
  expect((await error).message).toBe("App root was not found.");
});
