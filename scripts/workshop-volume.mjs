import { inspectSource, verifyWorkshop } from "../src/storage/workshop-volume.ts";
export { verifyWorkshop };
import { createWorkshopCloud, workshopBucket } from "../src/storage/workshop-cloud.ts";
import { openSupabaseServiceRoleClient } from "../src/storage/supabase-client.ts";
import { createWorkshopStore } from "../src/cube-workshop/store.ts";

export async function productionWorkshop() {
  const client = openSupabaseServiceRoleClient();
  const bucket = await client.storage.getBucket(workshopBucket);
  if (bucket.error || bucket.data?.public !== false)
    throw new Error("Private workshop bucket unavailable");
  return createWorkshopCloud(client, "production");
}

if (import.meta.main) {
  const source = process.argv[2];
  if (!source) throw new Error("Provide the restored cube-workshop path");
  const files = await inspectSource(source);
  const entries = files.map(({ folder, name, hash }) => ({ folder, name, hash }));
  const cloud = await productionWorkshop();
  const store = createWorkshopStore(process.cwd(), source);
  for (const folder of new Set(entries.map((e) => e.folder))) {
    const cube = folder.split("/")[1];
    const restored = await store.load(cube);
    if (restored.revision !== entries.filter((e) => e.folder === folder).length)
      throw new Error("Revision gap");
    console.log(cube, restored.revision, restored.cards.length);
  }
  if (process.argv.includes("--apply")) {
    for (const { folder, name, body } of files) {
      await cloud.insert(folder, name, body);
      if ((await cloud.read(folder, name))?.body !== body) throw new Error("Conflicting document");
    }
    await cloud.insert("migration", "volume-v1", JSON.stringify({ entries }));
  }
  console.log("Verified revisions:", await verifyWorkshop(cloud, source));
}
