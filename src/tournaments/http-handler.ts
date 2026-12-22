import type { IncomingMessage, ServerResponse } from "node:http";

import {
  createDeckPhotoRecognizer,
  type DeckPhotoRecognizer,
} from "../deck-photos/deck-photo-recognition.ts";
import { createTournamentFromDraft, type FinishedDraft } from "./from-draft.ts";
import { previewTournamentMtgaDeck } from "./mtga-deck-import.ts";
import { observeTournamentResult } from "./observability.ts";
import type { TournamentObservability } from "./observability.ts";
import type {
  DeclaredDeckCard,
  SetupParticipantInput,
  TournamentCoordinator,
  TournamentResult,
} from "./types.ts";

export interface TournamentHttpHandlerDependencies {
  readonly coordinator: TournamentCoordinator;
  readonly observability?: TournamentObservability;
  readonly nowMs?: () => number;
  readonly deckRecognizer?: DeckPhotoRecognizer;
  readonly loadCubeSnapshot?: (cubeKey: string) => Promise<readonly string[]>;
  /** The finished draft of the player holding this resume token. */
  readonly loadFinishedDraft?: (resumeToken: string) => Promise<FinishedDraftResult>;
}

type FinishedDraftResult =
  | { readonly ok: true; readonly value: Readonly<FinishedDraft> }
  | {
      readonly ok: false;
      readonly error: {
        readonly code: string;
        readonly message: string;
        readonly details: Readonly<Record<string, unknown>>;
      };
    };

/** The draft module has its own error codes; keep its message under a tournament code. */
function toTournamentResult(result: FinishedDraftResult): TournamentResult<FinishedDraft> {
  if (result.ok) return result;
  const { code, message, details } = result.error;
  return {
    ok: false,
    error: {
      code:
        code === "STORE_UNAVAILABLE"
          ? "STORE_UNAVAILABLE"
          : code === "DECK_NOT_READY"
            ? "INVALID_STATE"
            : "INVALID_INPUT",
      message,
      details,
    },
  };
}

export type TournamentHttpHandler = (
  request: IncomingMessage,
  response: ServerResponse,
) => Promise<boolean>;

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
}

function sendResult<T>(
  response: ServerResponse,
  result: TournamentResult<T>,
  project: (value: Readonly<T>) => Readonly<Record<string, unknown>>,
  successStatus = 200,
): void {
  if (result.ok) {
    sendJson(response, successStatus, { ok: true, ...project(result.value) });
    return;
  }
  const status =
    result.error.code === "STORE_UNAVAILABLE"
      ? 503
      : result.error.code === "TOURNAMENT_NOT_FOUND"
        ? 404
        : result.error.code === "INVALID_INPUT" ||
            result.error.code === "INVALID_CUBE" ||
            result.error.code === "INVALID_PARTICIPANT_COUNT" ||
            result.error.code === "NAME_TAKEN"
          ? 400
          : 409;
  sendJson(response, status, { ok: false, error: result.error });
}

async function readJsonBody(request: IncomingMessage, maxSize = 64 * 1024): Promise<unknown> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > maxSize) throw new Error("REQUEST_TOO_LARGE");
    chunks.push(Uint8Array.from(buffer));
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function getHeader(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCompleteJpegRegion(region: Buffer): boolean {
  if (
    region.length < 100 ||
    region[0] !== 0xff ||
    region[1] !== 0xd8 ||
    region[region.length - 2] !== 0xff ||
    region[region.length - 1] !== 0xd9
  )
    return false;
  let offset = 2;
  let hasFrame = false;
  while (offset < region.length - 2) {
    if (region[offset] !== 0xff) return false;
    while (region[offset] === 0xff) offset++;
    const marker = region[offset++];
    if (marker === undefined || marker === 0x00 || marker === 0xd8 || marker === 0xd9) return false;
    if (offset + 2 > region.length - 2) return false;
    const segmentLength = region.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > region.length - 2) return false;
    if (marker === 0xda) return hasFrame && offset + segmentLength < region.length - 2;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      hasFrame = true;
    }
    offset += segmentLength;
  }
  return false;
}

function isSetupParticipant(value: unknown): value is SetupParticipantInput {
  return (
    isRecord(value) &&
    (value.participantId === null || typeof value.participantId === "string") &&
    typeof value.displayName === "string" &&
    typeof value.deckName === "string"
  );
}

function isTournamentStatusFilter(
  value: string,
): value is "all" | "preparation" | "active" | "completed" {
  return value === "all" || value === "preparation" || value === "active" || value === "completed";
}

function sendInvalidInput(response: ServerResponse, message: string): void {
  sendJson(response, 400, {
    ok: false,
    error: { code: "INVALID_INPUT", message, details: {} },
  });
}

export function createTournamentHttpHandler(
  dependencies: Readonly<TournamentHttpHandlerDependencies>,
): TournamentHttpHandler {
  return async (request, response) => {
    const startedAt = dependencies.nowMs?.() ?? performance.now();
    const observe = <T>(operation: string, result: TournamentResult<T>): void => {
      observeTournamentResult(
        dependencies.observability,
        operation,
        (dependencies.nowMs?.() ?? performance.now()) - startedAt,
        result,
      );
    };
    const url = new URL(request.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith("/api/tournaments")) return false;

    if (url.pathname === "/api/tournaments/cubes" && request.method === "GET") {
      const result = await dependencies.coordinator.listCubes();
      observe("list-cubes", result);
      sendResult(response, result, (cubes) => ({ cubes }));
      return true;
    }

    if (url.pathname === "/api/tournaments/parse-deck" && request.method === "POST") {
      try {
        const body = await readJsonBody(request, 128 * 1024);
        if (!isRecord(body) || typeof body.text !== "string") {
          sendInvalidInput(response, "La liste MTGA est obligatoire.");
          return true;
        }
        const result = previewTournamentMtgaDeck(body.text);
        if (result.ok) sendJson(response, 200, { ok: true, ...result.value });
        else sendJson(response, 400, { ok: false, error: result.error });
      } catch {
        sendInvalidInput(response, "La liste MTGA est invalide ou trop volumineuse.");
      }
      return true;
    }

    if (url.pathname === "/api/tournaments/recognize-deck" && request.method === "POST") {
      try {
        const body = await readJsonBody(request, 25 * 1024 * 1024);
        if (
          !isRecord(body) ||
          (body.images === undefined && (typeof body.image !== "string" || !body.image))
        ) {
          sendInvalidInput(response, "L'image du deck est obligatoire.");
          return true;
        }

        let regions: Buffer[] | undefined;
        if (body.images !== undefined) {
          if (
            !Array.isArray(body.images) ||
            body.images.length < 1 ||
            body.images.length > 6 ||
            body.images.some(
              (image: unknown) =>
                typeof image !== "string" ||
                !/^data:image\/jpeg;base64,(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(
                  image,
                ),
            )
          ) {
            sendInvalidInput(response, "Fournissez entre une et six régions JPEG valides.");
            return true;
          }
          regions = body.images.map((image: string) =>
            Buffer.from(image.slice("data:image/jpeg;base64,".length), "base64"),
          );
          if (regions.some((region) => !isCompleteJpegRegion(region))) {
            sendInvalidInput(response, "Les régions doivent contenir des images JPEG.");
            return true;
          }
        }

        let mimeType = regions
          ? "image/jpeg"
          : typeof body.mimeType === "string"
            ? body.mimeType
            : "image/jpeg";
        let base64Data = typeof body.image === "string" ? body.image : "";
        if (!regions && base64Data.startsWith("data:")) {
          const match = /^data:(image\/[a-zA-Z0-9.+_-]+);base64,(.+)$/.exec(base64Data);
          if (match && typeof match[1] === "string" && typeof match[2] === "string") {
            mimeType = match[1];
            base64Data = match[2];
          }
        }

        const buffer = regions ?? Buffer.from(base64Data, "base64");
        const cubeKey = typeof body.cubeKey === "string" ? body.cubeKey : undefined;

        let candidateCardNames: string[] | undefined;
        let cubeName: string | undefined;
        if (dependencies.loadCubeSnapshot && cubeKey) {
          try {
            candidateCardNames = [...(await dependencies.loadCubeSnapshot(cubeKey))];
          } catch {
            // Ignore snapshot load error
          }
        }

        const recognizer = dependencies.deckRecognizer ?? createDeckPhotoRecognizer();
        const recognizerOptions: {
          cubeKey?: string;
          cubeName?: string;
          candidateCardNames?: readonly string[];
        } = {};
        if (cubeKey) recognizerOptions.cubeKey = cubeKey;
        if (cubeName) recognizerOptions.cubeName = cubeName;
        if (candidateCardNames) recognizerOptions.candidateCardNames = candidateCardNames;

        const result = await recognizer.recognizeDeck(buffer, mimeType, recognizerOptions);

        if (result.ok) {
          sendJson(response, 200, { ok: true, ...result.value });
        } else {
          sendJson(response, result.error.code === "STORE_UNAVAILABLE" ? 503 : 400, {
            ok: false,
            error: result.error,
          });
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "";
        sendInvalidInput(response, `Image invalide ou trop volumineuse : ${msg}`);
      }
      return true;
    }

    if (url.pathname === "/api/tournaments" && request.method === "POST") {
      const requestId = getHeader(request, "idempotency-key")?.trim();
      if (!requestId) {
        sendInvalidInput(response, "L'en-tête Idempotency-Key est obligatoire.");
        return true;
      }
      try {
        const body = await readJsonBody(request);
        if (!isRecord(body) || typeof body.name !== "string") {
          sendInvalidInput(response, "Le nom du tournoi est obligatoire.");
          return true;
        }
        const result = await dependencies.coordinator.createTournament({
          requestId,
          name: body.name,
        });
        observe("create", result);
        sendResult(response, result, (tournament) => ({ tournament }), 201);
      } catch {
        sendInvalidInput(response, "Le corps JSON est invalide.");
      }
      return true;
    }

    if (url.pathname === "/api/tournaments/from-draft" && request.method === "POST") {
      const token = /^Bearer (.+)$/u.exec(getHeader(request, "authorization") ?? "")?.[1]?.trim();
      if (!token || !dependencies.loadFinishedDraft) {
        sendInvalidInput(response, "L'Accès de reprise du draft est obligatoire.");
        return true;
      }
      const draft = toTournamentResult(await dependencies.loadFinishedDraft(token));
      const result = draft.ok
        ? await createTournamentFromDraft(dependencies.coordinator, draft.value)
        : draft;
      observe("create-from-draft", result);
      sendResult(response, result, (created) => ({ ...created }), 201);
      return true;
    }

    const setupMatch = /^\/api\/tournaments\/([^/]+)\/setup$/u.exec(url.pathname);
    if (setupMatch && request.method === "PUT") {
      const requestId = getHeader(request, "idempotency-key")?.trim();
      if (!requestId) {
        sendInvalidInput(response, "L'en-tête Idempotency-Key est obligatoire.");
        return true;
      }
      try {
        // Eight complete decks weigh more than the default limit.
        const body = await readJsonBody(request, 512 * 1024);
        if (
          !isRecord(body) ||
          !Number.isInteger(body.expectedRevision) ||
          typeof body.name !== "string" ||
          typeof body.cubeKey !== "string" ||
          (body.format !== "swiss" &&
            body.format !== "round-robin-three" &&
            body.format !== "round-robin") ||
          !Number.isInteger(body.plannedRoundCount) ||
          !Array.isArray(body.participants) ||
          !body.participants.every(isSetupParticipant)
        ) {
          sendInvalidInput(response, "La configuration du tournoi est invalide.");
          return true;
        }
        const tournamentId = decodeURIComponent(setupMatch[1] ?? "");
        const result = await dependencies.coordinator.execute({
          type: "replace-setup",
          requestId,
          tournamentId,
          expectedRevision: Number(body.expectedRevision),
          name: body.name,
          cubeKey: body.cubeKey,
          format: body.format,
          plannedRoundCount: Number(body.plannedRoundCount),
          participants: body.participants,
        });
        observe("replace-setup", result);
        sendResult(response, result, (tournament) => ({ tournament }));
      } catch {
        sendInvalidInput(response, "Le corps JSON est invalide.");
      }
      return true;
    }

    const roundMutationMatch = /^\/api\/tournaments\/([^/]+)\/(start|rounds)$/u.exec(url.pathname);
    if (roundMutationMatch && request.method === "POST") {
      const requestId = getHeader(request, "idempotency-key")?.trim();
      if (!requestId) {
        sendInvalidInput(response, "L'en-tête Idempotency-Key est obligatoire.");
        return true;
      }
      try {
        const body = await readJsonBody(request);
        if (!isRecord(body) || !Number.isInteger(body.expectedRevision)) {
          sendInvalidInput(response, "La révision attendue du tournoi est obligatoire.");
          return true;
        }
        const tournamentId = decodeURIComponent(roundMutationMatch[1] ?? "");
        const result = await dependencies.coordinator.execute({
          type: roundMutationMatch[2] === "start" ? "start" : "publish-next-round",
          requestId,
          tournamentId,
          expectedRevision: Number(body.expectedRevision),
        });
        observe(roundMutationMatch[2] === "start" ? "start" : "publish-round", result);
        sendResult(response, result, (tournament) => ({ tournament }));
      } catch {
        sendInvalidInput(response, "Le corps JSON est invalide.");
      }
      return true;
    }

    const resultMatch = /^\/api\/tournaments\/([^/]+)\/matches\/([^/]+)\/result$/u.exec(
      url.pathname,
    );
    if (resultMatch && request.method === "POST") {
      const requestId = getHeader(request, "idempotency-key")?.trim();
      if (!requestId) {
        sendInvalidInput(response, "L'en-tête Idempotency-Key est obligatoire.");
        return true;
      }
      try {
        const body = await readJsonBody(request);
        if (
          !isRecord(body) ||
          !Number.isInteger(body.expectedRevision) ||
          (body.kind !== "played" && body.kind !== "forfeit") ||
          !Number.isInteger(body.gamesWonA) ||
          !Number.isInteger(body.gamesWonB) ||
          !Number.isInteger(body.drawnGames) ||
          (body.reason !== undefined && typeof body.reason !== "string")
        ) {
          sendInvalidInput(response, "Le résultat du match est invalide.");
          return true;
        }
        const result = await dependencies.coordinator.execute({
          type: "record-result",
          requestId,
          tournamentId: decodeURIComponent(resultMatch[1] ?? ""),
          expectedRevision: Number(body.expectedRevision),
          matchId: decodeURIComponent(resultMatch[2] ?? ""),
          kind: body.kind,
          gamesWonA: Number(body.gamesWonA),
          gamesWonB: Number(body.gamesWonB),
          drawnGames: Number(body.drawnGames),
          ...(typeof body.reason === "string" ? { reason: body.reason } : {}),
        });
        observe("record-result", result);
        sendResult(response, result, (tournament) => ({ tournament }));
      } catch {
        sendInvalidInput(response, "Le corps JSON est invalide.");
      }
      return true;
    }

    const dropMatch = /^\/api\/tournaments\/([^/]+)\/participants\/([^/]+)\/drop$/u.exec(
      url.pathname,
    );
    if (dropMatch && request.method === "POST") {
      const requestId = getHeader(request, "idempotency-key")?.trim();
      if (!requestId) {
        sendInvalidInput(response, "L'en-tête Idempotency-Key est obligatoire.");
        return true;
      }
      try {
        const body = await readJsonBody(request);
        if (
          !isRecord(body) ||
          !Number.isInteger(body.expectedRevision) ||
          typeof body.reason !== "string"
        ) {
          sendInvalidInput(response, "Le motif d'abandon est obligatoire.");
          return true;
        }
        const result = await dependencies.coordinator.execute({
          type: "drop-participant",
          requestId,
          tournamentId: decodeURIComponent(dropMatch[1] ?? ""),
          expectedRevision: Number(body.expectedRevision),
          participantId: decodeURIComponent(dropMatch[2] ?? ""),
          reason: body.reason,
        });
        observe("drop-participant", result);
        sendResult(response, result, (tournament) => ({ tournament }));
      } catch {
        sendInvalidInput(response, "Le corps JSON est invalide.");
      }
      return true;
    }

    const keyCardsMatch = /^\/api\/tournaments\/([^/]+)\/participants\/([^/]+)\/key-cards$/u.exec(
      url.pathname,
    );
    if (keyCardsMatch && request.method === "PUT") {
      const requestId = getHeader(request, "idempotency-key")?.trim();
      if (!requestId) {
        sendInvalidInput(response, "L'en-tête Idempotency-Key est obligatoire.");
        return true;
      }
      try {
        const body = await readJsonBody(request);
        if (
          !isRecord(body) ||
          !Number.isInteger(body.expectedRevision) ||
          !Array.isArray(body.oracleIds) ||
          !body.oracleIds.every((oracleId) => typeof oracleId === "string")
        ) {
          sendInvalidInput(response, "La liste des Cartes clés est invalide.");
          return true;
        }
        const result = await dependencies.coordinator.execute({
          type: "update-key-cards",
          requestId,
          tournamentId: decodeURIComponent(keyCardsMatch[1] ?? ""),
          expectedRevision: Number(body.expectedRevision),
          participantId: decodeURIComponent(keyCardsMatch[2] ?? ""),
          oracleIds: body.oracleIds,
        });
        observe("update-key-cards", result);
        sendResult(response, result, (tournament) => ({ tournament }));
      } catch {
        sendInvalidInput(response, "Le corps JSON est invalide.");
      }
      return true;
    }

    const participantDeckMatch = /^\/api\/tournaments\/([^/]+)\/participants\/([^/]+)\/deck$/u.exec(
      url.pathname,
    );
    if (participantDeckMatch && request.method === "PUT") {
      const requestId = getHeader(request, "idempotency-key")?.trim();
      if (!requestId) {
        sendInvalidInput(response, "L'en-tête Idempotency-Key est obligatoire.");
        return true;
      }
      try {
        const body = await readJsonBody(request);
        if (
          !isRecord(body) ||
          !Number.isInteger(body.expectedRevision) ||
          typeof body.deckName !== "string" ||
          !Array.isArray(body.cards) ||
          !isRecord(body.basicLands)
        ) {
          sendInvalidInput(response, "La déclaration du deck est invalide.");
          return true;
        }
        const result = await dependencies.coordinator.execute({
          type: "update-participant-deck",
          requestId,
          tournamentId: decodeURIComponent(participantDeckMatch[1] ?? ""),
          expectedRevision: Number(body.expectedRevision),
          participantId: decodeURIComponent(participantDeckMatch[2] ?? ""),
          deckName: typeof body.deckName === "string" ? body.deckName : "",
          cards: Array.isArray(body.cards) ? (body.cards as DeclaredDeckCard[]) : [],
          basicLands: isRecord(body.basicLands) ? (body.basicLands as Record<string, number>) : {},
        });
        observe("update-participant-deck", result);
        sendResult(response, result, (tournament) => ({ tournament }));
      } catch {
        sendInvalidInput(response, "Le corps JSON est invalide.");
      }
      return true;
    }

    const completeMatch = /^\/api\/tournaments\/([^/]+)\/complete$/u.exec(url.pathname);
    if (completeMatch && request.method === "POST") {
      const requestId = getHeader(request, "idempotency-key")?.trim();
      if (!requestId) {
        sendInvalidInput(response, "L'en-tête Idempotency-Key est obligatoire.");
        return true;
      }
      try {
        const body = await readJsonBody(request);
        if (!isRecord(body) || !Number.isInteger(body.expectedRevision)) {
          sendInvalidInput(response, "La révision attendue du tournoi est obligatoire.");
          return true;
        }
        const result = await dependencies.coordinator.execute({
          type: "complete",
          requestId,
          tournamentId: decodeURIComponent(completeMatch[1] ?? ""),
          expectedRevision: Number(body.expectedRevision),
        });
        observe("complete", result);
        sendResult(response, result, (tournament) => ({ tournament }));
      } catch {
        sendInvalidInput(response, "Le corps JSON est invalide.");
      }
      return true;
    }

    if (url.pathname === "/api/tournaments" && request.method === "GET") {
      const status = url.searchParams.get("status") ?? "all";
      const limitText = url.searchParams.get("limit") ?? "100";
      const limit = Number(limitText);
      if (
        !isTournamentStatusFilter(status) ||
        !/^\d+$/u.test(limitText) ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100
      ) {
        sendInvalidInput(response, "Les filtres de l'historique sont invalides.");
        return true;
      }
      const result = await dependencies.coordinator.listTournaments({ status, limit });
      observe("list", result);
      sendResult(response, result, (tournaments) => ({ tournaments }));
      return true;
    }

    const detailMatch = /^\/api\/tournaments\/([^/]+)$/u.exec(url.pathname);
    if (detailMatch && request.method === "GET") {
      try {
        const tournamentId = decodeURIComponent(detailMatch[1] ?? "");
        const result = await dependencies.coordinator.getTournament(tournamentId);
        observe("get", result);
        sendResult(response, result, (tournament) => ({ tournament }));
      } catch {
        sendInvalidInput(response, "L'identifiant du tournoi est invalide.");
      }
      return true;
    }

    if (detailMatch && request.method === "DELETE") {
      try {
        const tournamentId = decodeURIComponent(detailMatch[1] ?? "");
        const result = await dependencies.coordinator.deleteTournament(tournamentId);
        observe("delete", result);
        sendResult(response, result, () => ({ deleted: true }));
      } catch {
        sendInvalidInput(response, "L'identifiant du tournoi est invalide.");
      }
      return true;
    }

    return false;
  };
}
