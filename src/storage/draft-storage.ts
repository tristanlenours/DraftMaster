import { join, resolve } from "node:path";

export interface DraftStoragePaths {
  /** One file per Solo session. */
  readonly soloSessionsDirectory: string;
  /** Shared Salon; private Salons are stored beside it, under `salons/`. */
  readonly multiplayerDraftPath: string;
}

/**
 * Where drafts in progress are written. A server given a workshop folder of its own
 * (`CUBE_WORKSHOP_DIR`, the durable volume in production) keeps them there, so that a
 * redeployment does not erase a draft evening. Otherwise they stay under `data/`.
 */
export function draftStoragePaths(
  projectRoot: string,
  workshopDirectory: string | undefined,
): DraftStoragePaths {
  const base = workshopDirectory ? resolve(workshopDirectory) : resolve(projectRoot, "data");
  return {
    soloSessionsDirectory: join(base, "draft-sessions"),
    multiplayerDraftPath: join(base, "multiplayer-draft", "global.json"),
  };
}
