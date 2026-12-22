import { createWorkshopStore } from "../../src/cube-workshop/store.ts";
import type { CardInstance } from "../../src/cubes/validate-snapshot.ts";

/** Drives a two-player evening through the public HTTP API. */
export const EVENING_CUBE = "titou_tribal";

interface CallOptions {
  readonly method?: string;
  readonly token?: string;
  readonly body?: object;
}

interface PlayerState {
  readonly state: {
    readonly revision: number;
    readonly packNumber: number;
    readonly pickNumber: number;
    readonly workshopRevision?: number;
    readonly currentBooster: readonly CardInstance[];
  };
}

interface Workspace {
  readonly workspace: {
    readonly maindeckCardInstanceIds: readonly string[];
    readonly basicLands: object;
  };
}

export function createEveningClient(base: string) {
  let requestCount = 0;

  async function call<T>(path: string, options: CallOptions = {}): Promise<T> {
    const response = await fetch(base + path, {
      method: options.method ?? (options.body ? "POST" : "GET"),
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": `request-${String(++requestCount)}`,
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    });
    const payload = (await response.json()) as T & { ok: boolean; error?: unknown };
    if (!payload.ok) throw new Error(`${path}: ${JSON.stringify(payload.error)}`);
    return payload;
  }

  async function startDraft(players: readonly string[]) {
    const seats: { participantId: string; resumeToken: string }[] = [];
    for (const [index, playerName] of players.entries()) {
      const cube = index === 0 ? { cubeKey: EVENING_CUBE } : {};
      seats.push(
        await call("/api/multiplayer/lobby/join", {
          body: { playerName, expectedRevision: index, ...cube },
        }),
      );
    }
    for (const [index, { resumeToken }] of seats.entries()) {
      await call("/api/multiplayer/ready", {
        token: resumeToken,
        body: { ready: true, expectedRevision: players.length + index },
      });
    }
    return seats;
  }

  async function draftEverything(
    tokens: readonly string[],
    inspect?: (state: PlayerState["state"], card: CardInstance) => void,
  ) {
    for (let pick = 0; pick < 45; pick += 1) {
      for (const token of tokens) {
        const { state } = await call<PlayerState>("/api/multiplayer/state", { token });
        const card = state.currentBooster[0];
        if (!card) throw new Error("Booster vide.");
        inspect?.(state, card);
        await call("/api/multiplayer/pick", {
          token,
          body: {
            cardInstanceId: card.instanceId,
            expectedRevision: state.revision,
            packNumber: state.packNumber,
            pickNumber: state.pickNumber,
          },
        });
      }
    }
  }

  async function finalizeDeck(token: string) {
    const { state } = await call<PlayerState>("/api/multiplayer/state", { token });
    const { workspace } = await call<Workspace>("/api/multiplayer/deck/recommend", {
      token,
      body: { expectedRevision: state.revision },
    });
    await call("/api/multiplayer/deck", {
      method: "PUT",
      token,
      body: {
        expectedRevision: state.revision + 1,
        maindeckCardInstanceIds: workspace.maindeckCardInstanceIds,
        basicLands: workspace.basicLands,
        finalize: true,
        landCountRationale: "Liste du Coach",
      },
    });
  }

  return { call, startDraft, draftEverything, finalizeDeck };
}

/** Publishes a first physical revision of the cube and returns its cards. */
export async function editPhysicalList(directory: string, size: number) {
  const workshop = createWorkshopStore(process.cwd(), directory);
  const list = await workshop.load(EVENING_CUBE);
  const cards = list.cards.slice(0, size);
  await workshop.save(EVENING_CUBE, list.base, 0, { action: "import", cards });
  return { workshop, base: list.base, cards };
}
