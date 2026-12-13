import { test, expect } from "@playwright/test";
import { existsSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const scan = "data/cards/images/proxy-cache/8433134c793237a3ded58191943bd2f7.png";
for (const mode of ["cached DMU", "vector", "missing U"]) {
  const real = mode === "cached DMU";
  const vector = mode !== "missing U";
  test("Aether Channeler keeps the full mana cost and 2/1 box · " + mode, async ({ page }) => {
    test.skip(real && !existsSync(scan), "Optional local DMU 42 scan");
    const fixture = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 745;
      canvas.height = 1040;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error();
      ctx.fillStyle = "#e0e5f4";
      ctx.fillRect(0, 0, 745, 1040);
      ctx.fillStyle = "#080808";
      ctx.font = "bold 34px serif";
      ctx.fillText("Aether Channeler", 62, 89);
      ctx.fillText("Creature — Human Wizard", 62, 625);
      ctx.fillText("Draw a card.", 64, 730);
      ctx.fillText("2/1", 615, 965);
      ctx.fillRect(595, 931, 90, 5);
      for (const x of [636, 675]) {
        ctx.fillStyle = "#171717";
        ctx.beginPath();
        ctx.arc(x, 78, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#d6d5de";
        ctx.beginPath();
        ctx.arc(x, 75, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#111";
      ctx.fillText("2", 628, 88);
      ctx.fillText("U", 662, 88);
      return canvas.toDataURL();
    });
    await page.route("**/api/proxy-scans/prints**", (r) =>
      r.fulfill({ json: { ok: true, candidates: [] } }),
    );
    await page.route("**/api/proxy-scans/image**", (r) =>
      real
        ? r.fulfill({ path: scan })
        : r.fulfill({
            contentType: "image/png",
            body: Buffer.from(fixture.split(",")[1] ?? "", "base64"),
          }),
    );
    await page.route("**/api/proxy-scans/symbol/**", (r) => {
      const blue = r.request().url().endsWith("/U.svg");
      if (!vector && blue) return r.abort();
      const file = "data/cards/images/proxy-cache/symbols/" + (blue ? "U" : "2") + ".svg";
      if (real && existsSync(file)) return r.fulfill({ path: file });
      return r.fulfill({
        contentType: "image/svg+xml",
        body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle fill="${blue ? "#C1D7E9" : "#CAC5C0"}" cx="50" cy="50" r="50"/><path fill="black" d="M40 20H60V80H40Z"/></svg>`,
      });
    });
    await page.goto("/proxies?card=Aether%20Channeler");
    await page.locator('.proxy-card-tile [data-action="picker"]').first().click();
    const img = page.locator("#proxy-picker-preview-img");
    await expect(img).toHaveAttribute("src", /^data:image\/png/u);
    const result = await img.evaluate(async (node) => {
      const rendered = node as HTMLImageElement;
      const source = new Image();
      source.src = "/api/proxy-scans/image?url=fixture";
      await Promise.all([source.decode(), rendered.decode()]);
      const canvas = document.createElement("canvas");
      canvas.width = 745;
      canvas.height = 1040;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error();
      ctx.drawImage(source, 0, 0);
      const ref = ctx.getImageData(0, 0, 745, 1040).data;
      ctx.drawImage(rendered, 0, 0);
      const actual = ctx.getImageData(0, 0, 745, 1040).data;
      function changed(x: number, y: number, w: number, h: number) {
        let count = 0;
        for (let row = y; row < y + h; row++)
          for (let col = x; col < x + w; col++) {
            const i = 4 * (row * 745 + col);
            if (
              actual[i] !== ref[i] ||
              actual[i + 1] !== ref[i + 1] ||
              actual[i + 2] !== ref[i + 2]
            )
              count++;
          }
        return count;
      }
      return {
        edition: changed(645, 591, 48, 47),
        mana: changed(617, 54, 78, 43),
        stats: changed(585, 930, 115, 50),
        name: changed(60, 55, 320, 40),
        rules: changed(65, 670, 475, 245),
        png: rendered.src,
      };
    });
    if (real && process.env.SCAN_PROOF)
      writeFileSync(
        join(process.env.SCAN_PROOF, "canaliseur-apercu.png"),
        Buffer.from(result.png.split(",")[1] ?? "", "base64"),
      );
    expect(result.name).toBeGreaterThan(300);
    expect(result.rules).toBeGreaterThan(300);
    expect.soft(result.stats, "box").toBe(0);
    expect.soft(result.edition, "edition").toBe(0);
    if (!vector) {
      expect(result.mana).toBe(0);
      return;
    }
    const download = page.waitForEvent("download");
    await page.locator("#proxy-picker-download-btn").click();
    const png = await download;
    if (real && process.env.SCAN_PROOF)
      await png.saveAs(join(process.env.SCAN_PROOF, "canaliseur-fr.png"));
    const data = readFileSync(await png.path()).toString("base64");
    const counts = await page.evaluate(async (bytes) => {
      const image = new Image();
      image.src = "data:image/png;base64," + bytes;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error();
      ctx.drawImage(image, 0, 0);
      function solid(x: number, r: number, g: number, b: number) {
        const pixels = ctx?.getImageData(x, 110, 78, 82).data ?? [];
        let count = 0;
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i] === r && pixels[i + 1] === g && pixels[i + 2] === b) count++;
        return count;
      }
      const sample = document.createElement("canvas");
      sample.width = 230;
      sample.height = 140;
      sample.getContext("2d")?.drawImage(image, -1200, -80);
      return {
        width: image.width,
        generic: solid(1232, 202, 197, 192),
        blue: solid(1310, 193, 215, 233),
        sample: sample.toDataURL(),
      };
    }, data);
    if (real && process.env.SCAN_PROOF)
      writeFileSync(
        join(process.env.SCAN_PROOF, "canaliseur-mana.png"),
        Buffer.from(counts.sample.split(",")[1] ?? "", "base64"),
      );
    expect(counts.width).toBe(1490);
    expect.soft(counts.generic, "generic mana SVG").toBeGreaterThan(1500);
    expect(counts.blue, "blue mana SVG").toBeGreaterThan(1500);
  });
}
