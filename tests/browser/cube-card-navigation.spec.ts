import { expect, test } from "@playwright/test";

test("the cube detail button opens the explorer for the last selected cube", async ({ page }) => {
  await page.goto("/cubes");
  await page.locator('#view-cubes [data-tab-cube="nico_candyshop"]:visible').first().click();
  await page.locator("#btn-open-cube-matrix").click();
  await expect(page).toHaveURL(/\/cards$/);
  await expect(page.locator("#view-cards")).toBeVisible();
  await expect(page.locator("#cube-select")).toHaveValue("nico_candyshop");
});

test("a card can switch cubes and search for a synergy partner", async ({ page }) => {
  await page.goto("/cards");
  const search = page.locator("#card-search-input");
  await search.fill("Mother of Runes");
  await page.locator("#cards-ranking").click();
  await page.locator(".card-matrix-item").press("Enter");
  const modal = page.locator("#card-modal-backdrop");
  const otherCube = modal.locator(".cross-cube-card:not(.is-active-cube)").first();
  const original = modal.locator(".is-active-cube .cross-cube-name");
  const originalName = await original.innerText();
  const destination = await otherCube.locator(".cross-cube-name").innerText();
  await otherCube.click();
  await expect(original).toHaveText(destination);
  await expect(page.locator("#modal-card-title")).toHaveText("Mother of Runes");
  await modal.locator(".cross-cube-card").filter({ hasText: originalName }).first().click();
  await expect(original).toHaveText(originalName);
  const partner = modal.locator(".synergy-card").first();
  const name = await partner.locator(".synergy-partner-name").innerText();
  const partnerName = name.replace(/^🔗\s*/, "");
  await partner.locator(".synergy-partner-name").click();
  await expect(modal).toBeHidden();
  await expect(search).toHaveValue(partnerName);
  await expect(page.locator(".card-matrix-item").first()).toContainText(partnerName);
});
