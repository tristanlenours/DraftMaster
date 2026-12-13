// File resolution is capped: upscaling alone must not win over legibility.
export function rankPrints(items) {
  const score = (c) =>
    Math.min(600, c.native) / 15 +
    Math.min(100, c.detail) * 0.4 +
    (c.french ? 15 : 0) +
    (c.shared ? 5 : 0);
  return [...items].sort((a, b) => score(b) - score(a));
}
async function inspect(variant, url, shared) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 336;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0, 240, 336);
  const pixels = ctx.getImageData(0, 0, 240, 336).data;
  let edges = 0,
    count = 0;
  // Second differences at a common scale, excluding the outside frame.
  for (let y = 22; y < 314; y++)
    for (let x = 20; x < 220; x++) {
      const i = (y * 240 + x) * 4 + 1;
      edges += Math.abs(
        4 * pixels[i] - pixels[i - 4] - pixels[i + 4] - pixels[i - 960] - pixels[i + 960],
      );
      count++;
    }
  const dpi = Math.round(
    25.4 *
      Math.min(
        image.width / (variant.hasBleed ? 69.35 : 63),
        image.height / (variant.hasBleed ? 94.35 : 88),
      ),
  );
  return {
    variant,
    shared,
    native: Math.min(dpi, variant.mpcDpi || dpi),
    detail: Math.min(100, Math.round((edges / count) * 2)),
    french: variant.lang === "fr",
  };
}
export function qualityPicker(card, candidates, assign, proxyUrl, convert) {
  const button = document.getElementById("print-compare"),
    results = document.getElementById("quality-list");
  results.replaceChildren();
  button.disabled = false;
  const run = async () => {
    button.disabled = true;
    results.textContent = "Comparaison des fichiers disponibles…";
    const scans = candidates();
    const read = async (url) => {
      try {
        return await (await fetch(url, { signal: AbortSignal.timeout(9000) })).json();
      } catch {
        return {};
      }
    };
    const [library, mpc] = await Promise.all([
      read("/api/proxy-scans/library?oracleId=" + encodeURIComponent(card.oracleId)),
      read("/api/proxy-scans/mpc/search?q=" + encodeURIComponent(card.name)),
    ]);
    const shared = new Set((library.records || []).filter((r) => r.width).map((r) => r.print));
    const french = scans.find((v) => v.lang === "fr");
    const best = [...scans].sort(
      (a, b) =>
        Number(shared.has(b.scryfallId)) - Number(shared.has(a.scryfallId)) ||
        Number(b.highresImage) - Number(a.highresImage),
    );
    const prints = [...new Set([french, ...best].filter(Boolean))].slice(0, 4);
    for (const c of (mpc.candidates || [])
      .sort((a, b) => Number(b.language === "FR") - Number(a.language === "FR") || b.dpi - a.dpi)
      .slice(0, 2)) {
      try {
        prints.push(convert(c));
      } catch {
        continue;
      }
    }
    const measured = [];
    for (const v of prints) {
      if (button.onclick !== run) return;
      try {
        measured.push(
          await inspect(
            v,
            v.mpcId ? v.pngUrl : proxyUrl(v.pngUrl || v.largeUrl),
            shared.has(v.scryfallId),
          ),
        );
      } catch {
        continue;
      }
    }
    if (button.onclick !== run) return;
    button.disabled = false;
    results.textContent = measured.length
      ? "Jusqu’à 4 scans et 2 MPC · ppp du fichier et indice de contours estimé. Une image agrandie peut rester floue."
      : "Aucun fichier mesurable.";
    for (const [index, c] of rankPrints(measured).entries()) {
      const b = document.createElement("button");
      b.className = "proxy-mini-btn";
      b.textContent =
        (index === 0 ? "★ Conseillé · " : "") +
        c.variant.setCode.toUpperCase() +
        (c.variant.collectorNumber ? " #" + c.variant.collectorNumber : " · " + c.variant.artist) +
        " · " +
        c.variant.lang.toUpperCase() +
        " · " +
        c.native +
        " ppp · contours " +
        c.detail +
        "/100" +
        (c.shared ? " · épreuve guilde" : "");
      b.onclick = () => assign(c.variant);
      results.append(b);
    }
  };
  button.onclick = run;
}
