import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test, type Browser, type Page } from "@playwright/test";

import { createRequestHandler } from "../../scripts/serve-web.mjs";

const PASSWORD = "test-daily";
let directory = "";
let server: Server;
let base = "";

test.beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "dm-daily-"));
  server = createServer(
    createRequestHandler({
      isTestEnv: true,
      authEnabled: true,
      sitePassword: PASSWORD,
      workshopDirectory: directory,
      multiplayerDraftPath: join(directory, "multi.json"),
      soloSessionsDirectory: join(directory, "solo"),
      dailyPickNow: () => new Date("2026-12-26T12:00:00Z"),
    }),
  );
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});

test.afterAll(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  await rm(directory, { recursive: true, force: true });
});

async function openAsMember(browser: Browser, width: number, height: number): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.request.post(`${base}/api/auth/login`, { data: { password: PASSWORD } });
  const page = await context.newPage();
  await page.goto(`${base}/pick`);
  await expect(page.locator("#pack-cards .pack-card")).toHaveCount(15);
  return page;
}

test("two members play the same pack, then read each other's take", async ({ browser }) => {
  const alice = await openAsMember(browser, 1440, 900);
  await expect(alice.locator("#nav-btn-pick")).toHaveClass(/active/u);
  await expect(alice.locator(".pack-level")).toHaveCount(0);
  const card = alice.locator("#pack-cards .pack-card").nth(2);
  await card.click();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await alice.locator("#pack-panel").getByLabel("Votre nom").fill("Alice");
  await alice.locator("#pack-panel").getByLabel("Votre take").fill("<b>Tempo</b> avant tout");
  await alice.getByRole("button", { name: "Prendre cette carte" }).click();

  await expect(alice.locator(".pack-level")).toHaveCount(15);
  expect(await alice.locator('li[data-level="strong"]').count()).toBeGreaterThanOrEqual(2);
  await expect(alice.locator(".pack-takes blockquote")).toHaveText("<b>Tempo</b> avant tout");

  const bruno = await openAsMember(browser, 390, 844);
  await expect(bruno.locator("#pack-panel")).toContainText("1 membre a déjà choisi");
  await expect(bruno.locator("#pack-panel")).not.toContainText("Tempo");
  await bruno.locator("li[data-card] .pack-card").first().click();
  await bruno.locator("#pack-panel").getByLabel("Votre nom").fill("Bruno");
  await bruno.getByRole("button", { name: "Prendre cette carte" }).click();
  await expect(bruno.locator(".pack-takes li")).toHaveCount(2);
  await expect(bruno.locator(".pack-takes")).toContainText("Tempo");
  expect(
    await bruno.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  await alice.reload();
  await expect(alice.locator(".pack-takes li")).toHaveCount(2);
  await alice.locator("#pack-panel").getByLabel("Votre take").fill("Finalement, le contrôle");
  await alice.getByRole("button", { name: "Modifier mon take" }).click();
  await expect(alice.locator(".pack-takes blockquote")).toHaveText("Finalement, le contrôle");

  await alice.locator("#pack-cards .pack-card").first().click();
  await expect(alice.locator("#card-modal-backdrop")).toBeVisible();
});

test("the pros speak only after the pick, and only when asked", async ({ browser }) => {
  const page = await openAsMember(browser, 390, 844);
  const requests: string[] = [];
  await page.route("https://www.youtube-nocookie.com/**", (route) => {
    requests.push(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "<p>video</p>" });
  });
  await expect(page.locator(".voices")).toHaveCount(0);
  await page.locator('[aria-label="Polluted Delta"]').click();
  const panel = page.locator("#pack-panel");
  await panel.getByLabel("Votre nom").fill("Chloé");
  await panel.getByRole("button", { name: "Prendre cette carte" }).click();

  const first = panel.locator(".voice").first();
  await expect(first).toContainText("Luis Scott-Vargas sur Polluted Delta");
  await expect(panel.locator(".voices-note")).toContainText("pas associés au site");
  expect(requests).toEqual([]);

  await first.getByRole("button", { name: "Écouter LSV à 31:07" }).click();
  await expect(first.locator("iframe")).toHaveAttribute("src", /5ts1pMuTf7Y\?start=1867/u);
  await expect.poll(() => requests.length).toBe(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  // Leaving the page silences the video.
  await page.locator(".brand-container, #brand-home-btn").first().click();
  await expect(page.locator(".voice-video")).toHaveCount(0);
});

test("earlier days and practice packs can be played", async ({ browser }) => {
  const page = await openAsMember(browser, 1024, 768);
  await expect(page.locator("#pack-newer")).toBeDisabled();
  await page.locator("#pack-older").click();
  await expect(page.locator("#pack-day")).toHaveText("vendredi 25 décembre");

  await page.getByRole("button", { name: "Entraînement", exact: true }).click();
  await expect(page.locator("#pack-cards .pack-card")).toHaveCount(15);
  await page.locator("#pack-cards .pack-card").first().click();
  await expect(page.locator("#pack-panel").getByLabel("Votre nom")).toHaveCount(0);
  await page.getByRole("button", { name: "Prendre cette carte" }).click();
  await expect(page.locator("#pack-intro")).toContainText("sur 1 booster");
  await page.getByRole("button", { name: "Booster suivant" }).click();
  await expect(page.locator(".pack-level")).toHaveCount(0);
  await expect(page.locator("#pack-cards .pack-card")).toHaveCount(15);
});
