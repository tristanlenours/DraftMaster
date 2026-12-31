import { expect, test, type Page } from "@playwright/test";

const onePixelPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

async function emulateCleanDeploymentImages(page: Page): Promise<void> {
  await page.route("**/data/cards/images/**", async (route) => {
    await route.fulfill({ status: 404, body: "missing from deployment" });
  });
  await page.route("https://cards.scryfall.io/**", async (route) => {
    await route.fulfill({ status: 200, contentType: "image/png", body: onePixelPng });
  });
}

const moduleRoutes = [
  ["Accueil", "/", "#view-home"],
  ["Cubes", "/cubes", "#view-cubes"],
  ["Card Explorer", "/cards", "#view-cards"],
  ["Les Magiciens", "/bots", "#view-bots"],
  ["Pick du jour", "/pick", "#view-pick"],
  ["Quiz", "/quiz", "#view-quiz"],
  ["Mes matchs", "/matchs", "#view-matches"],
  ["Proxies", "/proxies", "#view-proxies"],
  ["Records", "/records", "#view-records"],
  ["Administration", "/admin", "#view-admin"],
] as const;

for (const [moduleName, route, viewSelector] of moduleRoutes) {
  test(`${moduleName} boots without a browser error`, async ({ page }) => {
    const browserErrors: string[] = [];
    page.on("pageerror", (error) => browserErrors.push(error.message));

    await page.goto(route);

    await expect(page.locator(viewSelector)).toBeVisible();
    expect(browserErrors).toEqual([]);
  });
}

test("Accueil displays manifesto quote signed by Titou* and the Arena footnote", async ({
  page,
}) => {
  await page.goto("/");
  const quoteAuthor = page.locator(".manifesto-author");
  await expect(quoteAuthor).toBeVisible();
  await expect(quoteAuthor).toContainText("Titou*");

  const footnote = page.locator("#home-footnote");
  await expect(footnote).toBeVisible();
  await expect(footnote).toContainText("ex numéro 1 mondial sur Magic Arena");
});

test("Records opens the selected deck without exposing report shortcuts", async ({ page }) => {
  await page.route("**/api/leaderboard", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        entries: [
          {
            id: "record-browser-test",
            rank: 1,
            playerName: "Joueur",
            isHomologated: true,
            overallScore: 74,
            archetype: { label: "Golgari Splash U/R Control" },
            totalDurationSeconds: 306,
            occurredAt: "2026-09-08T00:00:00.000Z",
            reports: {
              walkthroughUrl: "/reports/test.html",
              boostersUrl: "/reports/test-boosters.html",
            },
            maindeckCards: [],
          },
        ],
      }),
    });
  });

  await page.goto("/records");

  await expect(page.locator(".btn-review-deck")).toHaveCount(1);
  await page.locator(".btn-review-deck").click();
  await expect(page.locator("#deck-review-backdrop")).toBeVisible();
  await expect(page.locator("#deck-review-modal-title")).toHaveText("Deck de Joueur");
  await expect(page.locator(".record-actions-group a")).toHaveCount(0);
  await page.locator("#deck-review-close-btn").click();
  await expect(page.locator("#deck-review-backdrop")).toBeHidden();
});

test("Records deck review modal renders 17lands mana curve across full width without layout collapse", async ({
  page,
}) => {
  await page.route("**/api/leaderboard", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        entries: [
          {
            id: "record-layout-test",
            rank: 1,
            playerName: "Tristan",
            isHomologated: true,
            overallScore: 74,
            archetype: { label: "Rakdos Control" },
            totalDurationSeconds: 326,
            occurredAt: "2026-09-08T00:00:00.000Z",
            radar: { power: 47, synergy: 89, curve: 92, mana: 62, interaction: 74 },
            reports: {
              walkthroughUrl: "/reports/test.html",
              boostersUrl: "/reports/test-boosters.html",
            },
            maindeckCards: [
              {
                instanceId: "c1",
                name: "Goblin Guide",
                cmc: 1,
                typeLine: "Creature — Goblin Scout",
                colors: ["R"],
                isLand: false,
              },
              {
                instanceId: "c2",
                name: "Lightning Bolt",
                cmc: 1,
                typeLine: "Instant",
                colors: ["R"],
                isLand: false,
              },
              {
                instanceId: "c3",
                name: "Blood Moon",
                cmc: 3,
                typeLine: "Enchantment",
                colors: ["R"],
                isLand: false,
              },
            ],
            basicLands: { Mountain: 10, Swamp: 7 },
          },
        ],
      }),
    });
  });

  await page.goto("/records");
  await page.locator(".btn-review-deck").click();
  await expect(page.locator("#deck-review-backdrop")).toBeVisible();
  await expect(page.locator("#deck-review-modal-title")).toHaveText("Deck de Tristan");

  // Verify the 17Lands board is present with all 8 curve columns
  const board = page.locator("#deck-review-cards-grid .deck-17lands-board");
  await expect(board).toBeVisible();
  await expect(page.locator("#deck-review-cards-grid .curve-col")).toHaveCount(8);

  // Check that the container is full width and NOT squished to ~110px
  const gridBox = await page.locator("#deck-review-cards-grid").boundingBox();
  expect(gridBox).not.toBeNull();
  if (!gridBox) throw new Error("La grille de deck doit avoir une boîte de rendu.");
  expect(gridBox.width).toBeGreaterThan(600);

  // Verify card slots are rendered in appropriate columns
  await expect(
    page.locator('#deck-review-cards-grid .curve-col[data-col="1"] .curve-card-slot'),
  ).toHaveCount(2);
  await expect(
    page.locator('#deck-review-cards-grid .curve-col[data-col="3"] .curve-card-slot'),
  ).toHaveCount(1);
  await expect(
    page.locator('#deck-review-cards-grid .curve-col[data-col="lands"] .curve-card-slot'),
  ).toHaveCount(2);

  // Close modal
  await page.locator("#deck-review-close-btn").click();
  await expect(page.locator("#deck-review-backdrop")).toBeHidden();

  // Escape closes it too
  await page.locator(".btn-review-deck").click();
  await expect(page.locator("#deck-review-backdrop")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#deck-review-backdrop")).toBeHidden();
});

test("Card Explorer filters cards and opens a loadable card image", async ({ page }) => {
  await emulateCleanDeploymentImages(page);
  await page.goto("/cards");

  await expect(page.locator("#view-cards")).toBeVisible();
  await expect(page.locator("#global-lang-en")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#lang-chip-en")).toHaveClass(/active/);
  await page.locator("#card-search-input").fill("Ancient Tomb");
  await page.locator("#cards-ranking").click();

  const result = page.locator(".card-matrix-item");
  await expect(result).toHaveCount(1);
  await expect(result).toContainText("Ancient Tomb");
  await expect(result.locator(".card-item-score")).toHaveText("29");

  await result.press("Enter");
  await expect(page.locator("#card-modal-backdrop")).toBeVisible();
  await expect(page.locator("#modal-card-title")).toHaveText("Ancient Tomb");
  await expect
    .poll(() =>
      page.locator("#modal-card-image").evaluate((image: HTMLImageElement) => ({
        naturalWidth: image.naturalWidth,
        src: image.currentSrc.length > 0 ? image.currentSrc : image.src,
      })),
    )
    .toMatchObject({ naturalWidth: 1, src: /cards\.scryfall\.io/ });
});

test("Card Explorer filters upgrade proposals and displays meta added value analysis in modal", async ({
  page,
}) => {
  await emulateCleanDeploymentImages(page);
  await page.goto("/cards");

  await expect(page.locator("#view-cards")).toBeVisible();

  // Activate upgrade proposals filter
  const filterBtn = page.locator("#upgrade-filter-btn");
  await expect(filterBtn).toBeVisible();
  await filterBtn.click();
  await expect(filterBtn).toHaveClass(/active/);

  // Expect upgrades in stats
  await expect(page.locator("#results-stats")).toContainText("avec mise à niveau");

  // Click on the first card that has an upgrade badge
  const upgradedCard = page
    .locator(".card-matrix-item")
    .filter({ has: page.locator(".card-upgrade-badge") })
    .first();
  await expect(upgradedCard).toBeVisible();
  await upgradedCard.click();

  // Modal displays with upgrade section and meta added value
  await expect(page.locator("#card-modal-backdrop")).toBeVisible();
  const upgradeSection = page.locator("#modal-upgrade-section");
  await expect(upgradeSection).toBeVisible();
  await expect(upgradeSection.locator("#modal-upgrade-meta-box")).toBeVisible();
  await expect(upgradeSection.locator("#modal-upgrade-strategic-role")).not.toBeEmpty();
  await expect(upgradeSection.locator("#modal-upgrade-meta-summary")).not.toBeEmpty();

  // Close modal
  await page.locator("#modal-close-btn").click();
  await expect(page.locator("#card-modal-backdrop")).toBeHidden();

  // Switch to AI Maybeboard view
  const maybeboardBtn = page.locator("#btn-view-maybeboard");
  await expect(maybeboardBtn).toBeVisible();
  await maybeboardBtn.click();
  await expect(maybeboardBtn).toHaveClass(/active/);
  await expect(page.locator("#results-stats")).toContainText("cartes suggérées");
  await expect(page.locator("#results-stats .stats-filter-tag")).toHaveCount(0);

  // Inspect first maybeboard card
  const maybeCard = page.locator(".card-matrix-item").first();
  await expect(maybeCard).toBeVisible();
  await maybeCard.click();
  await expect(page.locator("#card-modal-backdrop")).toBeVisible();
  await expect(page.locator("#modal-upgrade-section")).toBeVisible();
  await expect(page.locator("#modal-upgrade-section .modal-section-title")).toContainText(
    "Maybeboard",
  );
});

test("The global card-language switch persists across modules and reloads", async ({ page }) => {
  await page.goto("/cards");
  await page.locator("#global-lang-fr").click();

  await page.goto("/cubes");
  await expect(page.locator("#global-lang-fr")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#global-lang-en")).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("draftmaster_card_language")))
    .toBe("FR");

  await page.reload();
  await expect(page.locator("#global-lang-fr")).toHaveAttribute("aria-pressed", "true");
});

test.describe("Cubes view on mobile", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("presents responsive synthetic cards, selector pills, and mode switcher without horizontal body overflow", async ({
    page,
  }) => {
    await page.goto("/cubes");
    await expect(page.locator("#view-cubes")).toBeVisible();

    // Mobile controls & default cards view
    await expect(page.locator("#cubes-mobile-controls")).toBeVisible();
    await expect(page.locator("#btn-cubes-mode-cards")).toHaveClass(/active/);
    await expect(page.locator("#cubes-mobile-cards-view")).toBeVisible();
    await expect(page.locator(".cubes-comparison-table-wrap")).toBeHidden();

    // First card (Titou) is active by default
    const titouCard = page.locator('.cube-mobile-synth-card[data-cube-key="titou_tribal"]');
    await expect(titouCard).toBeVisible();

    // Select Nico's Candyshop via pill
    const nicoPill = page.locator('.cube-pill[data-pill-cube="nico_candyshop"]');
    await nicoPill.tap();
    await expect(nicoPill).toHaveClass(/active/);

    const nicoCard = page.locator('.cube-mobile-synth-card[data-cube-key="nico_candyshop"]');
    await expect(nicoCard).toBeVisible();
    await expect(titouCard).toBeHidden();

    // Detail panel reflects selected cube
    await expect(page.locator("#cube-detail-panel .cube-detail-name")).toContainText(
      "Nico's Vintage Candyshop",
    );

    // The hero shows the illustration of the cube's signature card
    const hero = page.locator("#cube-detail-panel .cube-detail-art");
    await expect(hero).toHaveAttribute("src", /art_crop/u);
    await expect(hero).toHaveAttribute("title", "Bolas's Citadel");

    // Switch to comparison table mode
    await page.locator("#btn-cubes-mode-table").tap();
    await expect(page.locator("#btn-cubes-mode-table")).toHaveClass(/active/);
    await expect(page.locator(".cubes-comparison-table-wrap")).toBeVisible();
    await expect(page.locator("#cubes-table-scroll-hint")).toBeVisible();
    await expect(page.locator("#cubes-mobile-cards-view")).toBeHidden();

    // Body scroll width does not overflow mobile viewport
    const bodyScrollWidth = await page.evaluate(() => document.body.scrollWidth);
    expect(bodyScrollWidth).toBeLessThanOrEqual(390);
  });
});

for (const slug of ["draft", "multi", "tournaments", "deck-lab"]) {
  test("opens home and replaces the old " + slug + " address", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    for (const address of ["/" + slug + "?session=old", "/#" + slug]) {
      await page.goto("/records");
      await expect(page.locator("#view-records")).toBeVisible();
      await page.goto(address);
      await expect(page).toHaveURL("/");
      await expect(page.getByRole("heading", { name: "Veillée", exact: true })).toBeVisible();
      await expect(page.locator(".home-cube-card")).toHaveCount(6);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        360,
      );
      await page.goBack();
      await expect(page).toHaveURL("/records");
    }
  });
}

test("the opening booster leads to the same cube in Cards", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#home-pick")).toBeVisible();
  const key = await page.locator("#pick-cube").inputValue();
  await page.locator("#home-cta-cards").click();
  await expect(page.locator("#view-cards")).toBeVisible();
  await expect(page.locator("#cube-select")).toHaveValue(key);
});

test("a shared record opens its deck directly and can be printed", async ({ page }) => {
  await page.route("**/api/deck/shared", (route) =>
    route.fulfill({
      json: {
        ok: true,
        deck: {
          id: "shared",
          playerName: "Alice",
          cubeKey: "titou_tribal",
          overallScore: 82,
          archetype: { label: "Mono-Rouge" },
          radar: { power: 90, synergy: 80, curve: 76, mana: 88, interaction: 76 },
          maindeckCards: [
            { name: "Lightning Bolt", cmc: 1, typeLine: "Instant", colors: ["R"], isLand: false },
          ],
          basicLands: { Mountain: 17 },
        },
      },
    }),
  );
  await page.goto("/?deck=shared");
  const modal = page.locator("#deck-showcase-modal");
  await expect(modal).toBeVisible();
  await expect(modal.locator("#deck-modal-player-title")).toContainText("Alice");
  await expect(modal.locator(".radar-bar-item")).toHaveCount(5);
  await expect(modal.locator(".deck-17lands-board")).toBeVisible();
  await expect(modal.getByRole("button", { name: "Imprimer ce deck" })).toBeVisible();
  await modal.locator("#deck-modal-close-btn").click();
  await expect(modal).toBeHidden();
});
