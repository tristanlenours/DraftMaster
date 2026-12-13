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
    type_line: "Creature",
    colors: ["W"],
    image_uris: {
      normal: "https://cards.scryfall.io/test.jpg",
      png: "https://cards.scryfall.io/test.png",
    },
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
            ? Response.json({ data: [print] })
            : Response.json(print),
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
    await page.addInitScript(() => {
      localStorage.setItem("lmcdeu_colibri_pub_seen", "true");
    });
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
    await page.locator("#cards-mana").press("Enter");
    await expect(page.locator(".mana-copy")).toHaveCount(545);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      1280,
    );
    await page.screenshot({ path: "test-results/cards-desktop.png" });
    await page.locator("#cards-add").click();
    await page.locator("#edition-name").fill("Champion of the Parish");
    await page.locator("#edition-name").press("Enter");
    await page.locator("#edition-choices button").first().click();
    await expect(page.locator(".mana-copy")).toHaveCount(546);
    await page.locator("#card-search-input").fill("Champion of the Parish");
    const copies = page.locator(".mana-copy");
    await expect(copies).toHaveCount(2);
    await expect(copies.last()).toContainText("TST");
    await expect(copies.last().locator("img")).toHaveAttribute("src", new RegExp(id));
    const csv = await (await page.request.get(api + "&format=csv")).text();
    expect(csv).toContain(id);
    await page.setViewportSize({ width: 360, height: 800 });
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
    await page.locator("#cards-import").click();
    const file = page.locator("#cards-file");
    await file.setInputFiles({
      name: "cube.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv.split("\r\n").slice(0, 3).join("\r\n")),
    });
    await expect(page.locator("#import-confirm")).toBeEnabled();
    await page.locator("#import-confirm").click();
    await expect(page.locator(".mana-copy")).toHaveCount(2);
    await page.selectOption("#cube-select", "nico_candyshop");
    await expect(page.locator(".mana-copy")).toHaveCount(730);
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
