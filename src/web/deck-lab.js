import { getCardDisplayName, readCardLanguage } from "./card-language.js";
import { prepareDeckPhotoRegions } from "./deck-photo-upload.js";
import {printList} from "./proxy-transfer.js";
import { formatMtgaDeckText, parseMtgaDeckText } from "./mtga-deck-text.js";

let initialized = false;
let latestResult = null;
let cubeLoading = false;
let photoReviewRequired = false;
let analysisPending = false;

function updatePhotoGate() {
  element("deck-lab-rate").disabled = analysisPending;
  element("deck-lab-pimp").disabled = analysisPending;
}

const AXES = [
  ["power", "Puissance"],
  ["synergy", "Synergie"],
  ["curve", "Courbe"],
  ["mana", "Mana"],
  ["interaction", "Interaction"],
];

function element(id) {
  return document.getElementById(id);
}

function node(tag, className, content) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (content !== undefined) item.textContent = content;
  return item;
}

function setStatus(message, kind = "info") {
  const status = element("deck-lab-status");
  status.textContent = message;
  status.dataset.kind = kind;
}

function updateCount() {
  const text = element("deck-lab-text").value;
  const count = element("deck-lab-count");
  if (!text.trim()) {
    count.textContent =
      "Rate : jusqu'à 40 cartes, terrains de base manquants ajoutés virtuellement. Pimp : au moins 22 cartes hors terrain parmi 45 cartes non basiques maximum, terrains adaptés au deck.";
    return;
  }
  try {
    const parsed = parseMtgaDeckText(text);
    const nonbasicCount = [...parsed.cards, ...parsed.sideboardCards].reduce(
      (sum, card) => sum + card.count,
      0,
    );
    count.textContent = `${parsed.totalCount} carte(s) de maindeck · ${parsed.sideboardCount} en réserve · ${nonbasicCount}/45 carte(s) non basiques pour Pimp`;
  } catch (error) {
    count.textContent = error.message;
  }
}

function invalidateResult() {
  latestResult = null;
  element("deck-lab-result").replaceChildren(
    node("p", "", "La liste a changé. Relancez l'analyse pour afficher le nouveau résultat."),
  );
}

function displayName(name, translations) {
  return getCardDisplayName({ name, frenchName: translations?.[name] }, readCardLanguage());
}

function renderRating(parent, rating, label, translations) {
  const section = node("section", "deck-lab-rating");
  section.append(node("h3", "", label));
  const headline = node("p", "deck-lab-score");
  headline.append(node("strong", "", `${rating.score}/100`));
  headline.append(node("span", "", `Repère ${rating.tier} · ${rating.archetype}`));
  section.append(headline);
  const axes = node("div", "deck-lab-axes");
  const synergyEvaluated = rating.audit.synergy.evaluated !== false;
  for (const [key, axisLabel] of AXES) {
    const row = node("div", "deck-lab-axis");
    row.append(node("span", "", axisLabel));
    if (key === "synergy" && !synergyEvaluated) {
      row.append(node("strong", "", "non évaluée"));
      axes.append(row);
      continue;
    }
    const meter = node("meter");
    meter.min = 0;
    meter.max = 100;
    meter.value = rating.axes[key];
    meter.setAttribute("aria-label", axisLabel);
    row.append(meter, node("strong", "", `${rating.axes[key]}/100`));
    axes.append(row);
  }
  section.append(axes);
  const names = (cards) => cards.map((name) => displayName(name, translations)).join(", ");
  const evidence = rating.evidence;
  const explanations = [
    [
      "Quelles cartes portent la puissance ?",
      `Score moyen des sorts : ${evidence.power.average.toFixed(1)}/55. Exemples : ${names(evidence.power.examples) || "aucun sort"}.`,
    ],
    [
      "Le plan est-il assemblé ?",
      !synergyEvaluated
        ? "Ce cube n'a pas de profil d'archétypes : la synergie n'est pas évaluée et ne pèse pas dans la note."
        : evidence.synergy.archetype
          ? `${evidence.synergy.alignedCount} carte(s) alignée(s) avec ${evidence.synergy.archetype}. ${names(evidence.synergy.examples)}`
          : "Aucune famille d'archétype confirmée par le profil du cube.",
    ],
    [
      "Le deck démarre-t-il assez tôt ?",
      `${evidence.curve.earlyActions} action(s) précoces ; coût moyen effectif ${evidence.curve.averageCost.toFixed(1)}. Répartition ≤1/2/3/4/5/6+ : ${evidence.curve.distribution.join("·")} (référence ${evidence.curve.targetDistribution.map((count) => Math.round(count)).join("·")}).`,
    ],
    [
      "Le mana soutient-il les couleurs ?",
      `${evidence.mana.lands} terrains. ${evidence.mana.colors.map(({ color, sources, target }) => `${color} ${sources}/${target} sources visées`).join(" · ") || "Aucune couleur requise"}.`,
    ],
    [
      "Comment répondre aux menaces ?",
      `${evidence.interaction.count} réponse(s) repérée(s). ${names(evidence.interaction.examples) || "Aucun exemple"}.`,
    ],
  ];
  const why = node("div", "deck-lab-evidence");
  for (const [question, answer] of explanations) {
    const item = node("p");
    item.append(node("strong", "", question), document.createTextNode(` ${answer}`));
    why.append(item);
  }
  section.append(why);
  for (const [heading, items] of [
    ["Points forts", rating.strengths],
    ["Points à surveiller", rating.weaknesses],
    ["Pistes", rating.recommendations],
  ]) {
    if (!items?.length) continue;
    section.append(node("h4", "", heading));
    const list = node("ul");
    for (const message of items) list.append(node("li", "", message));
    section.append(list);
  }
  section.append(node("p", "deck-lab-hint", `${rating.formulaVersion} · ${rating.scoreMeaning}`));
  const audit = node("details", "deck-lab-audit");
  audit.append(node("summary", "", "Détail du score et facteurs"));
  const breakdown = node("ul");
  for (const contribution of rating.audit.contributions) {
    const axisLabel = AXES.find(([key]) => key === contribution.axis)?.[1] ?? contribution.axis;
    breakdown.append(
      node(
        "li",
        "",
        `${axisLabel} : ${contribution.weightedPoints.toFixed(1)} point(s) (${contribution.score}/100 × ${Math.round(contribution.weight * 100)} %).`,
      ),
    );
  }
  const { bombDensityBonus, fastManaBonus } = rating.audit.power.components;
  if (bombDensityBonus > 0) {
    breakdown.append(node("li", "", `Bonus de densité de bombes : +${bombDensityBonus}.`));
  }
  if (fastManaBonus > 0) {
    breakdown.append(node("li", "", `Bonus de mana rapide : +${fastManaBonus}.`));
  }
  if (!synergyEvaluated) {
    breakdown.append(
      node("li", "", "Synergie non évaluée : les autres axes se partagent la note."),
    );
  }
  for (const pack of rating.audit.synergy.packages) {
    breakdown.append(
      node(
        "li",
        "",
        `Plan détecté : ${pack.label} (${names([...pack.enablers, ...pack.supportCards])} → ${names(pack.payoffs)}). Repère qualitatif, non compté dans la note.`,
      ),
    );
  }
  audit.append(breakdown);
  section.append(audit);
  parent.append(section);
}

function renderCardList(parent, heading, cards, translations) {
  const section = node("section", "deck-lab-card-list");
  const total = cards.reduce((sum, card) => sum + card.count, 0);
  section.append(node("h4", "", `${heading} (${total})`));
  if (cards.length === 0) {
    section.append(node("p", "deck-lab-hint", "Aucune."));
  } else {
    const list = node("ul");
    for (const card of cards) {
      list.append(node("li", "", `${card.count} × ${displayName(card.name, translations)}`));
    }
    section.append(list);
  }
  parent.append(section);
}

function renderRetouch(parent, retouch, translations) {
  const section = node("section", "deck-lab-swaps");
  section.append(node("h3", "", "Échanges depuis votre deck"));
  if (retouch.swaps.length === 0) {
    section.append(
      node("p", "deck-lab-hint", "Aucun échange avec la réserve ne gagne au moins un point."),
    );
    parent.append(section);
    return;
  }
  const list = node("ol");
  for (const swap of retouch.swaps) {
    const gains = AXES.flatMap(([key, label]) => {
      const delta = swap.axes[key];
      return delta ? [`${label} ${delta > 0 ? "+" : ""}${delta}`] : [];
    });
    list.append(
      node(
        "li",
        "",
        `Retirer ${displayName(swap.remove, translations)}, ajouter ${displayName(swap.add, translations)} : ${swap.scoreBefore} → ${swap.scoreAfter} (+${swap.scoreAfter - swap.scoreBefore}) · ${gains.join(", ")}`,
      ),
    );
  }
  section.append(list);
  section.append(
    node(
      "p",
      "deck-lab-hint",
      `Avec ces échanges, votre deck passe de ${retouch.scoreBefore} à ${retouch.scoreAfter}/100, sans changer de couleurs ni de nombre de terrains.`,
    ),
  );
  parent.append(section);
}

function renderResult(result) {
  const root = element("deck-lab-result");
  root.replaceChildren();
  root.append(
    node(
      "p",
      "deck-lab-hint",
      `Cube ${result.context.cubeKey} · ${result.context.snapshotId ? `snapshot ${result.context.snapshotId}` : "snapshot indisponible"} · ${result.input.poolCount} carte(s) en entrée`,
    ),
  );
  if (result.before) {
    root.append(node("p", "deck-lab-before", `Avant : ${result.before.score}/100`));
  }
  renderRating(
    root,
    result.rating,
    result.mode === "rate" ? "Note du deck" : "Construction proposée",
    result.translations,
  );
  const provenance = result.context.provenance;
  const sources = node("details", "deck-lab-provenance");
  sources.append(node("summary", "", "Sources et versions des données"));
  const sourceList = node("ul");
  for (const [label, value] of [
    ["Couverture", result.context.coverage],
    ["Source", provenance.source],
    ["Catalogue", `${provenance.catalogCardCount} cartes · ${provenance.catalogGeneratedAt}`],
    ["Classement de puissance", provenance.powerRankingId],
    ["SHA-256 du snapshot", provenance.snapshotSha256],
    ["SHA-256 de la source", provenance.snapshotSourceSha256],
    ["SHA-256 du profil", provenance.profileSourceSha256],
    ["Version du profil", provenance.archetypeModelVersion],
  ]) {
    if (value) sourceList.append(node("li", "", `${label} : ${value}`));
  }
  sources.append(sourceList);
  root.append(sources);
  if (result.retouch) renderRetouch(root, result.retouch, result.translations);
  if (result.build) {
    const build = result.build;
    root.append(node("h3", "deck-lab-build-title", build.title));
    const lists = node("div", "deck-lab-card-grid");
    renderCardList(lists, "À ajouter au maindeck", build.add, result.translations);
    renderCardList(lists, "À retirer du maindeck", build.remove, result.translations);
    renderCardList(lists, "Cartes retenues", build.keep, result.translations);
    renderCardList(lists, "Cartes écartées", build.reserve, result.translations);
    root.append(lists);
    const basics = Object.entries(build.basicLands).filter(([, count]) => count > 0);
    root.append(
      node(
        "p",
        "deck-lab-basics",
        `Terrains de base : ${basics.map(([name, count]) => `${count} × ${displayName(name, result.translations)}`).join(" · ") || "aucun"}`,
      ),
    );
    const copy = node("button", "deck-lab-copy", "Copier la liste (format MTGA)");
    copy.type = "button";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(
          formatMtgaDeckText({
            deckName: build.title,
            cards: build.final,
            basicLands: build.basicLands,
          }),
        );
        setStatus("Deck proposé copié au format MTGA.", "success");
      } catch {
        setStatus("Copie impossible sur cet appareil.", "error");
      }
    });
    const print=node("button","deck-lab-copy","Imprimer le deck proposé");
    print.type="button";print.onclick=()=>printList(formatMtgaDeckText({cards:build.final,basicLands:build.basicLands}),element("deck-lab-cube").value);
    root.append(copy,print);
    root.append(
      node("p", "deck-lab-hint", "La disponibilité de chaque carte dans Arena n'est pas vérifiée."),
    );
  }
  if (result.warnings?.length) {
    const warnings = node("ul", "deck-lab-warnings");
    for (const warning of result.warnings) warnings.append(node("li", "", warning));
    root.append(warnings);
  }
}

async function readResponse(response) {
  const body = await response.json();
  if (!response.ok || body.ok !== true) {
    throw new Error(body.error?.message ?? "L'analyse a échoué.");
  }
  return body;
}

async function analyze(mode) {
  const text = element("deck-lab-text").value;
  const cubeKey = element("deck-lab-cube").value;
  if (!cubeKey) {
    setStatus("Choisissez un cube de référence.", "error");
    return;
  }
  try {
    const parsed = parseMtgaDeckText(text);
    if (mode === "rate" && parsed.totalCount > 40) {
      throw new Error("Rate my deck accepte au maximum 40 cartes dans le maindeck.");
    }
    if (
      mode === "pimp" &&
      [...parsed.cards, ...parsed.sideboardCards].reduce((sum, card) => sum + card.count, 0) > 45
    ) {
      throw new Error("Pimp my deck accepte au maximum 45 cartes non basiques, réserve comprise.");
    }
  } catch (error) {
    setStatus(error.message, "error");
    return;
  }
  analysisPending = true;
  updatePhotoGate();
  setStatus("Analyse du deck en cours…");
  try {
    const response = await fetch("/api/deck-lab/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, mode, cubeKey }),
    });
    const result = await readResponse(response);
    if (text !== element("deck-lab-text").value || cubeKey !== element("deck-lab-cube").value) {
      setStatus(
        "La liste a changé pendant l'analyse. Relancez-la pour obtenir le nouveau résultat.",
      );
      return;
    }
    latestResult = result;
    renderResult(result);
    setStatus(mode === "rate" ? "Deck noté." : "Construction proposée.", "success");
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    analysisPending = false;
    updatePhotoGate();
  }
}

async function recognizePhoto(file) {
  if (!file) return;
  const cubeKey = element("deck-lab-cube").value;
  if (!cubeKey) {
    setStatus("Choisissez un cube avant d'importer une photo.", "error");
    return;
  }
  const currentText = element("deck-lab-text").value;
  setStatus("Reconnaissance de la photo en cours…");
  try {
    const images = await prepareDeckPhotoRegions(file);
    const response = await fetch("/api/tournaments/recognize-deck", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images, cubeKey }),
    });
    const recognized = await readResponse(response);
    if (currentText !== element("deck-lab-text").value) {
      setStatus(
        "La liste a changé pendant la reconnaissance. La photo n'a pas remplacé votre texte.",
      );
      return;
    }
    element("deck-lab-text").value = formatMtgaDeckText({
      deckName: recognized.archetype,
      cards: recognized.cards,
      basicLands: recognized.basicLands,
    });
    const titles = Array.isArray(recognized.unverifiedTitles) ? recognized.unverifiedTitles : [];
    photoReviewRequired = titles.length > 0;
    element("deck-lab-photo-review").hidden = titles.length === 0;
    element("deck-lab-photo-confirm").checked = true;
    const unresolved = element("deck-lab-unverified");
    unresolved.replaceChildren();
    if (titles.length > 0) {
      unresolved.append(node("p", "", "Titres à vérifier et ajouter manuellement si présents :"));
      const list = node("ul", "");
      for (const title of titles) list.append(node("li", "", title));
      unresolved.append(list);
    }
    updatePhotoGate();
    latestResult = null;
    element("deck-lab-result").replaceChildren(
      node("p", "", "Cliquez sur Rate my deck ou Pimp my deck pour lancer l'analyse."),
    );
    updateCount();
    setStatus(
      titles.length > 0
        ? "Photo analysée. Vérifiez chaque carte si besoin puis lancez l'analyse."
        : "Photo analysée : cartes reconnues. Cliquez sur Rate my deck ou Pimp my deck.",
      "success",
    );
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    element("deck-lab-photo").value = "";
  }
}

export async function initDeckLabView(preferredCubeKey) {
  if (initialized && element("deck-lab-cube").options.length > 1) return;
  if (!initialized) {
    initialized = true;
    element("deck-lab-text").addEventListener("input", () => {
      if (photoReviewRequired) {
        element("deck-lab-photo-confirm").checked = false;
        if (!element("deck-lab-text").value.trim()) {
          photoReviewRequired = false;
          element("deck-lab-photo-review").hidden = true;
          element("deck-lab-unverified").replaceChildren();
        }
      }
      updatePhotoGate();
      updateCount();
      invalidateResult();
    });
    element("deck-lab-cube").addEventListener("change", invalidateResult);
    element("deck-lab-photo-confirm").addEventListener("change", updatePhotoGate);
    element("deck-lab-print").onclick=()=>{
      if(photoReviewRequired&&!element("deck-lab-photo-confirm").checked)return setStatus("Confirmez la liste issue de la photo.","error");
      try{printList(element("deck-lab-text").value,element("deck-lab-cube").value);}catch(error){setStatus(error.message,"error");}
    };
    element("deck-lab-rate").addEventListener("click", () => void analyze("rate"));
    element("deck-lab-pimp").addEventListener("click", () => void analyze("pimp"));
    element("deck-lab-photo-trigger").addEventListener("click", () =>
      element("deck-lab-photo").click(),
    );
    element("deck-lab-photo").addEventListener(
      "change",
      (event) => void recognizePhoto(event.target.files?.[0]),
    );
    window.addEventListener("draftmaster:card-language-change", () => {
      if (latestResult) renderResult(latestResult);
    });
  }
  if (cubeLoading) return;
  cubeLoading = true;
  try {
    const response = await fetch("/api/tournaments/cubes");
    const body = await readResponse(response);
    const select = element("deck-lab-cube");
    select.replaceChildren(node("option", "", "Choisir un cube"));
    select.firstChild.value = "";
    for (const cube of body.cubes) {
      const option = node("option", "", cube.cubeName);
      option.value = cube.cubeKey;
      select.append(option);
    }
    if (body.cubes.some((cube) => cube.cubeKey === preferredCubeKey)) {
      select.value = preferredCubeKey;
    }
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    cubeLoading = false;
  }
}
