import type { WorkshopCloud } from "../storage/workshop-cloud.ts";
import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { UUID_PATTERN } from "../proxy-scans/http-common.ts";
import { replaceFile, withFileLock } from "../storage/atomic-file.ts";
import { dayNumber, dayOf, openDays } from "./calendar.ts";
import { dealOpenPack, ratePack, type PackCard, type PickRating } from "./pack.ts";

export const MAX_TAKE_LENGTH = 280;
const MAX_NAME_LENGTH = 24;

export class DailyPickError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export interface PickCube {
  readonly cubeKey: string;
  readonly name: string;
}

export interface DailyPickDependencies {
  readonly directory: string;
  readonly cloud?: WorkshopCloud;
  readonly listCubes: () => Promise<readonly PickCube[]>;
  readonly loadCards: (cubeKey: string) => Promise<readonly PackCard[]>;
  readonly now: () => Date;
}

interface Ballot {
  readonly name: string;
  readonly oracleId: string;
  readonly take: string;
}

interface DayRecord {
  readonly cubeKey: string;
  readonly pack: readonly PackCard[];
  /** Keyed by a digest of the browser's member number, in voting order. */
  readonly ballots: Readonly<Record<string, Ballot>>;
}

export interface PublicTake {
  readonly name: string;
  readonly oracleId: string;
  readonly take: string;
  readonly mine: boolean;
}

export interface PickResult {
  readonly picked: string;
  readonly ratings: readonly PickRating[];
  readonly recorded: boolean;
  readonly picks: readonly PublicTake[];
}

export interface DailyPack {
  readonly date: string;
  readonly days: readonly string[];
  readonly cube: PickCube;
  readonly cards: readonly string[];
  readonly players: number;
  /** Present only once this member has picked: a pack never travels with its answers. */
  readonly result: PickResult | null;
}

export type Input = Readonly<Record<string, unknown>>;

/** Trims, drops control characters and folds white space: takes are single paragraphs. */
function readText(value: unknown, maximum: number, label: string): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new DailyPickError(`${label} illisible.`);
  const text = value.replace(/[\p{Cc}\s\u202a-\u202e\u2066-\u2069]+/gu, " ").trim();
  if (text.length > maximum)
    throw new DailyPickError(`${label} trop long : ${String(maximum)} caractères au maximum.`);
  return text;
}

function memberKey(member: unknown, date: string): string {
  if (typeof member !== "string" || !UUID_PATTERN.test(member))
    throw new DailyPickError("Navigateur non reconnu. Rechargez la page.");
  return createHash("sha256").update(`${date}:${member.toLowerCase()}`).digest("hex");
}

export function createDailyPick(dependencies: DailyPickDependencies) {
  const { directory, listCubes, loadCards, now } = dependencies;
  const pathOf = (date: string) => join(directory, `${date}.json`);

  async function readDay(date: string): Promise<DayRecord | null> {
    try {
      if (dependencies.cloud) {
        const row = await dependencies.cloud.read("daily-picks", date);
        return row ? (JSON.parse(row.body) as DayRecord) : null;
      }
      return JSON.parse(await readFile(pathOf(date), "utf8")) as DayRecord;
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
      throw error;
    }
  }

  async function sortedCubes(): Promise<readonly PickCube[]> {
    const cubes = [...(await listCubes())];
    return cubes.sort((left, right) => (left.cubeKey < right.cubeKey ? -1 : 1));
  }

  async function loadDay(date: string): Promise<DayRecord> {
    const saved = await readDay(date);
    if (saved) return saved;
    return newDay(date);
  }
  async function newDay(date: string): Promise<DayRecord> {
    const cubes = await sortedCubes();
    const cube = cubes[(dayNumber(date) ?? 0) % cubes.length];
    if (!cube) throw new DailyPickError("Aucun cube disponible.", 503);
    const pack = dealOpenPack(await loadCards(cube.cubeKey), `${date}:${cube.cubeKey}`);
    return { cubeKey: cube.cubeKey, pack, ballots: {} };
  }

  function readDate(value: unknown): string {
    if (value === undefined || value === null || value === "") return dayOf(now());
    if (typeof value !== "string" || !openDays(now()).includes(value))
      throw new DailyPickError("Ce jour n’est pas ouvert.", 404);
    return value;
  }

  function reveal(record: DayRecord, picked: string, key: string | null): PickResult {
    return {
      picked,
      ratings: ratePack(record.pack),
      recorded: key !== null,
      picks: Object.entries(record.ballots).map(([owner, ballot]) => ({
        ...ballot,
        mine: owner === key,
      })),
    };
  }

  function revealOwn(record: DayRecord, key: string): PickResult {
    const ballot = record.ballots[key];
    if (!ballot) throw new Error("A saved pick is missing from its day.");
    return reveal(record, ballot.oracleId, key);
  }

  async function describe(date: string, member: unknown): Promise<DailyPack> {
    const record = await loadDay(date);
    const key = member ? memberKey(member, date) : null;
    const mine = key === null ? undefined : record.ballots[key];
    const cube = (await listCubes()).find(({ cubeKey }) => cubeKey === record.cubeKey);
    return {
      date,
      days: openDays(now()),
      cube: cube ?? { cubeKey: record.cubeKey, name: record.cubeKey },
      cards: record.pack.map(({ oracleId }) => oracleId),
      players: Object.keys(record.ballots).length,
      result: mine ? reveal(record, mine.oracleId, key) : null,
    };
  }

  /** Runs one change on a day, alone, and saves it with its pack. */
  function change(date: string, edit: (record: DayRecord) => DayRecord): Promise<DayRecord> {
    return withFileLock(pathOf(date), async () => {
      if (dependencies.cloud)
        return dependencies.cloud.edit("daily-picks", date, () => newDay(date), edit);
      const record = await loadDay(date);
      const next = edit(record);
      if (next !== record) {
        await mkdir(directory, { recursive: true });
        await replaceFile(pathOf(date), JSON.stringify(next));
      }
      return next;
    });
  }

  function requireCard(pack: readonly PackCard[], oracleId: unknown): string {
    const card = pack.find((candidate) => candidate.oracleId === oracleId);
    if (!card) throw new DailyPickError("Ce booster a changé. Rechargez la page.", 409);
    return card.oracleId;
  }

  async function practicePack(input: Input) {
    const cube = (await listCubes()).find(({ cubeKey }) => cubeKey === input.cube);
    if (!cube) throw new DailyPickError("Cube inconnu.", 404);
    if (typeof input.seed !== "string" || !/^[a-z0-9-]{1,64}$/u.test(input.seed))
      throw new DailyPickError("Booster illisible.");
    const pack = dealOpenPack(await loadCards(cube.cubeKey), `practice:${input.seed}`);
    return { cube, pack };
  }

  return {
    async today(input: Input): Promise<DailyPack> {
      return describe(readDate(input.date), input.member);
    },

    /** Shows the verdict without keeping anything, for visitors outside the guild. */
    async preview(input: Input): Promise<PickResult> {
      const record = await loadDay(readDate(input.date));
      return reveal(record, requireCard(record.pack, input.oracleId), null);
    },

    /** Records a member's pick. Picking again returns the first pick unchanged. */
    async pick(input: Input): Promise<PickResult> {
      const date = readDate(input.date);
      const key = memberKey(input.member, date);
      const name = readText(input.name, MAX_NAME_LENGTH, "Nom");
      const take = readText(input.take, MAX_TAKE_LENGTH, "Take");
      if (name === "") throw new DailyPickError("Indiquez votre nom.");
      const record = await change(date, (current) => {
        if (current.ballots[key]) return current;
        const oracleId = requireCard(current.pack, input.oracleId);
        return { ...current, ballots: { ...current.ballots, [key]: { name, oracleId, take } } };
      });
      return revealOwn(record, key);
    },

    /** Rewrites or clears the member's own take. */
    async editTake(input: Input): Promise<PickResult> {
      const date = readDate(input.date);
      const key = memberKey(input.member, date);
      const take = readText(input.take, MAX_TAKE_LENGTH, "Take");
      const record = await change(date, (current) => {
        const ballot = current.ballots[key];
        if (!ballot) throw new DailyPickError("Choisissez d’abord une carte.", 409);
        return { ...current, ballots: { ...current.ballots, [key]: { ...ballot, take } } };
      });
      return revealOwn(record, key);
    },

    async practice(input: Input) {
      const { cube, pack } = await practicePack(input);
      return { cube, cards: pack.map(({ oracleId }) => oracleId) };
    },

    async judgePractice(input: Input): Promise<PickResult> {
      const { pack } = await practicePack(input);
      const picked = requireCard(pack, input.oracleId);
      return { picked, ratings: ratePack(pack), recorded: false, picks: [] };
    },
  };
}

export type DailyPick = ReturnType<typeof createDailyPick>;
