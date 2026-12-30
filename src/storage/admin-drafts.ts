import { readJsonArray } from "./atomic-file.ts";
import type { AdminDraftEntry } from "./record-types.ts";

const DEFAULT_ADMIN_DRAFTS_PATH = "data/admin-drafts.json";

export async function getAdminDrafts(
  customPath: string = DEFAULT_ADMIN_DRAFTS_PATH,
): Promise<AdminDraftEntry[]> {
  const drafts = (await readJsonArray<AdminDraftEntry>(customPath)) ?? [];
  return drafts.sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));
}

export async function getAdminDraftById(
  id: string,
  customPath: string = DEFAULT_ADMIN_DRAFTS_PATH,
): Promise<AdminDraftEntry | null> {
  const drafts = await getAdminDrafts(customPath);
  return drafts.find((d) => d.id === id || d.sessionId === id) ?? null;
}
