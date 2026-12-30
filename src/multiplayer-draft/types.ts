import type { JevDecisionModel } from "../coach-advice/coach-language-model.ts";
import type { CardInstance, CubeSnapshot } from "../cubes/validate-snapshot.ts";
import type { CoachContext } from "../cubes/coach-context.ts";
import type { DraftEvent } from "../draft/index.ts";
import type { CardEvaluationInput, DeckEvaluation } from "../domain/coaching/types.ts";
import type {
  FinalDeckBasicLands,
  FinalDeckCoach,
  FinalDeckRecommendation,
} from "../coach-advice/final-deck-coach.ts";
import type { MtgaExportCard, MtgaExportResult } from "./mtga-export.ts";

export type MultiplayerResult<T> =
  | { readonly ok: true; readonly value: Readonly<T> }
  | { readonly ok: false; readonly error: MultiplayerDraftError };

export type MultiplayerDraftErrorCode =
  | "INVALID_INPUT"
  | "IDEMPOTENCY_CONFLICT"
  | "CUBE_LOCKED"
  | "CARD_NOT_IN_BOOSTER"
  | "DECK_NOT_READY"
  | "INVALID_DECK"
  | "INVALID_RESUME_TOKEN"
  | "LOBBY_BUSY"
  | "LOBBY_FULL"
  | "NAME_TAKEN"
  | "NOT_ENOUGH_PLAYERS"
  | "PICK_ALREADY_COMMITTED"
  | "REVISION_CONFLICT"
  | "SALON_NOT_FOUND"
  | "SEAT_HELD_BY_BOT"
  | "SEAT_NOT_ABSENT"
  | "SESSION_ABANDONED"
  | "STORE_UNAVAILABLE";

export interface MultiplayerDraftError {
  readonly code: MultiplayerDraftErrorCode;
  readonly message: string;
  readonly details: Readonly<Record<string, unknown>>;
}

export type MultiplayerSeatId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface PublicParticipantView {
  readonly participantId: string;
  readonly displayName: string;
  readonly seatId: MultiplayerSeatId;
  readonly ready: boolean;
  readonly presence: "connected" | "disconnected";
}

export interface PublicHumanSeatView {
  readonly seatId: MultiplayerSeatId;
  readonly kind: "human";
  readonly participantId: string;
  readonly displayName: string;
  readonly ready: boolean;
  readonly presence: "connected" | "disconnected";
}

export interface PublicBotSeatView {
  readonly seatId: MultiplayerSeatId;
  readonly kind: "bot";
  readonly botId: string;
  readonly policyId: string;
  readonly policyVersion: string;
  readonly displayName: string;
  readonly ready: null;
  readonly presence: null;
}

export type PublicSeatView = PublicBotSeatView | PublicHumanSeatView;

export interface PublicLobbyView {
  /** "global" for the shared Salon, a random identifier for a private one. */
  readonly lobbyId: string;
  readonly generation: number;
  readonly revision: number;
  readonly status: "open" | "drafting";
  readonly cubeKey: string | null;
  readonly cubeLocked: boolean;
  /** Seconds given for each pick; absent without a clock. */
  readonly pickSeconds?: number;
  readonly activeSessionId: string | null;
  readonly participants: readonly Readonly<PublicParticipantView>[];
  readonly seats: readonly (Readonly<PublicSeatView> | null)[];
}

export interface MultiplayerEventBase {
  readonly schemaVersion: 1;
  readonly sequence: number;
  readonly revision: number;
  readonly scopeId: string;
  readonly requestId: string;
  readonly occurredAt: string;
}

export interface LobbyOpenedEvent extends MultiplayerEventBase {
  readonly type: "LobbyOpened";
  readonly generation: number;
  readonly cubeKey: string;
  readonly pickSeconds?: number;
}

export interface ParticipantJoinedEvent extends MultiplayerEventBase {
  readonly type: "ParticipantJoined";
  readonly participantId: string;
  readonly displayName: string;
  readonly normalizedName: string;
  readonly resumeTokenHash: string;
  readonly seatId: MultiplayerSeatId;
}

export interface CubeChangedEvent extends MultiplayerEventBase {
  readonly type: "CubeChanged";
  readonly cubeKey: string;
  /** Absent when the clock is unchanged, null when it is removed. */
  readonly pickSeconds?: number | null;
  readonly participantId: string;
}

export interface CubeLockedEvent extends MultiplayerEventBase {
  readonly type: "CubeLocked";
}

export interface ParticipantLeftEvent extends MultiplayerEventBase {
  readonly type: "ParticipantLeft";
  readonly participantId: string;
}

export interface LobbyEmptiedEvent extends MultiplayerEventBase {
  readonly type: "LobbyEmptied";
}

export interface ReadyChangedEvent extends MultiplayerEventBase {
  readonly type: "ReadyChanged";
  readonly participantId: string;
  readonly ready: boolean;
}

export interface MultiplayerSessionStartedEvent extends MultiplayerEventBase {
  readonly type: "DraftStarted";
  readonly sessionId: string;
  readonly botSeats: readonly Readonly<PublicBotSeatView>[];
}

export interface HumanPickSubmittedEvent extends MultiplayerEventBase {
  readonly type: "HumanPickSubmitted";
  readonly participantId: string;
  readonly cardInstanceId: string;
  readonly packNumber: number;
  readonly pickNumber: number;
}

export interface MultiplayerDraftRoundCommittedEvent extends MultiplayerEventBase {
  readonly type: "DraftRoundCommitted";
  readonly packNumber: number;
  readonly pickNumber: number;
  readonly draftRevision: number;
  /** Players whose card was picked for them this round. */
  readonly automaticPicks?: readonly string[];
  /** Seats whose card was chosen by JEV; the other bots followed their own policy. */
  readonly jevSeats?: readonly MultiplayerSeatId[];
}

export interface SeatHandedToBotEvent extends MultiplayerEventBase {
  readonly type: "SeatHandedToBot";
  readonly sessionId: string;
  readonly participantId: string;
  readonly reason: "absence" | "timeout";
}

export interface SeatReclaimedEvent extends MultiplayerEventBase {
  readonly type: "SeatReclaimed";
  readonly sessionId: string;
  readonly participantId: string;
}

export interface MultiplayerDraftCompletedEvent extends MultiplayerEventBase {
  readonly type: "DraftCompleted";
  readonly sessionId: string;
}

export interface MultiplayerSessionAbandonedEvent extends MultiplayerEventBase {
  readonly type: "SessionAbandoned";
  readonly sessionId: string;
  readonly participantId: string;
}

export interface DeckRecommendationUpdatedEvent extends MultiplayerEventBase {
  readonly type: "DeckRecommendationUpdated";
  readonly sessionId: string;
  readonly participantId: string;
}

export interface DeckSelectionUpdatedEvent extends MultiplayerEventBase {
  readonly type: "DeckSelectionUpdated";
  readonly sessionId: string;
  readonly participantId: string;
  readonly finalized: boolean;
}

export type MultiplayerEvent =
  | CubeChangedEvent
  | CubeLockedEvent
  | DeckRecommendationUpdatedEvent
  | DeckSelectionUpdatedEvent
  | LobbyEmptiedEvent
  | LobbyOpenedEvent
  | MultiplayerSessionStartedEvent
  | HumanPickSubmittedEvent
  | MultiplayerDraftRoundCommittedEvent
  | MultiplayerDraftCompletedEvent
  | MultiplayerSessionAbandonedEvent
  | ParticipantJoinedEvent
  | ParticipantLeftEvent
  | ReadyChangedEvent
  | SeatHandedToBotEvent
  | SeatReclaimedEvent;

export interface PersistedMultiplayerState {
  readonly lobby: Readonly<PublicLobbyView>;
  readonly events: readonly Readonly<MultiplayerEvent>[];
  readonly session?: Readonly<PersistedMultiplayerSession> | null;
  readonly sessions?: Readonly<Record<string, Readonly<PersistedMultiplayerSession>>>;
}

export interface PersistedMultiplayerSession {
  readonly sessionId: string;
  readonly lobbyGeneration: number;
  readonly revision: number;
  readonly status: "drafting" | "deckbuilding" | "abandoned";
  readonly cubeKey: string;
  readonly snapshotId: string;
  readonly snapshotSha256: string;
  readonly seed: number;
  readonly engineVersion: string;
  readonly seatAssignments: readonly Readonly<PublicSeatView>[];
  readonly draftEvents: readonly Readonly<DraftEvent>[];
  readonly pendingRound: Readonly<PendingRound> | null;
  readonly deckWorkspaces?: Readonly<Record<string, Readonly<DeckWorkspace>>>;
  readonly startedAt: string;
  readonly pickSeconds?: number;
  readonly roundStartedAt?: string;
  /** Rounds missed in a row, by participant. */
  readonly missedRounds?: Readonly<Record<string, number>>;
  /** Participants whose seat the stand-in bot currently plays. */
  readonly seatsHeldByBot?: readonly string[];
}

export interface DeckWorkspace {
  readonly participantId: string;
  readonly sessionId: string;
  readonly revision: number;
  readonly status: "editing" | "finalized";
  readonly poolCardInstanceIds: readonly string[];
  readonly maindeckCardInstanceIds: readonly string[];
  readonly basicLands: FinalDeckBasicLands;
  readonly sideboardCardInstanceIds: readonly string[];
  readonly recommendation: FinalDeckRecommendation | null;
  readonly evaluation: DeckEvaluation;
}

export interface RecommendedDeckWorkspace extends DeckWorkspace {
  readonly recommendation: FinalDeckRecommendation;
}

export interface PendingRound {
  readonly packNumber: number;
  readonly pickNumber: number;
  readonly expectedDraftRevision: number;
  readonly humanPicks: Readonly<Record<string, string>>;
}

export interface MultiplayerStoreCommit {
  readonly expectedRevision: number;
  readonly requestId: string;
  readonly requestFingerprint: string;
  readonly participantId: string | null;
  readonly appendedEvents: readonly Readonly<MultiplayerEvent>[];
  readonly nextState: Readonly<PersistedMultiplayerState>;
}

export interface MultiplayerDraftStore {
  load(): Promise<Readonly<PersistedMultiplayerState> | null>;
  commit(
    command: Readonly<MultiplayerStoreCommit>,
  ): Promise<MultiplayerResult<Readonly<PersistedMultiplayerState>>>;
}

export interface MultiplayerDraftCoordinatorDependencies {
  /** Chooses for the bots; absent means their deterministic policies only. */
  readonly botModel?: JevDecisionModel | undefined;
  readonly store: MultiplayerDraftStore;
  /** Defaults to the shared Salon. */
  readonly salonId?: string;
  readonly now: () => string;
  readonly createId: () => string;
  readonly createResumeToken: (requestId: string) => string;
  readonly createSessionId?: () => string;
  readonly createSeed?: () => number;
  readonly loadSnapshot?: (cubeKey: string) => Promise<Readonly<CubeSnapshot>>;
  /** Coaching data of the exact list a Session plays, which outlives later cube changes. */
  readonly loadCoachContext?: (
    cubeKey: string,
    played: Readonly<CubeSnapshot>,
  ) => Promise<Readonly<CoachContext>>;
  readonly loadCardPool?: (
    cubeKey: string,
    cards: readonly Readonly<CardInstance>[],
  ) => Promise<readonly CardEvaluationInput[]>;
  readonly finalDeckCoach?: FinalDeckCoach;
  readonly loadMtgaPool?: (
    cubeKey: string,
    cards: readonly Readonly<CardInstance>[],
  ) => Promise<readonly MtgaExportCard[]>;
}

export interface JoinLobbyCommand {
  readonly requestId: string;
  readonly expectedRevision: number;
  readonly playerName: string;
  readonly cubeKey?: string;
  readonly pickSeconds?: number;
}

export interface JoinLobbyResult {
  readonly participantId: string;
  readonly resumeToken: string;
  readonly state: Readonly<PublicLobbyView>;
}

export interface ChangeCubeCommand {
  readonly requestId: string;
  readonly expectedRevision: number;
  readonly resumeToken: string;
  readonly cubeKey: string;
  /** Leave out to keep the current clock; null removes it. */
  readonly pickSeconds?: number | null;
}

export interface LeaveLobbyCommand {
  readonly requestId: string;
  readonly expectedRevision: number;
  readonly resumeToken: string;
}

export interface SetReadyCommand {
  readonly requestId: string;
  readonly expectedRevision: number;
  readonly resumeToken: string;
  readonly ready: boolean;
}

export interface SubmitMultiplayerPickCommand {
  readonly requestId: string;
  readonly expectedRevision: number;
  readonly resumeToken: string;
  readonly packNumber: number;
  readonly pickNumber: number;
  readonly cardInstanceId: string;
}

export interface HandOverSeatCommand {
  readonly requestId: string;
  readonly expectedRevision: number;
  readonly resumeToken: string;
  /** The absent player whose seat goes to the stand-in bot. */
  readonly participantId: string;
}

export interface ReclaimSeatCommand {
  readonly requestId: string;
  readonly expectedRevision: number;
  readonly resumeToken: string;
}

export interface AbandonMultiplayerSessionCommand {
  readonly requestId: string;
  readonly expectedRevision: number;
  readonly resumeToken: string;
  readonly confirmed: boolean;
}

export interface RecommendMultiplayerDeckCommand {
  readonly requestId: string;
  readonly expectedRevision: number;
  readonly resumeToken: string;
}

export interface FinalizeMultiplayerDeckCommand {
  readonly requestId: string;
  readonly expectedRevision: number;
  readonly resumeToken: string;
  readonly maindeckCardInstanceIds: readonly string[];
  readonly basicLands: FinalDeckBasicLands;
  readonly finalize: boolean;
  readonly landCountRationale?: string | undefined;
}

export interface PlayerDraftView {
  readonly revision: number;
  readonly sessionId: string;
  readonly status: "drafting" | "deckbuilding" | "abandoned";
  readonly participantId: string;
  readonly seatId: MultiplayerSeatId;
  readonly packNumber: number;
  readonly pickNumber: number;
  readonly currentBooster: readonly Readonly<CardInstance>[];
  readonly pool: readonly Readonly<CardInstance>[];
  readonly pickSubmitted: boolean;
  readonly waitingFor: readonly string[];
  readonly pickSeconds?: number;
  readonly remainingMs?: number;
  /** The stand-in bot plays this player's seat until they reclaim it. */
  readonly heldByBot: boolean;
  readonly seatsHeldByBot: readonly string[];
  /** Players the table waits for and who can be replaced now. */
  readonly absentees: readonly Readonly<{ participantId: string; displayName: string }>[];
  readonly deckWorkspace?: Readonly<DeckWorkspace> | undefined;
  /** Revision of the physical list being drafted; absent for the published list. */
  readonly workshopRevision?: number;
}

export interface DraftRosterCard {
  readonly oracleId: string;
  readonly name: string;
  readonly count: number;
}

export interface DraftRosterPlayer {
  readonly displayName: string;
  /** Null until the player has finalized a deck; an unfinished list stays private. */
  readonly deck: {
    readonly name: string;
    readonly cards: readonly DraftRosterCard[];
    readonly basicLands: FinalDeckBasicLands;
  } | null;
}

/** What a tournament needs from a finished draft. */
export interface DraftRoster {
  readonly sessionId: string;
  readonly startedAt: string;
  readonly snapshot: Readonly<CubeSnapshot>;
  readonly players: readonly DraftRosterPlayer[];
}

export interface MultiplayerDraftCoordinator {
  getLobby(): Promise<MultiplayerResult<PublicLobbyView>>;
  join(command: Readonly<JoinLobbyCommand>): Promise<MultiplayerResult<JoinLobbyResult>>;
  changeCube(command: Readonly<ChangeCubeCommand>): Promise<MultiplayerResult<PublicLobbyView>>;
  leave(command: Readonly<LeaveLobbyCommand>): Promise<MultiplayerResult<PublicLobbyView>>;
  setReady(command: Readonly<SetReadyCommand>): Promise<MultiplayerResult<PublicLobbyView>>;
  getPlayerState(resumeToken: string): Promise<MultiplayerResult<PlayerDraftView>>;
  submitPick(
    command: Readonly<SubmitMultiplayerPickCommand>,
  ): Promise<MultiplayerResult<PlayerDraftView>>;
  handOverSeat(command: Readonly<HandOverSeatCommand>): Promise<MultiplayerResult<PlayerDraftView>>;
  reclaimSeat(command: Readonly<ReclaimSeatCommand>): Promise<MultiplayerResult<PlayerDraftView>>;
  abandon(
    command: Readonly<AbandonMultiplayerSessionCommand>,
  ): Promise<MultiplayerResult<PublicLobbyView>>;
  recommendDeck(
    command: Readonly<RecommendMultiplayerDeckCommand>,
  ): Promise<MultiplayerResult<RecommendedDeckWorkspace>>;
  finalizeDeck(
    command: Readonly<FinalizeMultiplayerDeckCommand>,
  ): Promise<MultiplayerResult<DeckWorkspace>>;
  getDeckExport(resumeToken: string): Promise<MultiplayerResult<MtgaExportResult>>;
  getDraftRoster(resumeToken: string): Promise<MultiplayerResult<DraftRoster>>;
}

export interface OpenSalonCommand {
  readonly requestId: string;
  readonly playerName: string;
  readonly cubeKey: string;
  readonly pickSeconds?: number;
}

export interface JoinSalonCommand extends JoinLobbyCommand {
  readonly salonId?: string;
}

/** Every Salon behind one interface: a resume token alone leads back to its Salon. */
export interface DraftSalons extends MultiplayerDraftCoordinator {
  getLobby(salonId?: string): Promise<MultiplayerResult<PublicLobbyView>>;
  join(command: Readonly<JoinSalonCommand>): Promise<MultiplayerResult<JoinLobbyResult>>;
  openSalon(command: Readonly<OpenSalonCommand>): Promise<MultiplayerResult<JoinLobbyResult>>;
}

export interface DraftSalonsDependencies extends Omit<
  MultiplayerDraftCoordinatorDependencies,
  "salonId" | "store"
> {
  readonly openStore: (salonId: string) => MultiplayerDraftStore;
  /** Must return the same 16 hexadecimal characters for the same request. */
  readonly createSalonId: (requestId: string) => string;
}
