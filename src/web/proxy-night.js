import { workshop } from "./cube-workshop.js";
import { libraryCards, maybeCards, rememberCard } from "./proxy-library.js";
import { parseMtgaDeckText } from "./mtga-deck-text.js";
import { CUBE_CONFIGS } from "./cube-config.js";
const el = (id) => document.getElementById("night-" + id);
export function deckRows(parsed) {
  const rows = [...parsed.cards, ...parsed.sideboardCards];
  for (const [name, count] of Object.entries(parsed.basicLands)) {
    const n = count + parsed.sideboardBasicLands[name];
    if (n) rows.push({ name, count: n });
  }
  return rows;
}
export function night(s, entry, showBasket, preview, needsReview, reportPrinted) {
  const status = el("status");
  const key = () => "dm-printed:" + s.cube;
  function inventory() {
    try {
      return JSON.parse(localStorage.getItem(key()) || "{}");
    } catch {
      return {};
    }
  }
  function add(card, quantity = 1) {
    const id = card.oracleId;
    if (!libraryCardsCache.has(id)) rememberCard(card);
    const prev = s.basket.get(id);
    if (!prev || prev.quantity < quantity) s.basket.set(id, { quantity });
  }
  let libraryCardsCache;
  function context() {
    const list = workshop(s.cube),
      printed = inventory();
    libraryCardsCache = libraryCards();
    const cards = (list?.cards || []).map((c) => libraryCardsCache.get(c.oracleId) || c);
    const reversed = new Set(list?.history.map((e) => e.reverses));
    const added = new Set(
      list?.history
        .filter((e, i) => e.action === "swap" && !reversed.has(i))
        .map((e) => e.card.oracleId),
    );
    const fresh = cards.filter((c) => added.has(c.oracleId) && !printed[c.oracleId]);
    return { cards, fresh, printed, maybes: maybeCards(s.cube) };
  }
  function summary() {
    const { fresh, maybes, printed } = context();
    const candidates = maybes.filter((c) => !printed[c.oracleId]);
    el("report").textContent =
      CUBE_CONFIGS[s.cube]?.name +
      " · " +
      candidates.length +
      " suggestions à tester · " +
      fresh.length +
      " entrées non imprimées · " +
      [...fresh, ...candidates].filter((c) => needsReview(c, entry(c))).length +
      " textes à vérifier. La préparation ajoute les suggestions et entrées non imprimées au panier actuel.";
  }
  async function tokens(cards) {
    const ids = [
      ...new Set(
        cards
          .filter((c) => !c.isToken)
          .map((c) => c.oracleId)
          .filter((id) => /^[a-f0-9-]{36}$/iu.test(id)),
      ),
    ];
    if (!ids.length) throw Error("Aucune carte du catalogue à analyser.");
    status.textContent = "Recherche des jetons liés à " + ids.length + " cartes…";
    const cube = s.cube;
    const data = await (
      await fetch("/api/proxy-scans/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      })
    ).json();
    if (!data.ok) throw Error(data.error);
    if (cube !== s.cube) return;
    for (const card of data.cards) {
      add(card);
      s.cardModes.set(card.oracleId, "raw");
    }
    showBasket();
    status.textContent =
      data.cards.length +
      " jetons liés · " +
      data.missing +
      " références non résolues. Vérifiez les quantités.";
  }
  function bind(id, action) {
    const button = el(id);
    button.onclick = async () => {
      button.disabled = true;
      try {
        await action(context());
      } catch (e) {
        status.textContent = e.message;
      } finally {
        button.disabled = false;
      }
    };
  }
  const basket = () => [...s.basket.keys()].map((id) => libraryCardsCache.get(id)).filter(Boolean);
  bind("confirm", async ({ printed }) => {
    let count = 0;
    for (const [id, item] of s.basket) {
      printed[id] = (printed[id] || 0) + item.quantity;
      count += item.quantity;
    }
    localStorage.setItem(key(), JSON.stringify(printed));
    summary();
    status.textContent = count + " exemplaires enregistrés sur cet appareil.";
    const note = await reportPrinted();
    status.textContent = count + " exemplaires enregistrés sur cet appareil." + note;
  });
  bind("maybe", ({ maybes }) => {
    for (const card of maybes) add(card);
    showBasket();
    status.textContent = maybes.length + " cartes de la maybeboard dans le panier.";
  });
  bind("new", ({ fresh }) => {
    for (const card of fresh) add(card);
    showBasket();
    status.textContent = fresh.length + " nouvelles entrées.";
  });
  bind("tokens", () => tokens(basket()));
  bind("cube-tokens", ({ cards }) => tokens(cards));
  bind("all", async ({ fresh, maybes, printed }) => {
    for (const card of [...fresh, ...maybes]) if (!printed[card.oracleId]) add(card);
    for (const card of basket()) if (!card.isToken) s.cardModes.set(card.oracleId, "hybrid");
    showBasket();
    await tokens(basket());
  });
  bind("missing", ({ cards }) => {
    if (!cards.length) throw Error("Liste du cube indisponible.");
    const byName = new Map();
    for (const c of cards)
      for (const name of [c.name, c.frenchName, entry(c).french?.name])
        if (name) byName.set(name.toLowerCase(), c.oracleId);
    const counts = new Map();
    for (const c of cards) counts.set(c.oracleId, (counts.get(c.oracleId) || 0) + 1);
    let unknown = 0;
    for (const row of deckRows(parseMtgaDeckText(el("owned").value))) {
      const id = byName.get(row.name.toLowerCase());
      if (id) counts.set(id, Math.max(0, counts.get(id) - row.count));
      else unknown++;
    }
    let total = 0;
    for (const [id, n] of counts)
      if (n) {
        add(libraryCardsCache.get(id) || cards.find((c) => c.oracleId === id), n);
        total += n;
      }
    showBasket();
    status.textContent =
      total +
      (total === 1 ? " exemplaire manquant · " : " exemplaires manquants · ") +
      unknown +
      " noms hors cube ou non reconnus.";
  });
  bind("preview", preview);
  return summary;
}
