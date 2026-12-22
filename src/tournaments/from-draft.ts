import type { CubeSnapshot } from "../cubes/validate-snapshot.ts";
import type {
  DeclaredDeckCard,
  TournamentCoordinator,
  TournamentCubeSnapshot,
  TournamentFormat,
  TournamentProjection,
  TournamentResult,
} from "./types.ts";

const MISSING_DECK_NAME = "Deck à compléter";
const MAX_DECK_NAME_LENGTH = 120;

export interface FinishedDraftPlayer {
  readonly displayName: string;
  /** Null while the player has not finalized a deck. */
  readonly deck: {
    readonly name: string;
    readonly cards: readonly Readonly<DeclaredDeckCard>[];
    readonly basicLands: Readonly<Record<string, number>>;
  } | null;
}

export interface FinishedDraft {
  readonly sessionId: string;
  readonly startedAt: string;
  readonly snapshot: Readonly<CubeSnapshot>;
  readonly players: readonly Readonly<FinishedDraftPlayer>[];
}

export interface TournamentFromDraft {
  readonly tournament: Readonly<TournamentProjection>;
  /** Players whose deck still has to be declared. */
  readonly missingDecks: readonly string[];
}

/** Everyone meets everyone up to four players; beyond, three Swiss rounds fit an evening. */
function suggestFormat(playerCount: number): {
  readonly format: TournamentFormat;
  readonly plannedRoundCount: number;
} {
  if (playerCount > 4) return { format: "swiss", plannedRoundCount: 3 };
  if (playerCount === 3) return { format: "round-robin-three", plannedRoundCount: 3 };
  return { format: "round-robin", plannedRoundCount: playerCount - 1 };
}

function playedCube(snapshot: Readonly<CubeSnapshot>, publicName: string): TournamentCubeSnapshot {
  const { source } = snapshot;
  return {
    cubeKey: snapshot.cubeKey,
    cubeName:
      source.provider === "DraftMaster"
        ? `${publicName} · liste physique v${String(source.cubeRevision)}`
        : publicName,
    snapshotId: snapshot.snapshotId,
    canonicalSha256: snapshot.integrity.canonicalSha256,
    payload: snapshot,
  };
}

function hasNoDeck(participant: TournamentProjection["participants"][number]): boolean {
  const { cards = [], basicLands = {} } = participant.deck;
  return cards.length === 0 && Object.values(basicLands).every((count) => count === 0);
}

/**
 * Opens the one tournament of a finished draft. Any of its players may ask, any number of times:
 * the first call registers everyone, later ones only fill in decks finalized since.
 */
export async function createTournamentFromDraft(
  coordinator: TournamentCoordinator,
  draft: Readonly<FinishedDraft>,
): Promise<TournamentResult<TournamentFromDraft>> {
  const cubes = await coordinator.listCubes();
  if (!cubes.ok) return cubes;
  const { cubeKey, source } = draft.snapshot;
  const publicName =
    cubes.value.find((cube) => cube.cubeKey === cubeKey)?.cubeName ?? source.cubeName;
  const date = new Date(draft.startedAt).toLocaleDateString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const requestId = `draft-${draft.sessionId}`;
  const name = `Draft ${publicName} du ${date}`;
  const opened = await coordinator.createTournament({ requestId, name });
  if (!opened.ok) return opened;

  // A repeated request replays the original answer, so the live state is read again.
  const { tournamentId } = opened.value;
  let current = await coordinator.getTournament(tournamentId);
  if (!current.ok) return current;
  if (current.value.cube === null) {
    const configured = await coordinator.execute({
      type: "replace-setup",
      requestId: `${requestId}-setup`,
      tournamentId,
      expectedRevision: current.value.revision,
      name: current.value.name,
      cubeKey,
      playedCube: playedCube(draft.snapshot, publicName),
      ...suggestFormat(draft.players.length),
      participants: draft.players.map(({ displayName, deck }) => ({
        participantId: null,
        displayName,
        deckName: deck?.name.slice(0, MAX_DECK_NAME_LENGTH) ?? MISSING_DECK_NAME,
        deckCards: deck?.cards ?? [],
        basicLands: deck?.basicLands ?? {},
      })),
    });
    const alreadyConfigured =
      !configured.ok &&
      ["REVISION_CONFLICT", "IDEMPOTENCY_CONFLICT"].includes(configured.error.code);
    // Two players asking at once: the other request won, its tournament is the right one.
    current = alreadyConfigured ? await coordinator.getTournament(tournamentId) : configured;
    if (!current.ok) return current;
  }

  const decks = new Map(draft.players.map(({ displayName, deck }) => [displayName, deck]));
  for (const participant of current.value.participants) {
    const deck = decks.get(participant.displayName);
    if (!deck || !hasNoDeck(participant)) continue;
    current = await coordinator.execute({
      type: "update-participant-deck",
      requestId: `${requestId}-deck-${participant.participantId}`,
      tournamentId,
      expectedRevision: current.value.revision,
      participantId: participant.participantId,
      deckName: deck.name.slice(0, MAX_DECK_NAME_LENGTH),
      cards: deck.cards,
      basicLands: deck.basicLands,
    });
    if (!current.ok) return current;
  }

  return {
    ok: true,
    value: {
      tournament: current.value,
      missingDecks: current.value.participants
        .filter(hasNoDeck)
        .map(({ displayName }) => displayName),
    },
  };
}
