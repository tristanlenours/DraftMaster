import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("https://**", (route) => route.abort());
  await page.goto("/cards");
  // The first page of a run waits for the server to read the whole catalogue
  await expect(page.locator(".mana-copy")).toHaveCount(545, { timeout: 15_000 });
});

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test("a line parts each mana value from the next, without taking any width", async ({ page }) => {
  const white = page.locator('.cube-column[data-color="W"]');
  await expect(white.locator(".cost-group").first()).toHaveAccessibleName(/^Valeur de mana 1 · 8/);
  const [column, row] = await white.evaluate((element) => [
    element.getBoundingClientRect().width,
    element.querySelector(".mana-copy")?.getBoundingClientRect().width ?? 0,
  ]);
  expect(row).toBe(column);
  await expect(white.locator(".cost-group").nth(1)).toHaveCSS("border-top-width", "2px");
  // Every group holds one cost only
  const mixed = await page.locator(".cost-group:has(.cost-rail)").evaluateAll(
    (blocks) =>
      blocks.filter((block) => {
        const cost = block.querySelector(".cost-rail")?.textContent;
        return [...block.querySelectorAll<HTMLElement>(".mana-copy")].some(
          (row) => row.dataset.cost !== cost,
        );
      }).length,
  );
  expect(mixed).toBe(0);
  await expect(page.locator('.cube-column[data-color="LAND"] .cost-rail')).toHaveCount(0);
});

test("every card wears the colour of its frame, with a readable name", async ({ page }) => {
  // Relative luminance contrast between the name and both ends of the row's gradient
  const contrasts = await page.evaluate(() => {
    const channels = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const luminance = (color: string) => {
      const [r = 0, g = 0, b = 0] = channels(color).map((value) => {
        const share = value / 255;
        return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return ["W", "U", "B", "R", "G", "MULTI", "COLORLESS", "LAND"].map((key) => {
      const row = document.querySelector(`.mana-copy[data-color="${key}"]`);
      const name = row?.querySelector(".card-item-name");
      if (!row || !name) return { key, background: "", worst: 0 };
      const background = getComputedStyle(row).backgroundImage;
      const ink = luminance(getComputedStyle(name).color);
      const ratios = (background.match(/rgb\([^)]+\)/g) ?? []).map((stop) => {
        const shade = luminance(stop);
        return (Math.max(ink, shade) + 0.05) / (Math.min(ink, shade) + 0.05);
      });
      return { key, background, worst: Math.min(...ratios) };
    });
  });
  expect(new Set(contrasts.map(({ background }) => background)).size).toBe(8);
  for (const { key, worst } of contrasts) expect(worst, key).toBeGreaterThanOrEqual(4.5);
});

test("one colour turns its types into columns over the whole width", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const bar = page.getByRole("group", { name: "Filtrer par couleur" });
  const white = bar.getByRole("button", { name: /^Blanc/ });
  await white.click();
  await expect(white).toHaveAttribute("aria-pressed", "true");
  await expect(white).toBeFocused();
  await expect(page.locator(".mana-copy")).toHaveCount(65);
  await expect(page.locator("#results-stats")).toContainText("65 cartes sur 545");
  await expect(page.locator(".type-section h3").first()).toContainText("Créatures");
  const tops = await page
    .locator(".type-column")
    .evaluateAll((columns) => columns.map((column) => column.getBoundingClientRect().top));
  expect(tops.length).toBeGreaterThan(3);
  expect(new Set(tops).size).toBe(1);

  // Other filters combine with the colour, and the ranking keeps every colour
  await page.selectOption("#type-select", "Creature");
  await expect(page.locator(".mana-copy")).toHaveCount(41);
  await page.selectOption("#type-select", "ALL");
  await page.locator("#cards-ranking").click();
  await expect(page.locator("#results-stats")).toHaveText(/^545 cartes/);
  await page.locator("#cards-list").click();
  await expect(page.locator(".mana-copy")).toHaveCount(65);

  // Pressing the colour again, or resetting, brings the whole cube back
  await white.click();
  await expect(page.locator(".mana-copy")).toHaveCount(545);
  await bar.getByRole("button", { name: /^Terrains/ }).click();
  await expect(page.locator(".mana-copy")).toHaveCount(95);
  await page.locator("#cards-reset").click();
  await expect(page.locator(".mana-copy")).toHaveCount(545);
});

test("the layout follows the window, down to a single stack on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('.color-filter [data-color="G"]').click();
  await expect(page.locator(".type-column")).not.toHaveCount(1);
  await page.setViewportSize({ width: 375, height: 760 });
  await expect(page.locator(".type-column")).toHaveCount(1);
  await expect(page.locator(".mana-copy")).toHaveCount(63);
  expect(await noOverflow(page)).toBe(true);
  await expect(page.locator(".cost-rail").first()).toBeVisible();

  await page.evaluate(() => {
    window.scrollTo(0, 1500);
  });
  const gap = await page.evaluate(
    () =>
      (document.querySelector(".color-filter")?.getBoundingClientRect().top ?? 0) -
      (document.querySelector("header")?.getBoundingClientRect().bottom ?? 0),
  );
  expect(Math.abs(gap)).toBeLessThanOrEqual(1);
  // Changing colour from far down the list starts again at the top of it
  await page.locator('.color-filter [data-color="ALL"]').click();
  await expect(page.locator(".cube-column h3").first()).toBeInViewport();
  expect(await noOverflow(page)).toBe(true);
});
