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

test("Papayou shows the selected prints from cube detail to the 360 px card list", async ({
  page,
}) => {
  const minaHarker = "1830002a-b512-4e51-b3fa-0137d2b4c749";
  await page.route("https://cards.scryfall.io/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
    }),
  );
  await page.goto("/cubes");
  await expect(page.locator("#btn-open-cube-matrix")).toBeVisible();
  await page.locator('.cubes-comparison-table [data-tab-cube="papayou_cube"]').press("Enter");
  await expect(page.locator("#cube-detail-panel")).toContainText("817");
  const chip = page
    .locator('.archetype-card-chip[data-name="Thalia, Guardian of Thraben"]')
    .first();
  await chip.hover();
  await expect(page.locator("#card-hover-popover img")).toHaveAttribute(
    "src",
    new RegExp(minaHarker),
  );
  await page.setViewportSize({ width: 360, height: 800 });
  const pill = page.locator('[data-pill-cube="papayou_cube"]');
  await pill.click();
  await expect(pill).toHaveAttribute("aria-selected", "true");
  await page.locator("#btn-open-cube-matrix").click();
  await expect(page.locator("#cube-select")).toHaveValue("papayou_cube");
  await expect(page.locator(".mana-copy")).toHaveCount(817);
  await page.locator("#card-search-input").fill("Thalia, Guardian");
  await expect(page.locator(".mana-copy")).toHaveCount(1);
  await page.locator(".mana-copy .card-item-name").click();
  await expect(page.locator("#modal-card-image")).toHaveAttribute("src", new RegExp(minaHarker));
  await expect(page.locator("#card-modal")).not.toContainText("Scans HD");
  await expect(page.locator("#modal-print-link")).toHaveAttribute(
    "href",
    new RegExp("edition=" + minaHarker),
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
