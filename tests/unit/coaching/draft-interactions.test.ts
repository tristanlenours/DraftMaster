import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { CardEvaluationInput } from "../../../src/domain/coaching/types.ts";
import { validateDraftInteractions } from "../../../src/coach-advice/draft-interactions.ts";

function card(slug: string): CardEvaluationInput {
  const item = JSON.parse(
    readFileSync("data/cards/items/" + slug + ".json", "utf8"),
  ) as CardEvaluationInput;
  return Object.freeze({ ...item, id: slug, staticScore: 30 });
}
const company = card("collected-company");
const beans = card("up-the-beanstalk");
const jadar = card("jadar-ghoulcaller-of-nephalia");
const ophio = card("ophiomancer");
const morph = card("phyrexian-metamorph");
const passage = card("fabled-passage");
const verdant = card("verdant-catacombs");
const bayou = card("bayou");
describe("Pre-generation interaction validation", () => {
  it("counts only creature cards costing at most three in the pool, in either draft order", () => {
    const pool = Object.freeze([ophio, jadar, morph, beans, passage]);
    expect(validateDraftInteractions(company, pool)).toContainEqual(
      expect.objectContaining({ rule: "company", eligible: 2, partners: [ophio.name, jadar.name] }),
    );
    expect(validateDraftInteractions(ophio, [company])).toContainEqual(
      expect.objectContaining({ rule: "company", eligible: 1 }),
    );
    expect(validateDraftInteractions(morph, [company])).toContainEqual(
      expect.objectContaining({ rule: "company", eligible: 0 }),
    );
    expect(validateDraftInteractions(company, [])).toContainEqual(
      expect.objectContaining({ rule: "company", eligible: 0 }),
    );
  });
  it("does not certify a missing cost or confuse entering with casting", () => {
    const unknown = { ...ophio, cmc: undefined };
    expect(
      validateDraftInteractions(unknown, [company, beans]).some(
        (x) => x.rule === "company" || x.rule === "cast",
      ),
    ).toBe(false);
    expect(validateDraftInteractions(company, [beans])).toContainEqual(
      expect.objectContaining({ rule: "cast", triggers: false }),
    );
    expect(validateDraftInteractions(card("crux-of-fate"), [beans])).toContainEqual(
      expect.objectContaining({ rule: "cast", triggers: true }),
    );
    expect(validateDraftInteractions(card("primal-might"), [beans])).toContainEqual(
      expect.objectContaining({ rule: "cast", minX: 4 }),
    );
  });
});
describe("Target, zone and trigger constraints", () => {
  it("binds the Serpent and Zombie conditions to the correct generator", () => {
    expect(validateDraftInteractions(jadar, [])).toContainEqual(
      expect.objectContaining({ rule: "token", step: "your-end-step", unless: "decayed", max: 1 }),
    );
    expect(validateDraftInteractions(ophio, [])).toContainEqual(
      expect.objectContaining({ rule: "token", step: "each-upkeep", unless: "Snake", max: 1 }),
    );
  });
  it("validates fight limits and identifies the token as the source of deathtouch", () => {
    const fight = card("primal-might");
    expect(
      validateDraftInteractions(fight, [ophio, card("chevill-bane-of-monsters")]),
    ).toContainEqual(
      expect.objectContaining({
        rule: "fight",
        maxOpponents: 1,
        deathtouch: ["Serpent d’Ophiomancer", "Chevill, Bane of Monsters"],
      }),
    );
    expect(validateDraftInteractions(fight, [])).toContainEqual(
      expect.objectContaining({ rule: "fight", maxOpponents: 1, deathtouch: [] }),
    );
  });
  it("separates exile from death, and artifacts from enchantments", () => {
    const exile = card("baleful-mastery");
    const slip = card("tragic-slip");
    const copy = card("dimir-doppelganger");
    for (const [pick, partner] of [
      [slip, exile],
      [exile, slip],
      [copy, exile],
      [exile, copy],
    ] as const) {
      expect(validateDraftInteractions(pick, [partner])).toContainEqual(
        expect.objectContaining({ rule: "zone", partner: partner.name, compatible: false }),
      );
    }
    expect(validateDraftInteractions(morph, [beans, ophio, card("mana-vault")])).toContainEqual(
      expect.objectContaining({ rule: "copy", partners: [ophio.name, "Mana Vault"] }),
    );
  });
  it("checks searches with the actual land pair in both directions", () => {
    expect(validateDraftInteractions(bayou, [passage, verdant])).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rule: "fetch",
          land: "Bayou",
          fetch: passage.name,
          compatible: false,
        }),
        expect.objectContaining({
          rule: "fetch",
          land: "Bayou",
          fetch: verdant.name,
          compatible: true,
        }),
      ]),
    );
    expect(validateDraftInteractions(verdant, [bayou])).toContainEqual(
      expect.objectContaining({ rule: "fetch", land: "Bayou", compatible: true }),
    );
  });
});
import { getUnifiedDraftAdvice } from "../../../src/coach-advice/draft-coach-service.ts";
it("sends the verified shortlist before generation without treating pack peers as drafted", async () => {
  let prompt = "";
  let system = "";
  const advice = await getUnifiedDraftAdvice({
    packNumber: 2,
    pickNumber: 3,
    packCards: [company, jadar, card("primal-might")],
    priorPool: [ophio],
    llmRouter: {
      hasConfiguredKeys: () => true,
      hasJevKey: () => false,
      callJevDecision: () => Promise.reject(new Error("unexpected")),
      generateJson: (s, u) => {
        system = s;
        prompt = u;
        return Promise.resolve({
          success: true,
          provider: "test",
          content: { topPick: company.name, reason: "Une créature éligible dans le pool." },
        } as never);
      },
    },
  });
  expect(advice.topPickName).toBe(company.name);
  expect(system).toContain("INTERACTIONS VALIDÉES");
  const line = prompt.split("\n").find((x) => x.startsWith("INTERACTIONS VALIDÉES"));
  expect(line).toContain('"eligible":1');
  expect(line).toContain('"unless":"decayed"');
  expect(line).toContain('"maxOpponents":1');
  expect(line).not.toContain('"eligible":2');
});
it("checks actual types instead of assuming changelings are non-Dragons", () => {
  const crux = card("crux-of-fate");
  const market = card("black-market-connections");
  const facts = validateDraftInteractions(crux, [market, card("cairn-wanderer"), jadar]);
  expect(facts).toContainEqual(
    expect.objectContaining({ rule: "dragon", partner: market.name, dragon: true }),
  );
  expect(facts).toContainEqual(
    expect.objectContaining({ rule: "dragon", partner: "Cairn Wanderer", dragon: true }),
  );
  expect(facts).toContainEqual(
    expect.objectContaining({ rule: "dragon", partner: jadar.name, dragon: false }),
  );
});
it("does not mistake the back face or the others in the pack for a creature", () => {
  const land = { ...ophio, typeLine: "Land // Creature — Human", types: ["Land", "Creature"] };
  expect(validateDraftInteractions(company, [land])).toContainEqual(
    expect.objectContaining({ rule: "company", eligible: 0 }),
  );
});
import { correctInteractionConflict } from "../../../src/coach-advice/draft-interactions.ts";
it("reuses eligibility and combat constraints when prose contradicts the supplied facts", () => {
  const pick = card("aragorn-the-uniter");
  const facts = validateDraftInteractions(pick, [company]);
  expect(
    correctInteractionConflict("Il est éligible à Collected Company (CMC 4, donc non).", facts),
  ).toContain("au plus 3");
  expect(
    correctInteractionConflict("Il n’est pas éligible à Collected Company.", facts),
  ).toBeUndefined();
  expect(
    correctInteractionConflict(
      "Il est éligible à Collected Company.",
      validateDraftInteractions(jadar, [company]),
    ),
  ).toBeUndefined();
  const fight = validateDraftInteractions(card("primal-might"), [ophio]);
  expect(
    correctInteractionConflict(
      "Il tue n'importe quelle créature adverse tout en gardant la tienne.",
      fight,
    ),
  ).toContain("survie");
  expect(correctInteractionConflict("Tu peux nettoyer le board.", fight)).toContain("une seule");
  expect(correctInteractionConflict("Le combat est réciproque.", fight)).toBeUndefined();
});
it("distinguishes printed mana production from the colors a fetch can access", () => {
  const land = validateDraftInteractions(card("savai-triome"), [verdant]);
  expect(land).toContainEqual(expect.objectContaining({ rule: "mana", produces: ["W", "B", "R"] }));
  expect(correctInteractionConflict("Savai Triome ne produit ni {B} ni {G}.", land)).toContain(
    "{B}",
  );
  expect(correctInteractionConflict("Savai Triome ne produit pas de {G}.", land)).toBeUndefined();
  expect(validateDraftInteractions(passage, [bayou])).not.toContainEqual(
    expect.objectContaining({ rule: "mana" }),
  );
});
it("checks entry triggers and tutor targets independently from casting", () => {
  const seeker = card("spellseeker");
  const slip = card("tragic-slip");
  const facts = validateDraftInteractions(seeker, [slip, company, jadar, verdant, beans]);
  expect(facts).toContainEqual(
    expect.objectContaining({ rule: "entry", partners: [slip.name], viaCompany: true }),
  );
  expect(
    correctInteractionConflict(
      "Sa mise en jeu via Collected Company ne déclenche pas son effet de recherche.",
      facts,
    ),
  ).toContain("arrivée");
  expect(
    correctInteractionConflict(
      "Sa mise en jeu via Collected Company ne déclenche pas Up the Beanstalk.",
      facts,
    ),
  ).toBeUndefined();
});

it("distinguishes a cube alliance from shared creature types and does not infer transitivity", () => {
  const angel = card("maelstrom-archangel");
  const axes = ["Human", "Wizard"];
  const facts = validateDraftInteractions(angel, [jadar, ophio], axes);
  expect(facts).toContainEqual(
    expect.objectContaining({
      rule: "tribe",
      types: ["Angel"],
      shared: [],
      allied: ["Human"],
      unrelated: ["Wizard"],
    }),
  );
  expect(
    correctInteractionConflict("Ange parfaitement compatible avec ta base Humains/Wizards.", facts),
  ).toContain("Angel");
  expect(
    correctInteractionConflict(
      "Cet Ange complète la courbe sans synergie avec les Sorciers.",
      facts,
    ),
  ).toBeUndefined();
  expect(validateDraftInteractions(jadar, [ophio], axes)).toContainEqual(
    expect.objectContaining({ rule: "tribe", shared: axes }),
  );
  expect(validateDraftInteractions(card("masked-vandal"), [ophio], axes)).toContainEqual(
    expect.objectContaining({ rule: "tribe", shared: axes }),
  );
  expect(validateDraftInteractions(angel, [ophio]).some((f) => f.rule === "tribe")).toBe(false);
});
it("limits access for spells to the colors each fetch can actually reach", () => {
  const spell = card("dimir-doppelganger");
  expect(validateDraftInteractions(spell, [verdant, bayou, passage])).toContainEqual(
    expect.objectContaining({
      rule: "access",
      fetch: "Verdant Catacombs",
      available: ["B"],
      missing: ["U"],
    }),
  );
  expect(validateDraftInteractions(spell, [verdant, card("watery-grave")])).toContainEqual(
    expect.objectContaining({ rule: "access", fetch: "Verdant Catacombs", missing: [] }),
  );
});

it("distinguishes finding the right basic from having its mana on turn one", () => {
  const inspector = card("thraben-inspector");
  const facts = validateDraftInteractions(inspector, [passage, verdant]);
  expect(facts).toContainEqual(
    expect.objectContaining({ rule: "access", fetch: "Fabled Passage", tappedOnTurnOne: true }),
  );
  expect(
    correctInteractionConflict(
      "Son lancement au tour 1 dépendra de l'ajout de terrains de base blancs ou de trouver ta Fabled Passage (Verdant Catacombs ne donnant pas accès au blanc).",
      facts,
    ),
  ).toContain("engagé");
  expect(
    correctInteractionConflict("Fabled Passage au T1 permet de le lancer au T2.", facts),
  ).toBeUndefined();
  expect(
    correctInteractionConflict("Impossible de le lancer au T1 avec Fabled Passage.", facts),
  ).toBeUndefined();
});
it("provides the actual nonbasic unlocking a splash and avoids token-based changelings", () => {
  const facts = validateDraftInteractions(card("dimir-doppelganger"), [
    verdant,
    card("zagoth-triome"),
  ]);
  expect(facts).toContainEqual(
    expect.objectContaining({
      rule: "access",
      fetch: "Verdant Catacombs",
      targets: ["Zagoth Triome"],
    }),
  );
  expect(
    validateDraftInteractions(card("black-market-connections"), [ophio], ["Human"]).some(
      (f) => f.rule === "tribe",
    ),
  ).toBe(false);
});

it("does not grant every creature type to an ordinary Shapeshifter", () => {
  const line =
    "Sa nature de Changeling lui permet de partager tous les types, donc aucune incompatibilité tribale.";
  const facts = validateDraftInteractions(card("dimir-doppelganger"), [jadar], ["Human", "Wizard"]);
  expect(correctInteractionConflict(line, facts)).toContain("Métamorphe");
  expect(correctInteractionConflict("Ce Métamorphe n’est pas changelin.", facts)).toBeUndefined();
  expect(correctInteractionConflict("Il copie un changelin.", facts)).toBeUndefined();
  expect(
    correctInteractionConflict(
      line,
      validateDraftInteractions(card("orvar-the-all-form"), [jadar], ["Human"]),
    ),
  ).toBeUndefined();
  expect(
    validateDraftInteractions(card("rona-herald-of-invasion"), [jadar], ["Human"]),
  ).toContainEqual(expect.objectContaining({ rule: "tribe", types: ["Human", "Wizard"] }));
});

describe("Costs and zones observed in the full draft", () => {
  it("requires a creature card, even when tokens die", () => {
    const facts = validateDraftInteractions(card("masked-vandal"), [ophio, jadar]);
    expect(facts).toContainEqual(expect.objectContaining({ rule: "graveyardCost", tokens: false }));
    for (const s of [
      "Une carte de créature au cimetière — ce que votre deck peut fournir avec Ophiomancer, Jadar ou les jetons.",
      "Exile un jeton de ton cimetière.",
      "Les jetons alimentent le cimetière pour Masked Vandal.",
    ])
      expect(correctInteractionConflict(s, facts)).toContain("jeton");
    for (const s of [
      "Les jetons ne sont pas des cartes de créature au cimetière.",
      "Exile une carte de créature de ton cimetière, pas un jeton.",
      "Tu peux exiler un jeton artefact adverse.",
    ])
      expect(correctInteractionConflict(s, facts)).toBeUndefined();
  });
  it("checks all three Phyrexian mana payment options", () => {
    const facts = validateDraftInteractions(card("dismember"), []);
    expect(facts).toContainEqual(
      expect.objectContaining({
        rule: "payment",
        payments: [
          { mana: "{1}", life: 4 },
          { mana: "{1}{B}", life: 2 },
          { mana: "{1}{B}{B}", life: 0 },
        ],
      }),
    );
    for (const s of [
      "Pour {1} et 2 points de vie, il tue une créature.",
      "Un mana et deux PV.",
      "{1}{B} et 4 PV.",
      "{1}{B}{B} + 2 PV.",
    ])
      expect(correctInteractionConflict(s, facts)).toContain("4 PV");
    for (const s of [
      "Pour {1} et 4 PV.",
      "{1}{B} et 2 points de vie.",
      "{1}{B}{B} + 0 PV.",
      "Chaque symbole peut coûter 2 PV.",
      "Pas pour {1} et 2 PV.",
    ])
      expect(correctInteractionConflict(s, facts)).toBeUndefined();
  });
  it("distinguishes channel from sacrificing a land", () => {
    const facts = validateDraftInteractions(card("boseiju-who-endures"), []);
    expect(facts).toContainEqual(
      expect.objectContaining({ rule: "channel", cost: "{1}{G}", minimum: "{G}", discard: true }),
    );
    for (const s of [
      "Il fixe votre mana vert sans ralentir la courbe et peut se sacrifier pour casser une menace.",
      "Sacrifie Boseiju pour détruire un artefact.",
      "Channel gratuit avec deux légendaires.",
    ])
      expect(correctInteractionConflict(s, facts)).toContain("défausse");
    for (const s of [
      "Défausse Boseiju sans sacrifier de terrain.",
      "Il ne se sacrifie pas pour détruire un artefact.",
      "Le coût descend à {G} avec une créature légendaire.",
    ])
      expect(correctInteractionConflict(s, facts)).toBeUndefined();
  });
});

it("reminds the player that channel requires discarding the card from hand", () => {
  const facts = validateDraftInteractions(card("boseiju-who-endures"), []);
  expect(
    correctInteractionConflict("Une réponse en Channel ({1}{G}) contre un artefact.", facts),
  ).toContain("défausse");
  expect(correctInteractionConflict("Défausse Boseiju pour son Channel.", facts)).toBeUndefined();
});
it("separates upkeep and enter triggers when blinking a creature", () => {
  const facts = validateDraftInteractions(card("ephemerate"), [ophio, card("thraben-inspector")]);
  expect(
    correctInteractionConflict(
      "Il rebondit Thraben Inspector pour un deuxième Clue, ou Ophiomancer pour un Snake supplémentaire.",
      facts,
    ),
  ).toContain("entretien");
  expect(
    correctInteractionConflict("Protège Ophiomancer sans créer de Serpent.", facts),
  ).toBeUndefined();
  expect(
    correctInteractionConflict("Thraben Inspector crée un autre indice.", facts),
  ).toBeUndefined();
});
it("checks actual legendary creature types and prohibits colorless mana for WUBRG", () => {
  const relic = validateDraftInteractions(card("relic-of-legends"), [
    jadar,
    card("ajani-sleeper-agent"),
  ]);
  expect(
    correctInteractionConflict(
      "Son activation avec une créature légendaire (Jadar, Ajani) donne un mana.",
      relic,
    ),
  ).toContain("Jadar");
  expect(correctInteractionConflict("Engage Jadar pour lancer Ajani.", relic)).toBeUndefined();
  const angel = validateDraftInteractions(card("maelstrom-archangel"), [card("mana-vault")]);
  expect(
    correctInteractionConflict(
      "Avec Mana Vault ou Black Market Connections, elle arrive dès le T4.",
      angel,
    ),
  ).toContain("incolore");
  expect(correctInteractionConflict("Mana Vault ne paie pas ce coût.", angel)).toBeUndefined();
});
it("checks Soldier tokens and kicker without changing mana value", () => {
  const martial = validateDraftInteractions(card("martial-coup"), [beans]);
  expect(correctInteractionConflict("Il crée trois Soldats 1/1 (des Humains).", martial)).toContain(
    "Soldat",
  );
  expect(
    correctInteractionConflict("Ces Soldats ne sont pas des Humains.", martial),
  ).toBeUndefined();
  const inscription = validateDraftInteractions(card("inscription-of-ruin"), [beans]);
  expect(
    correctInteractionConflict("Son kicker déclenche Up the Beanstalk.", inscription),
  ).toContain("reste 3");
  expect(
    correctInteractionConflict("Son kicker ne déclenche pas Up the Beanstalk.", inscription),
  ).toBeUndefined();
});

it("does not describe a green source as outside black-green", () => {
  const facts = validateDraftInteractions(card("boseiju-who-endures"), []);
  expect(
    correctInteractionConflict(
      "Hors de tes couleurs principales (B/G), son Channel coûte {1}{G}.",
      facts,
    ),
  ).toMatch(/^Joue Boseiju/);
  expect(
    correctInteractionConflict("Hors de tes couleurs principales (B/W).", facts),
  ).toBeUndefined();
});

describe("Land entry and mana timing", () => {
  it("does not grant immediate mana to a tapped land, including Vivid counters", () => {
    for (const name of ["vivid-crag", "savai-triome", "temple-of-silence", "wind-scarred-crag"]) {
      const facts = validateDraftInteractions(card(name), []);
      expect(facts).toContainEqual(expect.objectContaining({ rule: "landEntry", mode: "tapped" }));
      expect(
        correctInteractionConflict("Il arrive engagé mais produit {R} immédiatement.", facts),
      ).toContain("dégagement");
      expect(correctInteractionConflict("Il arrive dégagé.", facts)).toContain("engagé");
      expect(
        correctInteractionConflict("Il ne produit pas de mana immédiatement.", facts),
      ).toBeUndefined();
      expect(
        correctInteractionConflict("Il arrive engagé et fait gagner 1 PV immédiatement.", facts),
      ).toBeUndefined();
    }
    expect(validateDraftInteractions(bayou, []).some((f) => f.rule === "landEntry")).toBe(false);
  });
  it("keeps precise conditions for fast lands, manlands, checks and shock lands", () => {
    for (const [name, mode] of [
      ["razorverge-thicket", "fast"],
      ["hive-of-the-eye-tyrant", "manland"],
      ["watery-grave", "life"],
      ["glacial-fortress", "types"],
    ] as const) {
      const facts = validateDraftInteractions(card(name), []);
      expect(facts).toContainEqual(expect.objectContaining({ rule: "landEntry", mode }));
      expect(correctInteractionConflict("Il arrive toujours dégagé.", facts)).toContain("engagé");
      expect(correctInteractionConflict("Le terrain peut arriver engagé.", facts)).toBeUndefined();
    }
    expect(
      correctInteractionConflict(
        "Il arrive dégagé si tu paies 2 PV.",
        validateDraftInteractions(card("watery-grave"), []),
      ),
    ).toBeUndefined();
  });
  it("distinguishes fetched basics from fetchlands and records delayed fetch targets", () => {
    const facts = validateDraftInteractions(card("thraben-inspector"), [
      passage,
      card("terramorphic-expanse"),
    ]);
    for (const s of [
      "Fabled Passage ou Terramorphic Expanse arrivant engagés au T1.",
      "Fabled Passage/Terramorphic Expanse arrivent engagés.",
      "Fabled Passage et Terramorphic Expanse peuvent chercher une île, et ils arrivent engagés au T1.",
    ])
      expect(correctInteractionConflict(s, facts)).toContain("base");
    expect(
      correctInteractionConflict(
        "Les bases cherchées par Fabled Passage arrivent engagées.",
        facts,
      ),
    ).toBeUndefined();
    expect(validateDraftInteractions(verdant, [card("savai-triome")])).toContainEqual(
      expect.objectContaining({ rule: "fetch", compatible: true, targetEntersTapped: true }),
    );
  });
});

it("reports tapped targets for spells as well as a land pick", () => {
  expect(
    validateDraftInteractions(card("abrade"), [verdant, bayou, card("savai-triome")]),
  ).toContainEqual(expect.objectContaining({ rule: "access", tappedTargets: ["Savai Triome"] }));
  expect(
    correctInteractionConflict(
      "Il arrive dégagé au T4.",
      validateDraftInteractions(card("savai-triome"), []),
    ),
  ).toContain("engagé");
  expect(
    correctInteractionConflict(
      "Il arrive dégagé au T4.",
      validateDraftInteractions(card("razorverge-thicket"), []),
    ),
  ).toContain("deux");
  expect(
    correctInteractionConflict(
      "Il arrive engagé dès le troisième tour.",
      validateDraftInteractions(card("hive-of-the-eye-tyrant"), []),
    ),
  ).toContain("deux");
});

describe("Casting spells with X without paying their mana cost", () => {
  const bonfire = card("bonfire-of-the-damned");
  const angel = card("maelstrom-archangel");
  it("checks both draft orders and separates Miracle from a free cast", () => {
    for (const [pick, pool] of [
      [angel, [bonfire, beans]],
      [bonfire, [angel, beans]],
    ] as const) {
      const facts = validateDraftInteractions(pick, pool);
      expect(facts).toContainEqual(
        expect.objectContaining({
          rule: "freeX",
          spell: bonfire.name,
          x: 0,
          symbols: 2,
          manaValue: 1,
        }),
      );
      expect(
        correctInteractionConflict(
          "Si elle connecte, elle offre un sort gratuit (par exemple Crux of Fate ou Bonfire of the Damned).",
          facts,
        ),
      ).toContain("aucune blessure");
      expect(
        correctInteractionConflict(
          "Avec Maelstrom Archangel, lance Bonfire of the Damned gratuitement avec X=3.",
          facts,
        ),
      ).toContain("X = 0");
      expect(
        correctInteractionConflict(
          "Bonfire of the Damned gratuit donne X = 0, donc aucune blessure.",
          facts,
        ),
      ).toBeUndefined();
      expect(
        correctInteractionConflict(
          "Tu peux lancer gratuitement Crux of Fate. Garde Bonfire of the Damned pour son miracle.",
          facts,
        ),
      ).toBeUndefined();
      expect(
        correctInteractionConflict("Avec le miracle, pour X=2 tu paies {2}{R}.", facts),
      ).toBeUndefined();
    }
  });
  it("does not grant a positive X or erase effects independent of X", () => {
    const facts = validateDraftInteractions(card("primal-might"), []);
    expect(
      correctInteractionConflict("Lancé sans payer son coût de mana, il donne +4/+4.", facts),
    ).toContain("combat");
    expect(
      correctInteractionConflict("Avec une réduction, tu peux choisir X=3.", facts),
    ).toBeUndefined();
    const martial = validateDraftInteractions(card("martial-coup"), [angel]);
    expect(
      correctInteractionConflict("Lance-le gratuitement pour nettoyer le plateau.", martial),
    ).toContain("aucun jeton");
    expect(
      validateDraftInteractions(angel, [card("crux-of-fate")]).some((f) => f.rule === "freeX"),
    ).toBe(false);
    expect(validateDraftInteractions(company, [bonfire]).some((f) => f.rule === "freeX")).toBe(
      false,
    );
  });
  it("excludes defined X and abilities, and handles legacy mana symbols", () => {
    expect(
      validateDraftInteractions(
        { ...bonfire, oracleText: "Draw X cards, where X is your life total." },
        [angel],
      ).some((f) => f.rule === "freeX"),
    ).toBe(false);
    expect(
      validateDraftInteractions({ ...bonfire, manaCost: "oR", oracleText: "{X}: Draw X cards." }, [
        angel,
      ]).some((f) => f.rule === "freeX"),
    ).toBe(false);
    expect(validateDraftInteractions({ ...bonfire, manaCost: "oXoXoR" }, [])).toContainEqual(
      expect.objectContaining({ rule: "freeX", symbols: 2 }),
    );
  });
});

it("checks short names, keeps paid miracle advice, and rejects damage even with an explicit zero", () => {
  const bonfire = card("bonfire-of-the-damned");
  const facts = validateDraftInteractions(card("maelstrom-archangel"), [bonfire, beans]);
  expect(
    correctInteractionConflict("Lance Bonfire gratuitement pour raser le plateau.", facts),
  ).toContain("X = 0");
  expect(
    correctInteractionConflict(
      "Bonfire of the Damned gratuit avec X=0 inflige 3 blessures.",
      facts,
    ),
  ).toContain("aucune blessure");
  expect(
    correctInteractionConflict(
      "Une réduction peut rendre Bonfire of the Damned gratuit avec X=2.",
      facts,
    ),
  ).toBeUndefined();
  expect(
    correctInteractionConflict(
      "En miracle, X=2 suffit. Si tu le lances gratuitement, attention.",
      validateDraftInteractions(bonfire, [beans]),
    ),
  ).toContain("En miracle, X=2 suffit.");
});

it("qualifies triggers and graveyard destinations from the full run", () => {
  const cases = [
    [
      "tovolar-dire-overlord",
      "Tu pioches dès qu'un loup inflige des blessures de combat.",
      "à un joueur",
      "Un loup inflige des blessures de combat à un joueur et tu pioches.",
    ],
    [
      "chevill-bane-of-monsters",
      "Pioche et gain de PV quand les créatures adverses meurent.",
      "marqueur",
      "Tu pioches quand une créature adverse avec un marqueur prime meurt.",
    ],
    [
      "kolaghan-s-command",
      "Interaction polyvalente ou réanimation d’une créature.",
      "main",
      "Tu récupères une carte de créature en main.",
    ],
  ] as const;
  for (const [slug, wrong, expected, correct] of cases) {
    const facts = validateDraftInteractions(card(slug), []);
    expect(correctInteractionConflict(wrong, facts)).toContain(expected);
    expect(correctInteractionConflict(correct, facts)).toBeUndefined();
  }
});

it("requires a creature death for morbid and respects summoning sickness", () => {
  const slip = validateDraftInteractions(card("tragic-slip"), []);
  expect(
    correctInteractionConflict(
      "Après un blocage ou un sacrifice, son effet Morbid (-13/-13) élimine une menace.",
      slip,
    ),
  ).toContain("morte");
  expect(
    correctInteractionConflict("Après un blocage où une créature est morte, active Morbid.", slip),
  ).toBeUndefined();
  const hawk = validateDraftInteractions(card("nighthawk-scavenger"), []);
  expect(
    correctInteractionConflict("Au tour 3, il bloque ou attaque dans les airs.", hawk),
  ).toContain("célérité");
  expect(
    correctInteractionConflict("Il peut bloquer au T3 puis attaquer au T4.", hawk),
  ).toBeUndefined();
});

it("guards the zone and activation errors observed on the forced pick run", () => {
  for (const [slug, claim, word] of [
    ["icon-of-ancestry", "Offre une pioche sélective.", "trois"],
    ["duplicant", "Il devient une copie de cette créature.", "endurance"],
    ["consuming-vapors", "Il sacrifie une créature adverse (souvent la plus grosse).", "choisit"],
    ["hostage-taker", "Il vole une créature adverse dès le T4.", "lancer"],
    [
      "rona-herald-of-invasion",
      "Mise en jeu par Company sans être lancée, puis activer sa capacité {T}.",
      "célérité",
    ],
  ] as const)
    expect(correctInteractionConflict(claim, validateDraftInteractions(card(slug), []))).toContain(
      word,
    );
  expect(
    correctInteractionConflict(
      "Le coût {W} ne se paie pas avec Mana Vault.",
      validateDraftInteractions(card("thraben-inspector"), [card("mana-vault")]),
    ),
  ).toBeUndefined();
});

it("clarifies ambiguous fetch parentheticals without confusing the basic with the fetch", () => {
  const facts = validateDraftInteractions(card("aragorn-the-uniter"), [passage]);
  expect(
    correctInteractionConflict(
      "Fabled Passage ne fournit qu'une couleur à la fois (arrivant engagée).",
      facts,
    ),
  ).toContain("base");
  expect(
    correctInteractionConflict(
      "Fabled Passage peut chercher une base blanche (arrivée engagée).",
      facts,
    ),
  ).toBeUndefined();
  expect(
    correctInteractionConflict(
      "Détruit une créature adverse de force 4 ou plus.",
      validateDraftInteractions(card("valorous-stance"), []),
    ),
  ).toContain("endurance");
});
it("distinguishes a draw step from individual draws and tapped entry from fetch eligibility", () => {
  const vault = validateDraftInteractions(card("mana-vault"), []);
  expect(
    correctInteractionConflict(
      "Elle inflige 1 blessure à chaque pioche tant qu’elle est engagée.",
      vault,
    ),
  ).toContain("étape de pioche");
  expect(
    correctInteractionConflict(
      "Elle inflige 1 blessure au début de ton étape de pioche si elle est engagée.",
      vault,
    ),
  ).toBeUndefined();
  const jungle = validateDraftInteractions(card("jungle-hollow"), [verdant, passage]);
  expect(
    correctInteractionConflict(
      "Comme il arrive engagé, il ne peut pas être cherché par Verdant Catacombs.",
      jungle,
    ),
  ).toContain("types");
  expect(
    correctInteractionConflict(
      "Il arrive engagé et ne peut pas être cherché par Verdant Catacombs.",
      jungle,
    ),
  ).toBeUndefined();
});
