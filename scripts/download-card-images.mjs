// Complète data/cards/images, le référentiel d'images de tous les projets voisins (Veillée le recopie).
// Usage : node scripts/download-card-images.mjs [--check] [--cube <clé>] [--limit N] [--force]
//   --check  compte ce qui manque, sans réseau ; sortie 1 s'il manque une image
// Couvre toutes les fiches du catalogue, les listes de data/arena-cubes et les terrains de base.
// Trois copies par carte : cards/<slug>.jpg, art/<slug>.jpg et, à la racine, <slug>.jpg.
// Les fiches ne sont jamais modifiées : ce dossier n'est pas suivi par git, elles ne doivent pas en dépendre.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

const args = process.argv.slice(2);
const option = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : null);
const [check, force] = [args.includes("--check"), args.includes("--force")];
const cube = option("--cube");
const limit = option("--limit") === null ? Infinity : Number(option("--limit"));

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const images = resolve("data/cards/images");
const slugOf = (name) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** L'édition choisie par la fiche, toujours chez Scryfall, même si la fiche cite un miroir. */
function printing(card) {
  const url = card.image?.url ?? card.imageUrl ?? "";
  const id = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/;
  return id.exec(url)?.[0] ?? card.scryfallId ?? null;
}

const items = resolve("data/cards/items");
const catalogue = readdirSync(items)
  .filter((file) => file.endsWith(".json"))
  .map((file) => read(join(items, file)));
const cards = catalogue
  .filter((card) => cube === null || card.presentInCubes?.includes(cube))
  .map((card) => ({ name: card.name, slug: card.slug, id: printing(card) }));
const known = new Set(
  catalogue.flatMap((card) => [slugOf(card.name), slugOf(card.name.split(" // ")[0])]),
);
const arena = resolve("data/arena-cubes");
const extra = ["Plains", "Island", "Swamp", "Mountain", "Forest"].map((name) => ({
  name,
  cube: "basics",
}));
for (const key of existsSync(arena) ? readdirSync(arena) : []) {
  const list = join(arena, key, "list.json");
  if (!existsSync(list)) continue;
  for (const name of Object.values(read(list).sections).flat()) extra.push({ name, cube: key });
}
for (const { name, cube: from } of extra) {
  const slug = slugOf(name);
  if (
    known.has(slug) ||
    known.has(slugOf(name.split(" // ")[0])) ||
    (cube !== null && cube !== from)
  )
    continue;
  known.add(slug);
  cards.push({ name, slug, id: null });
}

const files = ({ slug }) => ({
  card: join(images, "cards", `${slug}.jpg`),
  art: join(images, "art", `${slug}.jpg`),
  root: join(images, `${slug}.jpg`),
});
const lacking = cards.filter(
  (card) => force || Object.values(files(card)).some((path) => !existsSync(path)),
);
console.log(
  `${cards.length} cartes, ${lacking.length} ${force ? "à refaire" : "sans image complète"} · ${images}`,
);
if (check) {
  for (const { name } of lacking.slice(0, 20)) console.log(`  ${name}`);
  if (lacking.length > 20) console.log(`  … et ${lacking.length - 20} autres`);
  process.exit(lacking.length ? 1 : 0);
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
// Sans « image/webp » : le serveur rendrait du WebP sous un nom en .jpg, que d'autres lecteurs refusent.
const headers = {
  "User-Agent": "card-image-cache/1.0",
  Accept: "image/jpeg,application/json;q=0.9",
};
async function get(url) {
  for (let attempt = 0; ; attempt++) {
    const answer = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) }).catch(
      (error) => error,
    );
    if (answer.ok) return answer;
    const status = answer.status ?? 0;
    if (attempt === 3 || (status !== 0 && status !== 429 && status < 500)) {
      throw new Error(`${status || answer.message} · ${url}`);
    }
    await pause(status === 429 ? 30_000 : 1000 * 2 ** attempt);
  }
}

// L'API demande dix requêtes par seconde au plus ; les fichiers d'images n'ont pas cette limite.
let turn = Promise.resolve();
function lookup(name) {
  const url = `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(name)}`;
  const mine = turn.then(() => get(url));
  turn = mine.catch(() => {}).then(() => pause(120));
  return mine.then((answer) => answer.json());
}

let received = 0;
async function save(url, path) {
  const bytes = Buffer.from(await (await get(url)).arrayBuffer());
  if (bytes.length < 1000 || bytes.readUInt16BE(0) !== 0xffd8)
    throw new Error(`pas un JPEG · ${url}`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(`${path}.part`, bytes);
  renameSync(`${path}.part`, path);
  received += bytes.length;
}

let done = 0;
const failed = [];
async function complete(card) {
  const { card: full, art, root } = files(card);
  const address = (id, size) =>
    `https://cards.scryfall.io/${size}/front/${id[0]}/${id[1]}/${id}.jpg`;
  const fetchBoth = async (id) => {
    if (force || !existsSync(full)) await save(address(id, "normal"), full);
    if (force || !existsSync(art)) await save(address(id, "art_crop"), art);
  };
  try {
    if (!card.id) throw new Error("édition inconnue");
    await fetchBoth(card.id);
  } catch (error) {
    if (card.id && !error.message.startsWith("404")) throw error;
    await fetchBoth((await lookup(card.name)).id);
  }
  if (force || !existsSync(root)) copyFileSync(full, root);
}

const queue = lacking.slice(0, limit);
const total = queue.length;
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let card = queue.shift(); card; card = queue.shift()) {
      await complete(card).catch((error) => failed.push(`${card.name} : ${error.message}`));
      if (++done % 100 === 0) console.log(`${done}/${total}`);
    }
  }),
);
console.log(
  `${total - failed.length} complétées, ${failed.length} en échec, ${(received / 1e6).toFixed(0)} Mo reçus`,
);
for (const line of failed) console.warn(`  ${line}`);
process.exitCode = failed.length ? 1 : 0;
