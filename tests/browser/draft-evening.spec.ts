import { expect, test } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createRequestHandler } from "../../scripts/serve-web.mjs";
import { createFinalDeckCoach } from "../../src/coach-advice/final-deck-coach.ts";
import {
  createInMemoryTournamentStore,
  createTournamentCubeCatalog,
} from "../../src/tournaments/adapters.ts";
import { createTournamentCoordinator } from "../../src/tournaments/index.ts";
import { createEveningClient, editPhysicalList } from "../helpers/draft-evening.ts";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR42mP8z8BQz0AEYBxVSF8AAD9pB/1tnJd/AAAAAElFTkSuQmCC",
  "base64",
);

/** Scryfall's collection endpoint: every requested edition exists, in the current frame. */
const scryfall: typeof fetch = (_input, init) => {
  const { identifiers } = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
    identifiers: { id: string }[];
  };
  return Promise.resolve(
    Response.json({
      data: identifiers.map(({ id }) => ({
        id,
        name: "Edition",
        lang: "en",
        set: "tst",
        frame: "2015",
        image_uris: { png: `https://cards.scryfall.io/png/front/a/a/${id}.png` },
      })),
    }),
  );
};

test("de la liste physique au tournoi, puis aux decks imprimés en français", async ({ page }) => {
  test.setTimeout(90_000);
  const directory = await mkdtemp(join(tmpdir(), "dm-evening-ui-"));
  let nextId = 0;
  const server = createServer(
    createRequestHandler({
      authEnabled: false,
      isTestEnv: true,
      workshopDirectory: join(directory, "workshop"),
      multiplayerDraftPath: join(directory, "multi.json"),
      finalDeckCoach: createFinalDeckCoach(),
      proxyScansFetch: scryfall,
      tournamentCoordinator: createTournamentCoordinator({
        store: createInMemoryTournamentStore(),
        cubeCatalog: createTournamentCubeCatalog({ projectRoot: process.cwd() }),
        now: () => new Date().toISOString(),
        createId: () => `id-${String(++nextId)}`,
        createSeed: () => 42,
      }),
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await editPhysicalList(join(directory, "workshop"), 400);
    const { startDraft, draftEverything, finalizeDeck } = createEveningClient(base);
    const seats = await startDraft(["Alice", "Bob"]);
    const [alice, bob] = seats;
    if (!alice || !bob) throw new Error("Deux joueurs attendus.");

    await page.addInitScript(
      ({ resumeToken, participantId }) => {
        localStorage.setItem("lmcdeu_colibri_pub_seen", "true");
        if (sessionStorage.getItem("seated")) return;
        sessionStorage.setItem("seated", "true");
        localStorage.setItem("draftmaster_multiplayer_resume_token", resumeToken);
        localStorage.setItem("draftmaster_multiplayer_participant_id", participantId);
      },
      { resumeToken: alice.resumeToken, participantId: alice.participantId },
    );
    await page.route("https://**", (route) => route.abort());
    await page.route("**/api/proxy-scans/image**", (route) =>
      route.fulfill({ contentType: "image/png", body: PNG }),
    );
    await page.goto(`${base}/multi`);
    await expect(page.locator("#multi-cube-list")).toHaveText(
      "Liste physique v1, figée pour ce draft.",
    );

    await draftEverything([alice.resumeToken, bob.resumeToken]);
    await finalizeDeck(alice.resumeToken);
    await page.reload();
    await page.getByRole("button", { name: "Créer le tournoi" }).click();
    await expect(page.locator("#tournament-feedback-message")).toContainText(
      "Decks à compléter : Bob",
    );
    await expect(page.locator("#tournament-editor-title")).toContainText(/^Draft .+ du /u);

    await finalizeDeck(bob.resumeToken);
    await page.goto(`${base}/multi`);
    await page.getByRole("button", { name: "Créer le tournoi" }).click();
    await expect(page.locator("#tournament-feedback-message")).toContainText("Tournoi prêt :");
    const players = page.locator("[data-tournament-player-row]");
    await expect(players).toHaveCount(2);
    await expect(players.last().locator("[data-player-name]")).toHaveValue("Bob");
    await expect(page.locator("#tournament-cube")).toHaveValue("titou_tribal");
    await page.screenshot({ path: "test-results/evening-tournament.png", fullPage: true });

    // Saving the setup again sends both complete decks back and keeps the physical list.
    await page.locator("#tournament-setup-submit").click();
    await expect(page.locator("#tournament-feedback-message")).toContainText("prêt à être lancé");

    await page.getByRole("button", { name: "Imprimer les decks" }).click();
    const tiles = page.locator("#proxy-cards-grid .proxy-card-tile");
    await expect(tiles.first()).toBeVisible();
    await expect(tiles.locator(".badge-treatment").first()).toContainText("Édition du cube");
    await expect(tiles.locator(".badge-proxy-fr").first()).toContainText("Proxy FR HD");
    await page.screenshot({ path: "test-results/evening-print.png" });
    const basket = await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("draftmaster_proxy_basket_v1") ?? "{}") as {
          basket: [string, { quantity: number }][];
        },
    );
    expect(basket.basket.length).toBeGreaterThan(40);
    expect(basket.basket.every(([key]) => key.startsWith("print-"))).toBe(true);

    await page.evaluate(() => {
      localStorage.clear();
    });
    await page.goto(`${base}/multi`);
    await page.locator("#multi-player-name").fill("Chloé");
    await page.selectOption("#multi-cube-select", "titou_tribal");
    await page.locator("#multi-join-btn").click();
    await expect(page.locator("#multi-cube-list")).toHaveText(
      "Liste physique v1 · 400 cartes, dans leurs éditions exactes.",
    );
    expect(errors).toEqual([]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
});
