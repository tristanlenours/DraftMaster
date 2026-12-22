import { canRetextVariant } from "./proxy-retext-core.js";
import { cubeVariant } from "./workshop-print.js";

/**
 * Exact editions of physical cards. A scan is only retextured in French once its frame is known:
 * until then, and offline, the card prints as its plain scan.
 */
const BATCH = 75;

export function createEditionBook(fetchImpl = (...args) => fetch(...args)) {
  const editions = new Map();
  const asked = new Set();

  async function loadBatch(ids) {
    try {
      const response = await fetchImpl("/api/proxy-scans/editions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error);
      for (const edition of payload.editions) editions.set(edition.scryfallId, edition);
      return payload.editions.length > 0;
    } catch {
      // Asked again by the next print: the plain scan stands in meanwhile.
      for (const id of ids) asked.delete(id);
      return false;
    }
  }

  let queue = Promise.resolve(false);
  return {
    /** The edition's frame and faces, from the shared catalog entry when it already has them. */
    find(card, entry) {
      const id = card.workshopPrint;
      return (
        [entry?.classic, entry?.original].find((variant) => variant?.scryfallId === id && id) ??
        editions.get(id)
      );
    },
    /** Resolves to true when new editions were learned. */
    load(ids) {
      const missing = [...new Set(ids)].filter((id) => id && !editions.has(id) && !asked.has(id));
      for (const id of missing) asked.add(id);
      queue = queue.then(async () => {
        let learned = false;
        for (let i = 0; i < missing.length; i += BATCH)
          learned = (await loadBatch(missing.slice(i, i + BATCH))) || learned;
        return learned;
      });
      return queue;
    },
  };
}

/** Same edition as the physical card, with the French text the catalog knows. */
export function exactEntry(card, base, edition) {
  const print = cubeVariant(card);
  return {
    ...base,
    classic: edition
      ? {
          ...edition,
          exactPrint: true,
          treatmentLabel: print.treatmentLabel,
          pngUrl: print.pngUrl,
          largeUrl: print.largeUrl,
        }
      : print,
    original: null,
  };
}

/** Frame effects that keep the standard M15 title, type and text boxes. */
const STANDARD_EFFECTS = new Set(["legendary", "enchantment", "nyxtouched", "snow", "miracle"]);

/** An exact edition is never redrawn: its own frame must take the French text cleanly. */
function hasStandardFrame(card, edition) {
  const faces = [card, ...(edition.backFace ? [edition.backFace] : [])];
  return (
    !edition.borderless &&
    (edition.frameEffects ?? []).every((effect) => STANDARD_EFFECTS.has(effect)) &&
    faces.every(({ typeLine }) => canRetextVariant(edition, { name: card.name, typeLine }))
  );
}

/** Erasing a scan's text is only worth it when real French text replaces it. */
export function canTranslateExact(card, entry, edition) {
  if (!edition || !hasStandardFrame(card, edition)) return false;
  const { french, isFallback } = entry;
  if (french?.source === "custom") return true;
  if (isFallback && !card.frenchText) return false;
  return !card.oracleText || Boolean(french?.rulesText && french.rulesText !== card.oracleText);
}
