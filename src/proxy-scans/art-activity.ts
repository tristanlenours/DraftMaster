import type { WorkshopCloud } from "../storage/workshop-cloud.ts";
import { publishFile } from "./asset-storage.ts";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { InvalidChange } from "../cube-workshop/workshop.ts";

interface Activity {
  votes: Record<string, Record<string, string>>;
  copies: Record<string, Record<string, number>>;
}
function id(value: unknown) {
  if (typeof value !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(value))
    throw new InvalidChange("Identifiant invalide.");
  return value.toLowerCase();
}
function print(value: unknown) {
  if (typeof value === "string" && /^mpc:[a-z0-9_-]{20,100}$/iu.test(value)) return value;
  return id(value);
}
function readObject(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new InvalidChange("Données invalides.");
  return value as Record<string, unknown>;
}
function voter(member: unknown, oracle: string) {
  return createHash("sha256")
    .update(oracle + ":" + id(member))
    .digest("hex");
}
export function artActivity(dir: string, cloud?: WorkshopCloud) {
  const path = join(dir, "art-activity.json");
  async function read(): Promise<Activity> {
    if (cloud) {
      const row = await cloud.read("gallery", "activity");
      return row ? (JSON.parse(row.body) as Activity) : { votes: {}, copies: {} };
    }
    try {
      return JSON.parse(await readFile(path, "utf8")) as Activity;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return { votes: {}, copies: {} };
      throw err;
    }
  }
  async function stats(oracleId: unknown, member: unknown) {
    const oracle = id(oracleId);
    const data = await read();
    const ballots = data.votes[oracle] ?? {};
    const votes: Record<string, number> = {};
    for (const choice of Object.values(ballots)) votes[choice] = (votes[choice] ?? 0) + 1;
    return {
      votes,
      copies: data.copies[oracle] ?? {},
      mine: member ? (ballots[voter(member, oracle)] ?? null) : null,
    };
  }
  // Serialize read-modify-write cycles within the private server instance.
  let tail = Promise.resolve();
  function update(input: unknown) {
    const run = tail.then(async () => {
      const body = readObject(input);
      function apply(data: Activity) {
        if (body.action === "vote") {
          const oracle = id(body.oracleId),
            key = voter(body.member, oracle);
          const ballots = (data.votes[oracle] ??= {});
          if (body.print === null) Reflect.deleteProperty(ballots, key);
          else ballots[key] = print(body.print);
        } else if (
          body.action === "printed" &&
          Array.isArray(body.items) &&
          body.items.length > 0 &&
          body.items.length <= 1200
        ) {
          for (const raw of body.items as unknown[]) {
            const item = readObject(raw);
            const oracle = id(item.oracleId),
              key = print(item.print),
              n = item.quantity;
            if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 500)
              throw new InvalidChange("Quantité invalide.");
            const totals = (data.copies[oracle] ??= {});
            totals[key] = (totals[key] ?? 0) + n;
          }
        } else throw new InvalidChange("Action inconnue.");
        return data;
      }
      if (cloud) {
        await cloud.edit<Activity>(
          "gallery",
          "activity",
          () => Promise.resolve({ votes: {}, copies: {} }),
          apply,
        );
        return;
      }
      const data = apply(await read());
      await mkdir(dir, { recursive: true });
      await publishFile(dir, "art-activity.json", JSON.stringify(data));
    });
    tail = run.catch(() => undefined);
    return run;
  }
  return { stats, update };
}
