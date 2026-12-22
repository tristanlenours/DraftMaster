import { expect, test } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createRequestHandler } from "../../scripts/serve-web.mjs";
import { fakeCubeAi } from "../helpers/cube-creation.ts";

const password = "browser-test-passcode";
const NAME = "Cube <i>maison</i>";

test("de l'idée au draft, puis à l'impression, avec un cube de guilde", async ({ page }) => {
  test.setTimeout(90_000);
  const directory = await mkdtemp(join(tmpdir(), "dm-guild-cubes-ui-"));
  const server = createServer(
    createRequestHandler({
      authEnabled: true,
      sitePassword: password,
      isTestEnv: true,
      workshopDirectory: directory,
      multiplayerDraftPath: join(directory, "multi.json"),
      soloSessionsDirectory: join(directory, "solo"),
      cubeCreationAi: fakeCubeAi().generateJson,
    }),
  );
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  const errors: string[] = [];
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(/scryfall\.(com|io)/u, (route) => route.abort());
  try {
    await page.request.post(`${base}/api/auth/login`, { data: { password } });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/cubes`);
    await page.getByRole("button", { name: "Créer un cube" }).click();
    await page.getByLabel("Votre idée").fill("Un cube simple pour débuter entre amis");
    await page.getByLabel("Puissance").selectOption("peasant");
    await page.getByRole("button", { name: "Proposer un cube" }).click();

    // The preview shows the whole cube, and nothing is saved yet.
    await expect(page.getByLabel("Nom du cube")).toHaveValue("Cube des copains");
    await expect(page.locator(".guild-archetype")).toHaveCount(10);
    await expect(page.locator("#guild-proposal-figures")).toContainText("360 cartes");
    await expect(page.locator(".guild-cube-card")).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);

    await page.getByLabel("Nom du cube").fill(NAME);
    await page.getByLabel("Votre pseudo").fill("Zoé");
    await page.getByRole("button", { name: "Enregistrer le cube" }).click();

    // The markup is dropped by the server; the cube opens, ready to use without a reload.
    const card = page.locator(".guild-cube-card");
    await expect(card).toContainText("Cube imaison/i");
    await expect(card).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#cube-detail-panel .cube-detail-name")).toHaveText("Cube imaison/i");
    await expect(page.locator("#cube-detail-panel .archetype-card-item")).toHaveCount(10);

    const actions = page.locator("#guild-cube-actions");
    await actions.getByRole("button", { name: "Voir et modifier les cartes" }).click();
    await expect(page.locator("#view-cards")).toContainText("360");

    // After a reload, every selector offers it exactly once.
    await page.goto(`${base}/cubes`);
    await expect(card).toHaveCount(1);
    for (const id of ["cube-select", "solo-cube", "multi-cube-select"])
      await expect(page.locator(`#${id} option[value^="guilde_"]`)).toHaveCount(1);

    await card.click();
    await actions.getByRole("button", { name: "Imprimer" }).click();
    await expect(page.locator("#proxy-source-select")).toHaveValue(/^guilde_/u);
    await expect(page.locator("#view-proxies")).toContainText("360");

    await page.goto(`${base}/cubes`);
    await card.click();
    await actions.getByRole("button", { name: "Drafter en solo" }).click();
    await expect(page.locator("#solo-cube")).toHaveValue(/^guilde_/u);
    await page.locator("#start-solo-draft-btn").click();
    await expect(page.locator("#view-draft")).toContainText("Pack 1");

    // Withdrawn: gone from every list, and the page moves to a published cube.
    await page.goto(`${base}/cubes`);
    await card.click();
    page.on("dialog", (dialog) => void dialog.accept());
    await actions.getByRole("button", { name: "Retirer ce cube" }).click();
    await expect(card).toHaveCount(0);
    await expect(actions).toBeHidden();
    await expect(page.locator('option[value^="guilde_"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await new Promise((done) => server.close(done));
    await rm(directory, { recursive: true, force: true });
  }
});
