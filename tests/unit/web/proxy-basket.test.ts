import { describe, expect, it } from "vitest";
import { restoreBasket, serializeBasket } from "../../../src/web/proxy-basket.js";

const bolt = { oracleId: "bolt", name: "Lightning Bolt" };
const token = { oracleId: "token", name: "Spirit", isToken: true, cubeAnalyses: { heavy: true } };
const print = { oracleId: "bolt", name: "Lightning Bolt", printKey: "print-1", workshopPrint: "1" };

function state() {
  return {
    cube: "titou_tribal",
    projectMode: false,
    projectEntries: new Map<string, unknown>(),
    defaultVariant: "original",
    perCardVariant: new Map([
      ["bolt", "classic"],
      ["elsewhere", "original"],
    ]),
    cardModes: new Map([["token", "raw"]]),
    offsets: { "bolt-1-front": [1, 0] },
    basket: new Map<string, { quantity: number; card?: object }>([
      ["bolt", { quantity: 3 }],
      ["token", { quantity: 1 }],
      ["print-1", { quantity: 2, card: print }],
    ]),
  };
}
const library = new Map<string, object>([
  ["bolt", bolt],
  ["token", token],
]);

describe("print basket storage", () => {
  it("restores quantities, printings, languages and offsets after a reload", () => {
    const saved = serializeBasket(state(), library, new Set(["bolt"]));
    const restored = restoreBasket(saved);
    expect(restored?.basket).toEqual([
      ["bolt", { quantity: 3 }],
      ["token", { quantity: 1 }],
      ["print-1", { quantity: 2, card: print }],
    ]);
    expect(restored?.defaultVariant).toBe("original");
    expect(restored?.variants).toEqual([["bolt", "classic"]]);
    expect(restored?.modes).toEqual([["token", "raw"]]);
    expect(restored?.offsets).toEqual({ "bolt-1-front": [1, 0] });
  });

  it("stores only cards missing from the catalogue, without their analyses", () => {
    const restored = restoreBasket(serializeBasket(state(), library, new Set(["bolt"])));
    expect(restored?.cards).toEqual([{ oracleId: "token", name: "Spirit", isToken: true }]);
  });

  it("restores a shared project with its frozen images", () => {
    const project = { ...state(), projectMode: true };
    project.projectEntries.set("bolt", { name: "Lightning Bolt", classic: { frozen: true } });
    const restored = restoreBasket(serializeBasket(project, library, new Set(["bolt"])));
    expect(restored?.projectMode).toBe(true);
    expect(restored?.cube).toBe("titou_tribal");
    expect(restored?.entries).toEqual([
      ["bolt", { name: "Lightning Bolt", classic: { frozen: true } }],
    ]);
  });

  it("drops invalid rows and rejects unreadable storage", () => {
    for (const raw of [null, "", "{", "[]", '{"version":9}']) expect(restoreBasket(raw)).toBeNull();
    const restored = restoreBasket(
      JSON.stringify({
        version: 1,
        basket: [
          ["ok", { quantity: 2 }],
          ["bad", { quantity: -1 }],
          ["x"],
          ["big", { quantity: 501 }],
        ],
        variants: [["ok", "other"]],
        offsets: { ok: [1], fine: [2, 3] },
      }),
    );
    expect(restored?.basket).toEqual([["ok", { quantity: 2 }]]);
    expect(restored?.variants).toEqual([]);
    expect(restored?.offsets).toEqual({ fine: [2, 3] });
  });
});
