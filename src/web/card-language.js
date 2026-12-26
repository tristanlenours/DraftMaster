import {scanUrl,backupUrl} from "./workshop-print.js";
export const CARD_LANGUAGE_STORAGE_KEY = "draftmaster_card_language";
export const DEFAULT_CARD_LANGUAGE = "EN";

export function normalizeCardLanguage(value) {
  return String(value || "").toUpperCase() === "FR" ? "FR" : "EN";
}

export function readCardLanguage(storage = globalThis.localStorage) {
  try {
    return normalizeCardLanguage(storage?.getItem(CARD_LANGUAGE_STORAGE_KEY));
  } catch {
    return DEFAULT_CARD_LANGUAGE;
  }
}

export function writeCardLanguage(language, storage = globalThis.localStorage) {
  const normalized = normalizeCardLanguage(language);
  try {
    storage?.setItem(CARD_LANGUAGE_STORAGE_KEY, normalized);
  } catch {
    // The preference still applies for this session when storage is unavailable.
  }
  return normalized;
}

export function getCardDisplayName(card, language) {
  if (!card) return "Carte";
  return normalizeCardLanguage(language) === "FR" && card.frenchName
    ? card.frenchName
    : card.name || "Carte";
}

export function getCardImageUrl(card, language, isLarge = false) {
  const print = card?.workshopPrint ?? card?.printingId;
  if (print) return scanUrl(print, isLarge ? "png" : "normal");
  if (!card) return "/data/cards/images/default.jpg";

  if (normalizeCardLanguage(language) === "FR") {
    if (isLarge && card.frenchLargeImageUrl) return card.frenchLargeImageUrl;
    if (card.frenchImageUrl) return card.frenchImageUrl;
    if (card.image?.localFrenchPath) return `/${card.image.localFrenchPath}`;
    if (card.localFrenchImagePath) return `/${card.localFrenchImagePath}`;
    if (card.localFrenchPath) return `/${card.localFrenchPath}`;
  }

  if (card.image?.localPath) return `/${card.image.localPath}`;
  if (card.localImagePath) return `/${card.localImagePath}`;
  return (
    card.imageUrl ||
    card.image?.url ||
    `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(card.name || "")}&format=image`
  );
}

export function getCardImageFallbackUrl(card, language) {
  const print = card?.workshopPrint ?? card?.printingId;
  if (print) return new URL(backupUrl(print), location.origin).href;
  if (normalizeCardLanguage(language) === "FR" && card?.frenchImageUrl) {
    return card.frenchImageUrl;
  }
  return (
    card?.imageUrl ||
    card?.image?.url ||
    `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(card?.name || "")}&format=image`
  );
}

/** Tiny scan (about 10 KB) of the whole card, cropped by CSS to its illustration in card lists. */
export function getCardThumbUrl(card) {
  const print = card?.workshopPrint ?? card?.printingId;
  if (print) return scanUrl(print, "small");
  const url = card?.imageUrl || card?.image?.url || "";
  if (/^https:\/\/(cards\.scryfall\.io|assets\.cubecobra\.com)\//u.test(url)) {
    return url.replace("/normal/", "/small/").replace("/normal.webp", "/small.webp");
  }
  return card?.scryfallId ? scanUrl(card.scryfallId, "small") : null;
}

/** Illustration alone, for covers. */
export function getCardArtUrl(card) {
  const print = card?.workshopPrint ?? card?.printingId;
  if (print) return scanUrl(print, "art_crop");
  return card?.image?.artCropUrl || (card?.scryfallId ? scanUrl(card.scryfallId, "art_crop") : null);
}
