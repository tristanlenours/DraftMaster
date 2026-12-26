import { describe, expect, it } from "vitest";
import { typeColumns } from "../../../src/web/type-columns.js";

const white = [
  { title: "Créatures", count: 41 },
  { title: "Planeswalkers", count: 2 },
  { title: "Éphémères", count: 8 },
  { title: "Rituels", count: 7 },
  { title: "Artefacts", count: 1 },
  { title: "Enchantements", count: 6 },
];

describe("typeColumns", () => {
  it("gives every type its own column when they all fit", () => {
    const small = white.slice(1);
    expect(typeColumns(small, 9)).toEqual(small.map(({ title }) => ({ titles: [title], span: 1 })));
  });

  it("spreads the crowded type over the spare tracks", () => {
    const layout = typeColumns(white, 9);
    expect(layout).toHaveLength(6);
    expect(layout[0]).toEqual({ titles: ["Créatures"], span: 4 });
  });

  it("stacks the smallest types when room is short", () => {
    const layout = typeColumns(white, 6);
    expect(layout[0]?.titles).toEqual(["Créatures"]);
    expect(layout[0]?.span).toBeGreaterThan(1);
    expect(layout.some(({ titles }) => titles.includes("Artefacts") && titles.length > 1)).toBe(
      true,
    );
  });

  it("falls back to a single stack in reading order on a phone", () => {
    expect(typeColumns(white, 1)).toEqual([{ titles: white.map(({ title }) => title), span: 1 }]);
  });

  it("never loses a type nor overflows the tracks", () => {
    for (let tracks = 1; tracks <= 14; tracks++) {
      for (let size = 0; size <= white.length; size++) {
        const layout = typeColumns(white.slice(0, size), tracks);
        expect(layout.flatMap(({ titles }) => titles).sort()).toEqual(
          white
            .slice(0, size)
            .map(({ title }) => title)
            .sort(),
        );
        expect(layout.reduce((sum, { span }) => sum + span, 0)).toBeLessThanOrEqual(tracks);
      }
    }
  });
});
