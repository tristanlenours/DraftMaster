import { expect, test, type Page } from "@playwright/test";

const answers = (page: Page) => page.locator(".quiz-option");

async function openQuiz(page: Page): Promise<void> {
  await page.goto("/quiz");
  await expect(page.locator(".quiz-count")).toContainText("Question 1 sur 10");
}

/** Answers the question on screen and tells whether it was right. */
async function answerFirst(page: Page): Promise<boolean> {
  await answers(page).first().click();
  const verdict = page.locator(".quiz-verdict");
  await expect(verdict).toBeVisible();
  return (await verdict.textContent()) === "Bien vu.";
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const [device, width, height] of [
  ["desktop", 1280, 800],
  ["mobile", 390, 844],
] as const) {
  test(`a whole round is played and remembered on ${device}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openQuiz(page);
    let right = 0;
    for (let question = 1; question <= 10; question += 1) {
      await expect(page.locator(".quiz-count")).toContainText(
        `Question ${String(question)} sur 10`,
      );
      if (await answerFirst(page)) right += 1;
      // One answer only, the right one always shown, with its card.
      await expect(page.locator('.quiz-option[data-result="right"]')).toHaveCount(1);
      await expect(answers(page).first()).toBeDisabled();
      expect(await page.locator(".quiz-card").count()).toBeGreaterThan(0);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.locator("#quiz-next").click();
    }
    await expect(page.locator(".quiz-end h2")).toHaveText(`${String(right)} sur 10`);
    await expect(page.locator(".quiz-end .quiz-card")).toHaveCount(10 - right);

    await page.reload();
    await expect(page.locator("#quiz-intro")).toContainText(
      `Votre record ici : ${String(right)} sur 10.`,
    );
    await expect(page.locator("#quiz-intro")).toContainText(`${String(10 - right)} question`);
  });
}

test("the keyboard is enough, and a double Enter never answers by accident", async ({ page }) => {
  await openQuiz(page);
  await page.keyboard.press("2");
  await expect(page.locator(".quiz-verdict")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator(".quiz-count")).toContainText("Question 2 sur 10");
  await expect(page.locator(".quiz-verdict")).toHaveCount(0);
});

test("an illustration that cannot load is replaced", async ({ page }) => {
  await page.route(/art_crop/u, (route) => route.abort());
  await openQuiz(page);
  // The first question of a new player is always an illustration.
  await expect(page.locator(".quiz-effect")).toBeVisible();
  await expect(answers(page)).toHaveCount(4);
});
