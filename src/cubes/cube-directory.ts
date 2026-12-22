import { join, resolve } from "node:path";

/** Every cube made in the app has this prefix, which tells where its files live. */
export const GUILD_CUBE_PREFIX = "guilde_";
const GUILD_CUBE_KEY = /^guilde_[a-z0-9_]{1,60}$/u;

/** Folder holding the cube files (`cube.json`, `cube-meta.json`, `cubecobra-raw.json`…). */
export type CubeDirectory = (cubeKey: string) => string;

export function isGuildCubeKey(cubeKey: string): boolean {
  return GUILD_CUBE_KEY.test(cubeKey);
}

export function publishedCubeDirectory(projectRoot: string, cubeKey: string): string {
  return resolve(projectRoot, "data", "cubes", cubeKey);
}

/** Published cubes come from the repository, guild cubes from the durable workshop folder. */
export function createCubeDirectory(projectRoot: string, workshopDirectory: string): CubeDirectory {
  return (cubeKey) =>
    isGuildCubeKey(cubeKey)
      ? join(guildCubesDirectory(workshopDirectory), cubeKey)
      : publishedCubeDirectory(projectRoot, cubeKey);
}

/** The hyphen keeps this folder apart from the physical lists, stored by cube key. */
export function guildCubesDirectory(workshopDirectory: string): string {
  return join(workshopDirectory, "created-cubes");
}
