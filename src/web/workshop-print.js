// The physical printing (and side), never the Oracle name, identifies a scan.
export function scanUrl(id, size = "normal", side = "front") {
  return (
    "https://cards.scryfall.io/" +
    size +
    "/" +
    side +
    "/" +
    id[0] +
    "/" +
    id[1] +
    "/" +
    id +
    (size === "png" ? ".png" : ".jpg")
  );
}
export function backupUrl(id) {
  return "/api/proxy-scans/image?url=" + encodeURIComponent(scanUrl(id));
}
export function cubeVariant(card) {
  const id = card.scryfallId;
  return {
    scryfallId: id,
    exactPrint: true,
    lang: card.lang || "en",
    setCode: card.setCode || "MTG",
    setName: "Édition du cube",
    collectorNumber: card.collectorNumber || "",
    artist: card.metadata?.Artist || "",
    treatmentLabel: "Édition du cube",
    isOfficialFrenchScan: card.lang === "fr",
    pngUrl: scanUrl(id, "png"),
    largeUrl: scanUrl(id),
    ...(card.doubleFaced
      ? {
          backFace: {
            name: card.name.split(" // ")[1] || card.name,
            pngUrl: scanUrl(id, "png", "back"),
            largeUrl: scanUrl(id, "normal", "back"),
          },
        }
      : {}),
  };
}
export function physicalCopies(list, library) {
  return list.cards.map((ref, slot) => {
    const card = library.get(ref.oracleId);
    return {
      ...card,
      ...ref,
      catalogName: card?.name,
      slug: card?.slug || ref.oracleId,
      slot,
      workshopPrint: ref.scryfallId,
      isLand: /\bLand\b/u.test((ref.typeLine || card?.typeLine || "").split(" // ")[0]),
    };
  });
}
