import { expect, test } from "@playwright/test";

test("Maybeboard by default, global FR search, manual list and print basket", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/proxy-scans/image**", (route) => route.abort());
  await page.goto("/proxies?cube=titou_tribal");
  await expect(page.locator("#proxy-source-select")).toHaveValue("maybe:titou_tribal");
  await expect(page.locator(".proxy-card-tile").first()).toBeVisible();
  await page.locator("#proxy-search-input").fill("petale de lotus");
  const petal = page.locator('[data-oracle-id="32e5339e-9e4f-46f8-b305-f9d6d3ba8bb5"]');
  await petal.locator('[data-action="maybe"]').click();
  await page.reload();
  await expect(petal.locator('[data-action="maybe"]')).toContainText("Retirer");
  await petal.locator('[data-variant="original"]').click();
  await expect(petal).toContainText("MPS #15");
  await petal.locator('[data-action="select"]').click();
  await petal.locator('[data-action="maybe"]').click();
  await page.selectOption("#proxy-source-select", "BASKET");
  await expect(petal).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect(errors).toEqual([]);
});

test("Pasting a list preserves quantities and basics, prepares tokens and remembers printed cards", async ({
  page,
}) => {
  await page.route("**/api/proxy-scans/image**", (r) => r.abort());
  await page.route("**/api/proxy-scans/lookup**", (r) =>
    r.fulfill({
      json: {
        ok: true,
        card: { name: "Island", oracleId: "11111111-2222-3333-4444-555555555555" },
      },
    }),
  );
  await page.route("**/api/proxy-scans/tokens", (r) =>
    r.fulfill({
      json: {
        ok: true,
        missing: 0,
        cards: [
          {
            name: "Spirit",
            oracleId: "aaaaaaaa-1111-2222-3333-444444444444",
            imageUrl: "https://cards.scryfall.io/example.png",
          },
        ],
      },
    }),
  );
  await page.goto("/proxies");
  await page.locator("#proxy-btn-toggle-import").click();
  await page
    .locator("#proxy-deck-import-textarea")
    .fill("Deck\n2 Lingering Souls\n5 Island\nSideboard\n1 Lightning Bolt");
  await page.locator("#proxy-btn-import-apply").click({ timeout: 4000 });
  await expect(page.locator("#proxy-tray-count")).toContainText("8 cartes");
  await page.locator("#prepare-night summary").click();
  await page.locator("#night-tokens").click();
  await expect(page.locator("#proxy-tray-count")).toContainText("9 cartes");
  await page.locator("#night-confirm").click();
  await expect(page.locator("#night-status")).toContainText("9 exemplaires");
  await page.locator("#night-maybe").click();
  await expect(page.locator("#night-status")).toContainText("maybeboard");
});
test("sends a replacement to the basket without modifying the cube", async ({ page }) => {
  await page.route("**/api/proxy-scans/image**", (r) => r.abort());
  await page.route("https://cards.scryfall.io/**", (r) => r.abort());
  await page.goto("/cards");
  await page.selectOption("#cube-select", "titou_tribal");
  await page.locator("#upgrade-filter-btn").click();
  await page.locator(".card-matrix-item").first().click();
  const suggestion = await page.locator("#modal-upgrade-sugg-name").innerText();
  await page.locator("#modal-print-upgrade").click({ timeout: 5000 });
  await expect(page.locator("#proxy-tray-count")).toContainText("1 carte sélectionnée");
  await expect(page.locator(".proxy-card-tile").first()).toContainText(suggestion.trim());
});
test("optional real MPS scan proof", async ({ page }) => {
  const dir = process.env.PETAL_QA;
  const output = process.env.PETAL_OUTPUT;
  if (!dir || !output) {
    test.skip();
    return;
  }
  await page.route("**/api/proxy-scans/image**", (route) =>
    route.request().url().includes("b2279cb1")
      ? route.fulfill({ path: dir + "/dm-mps15.png" })
      : route.abort(),
  );
  await page.route("**/api/proxy-scans/symbol/T.svg", (route) =>
    route.fulfill({ path: dir + "/dm-t.svg" }),
  );
  await page.goto("/proxies?cube=titou_tribal&card=Lotus%20Petal");
  const tile = page.locator(".proxy-card-tile").first();
  await tile.locator('[data-variant="original"]').click();
  await expect(tile.locator("img").first()).toHaveAttribute("src", /^data:image\/png/u);
  const pending = page.waitForEvent("download");
  await tile.locator('[data-action="download"]').click();
  await (await pending).saveAs(output + "/petale-de-lotus-mps-15-fr.png");
  await tile.locator('[data-action="select"]').click();
  await page.locator("#proxy-btn-print-sheets").click();
  await expect(page.locator(".proxy-a4-cell")).toHaveCount(1);
  await page
    .locator(".proxy-a4-cell img")
    .evaluate(async (img) => (img as HTMLImageElement).decode());
  const nativeDownload = page.waitForEvent("download");
  await page.locator("#print-pdf").click();
  await (await nativeDownload).saveAs(output + "/petale-de-lotus-direct.pdf");
  await page.pdf({
    path: output + "/petale-de-lotus-a4.pdf",
    preferCSSPageSize: true,
    printBackground: true,
  });
  await page.locator("#proxy-print-close-btn").click();
  await page.locator("#production-tools summary").click();
  await page.locator("#print-max").click();
  await page.locator("#proxy-btn-print-sheets").click();
  const hd = page.waitForEvent("download");
  await page.locator("#print-pdf").click();
  await (await hd).saveAs(output + "/petale-de-lotus-1200.pdf");
});

test("Scryfall lookup, edition filter and reversible Gemini proof", async ({ page }) => {
  const id = "11111111-2222-3333-4444-555555555555";
  const variant = {
    scryfallId: "external",
    setName: "Test",
    setCode: "abc",
    collectorNumber: "17",
    artist: "Test",
    treatmentLabel: "Test",
    lang: "fr",
    isOfficialFrenchScan: true,
    pngUrl: "https://cards.scryfall.io/test.png",
    largeUrl: "https://cards.scryfall.io/test.png",
  };
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 745;
    canvas.height = 1040;
    return canvas.toDataURL();
  });
  await page.route("**/api/proxy-scans/image**", (r) =>
    r.fulfill({ contentType: "image/png", body: Buffer.from(data.split(",")[1] ?? "", "base64") }),
  );
  await page.route("**/api/proxy-scans/lookup**", (r) =>
    r.fulfill({
      json: {
        ok: true,
        card: {
          name: "External Card",
          oracleId: id,
          slug: "external-card",
          imageUrl: variant.pngUrl,
        },
      },
    }),
  );
  await page.route("**/api/proxy-scans/prints**", (r) =>
    r.fulfill({
      json: {
        ok: true,
        classic: variant,
        candidates: [variant],
        french: { name: "Carte externe", rulesText: "", typeLine: "Artefact" },
      },
    }),
  );
  await page.route("**/api/proxy-scans/upscale", async (r) => {
    const image = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 1490;
      canvas.height = 2080;
      return canvas.toDataURL();
    });
    await r.fulfill({ json: { ok: true, image } });
  });
  await page.goto("/proxies?card=External%20Card");
  await page.locator("#proxy-lookup").click();
  await page.locator("#proxy-set-search").fill("abc 17");
  await expect(page.locator(".proxy-print-option")).toHaveCount(1);
  await page.locator("#proxy-set-search").fill("xyz");
  await expect(page.locator(".proxy-print-option")).toHaveCount(0);
  page.once("dialog", (dialog) => void dialog.accept());
  const button = page.locator("#proxy-upscale");
  await button.click();
  await expect(button).toContainText("Valider");
  await button.click();
  await expect(page.locator("#proxy-ai-status")).toContainText("1490");
  await button.click();
  await expect(button).toContainText("Gemini");
  await page.locator("#proxy-picker-add").click();
  await page.selectOption("#proxy-source-select", "BASKET");
  await expect(page.locator(".proxy-card-tile")).toContainText("Carte externe");
  await page.locator('[data-action="maybe"]').click();
  await page.goto("/proxies");
  await expect(page.locator('[data-oracle-id="' + id + '"]')).toContainText("Carte externe");
});
