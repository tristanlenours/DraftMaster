import { toProxiedImageUrl } from "./proxy-renderer.js";

const el = (id) => document.getElementById("art-" + id);
const endpoint = "/api/proxy-scans/art";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const validPrint = (id) => uuid.test(id) || /^mpc:[a-z0-9_-]{20,100}$/iu.test(id);
function stored(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem("dm-art-" + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem("dm-art-" + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
function memberId() {
  const id = stored("member", null);
  if (uuid.test(id)) return id;
  const fresh = crypto.randomUUID?.();
  return fresh && save("member", fresh) ? fresh : null;
}
async function post(body) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw Error("Enregistrement dans la guilde indisponible.");
}
const empty = () => ({ votes: {}, copies: {}, mine: null, ok: false });
const total = (stats, key, id) => stats[key][id] || 0;
function collector(v) {
  return (
    v.borderless ||
    v.fullArt ||
    v.frameEffects?.length ||
    ["mps", "mp2", "sld", "spg", "sta", "exp", "zne"].includes(v.setCode.toLowerCase())
  );
}
function historical(v) {
  return v.releasedAt && v.releasedAt < "2003-07-28";
}
function ranked(prints, mode, stats, hearts, classic, selected, all) {
  const list = [...new Map(prints.filter(Boolean).map((v) => [v.scryfallId, v])).values()];
  const compare = (key) => (a, b) =>
    total(stats, key, b.scryfallId) - total(stats, key, a.scryfallId);
  const favorites = (v) => hearts.includes(v.scryfallId);
  const order = mode === "copies" ? ["copies", "votes"] : ["votes", "copies"];
  const sorted = list
    .filter((v) => mode !== "hearts" || favorites(v))
    .sort(
      (a, b) =>
        compare(order[0])(a, b) ||
        compare(order[1])(a, b) ||
        Number(favorites(b)) - Number(favorites(a)) ||
        (b.score || 0) - (a.score || 0),
    );
  if (all || mode !== "popular") return sorted;
  const priority = [
    selected,
    classic,
    sorted.find((v) => total(stats, "votes", v.scryfallId)),
    [...sorted].sort(compare("copies")).find((v) => total(stats, "copies", v.scryfallId)),
    sorted.find(collector),
    sorted.find(favorites),
    sorted.filter(historical).sort((a, b) => a.releasedAt.localeCompare(b.releasedAt))[0],
    ...sorted,
  ];
  const seen = new Set(),
    top = [];
  for (const variant of priority) {
    if (!variant) continue;
    const key = variant.illustrationId || variant.scryfallId;
    if (seen.has(key)) continue;
    seen.add(key);
    top.push(variant);
    if (top.length === 6) break;
  }
  return top;
}

export function createGallery({
  state,
  entryFor,
  activeFor,
  choose,
  add,
  details,
  redraw,
  normalize,
}) {
  const panel = el("gallery"),
    strip = el("strip"),
    member = memberId();
  let expanded = stored("expanded", false) === true,
    all = false,
    card,
    variants = [],
    stats = empty(),
    loading = false,
    failed = false;
  let timer,
    revision = 0,
    statsVersion = 0,
    items = [],
    index = 0,
    context = "";
  const cache = new Map();
  function draw() {
    if (!card || panel.hidden) return;
    const entry = entryFor(card),
      selected = activeFor(card, entry).variant,
      id = card.oracleId;
    const hearts = stored("hearts-" + id, []);
    const base = state.catalogEntries[id] || card.proxyEntry;
    const prints = [base?.classic, base?.original, ...variants, entry.classic, entry.original];
    const choices = ranked(prints, el("sort").value, stats, hearts, entry.classic, selected, all);
    el("title").textContent =
      (entry.french?.name || card.name) +
      (items.length > 1 ? " · " + (index + 1) + "/" + items.length : "");
    el("prev").disabled = el("next").disabled = items.length < 2;
    el("all").textContent = all ? "Sélection courte" : "Toutes les éditions";
    el("all").setAttribute("aria-pressed", String(all));
    el("add").textContent = state.basket.has(id) ? "Voir dans le panier" : "Ajouter au panier";
    el("status").textContent = loading
      ? "Recherche des éditions…"
      : failed
        ? "Scryfall indisponible · versions locales."
        : !choices.length
          ? "Aucun favori pour cette carte."
          : choices.length +
            (choices.length === 1 ? " visuel · " : " visuels · ") +
            (stats.ok
              ? "♥ privé · 1 vote par navigateur · ex. déclarés"
              : "Favoris sur cet appareil");
    const maxVotes = Math.max(0, ...Object.values(stats.votes)),
      maxCopies = Math.max(0, ...Object.values(stats.copies));
    const fragment = document.createDocumentFragment();
    for (const v of choices) {
      const pid = v.scryfallId,
        chosen = pid === selected.scryfallId;
      const article = document.createElement("article");
      article.className = "art-item";
      article.dataset.print = pid;
      article.innerHTML =
        '<button class="art-choice" type="button"><img loading="lazy" alt=""><strong></strong><span></span><span></span></button><div class="art-actions"><button class="art-heart" type="button"></button><button type="button" class="art-vote"></button><small></small></div>';
      const [choice, heart, vote] = article.querySelectorAll("button");
      const [edition, info] = choice.querySelectorAll("span");
      const votes = total(stats, "votes", pid),
        copies = total(stats, "copies", pid);
      const label =
        votes && votes === maxVotes
          ? "Choix guilde"
          : copies && copies === maxCopies
            ? "La plus imprimée"
            : pid === entry.classic.scryfallId
              ? "Classique"
              : historical(v)
                ? "Historique · " + v.releasedAt.slice(0, 4)
                : v.borderless
                  ? "Borderless"
                  : collector(v)
                    ? "Collector"
                    : "Alternative";
      const title = v.setCode.toUpperCase() + " #" + (v.collectorNumber || "—");
      choice.querySelector("strong").textContent = (chosen ? "✓ " : "") + label;
      edition.textContent =
        title + " · " + (v.lang === "fr" ? "FR" : "VO") + (v.highresImage ? " · HD" : "");
      info.textContent = v.artist || v.setName;
      choice.title =
        v.setName +
        " · " +
        (v.lang === "fr" ? "Français" : "Source en version originale") +
        " · " +
        (v.highresImage ? "HD déclarée" : "Définition à vérifier");
      choice.setAttribute("aria-pressed", String(chosen));
      const img = choice.querySelector("img");
      img.alt = card.name + " · " + title;
      img.onerror = () => {
        if (v.pngUrl && v.largeUrl && v.largeUrl !== v.pngUrl) {
          img.onerror = null;
          img.src = toProxiedImageUrl(v.pngUrl);
        }
      };
      img.src = toProxiedImageUrl(v.largeUrl || v.pngUrl);
      choice.onclick = () => choose(card, v);
      const liked = hearts.includes(pid);
      heart.textContent = liked ? "♥" : "♡";
      heart.setAttribute("aria-label", "Favori privé " + title);
      heart.setAttribute("aria-pressed", String(liked));
      heart.onclick = () => {
        if (save("hearts-" + id, liked ? hearts.filter((h) => h !== pid) : [...hearts, pid]))
          draw();
        else el("status").textContent = "Stockage des favoris indisponible.";
      };
      const mine = stats.mine === pid;
      vote.hidden = !stats.ok || !validPrint(pid);
      vote.disabled = !member;
      vote.setAttribute("aria-pressed", String(mine));
      vote.textContent = (mine ? "✓ " : "") + votes + " vote" + (votes > 1 ? "s" : "");
      vote.title = mine ? "Retirer mon vote" : "Voter pour cette édition";
      vote.onclick = async () => {
        vote.disabled = true;
        try {
          await post({ action: "vote", member, oracleId: id, print: mine ? null : pid });
          if (card?.oracleId === id) await loadStats();
        } catch (e) {
          if (card?.oracleId === id) el("status").textContent = e.message;
        } finally {
          vote.disabled = false;
        }
      };
      article.querySelector("small").textContent = stats.ok ? copies + " ex." : "";
      fragment.append(article);
    }
    strip.replaceChildren(fragment);
  }
  async function loadStats() {
    if (!card || !uuid.test(card.oracleId)) return;
    const version = ++statsVersion,
      id = card.oracleId;
    try {
      const res = await fetch(endpoint + "?oracleId=" + id, {
        headers: member ? { "X-Gallery-Member": member } : {},
        cache: "no-store",
      });
      if (!res.ok) return;
      const result = await res.json();
      if (version === statsVersion && card?.oracleId === id) {
        stats = result;
        draw();
      }
    } catch {
      /* Local choices remain available offline. */
    }
  }
  function focus() {
    const next = items[index];
    if (next && next.oracleId === card?.oracleId) {
      draw();
      return;
    }
    clearTimeout(timer);
    card = next;
    const version = ++revision;
    stats = empty();
    variants = [];
    failed = false;
    all = false;
    if (!card) return;
    const id = card.oracleId;
    variants = cache.get(id) || [];
    loading = !cache.has(id);
    draw();
    timer = setTimeout(async () => {
      void loadStats();
      if (!loading) return;
      try {
        const response = await fetch(
          "/api/proxy-scans/prints?" + new URLSearchParams({ oracleId: id, name: card.name }),
          { signal: AbortSignal.timeout(16000) },
        );
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!data.ok) throw Error();
        if (cache.size >= 80) cache.delete(cache.keys().next().value);
        cache.set(id, data.candidates || []);
        if (revision === version) variants = cache.get(id);
      } catch {
        if (revision === version) failed = true;
      } finally {
        if (revision === version) {
          loading = false;
          draw();
        }
      }
    }, 300);
  }
  el("mode").onclick = () => {
    expanded = !expanded;

    save("expanded", expanded);
    redraw();
  };
  el("all").onclick = () => {
    all = !all;
    el("sort").value = "popular";
    draw();
  };
  el("sort").onchange = () => {
    all = false;
    draw();
    if (["votes", "copies"].includes(el("sort").value)) void loadStats();
  };
  el("prev").onclick = () => {
    index = (index + items.length - 1) % items.length;
    focus();
  };
  el("next").onclick = () => {
    index = (index + 1) % items.length;
    focus();
  };
  el("more").onclick = () => details(card, activeFor(card, entryFor(card)).kind);
  el("add").onclick = () => {
    if (state.basket.has(card.oracleId)) expanded = false;
    add(card);
  };
  function render(filtered) {
    const term = normalize(state.searchQuery);
    if (!term && state.sourceKey === "BASKET" && !context.includes("|BASKET|")) expanded = false;
    const key = term + "|" + state.sourceKey + "|" + state.colorFilter + "|" + state.statusFilter;
    if (key !== context) {
      index = 0;
      context = key;
      all = false;
      el("sort").value = "popular";
    }
    items =
      expanded || term.length >= 2
          ? filtered.filter((c) => !c.printKey && !c.isToken && !state.projectEntries.has(c.oracleId))
        : [];
    if (term && items.length > 1) {
      const exact = items.findIndex(
        (c) => normalize(c.name) === term || normalize(entryFor(c).french?.name) === term,
      );
      if (exact > 0) items.unshift(...items.splice(exact, 1));
    }
    if (index >= items.length) index = 0;
    panel.hidden = !items.length;
    panel.classList.toggle("expanded", expanded);
    el("mode").setAttribute("aria-pressed", String(expanded));
    el("mode").textContent = expanded ? "Retour à la grille" : "Galerie";
    el("hint").textContent = expanded
      ? "Grand format · parcourez les cartes avec les flèches."
      : "Recherchez une carte pour comparer ses illustrations.";
    document.getElementById("proxy-cards-grid").hidden = expanded && !panel.hidden;
    document
      .getElementById("proxy-load-more-wrap")
      .classList.toggle("art-suppressed", expanded && !panel.hidden);
    focus();
  }
  async function printed(rows) {
    const items = rows
      .map(({ card, variant, quantity }) => ({
        oracleId: card.oracleId,
        print: variant.printId || variant.scryfallId,
        quantity,
      }))
      .filter((row) => uuid.test(row.oracleId) && validPrint(row.print));
    if (!items.length) return "";
    try {
      await post({ action: "printed", items });
      await loadStats();
      return " Quantités partagées avec la guilde.";
    } catch {
      return " Partage indisponible, historique local conservé.";
    }
  }
  return { render, printed };
}
