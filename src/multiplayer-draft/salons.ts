import { createMultiplayerDraftCoordinator } from "./coordinator.ts";
import type {
  DraftSalons,
  DraftSalonsDependencies,
  MultiplayerDraftCoordinator,
  MultiplayerResult,
} from "./types.ts";

const SHARED_SALON_ID = "global";
/** Also the only identifiers that may reach the file system. */
const PRIVATE_SALON_ID = /^[0-9a-f]{16}$/u;

const SALON_NOT_FOUND = {
  ok: false,
  error: {
    code: "SALON_NOT_FOUND",
    message: "Ce Salon n'existe pas. Verifiez le lien d'invitation.",
    details: {},
  },
} as const;

const INVALID_RESUME_TOKEN = {
  ok: false,
  error: {
    code: "INVALID_RESUME_TOKEN",
    message: "L'Acces de reprise est invalide.",
    details: {},
  },
} as const;

const STORE_UNAVAILABLE = {
  ok: false,
  error: {
    code: "STORE_UNAVAILABLE",
    message: "Le Salon de draft est momentanement indisponible.",
    details: {},
  },
} as const;

export function createDraftSalons(dependencies: Readonly<DraftSalonsDependencies>): DraftSalons {
  const { openStore, createSalonId, ...shared } = dependencies;
  // One coordinator per Salon: it remembers who gave a sign of life.
  const coordinators = new Map<string, MultiplayerDraftCoordinator>();

  function coordinate(salonId: string): MultiplayerDraftCoordinator {
    const known = coordinators.get(salonId);
    if (known) return known;
    const coordinator = createMultiplayerDraftCoordinator({
      ...shared,
      salonId,
      store: openStore(salonId),
      // The token of a private Salon names it, so that it is enough to come back.
      createResumeToken: (requestId) =>
        salonId === SHARED_SALON_ID
          ? shared.createResumeToken(requestId)
          : `${salonId}.${shared.createResumeToken(requestId)}`,
    });
    coordinators.set(salonId, coordinator);
    return coordinator;
  }

  async function find(salonId: string): Promise<MultiplayerDraftCoordinator | null> {
    if (salonId === SHARED_SALON_ID || coordinators.has(salonId)) return coordinate(salonId);
    if (!PRIVATE_SALON_ID.test(salonId)) return null;
    return (await openStore(salonId).load()) === null ? null : coordinate(salonId);
  }

  async function inSalon<T>(
    salonId: string,
    missing: MultiplayerResult<never>,
    action: (coordinator: MultiplayerDraftCoordinator) => Promise<MultiplayerResult<T>>,
  ): Promise<MultiplayerResult<T>> {
    let coordinator: MultiplayerDraftCoordinator | null;
    try {
      coordinator = await find(salonId);
    } catch {
      return STORE_UNAVAILABLE;
    }
    return coordinator ? action(coordinator) : missing;
  }

  function withToken<T>(
    resumeToken: string,
    action: (coordinator: MultiplayerDraftCoordinator) => Promise<MultiplayerResult<T>>,
  ): Promise<MultiplayerResult<T>> {
    const separator = resumeToken.indexOf(".");
    const salonId = separator < 0 ? SHARED_SALON_ID : resumeToken.slice(0, separator);
    return inSalon(salonId, INVALID_RESUME_TOKEN, action);
  }

  return {
    getLobby: (salonId = SHARED_SALON_ID) =>
      inSalon(salonId, SALON_NOT_FOUND, (salon) => salon.getLobby()),
    join: ({ salonId = SHARED_SALON_ID, ...command }) =>
      inSalon(salonId, SALON_NOT_FOUND, (salon) => salon.join(command)),
    openSalon: async (command) => {
      const salonId = createSalonId(command.requestId);
      if (!PRIVATE_SALON_ID.test(salonId)) throw new Error("INVALID_SALON_ID");
      const opened = await coordinate(salonId).join({ ...command, expectedRevision: 0 });
      // A refused opening leaves nothing behind, not even an empty Salon.
      if (!opened.ok) coordinators.delete(salonId);
      return opened;
    },
    changeCube: (command) => withToken(command.resumeToken, (salon) => salon.changeCube(command)),
    leave: (command) => withToken(command.resumeToken, (salon) => salon.leave(command)),
    setReady: (command) => withToken(command.resumeToken, (salon) => salon.setReady(command)),
    getPlayerState: (token) => withToken(token, (salon) => salon.getPlayerState(token)),
    submitPick: (command) => withToken(command.resumeToken, (salon) => salon.submitPick(command)),
    handOverSeat: (command) =>
      withToken(command.resumeToken, (salon) => salon.handOverSeat(command)),
    reclaimSeat: (command) => withToken(command.resumeToken, (salon) => salon.reclaimSeat(command)),
    abandon: (command) => withToken(command.resumeToken, (salon) => salon.abandon(command)),
    recommendDeck: (command) =>
      withToken(command.resumeToken, (salon) => salon.recommendDeck(command)),
    finalizeDeck: (command) =>
      withToken(command.resumeToken, (salon) => salon.finalizeDeck(command)),
    getDeckExport: (token) => withToken(token, (salon) => salon.getDeckExport(token)),
    getDraftRoster: (token) => withToken(token, (salon) => salon.getDraftRoster(token)),
  };
}
