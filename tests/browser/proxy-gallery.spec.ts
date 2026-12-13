import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequestHandler } from "../../scripts/serve-web.mjs";

test("live gallery shows distinct Scryfall illustrations", async ({ page }) => {
  const output = process.env.GALLERY_PROOF;
  if (!output) {
    test.skip();
    return;
  }
  test.setTimeout(60000);
  await page.setViewportSize({ width: 1420, height: 940 });
  await page.goto("/proxies?card=Lightning%20Bolt");
  const gallery = page.locator("#art-gallery");
  await expect(gallery.locator(".art-choice")).toHaveCount(6, { timeout: 20000 });
  await gallery.scrollIntoViewIfNeeded();
  await expect
    .poll(
      () =>
        gallery
          .locator("img")
          .evaluateAll(
            (images) =>
              images.filter((image) => (image as HTMLImageElement).naturalWidth > 100).length,
          ),
      { timeout: 25000 },
    )
    .toBe(6);
  await gallery.screenshot({ path: output + "/illustrations.png" });
});
test("gallery keeps preferences private, counts votes once and ranks confirmed copies", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  const dir = await mkdtemp(join(tmpdir(), "dm-art-"));
  const password = "gallery-test";
  const server = createServer(
    createRequestHandler({
      authEnabled: true,
      sitePassword: password,
      workshopDirectory: dir,
      isTestEnv: true,
      proxyScansFetch: () => Promise.resolve(new Response(null, { status: 404 })),
    }),
  );
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const base = "http://127.0.0.1:" + String((server.address() as AddressInfo).port);
  const other = await browser.newPage();
  const oracleId = "32e5339e-9e4f-46f8-b305-f9d6d3ba8bb5";
  const url = base + "/proxies?card=Lotus%20Petal";
  const api = base + "/api/proxy-scans/art";
  const candidates = Array.from({ length: 8 }, (_, i) => ({
    scryfallId: "aaaaaaaa-1111-2222-3333-44444444444" + String(i),
    illustrationId: "art" + String(i),
    setCode: "tst",
    setName: "Test",
    collectorNumber: String(i),
    artist: "A" + String(i),
    lang: "fr",
    highresImage: true,
    isOfficialFrenchScan: true,
    score: 10 - i,
    releasedAt: i === 6 ? "1994-01-01" : "2025-01-10",
    largeUrl: "https://cards.scryfall.io/" + String(i) + ".jpg",
    pngUrl: "https://cards.scryfall.io/" + String(i) + ".png",
    treatmentLabel: "Test FR",
  }));
  try {
    expect((await page.request.get(api + "?oracleId=" + oracleId)).status()).toBe(401);
    for (const member of [page, other]) {
      await member.request.post(base + "/api/auth/login", { data: { password } });
      await member.route("**/api/proxy-scans/prints**", (r) =>
        r.fulfill({ json: { ok: true, candidates } }),
      );
      await member.route("**/api/proxy-scans/image**", (r) => r.abort());
    }
    await page.goto(url);
    const art = page.locator("#art-gallery");
    await expect(art.locator(".art-choice")).toHaveCount(6, { timeout: 4500 });
    await expect(art).toContainText("MPS #15");
    await expect(art).toContainText("TST #6", { timeout: 1500 });
    await art.getByText("Toutes les éditions").click();
    await expect(art.locator(".art-choice")).toHaveCount(10);
    const chosen = art.locator('[data-print="aaaaaaaa-1111-2222-3333-444444444447"]');
    await chosen.locator(".art-choice").click();
    await expect(page.locator(".proxy-card-tile").first()).toContainText("TST #7");
    await chosen.locator(".art-heart").click();
    await chosen.locator(".art-vote").click();
    await expect(chosen.locator(".art-vote")).toHaveAttribute("aria-pressed", "true");
    await page.locator("#art-add").click();
    await page.locator("#prepare-night summary").click();
    await page.locator("#night-confirm").click();
    await expect(chosen).toContainText("1 ex.");
    await page.reload();
    await expect(page.locator(".proxy-card-tile").first()).toContainText("TST #7");
    await expect(chosen.locator(".art-heart")).toHaveAttribute("aria-pressed", "true");
    await other.goto(url);
    const shared = other.locator(
      '#art-gallery [data-print="aaaaaaaa-1111-2222-3333-444444444447"]',
    );
    await expect(shared).toContainText("1 vote");
    await expect(shared.locator(".art-heart")).toHaveAttribute("aria-pressed", "false");
    await shared.locator(".art-vote").click();
    await expect(shared).toContainText("2 votes");
    await shared.locator(".art-vote").click();
    await expect(shared).toContainText("1 vote");
    await other.selectOption("#art-sort", "copies");
    await expect(other.locator("#art-strip .art-item").first()).toHaveAttribute(
      "data-print",
      "aaaaaaaa-1111-2222-3333-444444444447",
    );
    await other.locator("#art-mode").click();
    await other.setViewportSize({ width: 360, height: 800 });
    await expect(other.locator("#art-gallery")).toHaveClass(/expanded/u);
    expect(await other.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
  } finally {
    await other.close();
    server.closeAllConnections();
    server.close();
    await rm(dir, { recursive: true, force: true });
  }
});
