import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createRequestHandler } from "../../scripts/serve-web.mjs";
import { createTestClock, type TestClock } from "../helpers/multiplayer-draft-fixtures.ts";

let directory: string;
let server: Server;
let base: string;
let clock: TestClock;

test.beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "dm-salons-ui-"));
  clock = createTestClock(new Date().toISOString());
  server = createServer(
    createRequestHandler({
      authEnabled: false,
      isTestEnv: true,
      multiplayerDraftPath: join(directory, "global.json"),
      multiplayerNow: clock.now,
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});

test.afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await rm(directory, { recursive: true, force: true });
});

/** One friend on one device. */
async function openDevice(browser: Browser, errors: string[], width = 1280): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  await context.addInitScript(() => {
    localStorage.setItem("lmcdeu_colibri_pub_seen", "true");
  });
  await context.route("https://**", (route) => route.abort());
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  return page;
}

async function openSalon(page: Page, seconds: string): Promise<string> {
  await page.goto(`${base}/multi`);
  await page.getByText("Ouvrir un Salon privé").click();
  await page.locator("#multi-salon-name").fill("Alice");
  await page.locator("#multi-salon-cube").selectOption("titou_tribal");
  await page.locator("#multi-salon-seconds").selectOption(seconds);
  await page.getByRole("button", { name: "Ouvrir le Salon" }).click();
  await expect(page).toHaveURL(/\/multi\?salon=[0-9a-f]{16}$/u);
  return page.locator("#multi-invite-link").inputValue();
}

async function startTable(browser: Browser, seconds: string, errors: string[]) {
  const alice = await openDevice(browser, errors);
  const bob = await openDevice(browser, errors, 360);
  const link = await openSalon(alice, seconds);
  expect(link).toBe(alice.url());
  await bob.goto(link);
  await bob.locator("#multi-player-name").fill("Bob");
  await bob.getByRole("button", { name: "Rejoindre le draft" }).click();
  await expect(alice.locator("#multi-participants")).toContainText("Bob");
  await alice.getByRole("button", { name: "Je suis prêt" }).click();
  await expect(alice.getByRole("button", { name: "Annuler mon accord" })).toBeVisible();
  await expect(bob.locator("#multi-participants")).toContainText("Alice • prêt");
  await bob.getByRole("button", { name: "Je suis prêt" }).click();
  return { alice, bob, link };
}

test("un Salon privé, un lien, un chrono et un choix automatique", async ({ browser }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  const { alice, bob, link } = await startTable(browser, "60", errors);
  await expect(alice.locator("#multi-round-title")).toHaveText("Pack 1 • Choix 1");
  await expect(alice.locator("#multi-clock")).toHaveText(/^(1:00|0:5\d)$/u);

  await alice.locator(".multi-booster-card").first().click();
  await alice.getByRole("button", { name: "Confirmer ce choix" }).click();
  await expect(alice.locator("#multi-round-waiting")).toContainText("En attente de : Bob");
  await alice.screenshot({ path: "test-results/salon-chrono.png" });
  // Sur telephone, le temps reste visible en bas du booster.
  await bob.locator(".multi-booster-card").last().scrollIntoViewIfNeeded();
  await expect(bob.locator("#multi-clock")).toBeInViewport();
  await bob.locator(".multi-booster-card").last().click();
  await expect(bob.getByRole("button", { name: "Confirmer ce choix" })).toBeInViewport();
  await bob.screenshot({ path: "test-results/salon-chrono-360.png" });
  await bob.reload();
  await expect(bob.locator("#multi-clock")).toBeVisible();

  // Bob ne touche a rien : le bot choisit une carte de son booster.
  clock.advanceBy(63_000);
  await expect(bob.locator("#multi-round-title")).toHaveText("Pack 1 • Choix 2");
  await expect(bob.locator("#multi-feedback")).toContainText("Temps écoulé : le bot a choisi");
  await expect(bob.locator("#multi-pool-count")).toHaveText("1 carte");
  await expect(alice.locator("#multi-feedback")).not.toContainText("Temps écoulé");

  // Une carte sélectionnée part toute seule a zero.
  await bob.locator(".multi-booster-card").nth(2).click();
  const selected = await bob.locator(".multi-booster-card.is-selected").getAttribute("title");
  clock.advanceBy(60_500);
  await expect(bob.locator("#multi-round-waiting")).toContainText("Choix confirmé");
  clock.advanceBy(3_000);
  await expect(bob.locator("#multi-round-title")).toHaveText("Pack 1 • Choix 3");
  await bob.locator(".multi-pool-drawer summary").click();
  await expect(bob.locator(".multi-pool-card").last()).toHaveAttribute("title", selected ?? "");

  const overflow = await bob.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // Le Salon commun est libre pendant ce temps, et le lien se retrouve depuis /multi.
  await alice.goto(`${base}/multi`);
  await expect(alice.locator("#multi-lobby-status")).toHaveText("0/8 amis");
  await alice.locator("#multi-salons a").last().click();
  await expect(alice).toHaveURL(link);
  await expect(alice.locator("#multi-round-title")).toHaveText("Pack 1 • Choix 3");
  expect(errors).toEqual([]);
});

test("un bot remplace un absent, qui reprend la main", async ({ browser }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  const { alice, bob, link } = await startTable(browser, "", errors);
  await expect(bob.locator("#multi-round-title")).toHaveText("Pack 1 • Choix 1");
  await expect(alice.locator("#multi-clock")).toBeHidden();
  await bob.goto(`${base}/cards`);

  await alice.locator(".multi-booster-card").first().click();
  await alice.getByRole("button", { name: "Confirmer ce choix" }).click();
  await expect(alice.locator("#multi-absentees button")).toHaveCount(0);
  clock.advanceBy(61_000);
  await alice.getByRole("button", { name: "Bob est absent : confier son siège au bot" }).click();
  await expect(alice.locator("#multi-round-title")).toHaveText("Pack 1 • Choix 2");
  await expect(alice.locator("#multi-round-waiting")).toContainText("Bot remplaçant : Bob");

  await bob.goto(link);
  await expect(bob.locator("#multi-held")).toBeVisible();
  await expect(bob.locator(".multi-booster-card").first()).toBeDisabled();
  await bob.screenshot({ path: "test-results/salon-bot-360.png" });
  await bob.getByRole("button", { name: "Reprendre la main" }).click();
  await expect(bob.locator("#multi-held")).toBeHidden();
  await expect(bob.locator(".multi-booster-card").first()).toBeEnabled();

  // Deux confirmations au meme instant aboutissent toutes les deux.
  for (const page of [alice, bob]) await page.locator(".multi-booster-card").first().click();
  await Promise.all(
    [alice, bob].map((page) => page.getByRole("button", { name: "Confirmer ce choix" }).click()),
  );
  for (const page of [alice, bob]) {
    await expect(page.locator("#multi-round-title")).toHaveText("Pack 1 • Choix 3");
    await expect(page.locator("#multi-feedback")).not.toHaveClass(/is-error/u);
  }
  expect(errors).toEqual([]);
});

test("un lien inconnu est expliqué sans ouvrir de Salon", async ({ browser }) => {
  const errors: string[] = [];
  const page = await openDevice(browser, errors, 360);
  await page.goto(`${base}/multi?salon=0123456789abcdef`);
  await expect(page.locator("#multi-feedback")).toContainText("Ce Salon n'existe pas");
  await expect(page.locator("#multi-lobby-grid")).toBeHidden();
  await page.getByRole("link", { name: "Salon commun" }).click();
  await expect(page.locator("#multi-lobby-grid")).toBeVisible();
  expect(errors).toEqual([]);
});
