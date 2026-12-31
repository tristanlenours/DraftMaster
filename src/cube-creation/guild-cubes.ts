import type { WorkshopCloud } from "../storage/workshop-cloud.ts";
import { withFileLock, replaceFile } from "../storage/atomic-file.ts";
import { randomBytes, randomUUID } from "node:crypto";
import { access, mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { guildCubesDirectory, GUILD_CUBE_PREFIX, isGuildCubeKey } from "../cubes/cube-directory.ts";
import type { CubeDocument } from "../cubes/cube-meta-types.ts";
import { CubeRegistry } from "../cubes/cube-registry.ts";
import { assembleCube } from "./assemble.ts";
import { askChoices, askConcept, plainText, type AskAi } from "./concept.ts";
import {
  guildCubeFiles,
  measureCube,
  type CubeFigures,
  type GuildCubeInput,
} from "./cube-files.ts";
import type { CardLibrary } from "./library.ts";
import {
  CreationError,
  CUBE_SIZES,
  POWER_LEVELS,
  type CubeBrief,
  type LibraryCard,
  type PowerLevel,
} from "./types.ts";

const MAX_PROPOSALS = 20;
const MAX_CUBES = 100;
const RETIRED_FILE = "retired.json";

export interface ProposedCard {
  readonly oracleId: string;
  readonly name: string;
  readonly colors: readonly string[];
  readonly cmc: number;
  readonly typeLine: string;
  readonly isLand: boolean;
  readonly imageUrl: string;
}

export interface CubeProposal {
  readonly proposalId: string;
  readonly brief: CubeBrief;
  readonly name: string;
  readonly description: string;
  readonly philosophy: string;
  readonly provider: string;
  readonly figures: CubeFigures;
  readonly warnings: readonly string[];
  readonly archetypes: readonly {
    readonly colors: readonly string[];
    readonly name: string;
    readonly category: string;
    readonly description: string;
    readonly gameplan: string;
    readonly keys: readonly string[];
    readonly cardCount: number;
  }[];
  readonly cards: readonly ProposedCard[];
}

export interface GuildCubeSummary {
  readonly cubeKey: string;
  readonly name: string;
  readonly owner: string;
  readonly description: string;
  readonly cardCount: number;
  readonly powerTier: string;
  readonly createdOn: string;
}

export interface GuildCubes {
  readonly hydrate?: (key: string) => Promise<void>;
  readonly canCreate: boolean;
  propose(input: Readonly<Record<string, unknown>>): Promise<CubeProposal>;
  save(input: Readonly<Record<string, unknown>>): Promise<GuildCubeSummary>;
  /** Hides a cube from every list. Its files stay for the drafts that already use it. */
  retire(cubeKey: string): Promise<void>;
  documents(): Promise<readonly CubeDocument[]>;
  list(): Promise<readonly GuildCubeSummary[]>;
}

export interface GuildCubesDependencies {
  readonly workshopDirectory: string;
  readonly cloud?: WorkshopCloud;
  readonly loadLibrary: () => Promise<CardLibrary>;
  /** Absent when no AI provider is configured. */
  readonly askAi?: AskAi | undefined;
  readonly now?: () => string;
}

type Prepared = Omit<GuildCubeInput, "cubeKey" | "name" | "owner" | "at">;

function readBrief(input: Readonly<Record<string, unknown>>): CubeBrief {
  const idea = plainText(input.idea, 600);
  if (idea.length < 10)
    throw new CreationError("Décrivez votre idée en une phrase : thème, ambiance, tribus…");
  const size = CUBE_SIZES.find((value) => value === input.size);
  const power = POWER_LEVELS.find((value): value is PowerLevel => value === input.power);
  if (!size || !power) throw new CreationError("Choisissez une taille et un niveau de puissance.");
  return { idea, size, power };
}

function toProposedCard(card: LibraryCard): ProposedCard {
  const { oracleId, name, colors, cmc, typeLine, isLand } = card;
  return {
    oracleId,
    name,
    colors,
    cmc,
    typeLine,
    isLand,
    imageUrl: card.source.details.image_normal,
  };
}

function createKey(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .slice(0, 30);
  return `${GUILD_CUBE_PREFIX}${slug || "cube"}_${randomBytes(3).toString("hex")}`;
}

function summarize(cube: CubeDocument): GuildCubeSummary {
  const { cubeKey, name, owner, description, cardCount, powerTier, activeSnapshotId } = cube;
  const createdOn = activeSnapshotId.split("@")[1]?.slice(0, 10) ?? "";
  return { cubeKey, name, owner, description, cardCount, powerTier, createdOn };
}

export function createGuildCubes(dependencies: GuildCubesDependencies): GuildCubes {
  const directory = guildCubesDirectory(dependencies.workshopDirectory);
  const now = dependencies.now ?? (() => new Date().toISOString());
  const proposals = new Map<string, Prepared>();
  let library: Promise<CardLibrary> | undefined;
  let creating = false;

  function loadLibrary(): Promise<CardLibrary> {
    library ??= dependencies.loadLibrary().catch((error: unknown) => {
      library = undefined;
      throw error;
    });
    return library;
  }

  async function prepare(brief: CubeBrief, ask: AskAi): Promise<Prepared> {
    const pool = (await loadLibrary()).cardsFor(brief.power);
    const first = await askConcept(ask, brief, pool);
    const { choices, warnings } = await askChoices(ask, brief, first.concept, pool);
    const assembled = assembleCube(pool, brief.size, first.concept.archetypes, choices);
    return {
      brief,
      pool,
      concept: first.concept,
      provider: first.provider,
      assembled: {
        ...assembled,
        warnings: [...first.refusals, ...first.warnings, ...warnings, ...assembled.warnings],
      },
    };
  }

  // Immutable cube bundles are materialised for the existing file-based analysis and static routes.
  const { cloud } = dependencies;
  const cached = new Set<string>();
  async function hydrate(cubeKey: string) {
    if (!cloud || !isGuildCubeKey(cubeKey) || cached.has(cubeKey)) return;
    const folder = join(directory, cubeKey);
    await withFileLock(folder, async () => {
      if (cached.has(cubeKey)) return;
      const row = await cloud.read("created-cubes", cubeKey);
      if (!row) return;
      const files = JSON.parse(row.body) as Record<string, string>;
      if (!files["cube.json"]) throw new Error("Missing cube document");
      await mkdir(folder, { recursive: true });
      for (const [name, content] of Object.entries(files)) {
        if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*\.json$/u.test(name) || typeof content !== "string")
          throw new Error("Invalid cube bundle");
        await replaceFile(join(folder, name), content);
      }
      cached.add(cubeKey);
    });
  }
  async function documents(): Promise<readonly CubeDocument[]> {
    const keys = cloud
      ? await cloud.names("created-cubes")
      : await readdir(directory).catch((error: unknown) => {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
          throw error;
        });
    const retiredKeys = new Set(cloud ? await cloud.names("retired-cubes") : []);
    const cubes = await Promise.all(
      keys.filter(isGuildCubeKey).map(async (cubeKey) => {
        const retired = cloud
          ? retiredKeys.has(cubeKey)
          : await access(join(directory, cubeKey, RETIRED_FILE)).then(
              () => true,
              () => false,
            );
        if (retired) return [];
        await hydrate(cubeKey);
        const cube = await CubeRegistry.loadCubeFile(join(directory, cubeKey, "cube.json"));
        return cube.ok ? [cube.value] : [];
      }),
    );
    return cubes.flat().sort((left, right) => left.name.localeCompare(right.name, "fr"));
  }

  return {
    hydrate,
    canCreate: Boolean(dependencies.askAi),
    documents,
    list: async () => (await documents()).map(summarize),

    async propose(input) {
      const brief = readBrief(input);
      if (!dependencies.askAi)
        throw new CreationError("Aucune IA n’est configurée sur ce serveur.", 503);
      if (creating)
        throw new CreationError("Un cube est déjà en création. Réessayez dans une minute.", 429);
      creating = true;
      try {
        const prepared = await prepare(brief, dependencies.askAi);
        const proposalId = randomUUID();
        proposals.set(proposalId, prepared);
        const oldest = proposals.keys().next().value;
        if (proposals.size > MAX_PROPOSALS && oldest) proposals.delete(oldest);
        const { assembled, concept, provider } = prepared;
        return {
          proposalId,
          brief,
          name: concept.name,
          description: concept.description,
          philosophy: concept.philosophy,
          provider,
          figures: measureCube(assembled.cards),
          warnings: assembled.warnings,
          archetypes: assembled.archetypes.map((archetype) => ({
            colors: archetype.colors,
            name: archetype.name,
            category: archetype.category,
            description: archetype.description,
            gameplan: archetype.gameplan,
            keys: archetype.keys,
            cardCount: archetype.keys.length + archetype.supports.length,
          })),
          cards: assembled.cards.map(toProposedCard),
        };
      } finally {
        creating = false;
      }
    },

    async save(input) {
      const proposalId = typeof input.proposalId === "string" ? input.proposalId : "";
      const prepared = proposals.get(proposalId);
      if (!prepared)
        throw new CreationError(
          "Cette proposition n’est plus disponible. Relancez la création.",
          410,
        );
      const name = plainText(input.name, 50) || prepared.concept.name;
      const owner = plainText(input.owner, 40);
      if (!owner) throw new CreationError("Indiquez votre pseudo.");
      // Claimed before any wait: a double click must not save the cube twice.
      proposals.delete(proposalId);
      try {
        const existing = await documents();
        if (existing.length >= MAX_CUBES)
          throw new CreationError("Trop de cubes de guilde. Retirez-en un avant d’en créer.");
        if (existing.some((cube) => cube.name.toLowerCase() === name.toLowerCase()))
          throw new CreationError("Un cube de guilde porte déjà ce nom.", 409);
        const cubeKey = createKey(name);
        const files = guildCubeFiles({ ...prepared, cubeKey, name, owner, at: now() });
        const folder = join(directory, cubeKey);
        if (cloud) {
          if (
            !(await cloud.insert(
              "created-cubes",
              cubeKey,
              JSON.stringify(Object.fromEntries(files)),
            ))
          )
            throw new CreationError("Ce cube existe déjà.", 409);
          await hydrate(cubeKey);
        } else {
          await mkdir(folder, { recursive: true });
          // `cube.json` makes the cube exist, so an interrupted save leaves nothing visible.
          for (const [file, content] of files)
            if (file !== "cube.json")
              await writeFile(join(folder, file), content, { flag: "wx", flush: true });
          await writeFile(join(folder, "cube.json"), files.get("cube.json") ?? "", {
            flag: "wx",
            flush: true,
          });
        }
        const saved = await CubeRegistry.loadCubeFile(join(folder, "cube.json"));
        if (!saved.ok) throw new Error(saved.error.message);
        return summarize(saved.value);
      } catch (error) {
        proposals.set(proposalId, prepared);
        throw error;
      }
    },

    async retire(cubeKey) {
      const cube = isGuildCubeKey(cubeKey)
        ? (await documents()).find((item) => item.cubeKey === cubeKey)
        : undefined;
      if (!cube) throw new CreationError("Ce cube de guilde n’existe pas.", 404);
      if (cloud) {
        await cloud.insert("retired-cubes", cubeKey, JSON.stringify({ at: now() }));
        return;
      }
      await writeFile(join(directory, cubeKey, RETIRED_FILE), JSON.stringify({ at: now() }));
    },
  };
}
