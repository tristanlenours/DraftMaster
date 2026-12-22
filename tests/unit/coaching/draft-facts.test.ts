import { describe, it, expect } from "vitest";
import {
  getDraftManaSources,
  checkDraftClaim,
  qualifyDraftContext,
} from "../../../src/coach-advice/draft-facts.ts";
import type { CardEvaluationInput } from "../../../src/domain/coaching/types.ts";
import { readFileSync } from "node:fs";

function card(slug: string): CardEvaluationInput {
  const item = JSON.parse(
    readFileSync("data/cards/items/" + slug + ".json", "utf8"),
  ) as CardEvaluationInput;
  return { ...item, id: slug, staticScore: 30 };
}
const verdant = card("verdant-catacombs");
const passage = card("fabled-passage");
const bayou = card("bayou");
const watery = card("watery-grave");
const ophio = card("ophiomancer");
describe("Draft source checks", () => {
  it("counts each drafted land once per accessible color, never spells or extra basics", () => {
    expect(getDraftManaSources([verdant, passage, bayou, ophio]).counts).toEqual({
      W: 1,
      U: 1,
      B: 3,
      R: 1,
      G: 3,
    });
    expect(getDraftManaSources([verdant, watery]).counts.U).toBe(2);
    expect(getDraftManaSources([verdant, card("steam-vents")]).counts.U).toBe(1);
  });
  it("distinguishes fetch targets and potential basic lands", () => {
    expect(
      checkDraftClaim("Verdant Catacombs assure le splash bleu.", card("hostage-taker"), [verdant]),
    ).toContain("Verdant Catacombs");
    expect(
      checkDraftClaim("Verdant Catacombs assure le splash bleu.", card("hostage-taker"), [
        verdant,
        watery,
      ]),
    ).toBeUndefined();
    expect(checkDraftClaim("Fabled Passage peut chercher Bayou.", bayou, [passage])).toContain(
      "base",
    );
    expect(
      checkDraftClaim("Fabled Passage ne peut pas chercher Bayou.", bayou, [passage]),
    ).toBeUndefined();
    expect(
      checkDraftClaim("Verdant Catacombs peut chercher Bayou.", bayou, [verdant]),
    ).toBeUndefined();
  });
});
describe("Draft interaction checks", () => {
  it.each([
    [
      "vanishing-verse",
      "tragic-slip",
      "Vanishing Verse active la morbidité de Tragic Slip.",
      "exil",
    ],
    [
      "dimir-doppelganger",
      "baleful-mastery",
      "Copie la créature au cimetière après Baleful Mastery.",
      "exil",
    ],
    ["ophiomancer", "tragic-slip", "Elle crée un jeton à chaque entretien.", "Serpent"],
    [
      "jadar-ghoulcaller-of-nephalia",
      "tragic-slip",
      "Jadar génère un Zombie chaque tour.",
      "décomposition",
    ],
    [
      "primal-might",
      "ophiomancer",
      "Fais combattre Ophiomancer avec son contact mortel.",
      "Serpent",
    ],
    ["deathpact-angel", "icon-of-ancestry", "Elle profite de ton Icon of Ancestry.", "Ange"],
    ["jungle-hollow", "ophiomancer", "Il facilite le double noir pour Ophiomancer.", "{2}{B}"],
    [
      "collected-company",
      "up-the-beanstalk",
      "Collected Company déclenche Up the Beanstalk.",
      "cinq",
    ],
    [
      "tovolar-dire-overlord",
      "black-market-connections",
      "Au T3 grâce au Trésor de Black Market Connections.",
      "T4",
    ],
  ])("checks %s with %s", (a, b, text, expected) => {
    expect(checkDraftClaim(text, card(a), [card(b)])).toContain(expected);
  });
  it("keeps qualified and legal lines", () => {
    expect(
      checkDraftClaim(
        "Crée un Serpent à chaque entretien si tu ne contrôles aucun Serpent.",
        ophio,
        [],
      ),
    ).toBeUndefined();
    expect(
      checkDraftClaim("Le jeton Serpent d’Ophiomancer a le contact mortel.", card("primal-might"), [
        ophio,
      ]),
    ).toBeUndefined();
    expect(
      checkDraftClaim("Crux of Fate déclenche Up the Beanstalk.", card("crux-of-fate"), [
        card("up-the-beanstalk"),
      ]),
    ).toBeUndefined();
    expect(
      checkDraftClaim("Vanishing Verse ne déclenche pas la morbidité.", card("vanishing-verse"), [
        card("tragic-slip"),
      ]),
    ).toBeUndefined();
  });
});
import { getUnifiedDraftAdvice } from "../../../src/coach-advice/draft-coach-service.ts";
it("preserves the pick, corrects unsafe advice and alternatives, and separates spells from lands", async () => {
  let prompt = "";
  const verse = card("vanishing-verse");
  const advice = await getUnifiedDraftAdvice({
    packNumber: 2,
    pickNumber: 1,
    priorPool: [card("tragic-slip"), verdant],
    packCards: [verse, ophio],
    llmRouter: {
      hasConfiguredKeys: () => true,
      hasJevKey: () => false,
      callJevDecision: () => Promise.reject(new Error("unexpected")),
      generateJson: (_system, user) => {
        prompt = user;
        return Promise.resolve({
          success: true,
          provider: "test",
          content: {
            topPick: verse.name,
            reason: "Vanishing Verse active Morbid.",
            alternatives: [{ name: ophio.name, reason: "Crée un Serpent à chaque entretien." }],
            packReview: { summary: "Vanishing Verse active Morbid." },
          } as never,
        });
      },
    },
  });
  expect(advice.topPickName).toBe(verse.name);
  expect(advice.reason).toContain("exile");
  expect(advice.alternatives[0]?.reason).toContain("aucun Serpent");
  expect(advice.packReview?.poolSummary).not.toContain("active Morbid");
  expect(prompt).toContain("Terrains disponibles par couleur");
  expect(prompt).toContain("B:1, R:0, G:1");
});
it("limits cost checks to the named group, and treasure timing to the correct generator", () => {
  const connections = card("black-market-connections");
  expect(
    checkDraftClaim(
      "Tes doubles coûts noirs cruciaux dès les tours 3-4 (Nighthawk Scavenger, Ophiomancer, Ruinous Path) malgré Black Market Connections.",
      bayou,
      [connections, ophio],
    ),
  ).toContain("Ophiomancer");
  expect(
    checkDraftClaim(
      "T3 avec un Trésor de Black Market Connections, tu peux jouer Collected Company.",
      card("collected-company"),
      [connections],
    ),
  ).toContain("T4");
  expect(
    checkDraftClaim(
      "T3, Bankbuster crée un Treasure et un Pilote, ce qui alimente Black Market Connections.",
      card("reckoner-bankbuster"),
      [connections],
    ),
  ).toBeUndefined();
  expect(
    checkDraftClaim(
      "Ophiomancer alimente Black Market Connections en créatures à sacrifier.",
      ophio,
      [connections],
    ),
  ).toContain("points de vie");
  expect(getDraftManaSources([card("multiversal-passage")]).counts.U).toBe(1);
});
it("checks explicit printed costs and land totals without counting spell colors", () => {
  const company = card("collected-company");
  expect(checkDraftClaim("Il fixe Collected Company (3GG).", passage, [company])).toContain(
    "{3}{G}",
  );
  expect(
    checkDraftClaim("Il fixe Collected Company ({3}{G}).", passage, [company]),
  ).toBeUndefined();
  expect(
    checkDraftClaim("Avec 2 terrains dans le pool, ajoute ce fixeur.", passage, [company, verdant]),
  ).toContain("1 terrain");
  expect(
    checkDraftClaim("Avec 12 sources noires dans le pool.", passage, [ophio, verdant]),
  ).toContain("1 terrain");
  expect(
    checkDraftClaim("Vise 12 sources noires dans le deck.", passage, [ophio, verdant]),
  ).toBeUndefined();
});
it("does not attribute another card's trigger to a Human in a list", () => {
  expect(
    checkDraftClaim(
      "Il booste tes Humains (Thalia, Jadar) et crée une pression à chaque fin de tour.",
      card("mayor-of-avabruck"),
      [card("jadar-ghoulcaller-of-nephalia")],
    ),
  ).toBeUndefined();
  expect(
    checkDraftClaim(
      "T3 avec un Trésor de Black Market Connections, ou tour 4 normalement.",
      card("collected-company"),
      [card("black-market-connections")],
    ),
  ).toContain("T4");
});
it("separates restricted lands and checks explicit color counts", () => {
  const plaza = card("plaza-of-heroes");
  expect(getDraftManaSources([plaza]).counts.U).toBe(0);
  expect(checkDraftClaim("Avec déjà 8 sources de {B}.", ophio, [verdant])).toContain("1 terrain");
  expect(checkDraftClaim("Seulement 2 sources bleues.", ophio, [verdant])).toContain("0 terrain");
  expect(checkDraftClaim("Vise 2 sources bleues.", ophio, [verdant])).toBeUndefined();
});
it("does not mistake shorthand color identity for a casting cost", () => {
  expect(
    checkDraftClaim("Avec Black Market Connections (B), tu es dans le noir.", bayou, [
      card("black-market-connections"),
    ]),
  ).toBeUndefined();
});
it("checks copy targets, sacrifice outlets and putting cards into hand", () => {
  const copy = card("phyrexian-metamorph");
  const connections = card("black-market-connections");
  expect(
    checkDraftClaim(
      "Tu peux copier un moteur comme Black Market Connections ou Ophiomancer.",
      copy,
      [connections, ophio],
    ),
  ).toContain("artefact ou une créature");
  expect(
    checkDraftClaim("Tu peux copier Ophiomancer.", copy, [connections, ophio]),
  ).toBeUndefined();
  expect(
    checkDraftClaim(
      "Une cible parfaite pour être sacrifiée si tu as Jadar.",
      card("thraben-inspector"),
      [card("jadar-ghoulcaller-of-nephalia")],
    ),
  ).toContain("sacrifier");
  expect(
    checkDraftClaim(
      "Elle assure de piocher une autre créature dès sa mort.",
      card("heirloom-blade"),
      [],
    ),
  ).toContain("en main");
});
it("does not reassign the copy engine's trigger to its target", () => {
  expect(
    checkDraftClaim(
      "Il peut copier des moteurs comme Nekrataal ou Ophiomancer à chaque entretien.",
      card("progenitor-mimic"),
      [ophio],
    ),
  ).toBeUndefined();
});
describe("Draft sequencing", () => {
  const removal = card("dismember");
  it("checks the cheapest payment for same-turn casts in both mana formats", () => {
    for (const manaCost of [removal.manaCost, "{1}{B/P}{B/P}"]) {
      const pick = { ...removal, manaCost };
      expect(
        checkDraftClaim(
          "Dès le tour 3, tu peux gérer une menace tout en développant ton jeu (comme poser Black Market Connections ou Ophiomancer).",
          pick,
          [ophio],
        ),
      ).toContain("4 manas");
      expect(checkDraftClaim("T3 : Dismember + Ophiomancer.", pick, [ophio])).toContain("4 manas");
      expect(checkDraftClaim("T4 : Dismember + Ophiomancer.", pick, [ophio])).toBeUndefined();
      expect(
        checkDraftClaim("T3 : Dismember + Ophiomancer grâce à Mana Vault.", pick, [ophio]),
      ).toBeUndefined();
      expect(checkDraftClaim("T3 Ophiomancer, puis T4 Dismember.", pick, [ophio])).toBeUndefined();
    }
  });
  it("distinguishes entering tapped from untapping the fetched land", () => {
    expect(
      checkDraftClaim(
        "Il fixe tes couleurs en entrant dégagé dès ton quatrième terrain.",
        passage,
        [],
      ),
    ).toContain("arrive engagé");
    expect(
      checkDraftClaim(
        "Le terrain arrive engagé puis se dégage si tu contrôles quatre terrains.",
        passage,
        [],
      ),
    ).toBeUndefined();
  });
});
it("keeps the tactical explanation when correcting table claims", async () => {
  const reason =
    "C'est la seule carte du booster et elle confirme que le bleu est grand ouvert. Garde du mana pour une réponse.";
  const run = (packCards: CardEvaluationInput[]) =>
    getUnifiedDraftAdvice({
      packNumber: 2,
      pickNumber: 13,
      packCards,
      priorPool: [],
      llmRouter: {
        hasConfiguredKeys: () => true,
        hasJevKey: () => false,
        callJevDecision: () => Promise.reject(new Error("unexpected")),
        generateJson: () =>
          Promise.resolve({
            success: true,
            provider: "test",
            content: { topPick: ophio.name, reason },
          } as never),
      },
    });
  const multi = await run([ophio, bayou, verdant]);
  expect(multi.reason).not.toContain("seule carte");
  expect(multi.reason).not.toContain("grand ouvert");
  expect(multi.reason).toContain("Garde du mana");
  expect((await run([ophio])).reason).not.toContain("3 cartes");
});
it("checks early treasure claims even beside a valid later line", () => {
  const cards = [card("black-market-connections")];
  expect(
    checkDraftClaim(
      "Tour 4 (ou tour 3 grâce au Trésor de Black Market Connections).",
      card("collected-company"),
      cards,
    ),
  ).toContain("T4");
  expect(
    checkDraftClaim(
      "Tour 3 Black Market Connections, puis tour 4 grâce au Trésor de Black Market Connections.",
      ophio,
      cards,
    ),
  ).toBeUndefined();
  expect(checkDraftClaim("C'est un board wipe asymétrique.", card("crux-of-fate"), [])).toContain(
    "Dragons",
  );
});
it("does not mistake mentioning fetchlands for a search action", () => {
  const jungle = card("jungle-hollow");
  expect(
    checkDraftClaim(
      "Jungle Hollow stabilise ta base sans gaspiller tes fetchs (Verdant Catacombs, Fabled Passage).",
      jungle,
      [verdant, passage],
    ),
  ).toBeUndefined();
  expect(
    checkDraftClaim("Jungle Hollow est fetchable par Verdant Catacombs.", jungle, [verdant]),
  ).toContain("ne peut pas");
});
it("checks a nonbasic referred to implicitly when listing fetchlands", () => {
  expect(
    checkDraftClaim(
      "Il est tutorisable par tes fetchlands (Verdant Catacombs, Fabled Passage).",
      bayou,
      [verdant, passage],
    ),
  ).toContain("Fabled Passage");
  expect(
    checkDraftClaim("Il est tutorisable par Verdant Catacombs.", bayou, [verdant]),
  ).toBeUndefined();
});
it("corrects a trigger on both end steps but keeps an accurate explanation", () => {
  const jadar = card("jadar-ghoulcaller-of-nephalia");
  expect(
    checkDraftClaim(
      "Il crée un Zombie à chaque étape de fin si tu n'en contrôles pas déjà.",
      jadar,
      [],
    ),
  ).toContain("ton étape");
  expect(
    checkDraftClaim(
      "À la fin de chacun de tes tours, si tu ne contrôles rien avec la décomposition, crée un Zombie.",
      jadar,
      [],
    ),
  ).toBeUndefined();
  expect(
    checkDraftClaim(
      "Bayou est cherchable par Verdant Catacombs (mais pas par Fabled Passage qui exige un terrain de base).",
      bayou,
      [verdant, passage],
    ),
  ).toBeUndefined();
  expect(
    checkDraftClaim(
      "Bayou peut être cherché par Verdant Catacombs, contrairement à Fabled Passage qui ne cherche que des terrains de base.",
      bayou,
      [verdant, passage],
    ),
  ).toBeUndefined();
});
it("keeps precise negative and conditional statements from the structured coach", () => {
  expect(
    checkDraftClaim(
      "L’exil de Vanishing Verse ne déclenche ni la mort pour Morbid ni les primes.",
      card("vanishing-verse"),
      [card("tragic-slip")],
    ),
  ).toBeUndefined();
  expect(
    checkDraftClaim(
      "Ta base verte (Verdant Catacombs) demande un splash blanc encore à sécuriser.",
      ophio,
      [verdant],
    ),
  ).toBeUndefined();
  expect(
    checkDraftClaim(
      "Il arrive dégagé et va chercher un terrain de base (engagé, puis dégagé si tu contrôles quatre terrains).",
      passage,
      [],
    ),
  ).toBeUndefined();
  expect(
    checkDraftClaim(
      "Il arrive dégagé et, dès que tu contrôles quatre terrains, le terrain de base cherché se dégage aussi.",
      passage,
      [],
    ),
  ).toBeUndefined();
});

it("checks each named fetch following a splash claim against actual targets", () => {
  const line = "Un léger splash U déjà soutenu par tes fetchs (Verdant Catacombs, Fabled Passage).";
  const pick = card("dimir-doppelganger");
  expect(checkDraftClaim(line, pick, [verdant, bayou, passage])).toContain("Verdant Catacombs");
  expect(checkDraftClaim(line, pick, [verdant, watery, passage])).toBeUndefined();
  expect(
    checkDraftClaim("Un splash bleu via Fabled Passage, Verdant Catacombs pour le noir.", pick, [
      passage,
      verdant,
    ]),
  ).toBeUndefined();
  expect(
    checkDraftClaim("Un splash bleu impossible avec Verdant Catacombs.", pick, [verdant]),
  ).toBeUndefined();
});

it("validates exclusive access and distinguishes the colors a land can actually fix", () => {
  const command = card("kolaghan-s-command");
  const line = "Le R n'est accessible que via Fabled Passage ou une base à ajouter.";
  expect(checkDraftClaim(line, command, [passage, card("wind-scarred-crag")])).toContain(
    "Wind-Scarred Crag",
  );
  expect(checkDraftClaim(line, command, [passage, verdant])).toBeUndefined();
  expect(
    checkDraftClaim(
      "Avec Fabled Passage et Verdant Catacombs, vous pouvez accéder au bleu via une base adaptée.",
      command,
      [passage, verdant],
    ),
  ).toContain("Verdant Catacombs");
  expect(
    checkDraftClaim("Terrain qui fixe parfaitement votre base B/G.", card("savai-triome"), [
      verdant,
    ]),
  ).toContain("Savai Triome");
  expect(
    checkDraftClaim("Terrain qui fixe parfaitement votre base B/G.", bayou, [verdant]),
  ).toBeUndefined();
});

it("validates the target itself for a single colored spell, including fetchable duals", () => {
  const savai = card("savai-triome");
  const pool = [verdant, bayou, savai];
  expect(
    checkDraftClaim(
      "Accessible via Verdant Catacombs (cible Savai Triome ou Bayou).",
      card("abrade"),
      pool,
    ),
  ).toContain("Bayou");
  expect(
    checkDraftClaim(
      "Verdant Catacombs peut aller chercher Bayou ou Savai Triome pour le lancer dès le tour 2.",
      card("mayor-of-avabruck"),
      pool,
    ),
  ).toContain("Savai Triome");
  expect(
    checkDraftClaim("Verdant Catacombs peut chercher Bayou ou Savai Triome.", card("abrade"), pool),
  ).toBeUndefined();
  expect(
    checkDraftClaim("Terramorphic Expanse arrive engagé.", card("terramorphic-expanse"), []),
  ).toContain("terrain de base");
});

it("does not include hypothetical basics in the drafted pool or expose model fields", () => {
  const prior = [ophio, verdant];
  expect(
    checkDraftClaim(
      "Avec 2 cartes dont seulement 2 terrains (Verdant Catacombs et une base).",
      passage,
      prior,
    ),
  ).toContain("1 terrain");
  expect(checkDraftClaim("Avec 2 cartes dont 1 terrain.", passage, prior)).toBeUndefined();
  expect(checkDraftClaim("Prévois 40 cartes dont 17 terrains.", passage, prior)).toBeUndefined();
  expect(qualifyDraftContext("Company peut la mettre en jeu (eligible=1), même au T4.", 4)).toBe(
    "Company peut la mettre en jeu, même au T4.",
  );
});
it("distinguishes the untapped fetch from the tapped basic on another pick", () => {
  const inspector = card("thraben-inspector");
  expect(
    checkDraftClaim("Fabled Passage arrivera engagé au T1 pour chercher une Plaine.", inspector, [
      passage,
    ]),
  ).toContain("dégagé");
  expect(
    checkDraftClaim("La Plaine cherchée par Fabled Passage arrive engagée au T1.", inspector, [
      passage,
    ]),
  ).toBeUndefined();
});

it("binds a fetch to its own targets when several mana sources share a sentence", () => {
  const wilds = card("evolving-wilds");
  const pool = [
    passage,
    verdant,
    card("temple-of-silence"),
    card("zagoth-triome"),
    card("scrubland"),
    card("plaza-of-heroes"),
    wilds,
  ];
  for (const line of [
    "Fabled Passage peut aller chercher une base (qui se dégage) et Plaza of Heroes produit du mana.",
    "Verdant Catacombs (qui va chercher Zagoth Triome, arrivant engagé) ou Fabled Passage (via une Île de base).",
    "Via Zagoth Triome, fetchable avec Verdant Catacombs, et Fabled Passage.",
    "Scrubland est récupérable par Verdant Catacombs (contrairement à Fabled Passage et Evolving Wilds qui ne cherchent que des bases).",
    "Scrubland et Temple of Silence sont déjà dans le pool, et Verdant Catacombs peut chercher Scrubland.",
  ])
    expect(checkDraftClaim(line, ophio, pool), line).toBeUndefined();
  expect(
    checkDraftClaim("Verdant Catacombs peut chercher Scrubland et Temple of Silence.", ophio, pool),
  ).toContain("Temple of Silence");
  expect(
    checkDraftClaim(
      "Zagoth Triome est cherchable par Verdant Catacombs et Fabled Passage.",
      ophio,
      pool,
    ),
  ).toContain("Fabled Passage");
  expect(checkDraftClaim("Fabled Passage arrive engagée au tour 1.", ophio, pool)).toContain(
    "dégagé",
  );
});

it("counts Human creature cards before the pick, including changelings but excluding token makers", () => {
  const pool = [
    ophio,
    card("jadar-ghoulcaller-of-nephalia"),
    card("masked-vandal"),
    card("black-market-connections"),
  ];
  expect(
    checkDraftClaim("Ton noyau de 4 Humains.", card("impostor-of-the-sixth-pride"), pool),
  ).toContain("3");
  expect(
    checkDraftClaim("Ton noyau de 3 Humains.", card("impostor-of-the-sixth-pride"), pool),
  ).toBeUndefined();
  expect(checkDraftClaim("Vise un noyau de 12 Humains.", ophio, pool)).toBeUndefined();
});

describe("Forced picks and fetched basics", () => {
  it("uses the actual number of cards, preserves review and skips both providers", async () => {
    let calls = 0;
    const pick = card("trelasarra-moon-dancer");
    const a = await getUnifiedDraftAdvice({
      packNumber: 2,
      pickNumber: 1,
      packCards: [pick],
      priorPool: [ophio, verdant],
      llmRouter: {
        hasConfiguredKeys: () => true,
        hasJevKey: () => true,
        generateJson: () => {
          calls++;
          return Promise.reject(new Error("unexpected"));
        },
        callJevDecision: () => {
          calls++;
          return Promise.reject(new Error("unexpected"));
        },
      },
    });
    expect(calls).toBe(0);
    expect(a).toMatchObject({ topPickId: pick.id, provider: "engine", alternatives: [] });
    expect(a.packReview).toBeDefined();
    expect(a.reason).toMatch(/imposé/i);
    expect(a.reason).toContain("vie");
    expect(a.reason).not.toMatch(/prioritaire|antidraft|payoff|density/i);
  });
  it("explains the cost and curve of an ordinary last card", async () => {
    const a = await getUnifiedDraftAdvice({
      packNumber: 1,
      pickNumber: 10,
      packCards: [card("ruinous-path")],
      priorPool: [ophio, verdant],
    });
    expect(a.reason).toContain("{1}{B}{B}");
    expect(a.reason).toContain("3 manas");
    expect(a.reason).toContain("1 autre");
  });
  it("clarifies which land is tapped even with pronouns, without rejecting correct explanations", async () => {
    for (const name of ["terramorphic-expanse", "evolving-wilds", "fabled-passage"]) {
      const fetch = card(name);
      const correction = checkDraftClaim(
        "Il va chercher un terrain de base pour lisser tes tours 3 à 5, même s'il arrive engagé.",
        fetch,
        [],
      );
      expect(correction).toContain("arrive dégagé");
      expect(correction).toContain("base");
      expect(
        checkDraftClaim("La base arrive engagée et le fetch arrive dégagé.", fetch, []),
      ).toBeUndefined();
      const a = await getUnifiedDraftAdvice({
        packNumber: 1,
        pickNumber: 15,
        packCards: [fetch],
        priorPool: [ophio],
      });
      expect(a.reason).toContain("arrive dégagé");
      expect(a.reason.includes("quatre terrains")).toBe(name === "fabled-passage");
    }
  });
  it("does not mistake one eligible candidate for a forced pick", () => {
    expect(
      qualifyDraftContext("Choix imposé, car c’est la seule carte du booster.", 3),
    ).not.toMatch(/imposé|seule carte/i);
  });
});

it("does not grant extra land drops or discard valid search exclusions", () => {
  const expanse = card("terramorphic-expanse");
  expect(checkDraftClaim("Il permet de poser une base supplémentaire.", expanse, [])).toContain(
    "remplace",
  );
  expect(
    checkDraftClaim(
      "Fabled Passage peut chercher une base (mais pas Bayou, car elle ne cherche que des terrains de base).",
      bayou,
      [passage],
    ),
  ).toBeUndefined();
  expect(
    checkDraftClaim("Il va chercher un terrain de base, même s’il arrive engagé.", expanse, []),
  ).toContain("arrive dégagé");
});

describe("Mana value of cited pool cards", () => {
  const relic = card("relic-of-legends");
  const beans = card("up-the-beanstalk");
  const crux = card("crux-of-fate");
  const pool = [beans, crux, card("collected-company"), card("bonfire-of-the-damned")];
  it("removes only invalid examples from threshold lists and preserves the tactical explanation", () => {
    const line =
      "Relic accélère vos sorts à 5+ (Up the Beanstalk, Crux of Fate) ou permet de lancer Collected Company plus tôt.";
    expect(checkDraftClaim(line, relic, pool)).toBe(line.replace("Up the Beanstalk, ", ""));
    expect(checkDraftClaim("Tes sorts à 5+ (Up the Beanstalk).", relic, pool)).toContain("2");
    expect(checkDraftClaim("Tes sorts à 5+ (Crux of Fate).", relic, pool)).toBeUndefined();
    expect(
      checkDraftClaim("Tes sorts à 5+ (Bonfire of the Damned avec X=2).", relic, pool),
    ).toBeUndefined();
  });
  it("checks explicit values and the actual subject of a draw trigger", () => {
    expect(
      checkDraftClaim("Up the Beanstalk (CMC 5) pioche à son arrivée.", relic, pool),
    ).toContain("CMC 2");
    expect(
      checkDraftClaim("Crux of Fate déclenche Up the Beanstalk.", relic, pool),
    ).toBeUndefined();
    expect(
      checkDraftClaim("Collected Company déclenche Up the Beanstalk (CMC 4).", relic, pool),
    ).toContain("Collected Company");
    expect(
      checkDraftClaim("Crux of Fate déclenche Up the Beanstalk (CMC 5).", relic, pool),
    ).toBeUndefined();
    expect(
      checkDraftClaim("Up the Beanstalk fait piocher à son arrivée.", relic, pool),
    ).toBeUndefined();
    expect(checkDraftClaim("Bonfire of the Damned (CMC 5) avec X=2.", relic, pool)).toBeUndefined();
  });
});
it("preserves costs attached to the subject of an interaction and handles legendary names", () => {
  const beans = card("up-the-beanstalk"),
    company = card("collected-company"),
    jadar = card("jadar-ghoulcaller-of-nephalia");
  expect(
    checkDraftClaim("Elle est éligible à Collected Company (CMC 3).", ophio, [company]),
  ).toBeUndefined();
  expect(
    checkDraftClaim("Il peut être mis en jeu par Collected Company (valeur de mana 2).", jadar, [
      company,
    ]),
  ).toBeUndefined();
  expect(
    checkDraftClaim("Tes sorts à 5+ (Jadar, Ghoulcaller of Nephalia, Crux of Fate).", beans, [
      jadar,
      card("crux-of-fate"),
    ]),
  ).toBe("Tes sorts à 5+ (Crux of Fate).");
  expect(
    checkDraftClaim("En accélérant Crux of Fate, tu déclenches Up the Beanstalk.", ophio, [
      beans,
      card("crux-of-fate"),
    ]),
  ).toBeUndefined();
});
it("keeps Fabled Passage's four-land clause separate from other fetches", () => {
  const wilds = card("evolving-wilds");
  const text =
    "Une Plaine à chercher via Fabled Passage ou Evolving Wilds (qui arrivera engagée avant quatre terrains).";
  expect(checkDraftClaim(text, ophio, [wilds, passage])).toContain("seul Fabled Passage");
  expect(
    checkDraftClaim(
      "Fabled Passage ou Evolving Wilds cherchent une base engagée. Seul Fabled Passage peut la dégager avec quatre terrains.",
      ophio,
      [wilds, passage],
    ),
  ).toBeUndefined();
  expect(
    checkDraftClaim(
      "Fabled Passage arrive dégagé et cherche une base qui arrive engagée sauf si tu contrôles quatre terrains.",
      passage,
      [],
    ),
  ).toContain("dégage cette base");
});
it("does not attribute another spell's trigger to a ramp card", () => {
  const pool = [card("up-the-beanstalk"), card("crux-of-fate")];
  expect(
    checkDraftClaim("Un sort à 5 manas déclenche Up the Beanstalk.", card("mana-vault"), pool),
  ).toBeUndefined();
});
it("keeps the pick rationale around an ambiguous fetch timing", () => {
  const wilds = card("evolving-wilds");
  const text =
    "Vindicate gère tout permanent. Cherche une Plaine via Fabled Passage ou Evolving Wilds (qui arrivera engagée avant quatre terrains).";
  const result = checkDraftClaim(text, card("vindicate"), [passage, wilds]);
  expect(result).toContain("Vindicate gère tout permanent");
  expect(result).toContain("Evolving Wilds");
  expect(result).not.toContain("avant quatre terrains");
});
