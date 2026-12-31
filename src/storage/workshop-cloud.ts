import type { SupabaseClient } from "@supabase/supabase-js";

interface Document {
  body: string;
  version: number;
}
const table = "workshop_documents";
export const workshopBucket = "draftmaster-workshop";

// Only retry a confirmed compare-and-swap conflict. Never replay an ambiguous network failure.
export async function editDocument<T>(
  read: () => Promise<Document | null>,
  write: (body: string, version: number) => Promise<boolean>,
  initial: () => Promise<T>,
  edit: (value: T) => T,
): Promise<T> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const current = await read();
    const value = current ? (JSON.parse(current.body) as T) : await initial();
    const next = edit(value);
    const body = JSON.stringify(next);
    if (body === current?.body || (await write(body, current?.version ?? 0))) return next;
  }
  throw new Error("Too many concurrent workshop changes");
}

export function createWorkshopCloud(client: SupabaseClient, scope: string) {
  const storage = client.storage.from(workshopBucket);
  function query(folder: string) {
    return client.from(table).select("name,body,version").eq("scope", scope).eq("folder", folder);
  }
  async function read(folder: string, name: string): Promise<Document | null> {
    const { data, error } = await query(folder).eq("name", name).maybeSingle<Document>();
    if (error) throw error;
    return data;
  }
  async function latest(folder: string) {
    const { data, error } = await query(folder)
      .order("name", { ascending: false })
      .limit(1)
      .maybeSingle<Document & { name: string }>();
    if (error) throw error;
    return data;
  }
  async function names(folder: string) {
    const result: string[] = [];
    for (;;) {
      const { data, error } = await client
        .from(table)
        .select("name")
        .eq("scope", scope)
        .eq("folder", folder)
        .order("name")
        .range(result.length, result.length + 99)
        .overrideTypes<{ name: string }[], { merge: false }>();
      if (error) throw error;
      result.push(...data.map((row) => row.name));
      if (data.length < 100) return result;
    }
  }
  async function insert(folder: string, name: string, body: string) {
    const { error } = await client.from(table).insert({ scope, folder, name, body });
    if (error?.code === "23505") return false;
    if (error) throw error;
    return true;
  }
  function edit<T>(
    folder: string,
    name: string,
    initial: () => Promise<T>,
    change: (value: T) => T,
  ) {
    return editDocument(
      () => read(folder, name),
      async (body, version) => {
        if (!version) return insert(folder, name, body);
        const { data, error } = await client
          .from(table)
          .update({ body, version: version + 1 })
          .match({ scope, folder, name, version })
          .select("version")
          .maybeSingle<{ version: number }>();
        if (error) throw error;
        return data !== null;
      },
      initial,
      change,
    );
  }
  async function image(path: string) {
    const { data, error } = await storage.download(scope + "/" + path);
    if (error) throw error;
    return Buffer.from(await data.arrayBuffer());
  }
  async function hasImage(path: string) {
    const { data, error } = await storage.exists(scope + "/" + path);
    if (error) throw error;
    return data;
  }
  async function publish(folder: string, name: string, content: Buffer | string) {
    if (typeof content === "string") {
      // Proxy metadata and project ids are immutable; repeat uploads keep their original timestamp.
      await insert(folder, name, content);
      return;
    }
    const path = folder + "/" + name;
    const { error } = await storage.upload(scope + "/" + path, content, {
      contentType: "image/png",
      upsert: false,
    });
    if (error && !(await image(path)).equals(content)) throw error;
  }
  return { read, latest, names, insert, edit, image, hasImage, publish };
}
export type WorkshopCloud = ReturnType<typeof createWorkshopCloud>;
export function revisionName(revision: number) {
  return String(revision).padStart(16, "0") + ".json";
}
