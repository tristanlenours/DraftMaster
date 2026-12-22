import { randomUUID } from "node:crypto";
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const pending = new Map<string, Promise<void>>();

/**
 * Runs `task` once every earlier task on the same file has settled, so a
 * read-modify-write never interleaves with another one in this process.
 */
export function withFileLock<T>(path: string, task: () => Promise<T>): Promise<T> {
  const key = resolve(path);
  const run = (pending.get(key) ?? Promise.resolve()).then(task);
  const settled = run.then(
    () => undefined,
    () => undefined,
  );
  pending.set(key, settled);
  void settled.then(() => {
    if (pending.get(key) === settled) pending.delete(key);
  });
  return run;
}

/**
 * Replaces a file in one step: readers see the old content or the new one, never a
 * partial write. Each call owns its temporary file. Callers that may write the same
 * file concurrently wrap this in `withFileLock`.
 */
export async function replaceFile(path: string, content: string | Uint8Array): Promise<void> {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content);
    await rename(temporary, path);
  } catch (error: unknown) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
}

/**
 * Returns null only when the file does not exist. A file that is not a JSON array is
 * renamed next to itself first, so starting over never destroys its content. Callers
 * hold the file lock.
 */
export async function readJsonArray<T>(path: string): Promise<T[] | null> {
  let content: string;
  try {
    content = await readFile(path, "utf8");
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
  try {
    const parsed: unknown = JSON.parse(content);
    if (Array.isArray(parsed)) return parsed as T[];
  } catch {
    // Handled below with every other unusable document.
  }
  const aside = `${path}.corrupt-${String(Date.now())}`;
  await rename(path, aside);
  console.warn(`[Stockage] Fichier illisible, conservé sous ${aside}.`);
  return null;
}
