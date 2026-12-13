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
export function printDraft(cards, lands = {}) {
  const basicLands = Object.fromEntries(
    Object.entries(lands).filter(([name]) => !cards.some((c) => c.name === name)),
  );
  if (cards.length && cards.every(c=>c.workshopPrint)) {
    queuePrintCard({copies:cards.map(c=>({...c,scryfallId:c.workshopPrint}))});
    if(Object.values(basicLands).some(n=>n>0)) pending=formatMtgaDeckText({cards:[],basicLands});
    window.dispatchEvent(new CustomEvent("draftmaster-print"));
  } else printList(formatMtgaDeckText({ cards, basicLands }));
}
