import { state } from "./app-state.js";
import { CUBE_CONFIGS } from "./cube-config.js";

const lists = new Map();
const errors = new Map();
const url = (cube) => "/api/proxy-scans/workshop?cube=" + encodeURIComponent(cube);
export function workshop(cube) {
  return lists.get(cube);
}
export function workshopError(cube) {
  return errors.get(cube);
}
const published = new Map();
function projectSuggestions(cube, list) {
  const report = state.cubesSuggestions[cube];
  if (!report) return;
  if (!published.has(cube)) published.set(cube, report);
  const base = published.get(cube);
  const dismissed = new Set(list.dismissed);
  const visible = base.maybeboard.filter(({ card }) => !dismissed.has(card.oracleId));
  if (!list.revision || !list.analysis) {
    state.cubesSuggestions[cube] = { ...base, maybeboard: visible };
    return;
  }
  const { recommendations, critical } = list.analysis;
  const byId = new Map(visible.map((item) => [item.card.oracleId, item]));
  const maybeboard = recommendations.flatMap(({ id, targets }) => {
    const item = byId.get(id);
    return item
      ? [
          {
            ...item,
            replacesCards: (item.replacesCards || []).filter((t) => targets.includes(t.name)),
          },
        ]
      : [];
  });
  const ids = new Set(list.cards.map((card) => card.oracleId));
  const upgrades = Object.fromEntries(
    Object.entries(base.upgrades || {}).filter(
      ([, proposal]) =>
        ids.has(proposal.targetCard.oracleId) &&
        !critical.includes(proposal.targetCard.oracleId) &&
        !ids.has(proposal.suggestedCard.oracleId),
    ),
  );
  state.cubesSuggestions[cube] = { ...base, maybeboard, upgrades };
}
export function install(cube, result) {
  const list = result.list;
  if ((lists.get(cube)?.revision ?? -1) > list.revision) return;
  lists.set(cube, {
    ...list,
    editable: result.editable,
    ids: new Set(list.cards.map((c) => c.oracleId)),
  });
  projectSuggestions(cube, list);
  errors.delete(cube);
}
export async function refreshWorkshop(cube) {
  try {
    const result = await (await fetch(url(cube), { cache: "no-store" })).json();
    if (!result.ok) throw new Error(result.error);
    install(cube, result);
  } catch (error) {
    errors.set(cube, error.message);
  }
}
export function inWorkshop(card, cube) {
  return workshop(cube)?.ids.has(card.oracleId) ?? card.presentInCubes?.includes(cube) ?? false;
}
export function currentCards(cube, all) {
  const list = workshop(cube);
  if (!list) return [...all.values()].filter((c) => c.presentInCubes?.includes(cube));
  return [
    ...new Map(list.cards.map((ref) => [ref.oracleId, all.get(ref.oracleId) || ref])).values(),
  ];
}
const verdicts = { keep: "Garder", retry: "Retester", cut: "Sortir" };
function describe(event) {
  if (event.action === "maybe-edition")
    return "Édition de la maybeboard · " + event.card.name + " · " + event.card.setCode + " #" + event.card.collectorNumber;
  if (event.action === "import") return "Import CubeCobra · " + event.count + " exemplaires";
  if (event.action === "remove") return "Retrait · " + event.removed.name;
  if (event.action === "add" || event.action === "edition")
    return (event.action === "add" ? "Ajout · " : "Édition · ") + event.card.name + " · " + event.card.setCode + " #" + event.card.collectorNumber;
  if (event.action === "review")
    return (
      "Essai de " +
      event.author +
      " · échange n° " +
      (event.exchange + 1) +
      " · " +
      verdicts[event.verdict] +
      " · " +
      event.comment
    );
  if (event.action === "undo") return "Annulation de l’échange n° " + (event.reverses + 1);
  if (event.action === "swap") return event.removed.name + " → " + event.card.name;
  return (
    (event.action === "suggest" ? "Ajout à la maybeboard · " : "Retrait de la maybeboard · ") +
    event.card.name
  );
}
function renderAnalysis(panel, list) {
  const analysis = list.analysis;
  const details = document.createElement("details");
  details.id = "workshop-analysis";
  const summary = document.createElement("summary");
  const weak = analysis.archetypes.filter((a) => a.members.length < a.baseline);
  summary.textContent =
    "Analyse v" +
    list.revision +
    " · " +
    Object.keys(analysis.tiers).length +
    "/" +
    analysis.unique +
    " cartes classées · " +
    weak.length +
    " archétypes en recul";
  details.append(summary);
  function line(text) {
    const p = document.createElement("p");
    p.textContent = text;
    details.append(p);
  }
  line(
    "Base " +
      analysis.snapshot +
      " · " +
      analysis.model +
      ". Les suggestions privilégient les sorties disponibles et les archétypes en recul. Les rôles proviennent du dernier profil publié.",
  );
  if (analysis.unknown.length) line("Hors catalogue · " + analysis.unknown.join(", "));
  for (const arch of [...analysis.archetypes].sort(
    (a, b) => a.members.length - a.baseline - (b.members.length - b.baseline),
  )) {
    const stats = arch.families
      .map((f) => (f.count < f.minimum ? "⚠ " : "") + f.name + " " + f.count + "/" + f.minimum)
      .join(" · ");
    line(
      arch.name +
        " — " +
        arch.members.length +
        " cartes sur " +
        arch.baseline +
        " référencées · effectif / minimum · " +
        stats +
        (arch.affinities.length
          ? " · Affinités à confirmer, hors minima · " +
            list.cards
              .filter((c) => arch.affinities.includes(c.oracleId))
              .map((c) => c.name)
              .join(", ")
          : ""),
    );
  }
  panel.append(details);
}
function renderReviews(panel, list, active, save) {
  const details = document.createElement("details");
  details.id = "workshop-reviews";
  const summary = document.createElement("summary");
  summary.textContent = "Retours de partie · " + active.length + " échange(s) en jeu";
  details.append(summary);
  const form = document.createElement("form");
  form.className = "proxy-fr-form";
  form.innerHTML = `<label>Échange testé<select name="exchange" class="proxy-select"></select></label>
 <div role="status"></div>
 <label>Pseudo<input name="author" class="proxy-input" required maxlength="60"></label>
 <label>Avis<select class="proxy-select" name="verdict"><option value="retry">Retester</option><option value="keep">Garder</option><option value="cut">Sortir</option></select></label>
 <label>Retour sur la partie<textarea name="comment" class="proxy-textarea" maxlength="600" rows="2"></textarea></label>
 <button class="proxy-btn-primary">Partager mon avis</button>`;
  const select = form.querySelector("select");
  for (const item of active.slice().reverse())
    select.add(new Option(describe(item), String(list.history.indexOf(item))));
  select.onchange = () => {
    const notes = list.history.filter(
      (e) => e.action === "review" && e.exchange === Number(select.value),
    );
    const report = form.querySelector('[role="status"]');
    report.textContent = notes.length
      ? Object.entries(verdicts)
          .map(([v, label]) => label + " " + notes.filter((n) => n.verdict === v).length)
          .join(" · ")
      : "Premier essai à documenter";
    for (const n of notes) {
      const p = document.createElement("p");
      p.textContent = n.author + " · " + verdicts[n.verdict] + " · " + n.comment;
      report.append(p);
    }
  };
  select.onchange();
  form.onsubmit = (e) => {
    e.preventDefault();
    save({ ...Object.fromEntries(new FormData(form)), exchange: Number(select.value) });
  };
  details.append(form);
  panel.append(details);
}
export function createWorkshopUI({ redraw, notify, addToBasket, showCards }) {
  const panel = document.getElementById("proxy-workshop");
  const dialog = document.getElementById("workshop-dialog");
  const select = document.getElementById("workshop-out");
  const confirm = document.getElementById("workshop-confirm");
  const message = document.getElementById("workshop-message");
  let busy = false;
  async function apply(cube, list, action, card, slot, feedback = {}) {
    if (busy) return;
    busy = true;
    confirm.disabled = true;
    try {
      const response = await fetch(url(cube), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...feedback,
          base: list.base,
          revision: list.revision,
          action,
          oracleId: card?.oracleId,
          scryfallId: card?.scryfallId,
          slot,
        }),
      });
      const result = await response.json();
      if (!result.ok) {
        if (response.status === 409) {
          await refreshWorkshop(cube);
          redraw();
        }
        throw new Error(result.error);
      }
      install(cube, result);
      if (action === "swap") addToBasket(card);
      if (dialog.open) dialog.close();
      redraw();
      notify(
        describe(result.list.history.at(-1)) + (action === "swap" ? " · ajoutée au panier." : ""),
        "success",
      );
    } catch (error) {
      if (dialog.open) {
        message.textContent = error.message;
        return;
      }
      notify(error.message, "error");
    } finally {
      busy = false;
      confirm.disabled = false;
    }
  }
  function swap(cube, card) {
    const list = workshop(cube);
    if (!list?.editable || busy) return;
    const suggestion = state.cubesSuggestions[cube]?.maybeboard?.find(
      (m) => m.card.oracleId === card.oracleId,
    );
    const analysis = list.analysis;
    const active = analysis?.recommendations.find((r) => r.id === card.oracleId);
    const recommended = (suggestion?.replacesCards || []).filter(
      (r) => !analysis || active?.targets.includes(r.name),
    );
    const filter = document.getElementById("workshop-filter");
    const detail = document.getElementById("workshop-reason");
    const options = list.cards
      .map((c, slot) => ({ c, slot, reason: recommended.find((r) => r.name === c.name) }))
      .sort((a, b) => Number(!!b.reason) - Number(!!a.reason) || a.c.name.localeCompare(b.c.name));
    document.getElementById("workshop-title").textContent = "Intégrer " + card.name;
    document.getElementById("workshop-subtitle").textContent =
      CUBE_CONFIGS[cube].name + " · " + list.cards.length + " cartes · v" + list.revision;
    filter.value = message.textContent = "";
    const update = () => {
      const chosen = options.find((o) => String(o.slot) === select.value);
      detail.textContent = analysis?.critical.includes(chosen?.c.oracleId)
        ? "Cette sortie touche une famille de synergie déjà au seuil minimum ou en dessous."
        : chosen?.reason?.reason || "";
      confirm.disabled = !chosen || busy;
      confirm.textContent = chosen
        ? "Sortir " + chosen.c.name + " et ajouter " + card.name + " au panier"
        : "Choisir une carte à sortir";
    };
    filter.oninput = () => {
      const term = filter.value.trim().toLowerCase();
      const found = options.filter((o) => o.c.name.toLowerCase().includes(term));
      select.replaceChildren(
        new Option("Choisir une carte…", ""),
        ...found.map(
          (o) =>
            new Option((o.reason ? "★ " : "") + o.c.name + " · n° " + (o.slot + 1), String(o.slot)),
        ),
      );
      select.value = "";
      update();
    };
    select.onchange = update;
    filter.oninput();
    confirm.onclick = () => {
      if (select.value !== "") void apply(cube, list, "swap", card, Number(select.value));
    };
    dialog.showModal();
  }
  function render(cube, all) {
    const list = workshop(cube);
    panel.replaceChildren();
    const title = document.createElement("strong");
    title.textContent = CUBE_CONFIGS[cube].name + " · Liste partagée";
    panel.append(title);
    function button(text, action) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "proxy-mini-btn";
      btn.textContent = text;
      btn.onclick = action;
      panel.append(btn);
    }
    button("Actualiser", async () => {
      await refreshWorkshop(cube);
      redraw();
    });
    if (workshopError(cube)) panel.append("Actualisation impossible · " + workshopError(cube));
    if (!list) return;
    button(list.cards.length + " cartes · v" + list.revision, () => showCards(cube));
    button("Exporter la liste", () => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([list.cards.map((c) => "1 " + c.name).join("\n") + "\n"], {
          type: "text/plain;charset=utf-8",
        }),
      );
      link.download = cube + "-v" + list.revision + ".txt";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
    const undone = new Set(list.history.map((event) => event.reverses));
    const boundary = list.history.findLastIndex(e => e.action === "import" || e.action === "remove");
    const changes = list.history.filter(
      (event, index) => index > boundary && event.action === "swap" && !undone.has(index),
    );
    const added = new Map(
      changes.filter((e) => list.ids.has(e.card.oracleId)).map((e) => [e.card.oracleId, e.card]),
    );
    if (added.size)
      button("Au panier · " + added.size + (added.size === 1 ? " entrée" : " entrées"), () => {
        for (const card of added.values()) addToBasket(all.get(card.oracleId) || card);
        showCards("BASKET");
      });
    if (list.analysis) renderAnalysis(panel, list);
    else panel.append("Analyse indisponible pour cette version.");
    const active = changes.filter(
      (event) => changes.findLast((item) => item.slot === event.slot) === event,
    );
    if (active.length)
      renderReviews(panel, list, active, (feedback) =>
        apply(cube, list, "review", null, null, feedback),
      );
    if (list.editable && changes.length)
      button("Annuler le dernier échange", () => {
        if (window.confirm("Annuler pour toute la guilde · " + describe(changes.at(-1)) + " ?"))
          void apply(cube, list, "undo");
      });
    const details = document.createElement("details");
    details.innerHTML =
      "<summary>Historique et synchronisation</summary><p>Les échanges modifient la liste partagée de DraftMaster. CubeCobra et les drafts conservent leur version publiée.</p>";
    for (const [index, event] of [...list.history.entries()].reverse()) {
      const line = document.createElement("p");
      line.textContent =
        "n° " +
        (index + 1) +
        " · " +
        new Date(event.at).toLocaleString("fr-FR") +
        " · " +
        describe(event);
      details.append(line);
    }
    if (!list.editable)
      details.append("Modifications réservées au site protégé par le mot de passe de guilde.");
    panel.append(details);
  }
  function controls(cube, card, suggested) {
    const list = workshop(cube);
    if (!list?.editable || list.ids.has(card.oracleId)) return "";
    const shared = list.maybes.some((c) => c.oracleId === card.oracleId);
    return `<button class="proxy-mini-btn workshop-swap" data-action="swap">${suggested ? "Accepter" : "Intégrer"} et imprimer</button>
     ${shared || !state.cubesSuggestions[cube]?.maybeboard?.some((item) => item.card.oracleId === card.oracleId) ? `<button class="proxy-mini-btn" data-action="share">${shared ? "Retirer de la maybeboard commune" : "+ Maybeboard commune"}</button>` : ""}`;
  }
  return {
    render,
    swap,
    controls,
    share(cube, card) {
      const list = workshop(cube);
      const shared = list.maybes.some((c) => c.oracleId === card.oracleId);
      if (!shared || window.confirm("Retirer " + card.name + " de la maybeboard commune ?"))
        void apply(cube, list, shared ? "withdraw" : "suggest", card);
    },
  };
}
