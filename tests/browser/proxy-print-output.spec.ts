import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function scan(page: Page, color: string) {
  const url = await page.evaluate((fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 745;
    canvas.height = 1040;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 745, 1040);
    return canvas.toDataURL();
  }, color);
  return Buffer.from(url.split(",")[1] ?? "", "base64");
}

async function openBasket(page: Page) {
  const body = await scan(page, "#305080");
  await page.route("**/api/proxy-scans/image**", (r) =>
    r.fulfill({ contentType: "image/png", body }),
  );
  await page.route("**/api/proxy-scans/symbol/**", (r) => r.abort());
  await page.goto("/proxies");
  await page.locator("#proxy-btn-toggle-import").click();
  await page.locator("#proxy-deck-import-textarea").fill("3 Lightning Bolt\n1 Counterspell");
  await page.locator("#proxy-btn-import-apply").click();
  await expect(page.locator("#proxy-tray-count")).toContainText("4 cartes");
}

async function exportPdf(page: Page) {
  const pending = page.waitForEvent("download");
  await page.locator("#print-pdf").click();
  return (await readFile(await (await pending).path())).toString("latin1");
}

test("duplex sheets print a card back behind every card, or the member's own image", async ({
  page,
}) => {
  await openBasket(page);
  await expect(page.locator("#proxy-opt-card-back")).toBeHidden();
  await page.locator("#proxy-opt-duplex").check();
  await expect(page.locator("#proxy-opt-card-back")).toHaveValue("draftmaster");
  await expect(page.locator("#proxy-tray-pages")).toContainText("2 pages");
  await page.locator("#proxy-btn-print-sheets").click();
  await expect(page.locator(".proxy-a4-sheet")).toHaveCount(2);
  const backs = page.locator(".proxy-a4-sheet").nth(1).locator(".proxy-a4-cell");
  await expect(backs).toHaveCount(4);
  // The fourth card sits first on its row, so its back is printed in the last column.
  expect(
    await backs.evaluateAll((all) => all.map((c) => (c as HTMLElement).dataset.index)),
  ).toEqual(["0", "1", "2", "5"]);
  const pdf = await exportPdf(page);
  // Two fronts and one shared back, whatever the quantities.
  expect(pdf.match(/\/Subtype \/Image/gu)).toHaveLength(3);
  await page.locator("#proxy-print-close-btn").click();

  await page.locator("#proxy-opt-card-back").selectOption("custom");
  await page.locator("#proxy-btn-print-sheets").click();
  await expect(page.locator("#proxy-studio-feedback")).toContainText("image du dos");
  await page.locator("#proxy-card-back-file").setInputFiles({
    name: "dos.png",
    mimeType: "image/png",
    buffer: await scan(page, "#ff0000"),
  });
  await expect(page.locator("#proxy-studio-feedback")).toContainText("Dos enregistré");
  await page.locator("#proxy-btn-print-sheets").click();
  const pixel = await page
    .locator(".proxy-a4-sheet")
    .nth(1)
    .locator("img")
    .first()
    .evaluate(async (node) => {
      const img = node as HTMLImageElement;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, 0, 0, 1, 1);
      return [...(ctx?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3);
    });
  expect(pixel).toEqual([255, 0, 0]);
  await page.locator("#proxy-print-close-btn").click();

  await page.locator("#proxy-opt-card-back").selectOption("none");
  await page.locator("#proxy-btn-print-sheets").click();
  await expect(page.locator(".proxy-a4-sheet")).toHaveCount(1);
});

test("PDF images are JPEG by default and lossless on request", async ({ page }) => {
  await openBasket(page);
  await page.locator("#proxy-btn-print-sheets").click();
  const light = await exportPdf(page);
  expect(light).toContain("/Filter /DCTDecode");
  expect(light).not.toContain("/Filter /FlateDecode");
  await page.locator("#proxy-print-close-btn").click();
  await page.locator("#production-tools summary").click();
  await page.locator("#proxy-opt-lossless-pdf").check();
  await page.locator("#proxy-btn-print-sheets").click();
  expect(await exportPdf(page)).toContain("/Filter /FlateDecode");
});

test("card guides follow the trim line on fronts, in the preview and the PDF", async ({ page }) => {
  await openBasket(page);
  await page.locator("#proxy-opt-duplex").check();
  await page.locator("#proxy-opt-card-guides").selectOption("outline");
  await page.locator("#production-tools summary").click();
  await page.locator("#proxy-opt-guide-color").fill("#ff0000");
  await page.locator("#proxy-btn-print-sheets").click();
  const sheets = page.locator(".proxy-a4-sheet");
  await expect(sheets.nth(0).locator(".proxy-card-guide")).toHaveCount(4);
  await expect(sheets.nth(1).locator(".proxy-card-guide")).toHaveCount(0);
  const pdf = await exportPdf(page);
  expect(pdf).toContain("1.000 0.000 0.000 RG");
  // One closed outline per card.
  expect(pdf.match(/ c h S/gu)).toHaveLength(4);
});

test("the print basket survives a reload and stays empty once cleared", async ({ page }) => {
  await openBasket(page);
  await page.reload();
  await expect(page.locator("#proxy-tray-count")).toContainText("4 cartes");
  await page.selectOption("#proxy-source-select", "BASKET");
  await expect(page.locator(".proxy-card-tile")).toHaveCount(2);
  await page.locator("#proxy-btn-clear-basket").click();
  await page.reload();
  await expect(page.locator(".proxy-card-tile").first()).toBeVisible();
  await expect(page.locator("#proxy-tray-count")).toContainText("Aucune carte");
});
