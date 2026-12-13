import { settings, restore } from "./proxy-production.js";
import { renderProxyCardDataUrl, shouldUseFrenchCanvasRender } from "./proxy-renderer.js";
import { getCustomPrintRecords, renderCustomRecord } from "./proxy-custom-editor.js";
import { rememberCard } from "./proxy-library.js";
import { refreshWorkshop } from "./cube-workshop.js";
import { CUBE_CONFIGS } from "./cube-config.js";

const endpoint = "/api/proxy-scans/projects",
  el = (id) => document.getElementById("project-" + id);
async function request(query = "", body) {
  const res = await fetch(
    endpoint + query,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const json = await res.json();
  if (!json.ok) throw Error(json.error);
  return json;
}
async function upload(canvas) {
  const { asset } = await request("", { png: canvas.toDataURL("image/png").split(",")[1] });
  return asset;
}
async function freeze(params, face) {
  const { dataUrl } = await renderProxyCardDataUrl({ ...params, face });
  if (dataUrl.startsWith(endpoint + "?asset=")) return dataUrl.split("=")[1];
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d").drawImage(image, 0, 0);
  return upload(canvas);
}
function entry(item) {
  const url = endpoint + "?asset=" + item.front;
  const classic = {
    frozen: true,
    printId: item.printId,
    scryfallId: "project-" + item.front,
    lang: item.lang,
    setCode: item.edition,
    setName: item.edition,
    collectorNumber: item.number,
    artist: "Guilde",
    treatmentLabel: "Projet partagé",
    pngUrl: url,
    largeUrl: url,
    isOfficialFrenchScan: false,
    backFace: item.back
      ? {
          name: item.name,
          largeUrl: endpoint + "?asset=" + item.back,
          pngUrl: endpoint + "?asset=" + item.back,
        }
      : undefined,
  };
  return { name: item.name, oracleId: item.id, french: item.french, classic, original: null };
}
export function projectsUI(s, selections, mode, showBasket) {
  const status = el("status"),
    list = el("list");
  async function refresh(id) {
    const data = await request();
    list.replaceChildren();
    for (const p of data.list.sort((a, b) => b.at.localeCompare(a.at))) {
      list.add(
        new Option(
          p.name +
            " · " +
            (CUBE_CONFIGS[p.cube]?.name || p.cube) +
            " · " +
            new Date(p.at).toLocaleString("fr-FR"),
          p.id,
        ),
      );
    }
    if (id) list.value = id;
    el("open").disabled = !list.value;
  }
  function bind(key, fn) {
    el(key).onclick = async () => {
      el(key).disabled = true;
      try {
        await fn();
      } catch (e) {
        status.textContent = e.message;
      } finally {
        el(key).disabled = false;
      }
    };
  }
  bind("reload", () => refresh());
  bind("save", async () => {
    const name = el("name").value.trim();
    if (!name) throw Error("Donnez un nom au projet.");
    const rows = selections(),
      custom = s.projectMode ? [] : getCustomPrintRecords(),
      items = [];
    if (!rows.length && !custom.length) throw Error("Ajoutez des cartes au panier.");
    const profile = settings(s),
      cube = s.cube,
      offsets = structuredClone(s.offsets);
    const inputs = rows.map(({ card, entry, variant, quantity }) => ({
      card,
      variant,
      quantity,
      french: entry.french,
      engine: s.frEngine,
      renderMode: mode(card),
      outputScale: s.exportScale,
    }));
    for (const params of inputs) {
      status.textContent = "Enregistrement · " + params.card.name;
      const { card, variant, quantity, french, renderMode } = params;
      const front = await freeze(params, "front"),
        back = variant.backFace && profile.includeBackFaces ? await freeze(params, "back") : null;
      const text = Object.fromEntries(
        Object.entries(french).filter(([, v]) => typeof v === "string"),
      );
      items.push({
        id: card.printKey || card.oracleId,
        name: card.name,
        quantity,
        front,
        back,
        french: text,
        edition: variant.setCode || "MTG",
        printId: variant.printId || variant.scryfallId,
        number: variant.collectorNumber,
        lang: shouldUseFrenchCanvasRender(variant, french, renderMode)
          ? "fr"
          : variant.lang || "en",
      });
    }
    for (const record of custom) {
      const { name, quantity, id } = record.card;
      items.push({
        id: "custom-" + id,
        name,
        quantity,
        front: await upload(await renderCustomRecord(record, profile.exportScale)),
        french: { name },
        edition: "DM",
        lang: "fr",
      });
    }
    const result = await request("", { cube, items, profile, name, offsets });
    await refresh(result.id);
    status.textContent = "Projet partagé · " + items.length + " visuels sauvegardés.";
  });
  bind("open", async () => {
    const { project } = await request("?id=" + list.value);
    if (!Object.hasOwn(CUBE_CONFIGS, project.cube)) throw Error("Cube inconnu.");
    if (
      (s.basket.size || getCustomPrintRecords().length) &&
      !confirm("Remplacer le panier par ce projet ? Les cartes locales restent enregistrées.")
    )
      return;
    await refreshWorkshop(project.cube);
    s.cube = project.cube;
    s.projectMode = true;
    s.projectEntries.clear();
    s.basket.clear();
    s.offsets = project.offsets;
    restore(s, project.profile);
    for (const item of project.items) {
      rememberCard({ name: item.name, oracleId: item.id, slug: item.id });
      s.projectEntries.set(item.id, entry(item));
      s.perCardVariant.set(item.id, "classic");
      s.basket.set(item.id, { quantity: item.quantity });
    }
    el("name").value = project.name;
    status.textContent =
      "Projet ouvert · images figées. Vider le panier pour retrouver les éditions locales.";
    document.getElementById("proxy-custom-section").hidden = true;
    showBasket();
  });
  void refresh().catch((e) => (status.textContent = e.message));
}
