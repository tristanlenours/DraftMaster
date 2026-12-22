import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { readJsonArray, replaceFile, withFileLock } from "../storage/atomic-file.ts";
import type { AdminDraftEntry } from "./solo-draft-types.ts";

const DEFAULT_ADMIN_DRAFTS_PATH = "data/admin-drafts.json";
const MAX_STORED_ADMIN_DRAFTS = 50;

export function getAdminDrafts(
  customPath: string = DEFAULT_ADMIN_DRAFTS_PATH,
): Promise<AdminDraftEntry[]> {
  const fullPath = resolve(process.cwd(), customPath);
  return withFileLock(fullPath, () => readAdminDrafts(fullPath));
}

/** Callers hold the file lock. */
async function readAdminDrafts(fullPath: string): Promise<AdminDraftEntry[]> {
  const drafts = (await readJsonArray<AdminDraftEntry>(fullPath)) ?? [];
  return drafts.sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));
}

export async function getAdminDraftById(
  id: string,
  customPath: string = DEFAULT_ADMIN_DRAFTS_PATH,
): Promise<AdminDraftEntry | null> {
  const drafts = await getAdminDrafts(customPath);
  return drafts.find((d) => d.id === id || d.sessionId === id) ?? null;
}

export async function saveAdminDraft(
  entry: AdminDraftEntry,
  customPath: string = DEFAULT_ADMIN_DRAFTS_PATH,
): Promise<void> {
  const fullPath = resolve(process.cwd(), customPath);
  await withFileLock(fullPath, async () => {
    const drafts = await readAdminDrafts(fullPath);
    const filtered = drafts.filter((d) => d.id !== entry.id && d.sessionId !== entry.sessionId);
    const updated = [entry, ...filtered].slice(0, MAX_STORED_ADMIN_DRAFTS);
    await mkdir(dirname(fullPath), { recursive: true });
    await replaceFile(fullPath, JSON.stringify(updated, null, 2));
  });
}
