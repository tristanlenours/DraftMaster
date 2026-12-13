import {
  approvedImage,
  approveImage,
  enhancementKey,
  renderProxyCardDataUrl,
  toProxiedImageUrl,
} from "./proxy-renderer.js";

const endpoint = (card) => "/api/proxy-scans/library?oracleId=" + encodeURIComponent(card.oracleId);
function identity(params) {
  const { variant, renderMode, engine, french } = params;
  const text =
    renderMode === "raw"
      ? null
      : [french.name, french.typeLine, french.rulesText, french.flavorText || ""];
  return {
    print: variant.scryfallId,
    edition: variant.setCode.toUpperCase() + " #" + variant.collectorNumber,
    key: JSON.stringify(["proof-v1", variant.scryfallId, renderMode, engine, text]),
  };
}
async function publish(params, content) {
  const data = await (
    await fetch(endpoint(params.card), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...identity(params), ...content }),
    })
  ).json();
  if (!data.ok) throw new Error(data.error);
}
export function shareTranslation(params, text) {
  return publish(params, {
    translation: {
      name: text.name,
      typeLine: text.typeLine,
      rulesText: text.rulesText,
      flavorText: text.flavorText || "",
    },
  });
}
async function decode(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

export function bindProof(params, active, refresh, applyText) {
  const panel = document.getElementById("proxy-community");
  panel.replaceChildren();
  const status = document.getElementById("proxy-ai-status");
  const inspect = document.getElementById("proxy-inspect");
  const original = toProxiedImageUrl(params.variant.pngUrl || params.variant.largeUrl);
  inspect.onclick = async () => {
    try {
      const preview = document.getElementById("proxy-picker-preview-img");
      const pending = preview.dataset.renderToken === "proof";
      const output = pending ? preview.src : (await renderProxyCardDataUrl(params)).dataUrl;
      const rendered = await decode(output);
      if (!active()) return;
      const dialog = document.getElementById("proxy-proof");
      const img = dialog.querySelector("img");
      const toggle = document.getElementById("proof-toggle");
      const zoom = document.getElementById("proof-zoom");
      let source = false;
      const display = () => {
        img.onload = () => {
          const dpi = Math.round(
            Math.min((img.naturalWidth * 25.4) / 63, (img.naturalHeight * 25.4) / 88),
          );
          document.getElementById("proof-info").textContent =
            (source ? "Source" : pending ? "Épreuve IA à relire" : "Rendu") +
            " · " +
            img.naturalWidth +
            " × " +
            img.naturalHeight +
            " px · " +
            dpi +
            " ppp à 63 × 88 mm" +
            (dpi < 300 ? " · Résolution faible" : "") +
            " · Vérifier mana, texte et cartouches";
        };
        img.onerror = () => {
          document.getElementById("proof-info").textContent = "Source indisponible.";
        };
        img.src = source ? original : rendered.src;
        toggle.textContent = source ? "Voir le rendu" : "Voir la source";
      };
      toggle.onclick = () => {
        source = !source;
        display();
      };
      img.classList.remove("zoomed");
      zoom.textContent = "Taille réelle";
      zoom.onclick = () => {
        zoom.textContent = img.classList.toggle("zoomed") ? "Ajuster" : "Taille réelle";
      };
      document.getElementById("proof-close").onclick = () => dialog.close();
      dialog.onclose = () => {
        img.onload = null;
        img.onerror = null;
        img.removeAttribute("src");
      };
      display();
      dialog.showModal();
    } catch {
      if (active()) status.textContent = "Épreuve indisponible.";
    }
  };
  const current = approvedImage(params);
  const match = identity(params);
  function button(label, run) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "proxy-mini-btn";
    btn.textContent = label;
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        await run();
      } catch (e) {
        if (active()) status.textContent = e.message;
      } finally {
        btn.disabled = false;
      }
    };
    panel.append(btn);
  }
  async function load() {
    const res = await fetch(endpoint(params.card));
    if (!active() || res.status === 403) return;
    const data = await res.json();
    if (!data.ok) throw new Error(data.error);
    if (!active()) return;
    const records = data.records.sort((a, b) => b.at.localeCompare(a.at));
    const copies = records.filter((r) => r.key === match.key && r.width);
    const translations = records.filter((r) => r.text);
    const editions = [...new Set(records.filter((r) => r.width).map((r) => r.edition))];
    if (editions.length) panel.append("Guilde · épreuves HD disponibles · " + editions.join(", "));
    for (const record of translations.slice(0, 3)) {
      button(
        "Relire la traduction · " +
          record.text.name +
          " · " +
          new Date(record.at).toLocaleDateString("fr-FR"),
        () => applyText(record.text),
      );
    }
    for (const record of copies.slice(0, 3)) {
      button("Utiliser le rendu partagé · " + record.width + " × " + record.height, async () => {
        const dataUrl = endpoint(params.card) + "&image=" + record.id;
        await decode(dataUrl);
        if (!active()) return;
        approveImage(enhancementKey(params), {
          dataUrl,
          width: record.width,
          height: record.height,
          shared: true,
        });
        refresh();
      });
    }
    if (current && !current.shared)
      button("Partager ce rendu validé avec la guilde", async () => {
        await publish(params, {
          png: current.dataUrl.split(",")[1],
          translation:
            params.french.source === "custom" && params.renderMode !== "raw" ? params.french : null,
        });
        if (active()) refresh();
      });
  }
  void load().catch(() => {
    if (active()) panel.textContent = "Bibliothèque temporairement indisponible.";
  });
}

// Keep the original frame and typesetting around a standard M15 illustration.
export function compositeProof(context, source, proof, variant, engine) {
  const w = context.canvas.width,
    h = context.canvas.height;
  context.drawImage(proof, 0, 0, w, h);
  if (
    engine !== "frame" &&
    (variant.frame !== "2015" ||
      variant.fullArt ||
      variant.borderless ||
      variant.backFace ||
      variant.frameEffects?.length)
  )
    return false;
  const [left, top, right, bottom] =
    engine === "frame"
      ? [55, 121, 690, 583]
      : variant.setCode === "mps"
        ? [65, 129, 678, 573]
        : [60, 116, 687, 578];
  context.save();
  context.beginPath();
  context.rect(0, 0, w, h);
  context.rect(
    (w * left) / 745,
    (h * top) / 1040,
    (w * (right - left)) / 745,
    (h * (bottom - top)) / 1040,
  );
  context.clip("evenodd");
  context.drawImage(source, 0, 0, w, h);
  context.restore();
  return true;
}
