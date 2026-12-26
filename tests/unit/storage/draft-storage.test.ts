import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { draftStoragePaths } from "../../../src/storage/draft-storage.ts";

const ROOT = resolve("project");

describe("emplacement des drafts en cours", () => {
  it.each([undefined, ""])("reste sous data/ sans dossier d'atelier (%j)", (directory) => {
    expect(draftStoragePaths(ROOT, directory)).toEqual({
      soloSessionsDirectory: join(ROOT, "data", "draft-sessions"),
      multiplayerDraftPath: join(ROOT, "data", "multiplayer-draft", "global.json"),
    });
  });

  it("suit le dossier d'atelier quand il est configuré", () => {
    const volume = resolve("volume", "cube-workshop");
    expect(draftStoragePaths(ROOT, volume)).toEqual({
      soloSessionsDirectory: join(volume, "draft-sessions"),
      multiplayerDraftPath: join(volume, "multiplayer-draft", "global.json"),
    });
  });
});
