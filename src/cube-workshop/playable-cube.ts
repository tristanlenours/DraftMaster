import type { CoachContext } from "../cubes/coach-context.ts";
import type { CubeSnapshot } from "../cubes/validate-snapshot.ts";
import { Conflict, type createWorkshopStore } from "./store.ts";
import { contextWithSnapshot, practiceContext, trainingSnapshot } from "./training.ts";
import { InvalidChange } from "./workshop.ts";

export type PlayableList =
  | { readonly kind: "physical"; readonly revision: number; readonly cardCount: number }
  | {
      readonly kind: "published";
      readonly cardCount: number;
      /** Why the edited physical list is not played, or null when it was never edited. */
      readonly reason: string | null;
    };

export interface PlayableCube {
  readonly list: PlayableList;
  readonly snapshot: Readonly<CubeSnapshot>;
}

export interface PlayableCubes {
  /** The list a new group draft of this cube plays right now. */
  resolve(cubeKey: string): Promise<PlayableCube>;
  /** The coaching data of a list already being played, whatever became of the cube since. */
  contextFor(cubeKey: string, played: Readonly<CubeSnapshot>): Promise<Readonly<CoachContext>>;
}

const MAX_CACHED_CONTEXTS = 8;

export function createPlayableCubes(dependencies: {
  readonly workshop: Pick<ReturnType<typeof createWorkshopStore>, "load">;
  readonly loadContext: (cubeKey: string) => Promise<Readonly<CoachContext>>;
}): PlayableCubes {
  const contexts = new Map<string, Readonly<CoachContext>>();

  function remember(context: Readonly<CoachContext>): void {
    contexts.set(context.snapshotId, context);
    const oldest = contexts.keys().next().value;
    if (contexts.size > MAX_CACHED_CONTEXTS && oldest !== undefined) contexts.delete(oldest);
  }

  async function physicalList(
    cubeKey: string,
    base: Readonly<CoachContext>,
  ): Promise<PlayableCube | { readonly reason: string | null }> {
    try {
      const current = await dependencies.workshop.load(cubeKey);
      if (!current.revision) return { reason: null };
      const context = practiceContext(base, trainingSnapshot(cubeKey, current));
      remember(context);
      return {
        list: { kind: "physical", revision: current.revision, cardCount: current.cards.length },
        snapshot: context.snapshot,
      };
    } catch (error) {
      // An unusable physical list must not close the table: the published one is played, and said so.
      return {
        reason:
          error instanceof InvalidChange || error instanceof Conflict
            ? error.message
            : "La liste physique est illisible.",
      };
    }
  }

  return {
    async resolve(cubeKey) {
      const base = await dependencies.loadContext(cubeKey);
      const physical = await physicalList(cubeKey, base);
      if ("snapshot" in physical) return physical;
      return {
        list: {
          kind: "published",
          cardCount: base.snapshot.cards.length,
          reason: physical.reason,
        },
        snapshot: base.snapshot,
      };
    },
    async contextFor(cubeKey, played) {
      const base = await dependencies.loadContext(cubeKey);
      if (base.snapshotId === played.snapshotId) return base;
      const cached = contexts.get(played.snapshotId);
      if (cached?.cubeKey === cubeKey) return cached;
      const context = contextWithSnapshot(base, played);
      remember(context);
      return context;
    },
  };
}
