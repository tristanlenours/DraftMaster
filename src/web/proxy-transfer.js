import { formatMtgaDeckText, parseMtgaDeckText } from "./mtga-deck-text.js";
let pending = null;
let pendingCard = null;
export function queuePrintCard(card) {
  pendingCard = card;
}
export function takePrintCard() {
  const card = pendingCard;
  pendingCard = null;
  return card;
}
export function printList(text, cube) {
  parseMtgaDeckText(text);
  pending = text;
  window.dispatchEvent(new CustomEvent("draftmaster-print", { detail: cube }));
}
export function takePrintList() {
  const text = pending;
  pending = null;
  return text;
}
/** Cards of the physical list keep their exact edition; the others are matched by name. */
export function printDraft(cards, lands = {}, cube) {
  const basicLands = Object.fromEntries(
    Object.entries(lands).filter(([name]) => !cards.some((c) => c.name === name)),
  );
  const exact = cards.filter((c) => c.workshopPrint);
  const named = cards.filter((c) => !c.workshopPrint);
  if (!exact.length) return printList(formatMtgaDeckText({ cards: named, basicLands }), cube);
  queuePrintCard({ copies: exact.map((c) => ({ ...c, scryfallId: c.workshopPrint })) });
  if (named.length || Object.values(basicLands).some((n) => n > 0))
    pending = formatMtgaDeckText({ cards: named, basicLands });
  window.dispatchEvent(new CustomEvent("draftmaster-print", { detail: cube }));
}
