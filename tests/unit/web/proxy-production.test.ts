import { rankPrints } from "../../../src/web/proxy-quality.js";
import { expect, it } from "vitest";
import { computeSheetLayout, paginatePrintSlots } from "../../../src/web/proxy-print-layout.js";

it("ranks measured detail and language without treating enlarged files as native", () => {
  const cards = [
    { id: "upscaled", dpi: 1200, native: 150, detail: 4, shared: true },
    { id: "en", native: 600, detail: 75 },
    { id: "fr", native: 600, detail: 75, french: true },
    { id: "blur", native: 600, detail: 3, french: true },
  ];
  expect(rankPrints(cards).map((c) => c.id)).toEqual(["fr", "en", "blur", "upscaled"]);
  expect(cards[0]?.id).toBe("upscaled");
});
it("reserves printer margins and keeps blank backs between duplex sheets", () => {
  const layout = computeSheetLayout({ autoFit: true, marginMm: 12 });
  expect(layout.columns).toBe(2);
  expect(layout.marginXMm).toBe(42);
  const pages = paginatePrintSlots([{ face: "front" }, { face: "front" }, { face: "back" }], {
    columns: 1,
    perPage: 1,
    duplex: true,
  });
  expect(pages.map((p) => p.side)).toEqual(["front", "back", "front", "back"]);
  expect(pages[1]?.cells).toEqual([null]);
});
