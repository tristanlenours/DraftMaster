// Words shown on the « Mes matchs » page, without any access to the page itself.
export const RESULTS = { V: "Victoire", D: "Défaite", N: "Nulle" };
/** Cubes drafted in Veillée. Any other keeps its own name. */
const VEILLEE_CUBES = {
  titou_tribal: "Titou Tribal",
  nico_candyshop: "Nico Candyshop",
  arena_powered: "Powered Cube",
};
const COLOURS = { W: "blanc", U: "bleu", B: "noir", R: "rouge", G: "vert" };

const count = (amount, word) => `${amount} ${word}${amount > 1 ? "s" : ""}`;

/** Veillée names its events after itself, Arena never does. */
export const isVeillee = (event) => event.startsWith("Veillee");

/** Arena's or Veillée's name of an event, in words a player uses. */
export function eventLabel(event) {
  if (isVeillee(event)) {
    const cube = event.slice("Veillee_".length);
    return cube ? `Veillée, ${VEILLEE_CUBES[cube] ?? cube.replaceAll("_", " ")}` : "Veillée";
  }
  const day = /_(\d{4})(\d{2})(\d{2})$/u.exec(event);
  const base = day ? event.slice(0, day.index) : event;
  const known = {
    CubeDraft_Powered: "Powered Cube",
    Historic_Ladder: "Historique classé",
    Traditional_Historic_Ladder: "Historique classé BO3",
    Ladder: "Standard classé",
    Play: "Standard libre",
  }[base];
  const name = known ?? (base.replaceAll("_", " ").trim() || "Session Arena");
  if (!day) return name;
  const month = new Date(Date.UTC(+day[1], +day[2] - 1, 1)).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${name}, ${month}`;
}

export function coloursLabel(colours) {
  return colours ? [...colours].map((colour) => COLOURS[colour] ?? colour).join("-") : "inconnu";
}

export function percent(rate) {
  return rate === null ? "—" : `${Math.round(rate * 100)} %`;
}

export function tallyLabel({ wins, losses, draws }) {
  const parts = [count(wins, "victoire"), count(losses, "défaite")];
  if (draws > 0) parts.push(count(draws, "nulle"));
  return parts.join(", ");
}

export function streakLabel(streak) {
  if (streak === 0) return "—";
  return count(Math.abs(streak), streak > 0 ? "victoire" : "défaite");
}

/** Arena counts the turns of both players. */
export const ownTurns = (turns) => Math.ceil(turns / 2);

/** What an e-mail link brought back in the address, or null. */
export function readSignInFragment(hash) {
  const fields = new URLSearchParams(hash.replace(/^#/u, ""));
  if (fields.has("access_token")) return { accessToken: fields.get("access_token") };
  return fields.has("error") || fields.has("error_code") ? { failed: true } : null;
}
