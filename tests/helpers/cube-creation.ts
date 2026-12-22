const ARCHETYPES = [
  ["WU", "Azorius Vol", "midrange", ["vol", "arrivees"]],
  ["UB", "Dimir Contrôle", "control", ["controle"]],
  ["BR", "Rakdos Sacrifice", "aggro", ["sacrifice"]],
  ["RG", "Gruul Ramp", "ramp", ["ramp", "terrains"]],
  ["WG", "Selesnya Jetons", "aggro", ["jetons", "marqueurs"]],
  ["WB", "Orzhov Vie", "midrange", ["gain_de_vie"]],
  ["UR", "Izzet Sorts", "control", ["sorts"]],
  ["BG", "Golgari Cimetière", "midrange", ["cimetiere"]],
  ["WR", "Boros Agression", "aggro", ["agression", "equipements"]],
  ["UG", "Simic Marqueurs", "midrange", ["marqueurs"]],
] as const;

/** A well-formed first answer of the AI. */
export function conceptAnswer() {
  return {
    nom: "Cube des copains",
    presentation: "Un cube accessible. Chaque paire de couleurs a son plan.",
    philosophie: "Des parties serrées qui se jouent sur la table.",
    rythme: "balanced",
    limites: null,
    archetypes: ARCHETYPES.map(([couleurs, nom, categorie, themes]) => ({
      couleurs,
      nom,
      categorie,
      themes: [...themes],
      tribu: null as string | null,
      description: `${nom} en une phrase.`,
      plan: `Le plan de ${nom}.`,
    })),
  };
}

/** Answers like the AI would: a concept first, then the first cards of every shortlist. */
export function fakeCubeAi() {
  const calls: { readonly system: string; readonly user: string }[] = [];
  return {
    calls,
    generateJson: (system: string, user: string) => {
      calls.push({ system, user });
      const isChoice = user.includes("CANDIDATES");
      const ids = (from: number, to: number) =>
        Array.from({ length: to - from }, (_, index) => `a${String(from + index + 1)}`);
      return Promise.resolve({
        success: true,
        provider: "Test AI",
        content: isChoice ? { cles: ids(0, 7), soutiens: ids(7, 21) } : conceptAnswer(),
      });
    },
  };
}
