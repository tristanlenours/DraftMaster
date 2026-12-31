import { expect, test, type Page } from "@playwright/test";

const id = "a".repeat(32);
const game = {
  id,
  kind: "game",
  event: "CubeDraft_Powered_20261215",
  playedAt: "2026-12-26T18:15:00.000Z",
  day: "2026-12-26",
  result: "V",
  onPlay: true,
  turns: 14,
  colors: "UG",
  opponentColors: "",
  opponent: "<img src=x onerror=alert(1)>",
  draftId: "d".repeat(32),
};
const draft = {
  ...game,
  id: game.draftId,
  kind: "draft",
  event: "Veillee_titou_tribal",
  result: null,
  onPlay: null,
  turns: null,
  opponent: "",
  draftId: null,
};
const cards = { "1": ["Island", "Île", 1], "2": ["Kaito", "Kaito FR", 0] };
const line = (key: string) => ({ key, wins: 1, losses: 0, draws: 0, winRate: 1 });
const stats = {
  total: line(""),
  onPlay: line(""),
  onDraw: { wins: 0, losses: 0, draws: 0, winRate: null },
  streak: 1,
  averageTurns: 14,
  byEvent: [line(game.event)],
  byColors: [line("UG")],
  byOpponent: ["a", "b", "c", "d", "e", "f"].map(line),
  byDay: [line("2026-12-26")],
};
const deck = {
  ...line(draft.id),
  draftId: draft.id,
  event: draft.event,
  colors: "UG",
  lastPlayedAt: game.playedAt,
  gameIds: [id],
  onPlay: line(""),
  onDraw: stats.onDraw,
};
const board = (card: number) => [{ id: 9, card, side: "opp", power: 2, tough: 2, tapped: true }];
const frame = { board: board(2), hand: [1], life: { me: 20, opp: 17 }, events: ["Pioche"] };

/** The server under test has no storage: the page is checked against recorded answers. */
async function serve(page: Page, player: object | null) {
  const calls: { path: string; body: unknown }[] = [];
  await page.route("**/api/lumen/site/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/lumen/site", "");
    calls.push({ path, body: route.request().postDataJSON() as unknown });
    const answers: Record<string, object> = {
      "/me": { player, devices: [] },
      "/players": { players: [] },
      "/pairing": { code: "ABCD-EFGH" },
      "/matches": { events: [game.event], matches: [game, draft], stats, decks: [deck] },
      [`/matches/${draft.id}`]: {
        match: {
          ...draft,
          body: { cards, picks: [[1, 1, [1, 2], [2]]], deck: [1, 1, 2], topic: "", note: "" },
        },
      },
      [`/matches/${draft.id}/replay`]: { turns: [] },
      [`/matches/${id}`]: {
        match: {
          ...game,
          body: {
            cards,
            hand: [1, 1],
            actions: [],
            deck: [1, 1, 2],
            side: [],
            topic: "",
            note: "Garder la main lente.",
          },
        },
      },
      [`/matches/${id}/replay`]: {
        turns: [
          { no: 1, me: true, frames: [frame, { ...frame, life: { me: 20, opp: 12 } }] },
          { no: 2, me: false, frames: [{ ...frame, life: { me: 20, opp: 5 } }] },
        ],
      },
    };
    await route.fulfill({ json: { ok: true, ...answers[path] } });
  });
  await page.route("https://svgs.scryfall.io/**", (route) => route.abort());
  return calls;
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const player = { id: "p", displayName: "Alix", shareStats: false };

test("a visitor signs in with a password", async ({ page }) => {
  const calls = await serve(page, null);
  await page.goto("/matchs");
  await page.getByLabel("Adresse e-mail").fill("ami@example.test");
  await page.getByLabel("Mot de passe").fill("secret");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect
    .poll(() => calls)
    .toContainEqual({ path: "/session", body: { email: "ami@example.test", password: "secret" } });
});

test("a visitor can ask for a sign-in link instead", async ({ page }) => {
  const calls = await serve(page, null);
  await page.goto("/matchs");
  await page.getByLabel("Adresse e-mail").fill("ami@example.test");
  await page.getByRole("button", { name: "Recevoir un lien" }).click();
  await expect(page.getByRole("status")).toContainText("Si ce compte existe");
  expect(calls.at(-1)).toEqual({ path: "/email", body: { email: "ami@example.test" } });
});

test("the e-mail link signs in and leaves the address bar", async ({ page }) => {
  const calls = await serve(page, player);
  await page.goto("/matchs#access_token=secret&type=magiclink");
  await expect(page.locator(".matches-tiles")).toBeVisible();
  expect(calls[0]).toEqual({ path: "/session", body: { accessToken: "secret" } });
  expect(page.url()).toMatch(/\/matchs$/u);
});

test("an expired link offers a new one", async ({ page }) => {
  await serve(page, null);
  await page.goto("/matchs#error=access_denied&error_code=otp_expired");
  await expect(page.getByRole("status")).toContainText("a expiré");
});

for (const width of [1280, 360]) {
  test(`results and replay are readable at ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const calls = await serve(page, player);
    await page.goto("/matchs");
    await expect(page.locator(".matches-tiles")).toContainText("100 %");
    expect(calls.map(({ path }) => path)).not.toContain("/tournaments");
    // Text typed in Lumen stays text.
    await expect(page.locator(".matches-game").first()).toContainText("<img src=x");
    await expect(page.locator(".matches-lines").last().locator("li:visible")).toHaveCount(5);
    await page.getByRole("button", { name: "Tout voir" }).click();
    await expect(page.locator(".matches-lines").last().locator("li:visible")).toHaveCount(6);
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    await page.locator(".matches-game").first().click();
    await expect(page.getByRole("heading", { name: "Victoire" })).toBeFocused();
    await expect(page.locator(".matches-side").first()).toContainText("17 PV");
    const next = page.getByRole("button", { name: "Étape suivante" });
    await next.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".matches-side").first()).toContainText("12 PV");
    await expect(next).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(".matches-side").first()).toContainText("5 PV");
    await expect(page.getByLabel("Tour", { exact: true })).toHaveValue("1");
    await expect(page.locator(".matches-note")).toHaveText("Garder la main lente.");
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    await page.goBack();
    await expect(page.locator(".matches-tiles")).toBeVisible();
  });
}

for (const width of [1280, 360]) {
  test(`decks and drafts lead to each other at ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await serve(page, player);
    await page.goto("/matchs?vue=drafts");
    await expect(page.locator(".matches-game")).toHaveCount(1);
    await expect(page.locator(".matches-game")).toContainText("Veillée, Titou Tribal, 1 victoire");

    await page.getByRole("button", { name: "Decks" }).click();
    await expect(page.getByRole("button", { name: "Decks" })).toBeFocused();
    await expect(page).toHaveURL(/\/matchs\?vue=decks$/u);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.locator(".matches-game").click();
    await expect(page.getByRole("heading", { name: "Veillée, Titou Tribal" })).toBeFocused();
    await expect(page.locator(".matches-tiles")).toContainText("100 %");
    await expect(page.getByRole("heading", { name: "Deck, 3 cartes" })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    await page.getByRole("button", { name: "Voir le draft" }).click();
    await expect(page.getByText("Booster 1, choix 1")).toBeVisible();
    await page.getByRole("button", { name: "Ses parties : 1 victoire" }).click();
    await expect(page.getByRole("heading", { name: "Ses parties" })).toBeVisible();
    await page.getByRole("button", { name: "← Mes matchs" }).click();
    await expect(page.getByRole("button", { name: "Decks" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
}

test("the daily chart draws its bars", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serve(page, player);
  await page.goto("/matchs");
  const bar = await page.locator(".matches-bars .is-win").first().boundingBox();
  expect(bar?.height).toBeGreaterThan(80);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test("the account gives a link to paste in Lumen", async ({ page }) => {
  await serve(page, player);
  await page.goto("/matchs");
  await page.getByText("Mon compte : Alix").click();
  await page.getByRole("button", { name: "Connecter Lumen" }).click();
  await expect(page.getByLabel("Lien à coller dans Lumen")).toHaveValue(/#ABCD-EFGH$/u);
  await page.getByRole("button", { name: "Supprimer mes données" }).click();
  await expect(page.getByText("sans retour possible")).toBeVisible();
});

test("the account changes its password", async ({ page }) => {
  const calls = await serve(page, player);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/matchs");
  await page.getByText("Mon compte : Alix").click();
  await page.getByLabel("Mot de passe actuel").fill("premier-secret");
  await page.getByLabel("Nouveau mot de passe").fill("nouveau-secret");
  await page.getByRole("button", { name: "Changer mon mot de passe" }).click();
  await expect(page.getByText("Mot de passe changé")).toBeVisible();
  expect(calls.at(-1)).toEqual({
    path: "/password",
    body: { current: "premier-secret", next: "nouveau-secret" },
  });
  await expect(page.getByLabel("Nouveau mot de passe")).toHaveValue("");
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test("the menu stays reachable at every width, even with one more entry", async ({ page }) => {
  await serve(page, null);
  await page.goto("/matchs");
  for (const width of [360, 769, 1000, 1001, 1200, 1201, 1460, 1461]) {
    await page.setViewportSize({ width, height: 700 });
    // A member of the guild also has "Quitter".
    const room = await page.evaluate(() => {
      const leave = document.getElementById("nav-btn-logout");
      if (leave) leave.style.display = "";
      const admin = document.getElementById("nav-btn-admin");
      if (admin) admin.hidden = false;
      const tools = document.querySelector(".header-tools")?.getBoundingClientRect().left ?? 0;
      return tools - (leave?.getBoundingClientRect().right ?? 0);
    });
    expect(room, `${String(width)} px`).toBeGreaterThanOrEqual(0);
    expect(await overflow(page), `${String(width)} px`).toBeLessThanOrEqual(0);
    if (width <= 1000) {
      await page.locator("#mobile-menu-btn").click();
      await page.locator("#mobile-nav-matches").click();
      await expect(page.locator("#mobile-nav-drawer")).toBeHidden();
    }
  }
});
