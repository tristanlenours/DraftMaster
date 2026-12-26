import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequestHandler } from "../../scripts/serve-web.mjs";

test("edit the shared cube, check mana and exact proxy, then start solo on the chosen cube", async ({
  page,
}) => {
  test.setTimeout(80000);
  const directory = await mkdtemp(join(tmpdir(), "dm-cards-"));
  const password = "test-cards";
  const id = "aaaaaaaa-2222-4444-8888-123456789abc";
  const print = {
    id,
    oracle_id: "faeaa3eb-6eb8-4621-98c7-0c6f58bbff85",
    name: "Champion of the Parish",
    lang: "en",
    set: "tst",
    collector_number: "123",
    cmc: 1,
    rarity: "uncommon",
    type_line: "Creature",
    colors: ["W"],
    image_uris: {
      normal: "https://cards.scryfall.io/test.jpg",
      png: "https://cards.scryfall.io/test.png",
    },
  };
  const maybe = {
    ...print,
    oracle_id: "3c22e031-4804-4c31-bd3c-c3f29d456b34",
    id: "bbbbbbbb-2222-4444-8888-123456789abc",
    name: "Fiery Confluence",
    colors: ["R"],
    cmc: 4,
    type_line: "Sorcery",
    rarity: "mythic",
  };
  const server = createServer(
    createRequestHandler({
      authEnabled: true,
      sitePassword: password,
      workshopDirectory: directory,
      soloSessionsDirectory: join(directory, "sessions"),
      isTestEnv: true,
      proxyScansFetch: (url) =>
        Promise.resolve(
          typeof url === "string" && url.includes("cards/search")
            ? Response.json({ data: [print, maybe] })
            : Response.json(typeof url === "string" && url.includes(maybe.id) ? maybe : print),
        ),
    }),
  );
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const base = "http://127.0.0.1:" + String((server.address() as AddressInfo).port);
  const api = base + "/api/proxy-scans/workshop?cube=titou_tribal";
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  try {
    await page.request.post(base + "/api/auth/login", { data: { password } });
    await page.route("https://**", (r) => r.abort());
    await page.route("**/api/proxy-scans/image**", (r) =>
      r.fulfill({
        contentType: "image/png",
        body: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR42mP8z8BQz0AEYBxVSF8AAD9pB/1tnJd/AAAAAElFTkSuQmCC",
          "base64",
        ),
      }),
    );
    await page.goto(base + "/cards");
    await expect(page.locator("#cards-add")).toBeVisible();
    await expect(page.locator("#cards-list")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".cube-column")).toHaveCount(8);
    await expect(page.locator(".mana-copy")).toHaveCount(545);
    // Rows only carry small decorative scans, fetched when they scroll into view
    await expect(
      page.locator('.mana-copy img:not(.row-art[loading="lazy"][alt=""][src*="/small"])'),
    ).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      1280,
    );
    await page.screenshot({ path: "test-results/cards-desktop.png" });
    await page.setViewportSize({ width: 1920, height: 980 });
    await page.screenshot({ path: "test-results/cards-wide.png" });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.locator('button[data-rarity="rare"]').click();
    await expect(page.locator(".mana-copy")).toHaveCount(274);
    await page.locator('button[data-rarity="mythic"]').click();
    await expect(page.locator(".mana-copy")).toHaveCount(373);
    await page.selectOption("#type-select", "Creature");
    await page.locator('[data-cmc="1"]').click();
    await expect(page.locator(".mana-copy").first()).toBeVisible();
    await expect(page.locator('.mana-copy:not([data-cost="1"])')).toHaveCount(0);
    await page.locator("#cards-reset").click();
    await expect(page.locator(".mana-copy")).toHaveCount(545);
    await page.locator("#cards-add").click();
    await page.locator("#edition-name").fill("Champion of the P");
    await page.locator("#edition-names button").filter({ hasText: print.name }).click();
    await page.locator("#edition-choices button").first().click();
    await expect(page.locator(".mana-copy")).toHaveCount(546);
    await page.locator("#card-search-input").fill("Champion of the Parish");
    const copies = page.locator(".mana-copy");
    await expect(copies).toHaveCount(2);
    await expect(copies.last().locator(".copy-edit")).toHaveAccessibleName(/TST/);
    await copies.last().locator(".card-item-name").hover();
    await expect(page.locator("#card-hover-popover img")).toHaveAttribute("src", new RegExp(id));
    await page.locator('button[data-rarity="uncommon"]').click();
    await expect(copies).toHaveCount(1);
    await expect(copies.first().locator(".copy-edit")).toHaveAccessibleName(/TST/);
    await page.locator('button[data-rarity="uncommon"]').click();
    const csv = await (await page.request.get(api + "&format=csv")).text();
    expect(csv).toContain(id);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.locator("#cards-select").click();
    await page.screenshot({ path: "test-results/cards-mobile.png" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    await copies.first().getByRole("checkbox").check();
    await copies.last().getByRole("checkbox").check();
    await page.locator("#cards-print").click();
    await expect(page.locator("#proxy-cards-grid .proxy-card-img")).toHaveCount(2);
    await expect(page.locator("#proxy-cards-grid .proxy-card-img").first()).toHaveAttribute(
      "src",
      /f7314414/,
    );
    await expect(page.locator("#proxy-cards-grid .proxy-card-img").last()).toHaveAttribute(
      "src",
      new RegExp(id),
    );
    const scans: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      const scan = url.searchParams.get("url");
      if (url.pathname === "/api/proxy-scans/image" && scan?.endsWith(".png")) scans.push(scan);
    });
    await page.locator("#proxy-btn-print-sheets").click();
    const sheet = page.locator(".proxy-a4-cell img");
    await expect(sheet).toHaveCount(2);
    expect(scans).toContain(
      "https://cards.scryfall.io/png/front/f/7/f7314414-c2d2-48ed-af2c-764cf0207c62.png",
    );
    expect(scans).toContain("https://cards.scryfall.io/png/front/a/a/" + id + ".png");
    await page.locator("#proxy-print-close-btn").click();
    await page.goto(base + "/cards");
    await page.locator("#cards-draft").click();
    await page.locator("#solo-use-workshop").check();
    const practice = page.waitForResponse((r) => r.url().endsWith("/api/draft/start"));
    await page.locator("#start-solo-draft-btn").click();
    const training = await practice;
    expect(await training.json()).toMatchObject({
      ok: true,
      session: { cubeKey: "titou_tribal", workshopRevision: 1, isHomologated: false },
    });
    await page.evaluate(() => {
      localStorage.removeItem("draftmaster_active_session_id");
    });
    await page.goto(base + "/cards");
    await page.locator("#card-search-input").fill(print.name);
    await expect
      .soft(copies.first().locator(".copy-name"))
      .toHaveAccessibleDescription(/Rare.*1/, { timeout: 500 });
    await expect.soft(copies.first().locator(".copy-rarity")).toHaveText("R", { timeout: 500 });
    const edition = { lang: "en", setCode: "tst", rarity: "uncommon" };
    await page.route(
      "**/api/proxy-scans/prints**",
      (r) =>
        r.fulfill({
          json: {
            ok: true,
            editions: [
              { ...edition, scryfallId: id, collectorNumber: "123", borderless: true },
              { ...edition, scryfallId: maybe.id, collectorNumber: "124", borderless: false },
            ],
          },
        }),
      { times: 1 },
    );
    await copies.first().locator(".copy-edit").press("Enter");
    await expect(page.locator("#edition-current")).toContainText("ISD");
    await expect(page.locator("#edition-choices h3")).toHaveText([
      "Sans bordure (1)",
      "Autres visuels (1)",
    ]);
    await page.locator("#edition-choices button").first().click();
    await expect(page.locator("#cards-status")).toContainText("édition mise à jour");
    await expect(copies.first().locator(".copy-edit")).toHaveAccessibleName(/TST/);
    await expect.soft(copies.first().locator(".copy-edit")).toBeFocused({ timeout: 500 });
    await copies.last().locator(".copy-edit").click();
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.locator("#edition-remove").click();
    await expect(copies).toHaveCount(2);
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("#edition-remove").click();
    await expect(copies).toHaveCount(1);
    await page.locator("#cards-reset").click();
    const beforeMaybes = await (await page.request.get(api + "&format=csv")).text();
    await page.locator("#btn-view-maybeboard").click();
    await expect(page.locator("#cards-csv")).toBeHidden();
    await expect(copies).toHaveCount(80);
    await expect(page.locator("#tribal-maybeboard-bar")).toBeVisible();
    await expect(page.locator(".color-jumps")).toBeVisible();
    await page.screenshot({ path: "test-results/maybe-list-mobile.png" });
    await page.locator("#cards-filters").click();
    await page.selectOption("#type-select", "Sorcery");
    await page.locator('[data-cmc="4"]').click();
    await page.locator('button[data-rarity="rare"]').click();
    await page.locator("#card-search-input").fill(maybe.name);
    await expect(copies).toHaveCount(1);
    await page.screenshot({ path: "test-results/maybe-mobile.png" });
    await copies.locator(".copy-edit").click();
    await expect(page.locator("#edition-current")).toContainText("Suggestion IA");
    await page.locator("#edition-choices button").first().click();
    await expect(page.locator("#cards-status")).toContainText("édition mise à jour");
    await expect(copies).toHaveCount(0);
    await page.locator('button[data-rarity="mythic"]').click();
    await expect(copies).toHaveCount(1);
    await expect(copies.locator(".copy-edit")).toHaveAccessibleName(/TST/);
    await copies.locator(".copy-edit").click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("#edition-remove").click();
    await expect(copies).toHaveCount(0);
    await page.reload();
    await page.locator("#btn-view-maybeboard").click();
    await expect(copies).toHaveCount(79);
    const sharedBefore = await (await page.request.get(api)).text();
    const {
      list: { base: fingerprint, revision },
    } = JSON.parse(sharedBefore) as { list: { base: string; revision: number } };
    for (const action of ["maybe-edition", "dismiss", "withdraw"]) {
      const rejected = await page.request.post(api, {
        data: {
          action,
          oracleId: maybe.oracle_id,
          scryfallId: maybe.id,
          base: fingerprint,
          revision,
        },
      });
      expect.soft(rejected.status()).toBe(400);
    }
    expect((await (await page.request.get(api)).text()) === sharedBefore).toBe(true);
    await page.locator("#cards-add").click();
    await page.locator("#edition-local").check();
    await page.locator("#edition-name").fill(maybe.name);
    await page.locator("#edition-name").press("Enter");
    await page.locator("#edition-choices button").first().click();
    await expect(copies).toHaveCount(80);
    await page.reload();
    await page.locator("#btn-view-maybeboard").click();
    await page.locator("#card-search-input").fill(maybe.name);
    await expect(copies).toContainText("Personnel");
    await copies.locator(".copy-edit").click();
    await expect(page.locator("#edition-cube")).toContainText("personnelle");
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("#edition-remove").click();
    await expect(copies).toHaveCount(0);
    expect(await (await page.request.get(api)).text()).toEqual(sharedBefore);
    await page.locator("#cards-reset").click();
    await page.locator("#cards-add").click();
    await page.locator("#edition-name").fill(maybe.name);
    await page.locator("#edition-name").press("Enter");
    await page.locator("#edition-choices button").first().click();
    await expect(copies).toHaveCount(80);
    await expect(page.locator("#btn-view-maybeboard")).toHaveClass(/active/);
    await page.goto(base + "/proxies?cube=titou_tribal");
    const tile = page.locator('[data-oracle-id="' + maybe.oracle_id + '"]');
    await expect
      .soft(tile.locator(".proxy-card-img"))
      .toHaveAttribute("src", new RegExp(maybe.id), { timeout: 2000 });
    await tile.locator('[data-action="select"]').click();
    await page.selectOption("#proxy-source-select", "BASKET");
    await expect
      .soft(tile.locator(".proxy-card-img"))
      .toHaveAttribute("src", new RegExp(maybe.id), { timeout: 1000 });
    await page.goto(base + "/cards");
    await page.locator("#btn-view-maybeboard").click();
    await page.locator("#card-search-input").fill("Sage of the Skies");
    await copies.locator(".copy-edit").click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("#edition-remove").click();
    await expect(copies).toHaveCount(0);
    expect(await (await page.request.get(api + "&format=csv")).text()).toEqual(beforeMaybes);
    await page.locator("#btn-view-cube-cards").click();
    await page.locator("#cards-import").click();
    const file = page.locator("#cards-file");
    await file.setInputFiles({
      name: "cube.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(beforeMaybes.split("\r\n").slice(0, 3).join("\r\n")),
    });
    await expect(page.locator("#import-confirm")).toBeEnabled();
    await page.locator("#import-confirm").click();
    await expect(page.locator(".mana-copy")).toHaveCount(2);
    await page.selectOption("#cube-select", "nico_candyshop");
    await expect(page.locator(".mana-copy")).toHaveCount(730);
    await page.locator("#cards-filters").click();
    await page.locator('button[data-rarity="special"]').click();
    await expect(copies).toHaveCount(5);
    await expect(copies.first().locator(".copy-rarity")).toHaveText("S");
    await page.locator("#cards-reset").click();
    await page.locator("#cards-draft").click();
    await expect(page.locator(".cube-badge-name")).toContainText("Nico");
    const started = page.waitForResponse((r) => r.url().endsWith("/api/draft/start"));
    await page.locator("#start-solo-draft-btn").click();
    const response = await started;
    expect(response.request().postDataJSON()).toMatchObject({ cubeKey: "nico_candyshop" });
    expect(await response.json()).toMatchObject({
      ok: true,
      session: { cubeKey: "nico_candyshop" },
    });
    expect(errors).toEqual([]);
  } finally {
    server.closeAllConnections();
    server.close();
    await rm(directory, { force: true, recursive: true });
  }
});
