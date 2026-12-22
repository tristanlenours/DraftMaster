import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequestHandler } from "../../scripts/serve-web.mjs";

test("two guild members share swaps, print one copy, reject stale writes and undo", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  const directory = await mkdtemp(join(tmpdir(), "dm-workshop-"));
  const password = "workshop-test";
  const server = createServer(
    createRequestHandler({
      authEnabled: true,
      sitePassword: password,
      workshopDirectory: directory,
      isTestEnv: true,
      proxyTranslation: { openrouterKey: "test", model: "test" },
      proxyScansFetch: (url) => {
        if (typeof url === "string" && url.startsWith("https://openrouter.ai/")) {
          const french = {
            name: "Lotus noir",
            typeLine: "Artefact",
            rulesText:
              "{T}, sacrifiez le Lotus noir : Ajoutez trois manas de la couleur de votre choix.",
          };
          return Promise.resolve(
            Response.json({
              choices: [{ message: { content: JSON.stringify(french) } }],
            }),
          );
        }
        return Promise.resolve(new Response(null, { status: 404 }));
      },
    }),
  );
  const other = await browser.newPage();
  const errors: string[] = [];
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const base = "http://127.0.0.1:" + String((server.address() as AddressInfo).port);
  const api = base + "/api/proxy-scans/workshop?cube=titou_tribal";
  try {
    const projects = base + "/api/proxy-scans/projects";
    expect((await page.request.get(projects)).status()).toBe(401);
    expect((await page.request.get(api)).status()).toBe(401);
    for (const member of [page, other]) {
      member.on("pageerror", (err) => errors.push(err.message));
      await member.route("**/api/proxy-scans/image**", (r) => r.abort());
      await member.request.post(base + "/api/auth/login", { data: { password } });
    }
    await page.goto(base + "/proxies?cube=titou_tribal");
    const panel = page.locator("#proxy-workshop");
    await expect(panel).toContainText("545 cartes · v0");
    const samples = await page.evaluate(async () => {
      const moduleUrl = new URL("proxy-proof.js", location.href).href;
      const { compositeProof } = (await import(moduleUrl)) as {
        compositeProof: (
          ctx: CanvasRenderingContext2D,
          source: HTMLCanvasElement,
          proof: HTMLCanvasElement,
          variant: { frame: string },
          engine: string,
        ) => boolean;
      };
      const canvas = (color: string) => {
        const c = document.createElement("canvas");
        c.width = 745;
        c.height = 1040;
        const ctx = c.getContext("2d");
        if (!ctx) throw new Error();
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 745, 1040);
        return c;
      };
      const ctx = canvas("black").getContext("2d");
      if (!ctx) throw new Error();
      const pixel = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[0];
      return ["frame", "retext"].map((engine) => {
        compositeProof(
          ctx,
          canvas("red"),
          canvas("blue"),
          { frame: engine === "frame" ? "1997" : "2015" },
          engine,
        );
        return [pixel(635, 75), pixel(350, 320), pixel(250, 710), pixel(640, 950)];
      });
    });
    expect(samples).toEqual([
      [255, 0, 255, 255],
      [255, 0, 255, 255],
    ]);
    const tile = page.locator(".proxy-card-tile").first();
    const id = await tile.getAttribute("data-oracle-id");
    const original = (await (await other.request.get(api)).json()) as {
      list: { base: string; revision: number; cards: { name: string }[] };
    };
    await page.locator("#prepare-night summary").click();
    await page.locator("#night-owned").fill(
      original.list.cards
        .slice(1)
        .map((c) => "1 " + c.name)
        .join("\n"),
    );
    await page.locator("#night-missing").click();
    await expect(page.locator("#night-status")).toContainText("1 exemplaire manquant");
    await expect(page.locator("#proxy-tray-count")).toContainText("1 carte sélectionnée");
    await page.locator("#proxy-btn-clear-basket").click();
    await page.selectOption("#proxy-source-select", "maybe:titou_tribal");
    await page.locator("#prepare-night summary").click();
    await page.setViewportSize({ width: 375, height: 812 });
    await tile.locator('[data-action="swap"]').click();
    const dialog = page.locator("#workshop-dialog");
    await expect(dialog).toBeVisible();
    await expect(page.locator("#workshop-confirm")).toBeDisabled();
    await page.locator("#workshop-out").selectOption({ index: 1 });
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.locator("#workshop-confirm").click();
    await expect(panel).toContainText("545 cartes · v1");
    await expect(page.locator("#proxy-tray-count")).toContainText("1 carte sélectionnée");
    await expect(page.locator('[data-oracle-id="' + String(id) + '"]')).toHaveCount(0);
    const stale = await other.request.post(api, {
      data: { action: "undo", revision: original.list.revision, base: original.list.base },
    });
    expect(stale.status()).toBe(409);
    await other.goto(base + "/proxies?cube=titou_tribal");
    await expect(other.locator("#proxy-workshop")).toContainText("545 cartes · v1");
    await expect(other.locator("#workshop-analysis")).toContainText("Analyse v1");
    await other.locator("#workshop-reviews summary").click();
    await other.locator('[name="author"]').fill("Nico");
    await other.locator('[name="verdict"]').selectOption("keep");
    await other.locator('[name="comment"]').fill("Bonne pioche en tempo");
    await other.getByText("Partager mon avis").click();
    await expect(other.locator("#proxy-workshop")).toContainText("545 cartes · v2");
    await page.reload();
    await expect(page.locator("#workshop-reviews")).toContainText("Bonne pioche en tempo");
    await other.getByRole("button", { name: "Au panier · 1 entrée" }).click();
    await expect(other.locator(".proxy-card-tile")).toHaveCount(1);
    await other.selectOption("#proxy-opt-page-format", "a5");
    await expect(other.locator("#proxy-tray-pages")).toContainText("A5 (2×2");
    await other.selectOption("#proxy-opt-page-format", "custom");
    await other.locator("#proxy-paper-width").fill("297");
    await other.locator("#proxy-paper-height").fill("210");
    await other.locator("#proxy-paper-height").press("Tab");
    await expect(other.locator("#proxy-tray-pages")).toContainText("297 × 210 mm (4×2");
    await other.locator("#proxy-btn-print-sheets").click();
    await expect(other.locator(".proxy-a4-sheet")).toHaveCount(1);
    await expect(other.locator("#proxy-print-summary")).toContainText("297 × 210 mm");
    const pdf = await other.pdf({ preferCSSPageSize: true, printBackground: true });
    const mediaBox = /\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/u.exec(pdf.toString("latin1"));
    expect(Number(mediaBox?.[1])).toBeCloseTo(842, -1);
    expect(Number(mediaBox?.[2])).toBeCloseTo(595, -1);
    await other.locator("#proxy-print-close-btn").click();
    other.once("dialog", (d) => void d.accept());
    await other.getByRole("button", { name: "Annuler le dernier échange" }).click();
    await expect(other.locator("#proxy-workshop")).toContainText("545 cartes · v3");
    await page.reload();
    await expect(page.locator('[data-oracle-id="' + String(id) + '"]')).toHaveCount(1);
    await page.selectOption("#proxy-source-select", "maybe:hugues_pauper");
    await expect(panel).toContainText("354 cartes · v0");
    await page.locator("#proxy-search-input").fill("Lotus Petal");
    await page.locator('[data-action="share"]').click();
    await expect(panel).toContainText("354 cartes · v1");
    await other.selectOption("#proxy-source-select", "maybe:hugues_pauper");
    await expect(other.locator(".proxy-card-tile").first()).toContainText("Lotus Petal");
    await other.locator("#proxy-search-input").fill("Black Lotus");
    await other.locator(".proxy-card-tile").first().locator('[data-action="picker"]').click();
    await other.locator("#proxy-picker-tab-french").click();
    await other.selectOption("#proxy-card-mode", "raw");
    other.once("dialog", (d) => void d.accept());
    await other.locator("#proxy-translate").click();
    await expect(other.locator("#proxy-translation-status")).toContainText("non officielle");
    await expect(other.locator("#proxy-fr-rules-input")).toHaveValue(/sacrifiez le Lotus noir/u);
    await expect(other.locator("#proxy-card-mode")).toHaveValue("raw");
    await other.locator("#proxy-fr-save-btn").click();
    await expect(other.locator("#proxy-card-mode")).toHaveValue("hybrid");
    await expect(other.locator("#proxy-translation-status")).toContainText("ce navigateur");
    await other.locator("#proxy-share-french").check();
    await other.locator("#proxy-fr-save-btn").click();
    await expect(other.locator("#proxy-translation-status")).toContainText("partagé");
    await other.locator("#proxy-inspect").click();
    await expect(other.locator("#proof-info")).toContainText("ppp");
    await other.locator("#proof-zoom").click();
    await expect(other.locator("#proof-scroll img")).toHaveClass("zoomed");
    await other.locator("#proof-close").click();
    await other.route("**/api/proxy-scans/upscale", async (route) => {
      const image = await other.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 2235;
        canvas.height = 3120;
        return canvas.toDataURL();
      });
      await route.fulfill({ json: { ok: true, image } });
    });
    other.once("dialog", (d) => void d.accept());
    await other.locator("#proxy-upscale").click();
    await expect(other.locator("#proxy-upscale")).toContainText("Valider");
    await other.locator("#proxy-upscale").click();
    await other.getByText("Partager ce rendu validé avec la guilde").click();
    await expect(other.locator("#proxy-community")).toContainText("Utiliser le rendu partagé");
    await page.locator("#proxy-search-input").fill("Black Lotus");
    await page.locator(".proxy-card-tile").first().locator('[data-action="picker"]').click();
    await page.locator("#proxy-community button").first().click();
    await expect(page.locator("#proxy-fr-rules-input")).toHaveValue(/sacrifiez le Lotus noir/u);
    await page.locator("#proxy-fr-save-btn").click();
    await page.getByText(/Utiliser le rendu partagé/u).click();
    await expect(page.locator("#proxy-ai-status")).toContainText("Rendu de la guilde");
    const file = page.waitForEvent("download");
    await page.locator("#proxy-picker-download-btn").click();
    expect((await file).suggestedFilename()).toContain(".png");
    expect(
      (await other.request.post(projects, { data: { name: "incomplet", items: [] } })).status(),
    ).toBe(400);
    await page.locator("#proxy-picker-close-btn").click();
    // Cards chosen before the reloads above are still in the basket.
    await page.locator("#proxy-btn-clear-basket").click();
    await page.locator(".proxy-card-tile").first().locator('[data-action="select"]').click();
    await page.selectOption("#proxy-opt-page-format", "a5");
    await page.locator("#production-tools summary").click();
    await page.locator("#print-brightness").fill("112");
    await page.locator("#project-name").fill("Soirée Lotus");
    await page.locator("#project-save").click();
    await expect(page.locator("#project-status")).toContainText("partagé");
    await other.reload();
    await expect(other.locator("#project-list")).toContainText("Soirée Lotus");
    // The basket survives reloads, so opening a project asks before replacing it.
    other.once("dialog", (d) => void d.accept());
    await other.locator("#project-open").click();
    await expect(other.locator("#proxy-tray-pages")).toContainText("A5");
    await expect(other.locator(".proxy-card-tile").first()).toContainText("Lotus noir");
    await expect(other.locator(".proxy-card-tile img").first()).toHaveAttribute(
      "src",
      /projects\?asset/u,
    );
    await expect(other.locator("#print-brightness")).toHaveValue("112");
    await other.locator("#proxy-btn-print-sheets").click();
    await expect(other.locator(".proxy-a4-cell")).toHaveCount(1);
    await other.locator("#proxy-print-close-btn").click();
    await page.locator("#proxy-btn-clear-basket").click();
    await page.locator("#proxy-btn-new-custom").click();
    await page.locator("#proxy-custom-file").setInputFiles({
      name: "test.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR42mP8z8BQz0AEYBxVSF8AAD9pB/1tnJd/AAAAAElFTkSuQmCC",
        "base64",
      ),
    });
    await page.locator('input[name="proxy-custom-mode"][value="art"]').check();
    await page.locator("#proxy-custom-name").fill("Essai de décalage");
    await page.locator("#proxy-custom-type").fill("Rituel");
    await page.locator("#proxy-custom-rules").fill("Piochez.");
    await page.locator("#proxy-custom-save-btn").click();
    await page.locator("#proxy-btn-print-sheets").click();
    await page.locator(".proxy-a4-cell").click();
    await page.locator("#print-dx").fill("1.5");
    await page.locator("#proxy-print-close-btn").click();
    await page.locator("#project-name").fill("Décalage");
    await page.locator("#project-save").click();
    await expect(page.locator("#project-list")).toContainText("Décalage");
    await other.reload();
    await expect(other.locator("#project-list")).toContainText("Décalage");
    // The shared project itself comes back with its frozen image.
    await expect(other.locator("#proxy-tray-count")).toContainText("1 carte");
    await other.selectOption("#proxy-source-select", "BASKET");
    await expect(other.locator(".proxy-card-tile img").first()).toHaveAttribute(
      "src",
      /projects\?asset/u,
    );
    other.once("dialog", (d) => void d.accept());
    await other.locator("#project-open").click();
    await other.locator("#proxy-btn-print-sheets").click();
    await other.locator(".proxy-a4-cell").click();
    await expect(other.locator("#print-dx")).toHaveValue("1.5");
    expect(errors).toEqual([]);
  } finally {
    await other.close();
    server.closeAllConnections();
    server.close();
    await rm(directory, { force: true, recursive: true });
  }
});
