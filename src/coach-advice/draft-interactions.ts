import type { CardEvaluationInput as Card } from "../domain/coaching/types.ts";
import { getDraftManaSources } from "./draft-facts.ts";
import { correctFreeCast, freeCastLimits, type FreeX } from "./free-cast.ts";
import { basicFetchTiming, landEntry, landEntryConflict, type LandEntry } from "./land-entry.ts";
import {
  COMPATIBLE_TRIBE_MAP,
  TRIBE_PLURAL_LABELS,
  extractCardSubtypes,
} from "../domain/coaching/tribal-compatibility.ts";

type Evidence =
  | FreeX
  | LandEntry
  | { rule: "legendaryCost"; eligible: string[]; excluded: string[] }
  | { rule: "coloredCost"; source: "Mana Vault" }
  | { rule: "soldiers"; types: ["Soldier"] }
  | { rule: "kicker"; value: 3; total: 7 }
  | { rule: "blink"; partner: "Ophiomancer"; entryTrigger: false }
  | { rule: "graveyardCost"; tokens: false }
  | { rule: "payment"; payments: readonly { mana: string; life: number }[] }
  | { rule: "channel"; cost: "{1}{G}"; minimum: "{G}"; discard: true }
  | {
      rule: "tribe";
      types: readonly string[];
      changeling: boolean;
      shared: string[];
      allied: string[];
      unrelated: string[];
    }
  | {
      rule: "access";
      fetch: string;
      available: string[];
      missing: string[];
      targets: string[];
      tappedTargets: string[];
      tappedOnTurnOne: boolean;
    }
  | { rule: "mana"; land: string; produces: readonly string[] }
  | { rule: "entry"; partners: string[]; viaCompany: boolean }
  | { rule: "dragon"; partner: string; dragon: boolean }
  | { rule: "token"; step: "your-end-step" | "each-upkeep"; unless: "Snake" | "decayed"; max: 1 }
  | { rule: "fight"; maxOpponents: 1; deathtouch: string[] }
  | { rule: "zone"; partner: string; compatible: false }
  | { rule: "fetch"; land: string; fetch: string; compatible: boolean; targetEntersTapped?: true }
  | { rule: "copy"; partners: string[] }
  | { rule: "timing"; partner?: string; firstTurn: number }
  | { rule: "scope"; card: string; effect: string }
  | { rule: "company"; eligible: number; partners: string[]; candidate: boolean }
  | { rule: "cast"; partner: string; triggers: boolean; minX?: number };

export type DraftInteraction = Readonly<Evidence & { condition: string }>;

function creature(c: Card) {
  return c.typeLine
    ? /\bCreature\b/.test(c.typeLine.split(" // ")[0] ?? "")
    : (c.types?.includes("Creature") ?? false);
}

function knownValue(c: Card): c is Card & { cmc: number } {
  return c.cmc !== undefined && Number.isFinite(c.cmc) && c.cmc >= 0;
}

// A candidate is evaluated in isolation. Other cards in this booster are not owned.
export function validateDraftInteractions(
  pick: Card,
  pool: readonly Card[],
  dominantTribes: readonly string[] = [],
): readonly DraftInteraction[] {
  const facts: DraftInteraction[] = freeCastLimits(pick, pool);
  if (pick.name === "Masked Vandal")
    facts.push({
      rule: "graveyardCost",
      tokens: false,
      condition:
        "Masked Vandal est changelin. À son arrivée, tu peux exiler une carte de créature de ton cimetière pour exiler un artefact ou un enchantement adverse. Un jeton mort ne peut pas payer ce coût.",
    });
  if (pick.name === "Dismember")
    facts.push({
      rule: "payment",
      payments: [
        { mana: "{1}", life: 4 },
        { mana: "{1}{B}", life: 2 },
        { mana: "{1}{B}{B}", life: 0 },
      ],
      condition:
        "Dismember donne −5/−5 à une créature jusqu’à la fin du tour. Paie {1} et 4 PV, {1}{B} et 2 PV ou {1}{B}{B} sans perdre de vie. Sa valeur de mana reste 3.",
    });
  if (pick.name === "Boseiju, Who Endures")
    facts.push({
      rule: "channel",
      cost: "{1}{G}",
      minimum: "{G}",
      discard: true,
      condition:
        "Joue Boseiju comme source verte ou défausse-le de ta main pour {1}{G} ({G} si tu contrôles une créature légendaire) pour détruire un artefact, un enchantement ou un terrain non-base adverse. Son contrôleur peut chercher un terrain avec un type de terrain de base et le mettre en jeu.",
    });
  if (creature(pick)) {
    const types = pick.typeLine?.includes(" // ")
      ? extractCardSubtypes({ ...pick, subtypes: [], typeLine: pick.typeLine.split(" // ")[0] })
      : extractCardSubtypes(pick);
    const changeling = /^Changeling\b/im.test(pick.oracleText ?? "");
    if ((dominantTribes.length && (types.length || changeling)) || types.includes("Shapeshifter")) {
      const shared = dominantTribes.filter((t) => changeling || types.includes(t));
      const others = dominantTribes.filter((t) => !shared.includes(t));
      const allied = others.filter((t) =>
        types.some((type) => COMPATIBLE_TRIBE_MAP[t]?.includes(type)),
      );
      facts.push({
        rule: "tribe",
        types,
        changeling,
        shared,
        allied,
        unrelated: others.filter((t) => !allied.includes(t)),
        condition: changeling
          ? "Changelin, possède tous les types de créature."
          : types.includes("Shapeshifter")
            ? "Métamorphe sans changelin. Aucun autre type acquis par ce seul sous-type."
            : "shared = types communs. allied = alliance stratégique du cube uniquement, sans type commun. unrelated = aucune alliance. Ne généralise pas à tout le groupe. Une alliance ne donne aucun bonus de type.",
      });
    }
  }
  if (!pick.isLand && pick.colors.length) {
    for (const source of getDraftManaSources(pool).sources) {
      if (!source.fetched.length || source.restricted) continue;
      const tappedOnTurnOne = ["Fabled Passage", "Terramorphic Expanse", "Evolving Wilds"].includes(
        source.land.name,
      );
      facts.push({
        rule: "access",
        fetch: source.land.name,
        targets: source.targets.map((t) => t.name),
        tappedTargets: source.targets
          .filter((t) => landEntry(t)?.mode === "tapped")
          .map((t) => t.name),
        tappedOnTurnOne,
        available: pick.colors.filter((k) => source.available.includes(k)),
        missing: pick.colors.filter((k) => !source.available.includes(k)),
        condition:
          "Une couleur à la fois via une cible listée ou une base adaptée à ajouter. Les cibles de tappedTargets arrivent engagées." +
          (tappedOnTurnOne
            ? " Le fetch arrive dégagé. La base arrive engagée, aucun mana au T1."
            : "") +
          (source.land.name === "Fabled Passage"
            ? " Dégage ensuite la base si tu contrôles au moins quatre terrains."
            : ""),
      });
    }
  }
  const has = (name: string) => pool.some((c) => c.name === name);
  if (pick.name === "Relic of Legends") {
    const legends = pool.filter((c) => /\bLegendary\b/.test(c.typeLine?.split(" // ")[0] ?? ""));
    const eligible = legends.filter(creature).map((c) => c.name);
    facts.push({
      rule: "legendaryCost",
      eligible,
      excluded: legends.filter((c) => !creature(c)).map((c) => c.name),
      condition:
        "Relic of Legends produit un mana de la couleur de ton choix. Pour sa seconde capacité, engage une créature légendaire dégagée que tu contrôles. Un planeswalker seul ne convient pas." +
        (eligible.length
          ? " Exemples du pool en jeu : " + eligible.slice(0, 3).join(", ") + "."
          : ""),
    });
  }
  if (has("Mana Vault") && pick.manaCost && /^(?:\{[WUBRG]\}|o[WUBRG])+$/.test(pick.manaCost))
    facts.push({
      rule: "coloredCost",
      source: "Mana Vault",
      condition:
        "Le coût " +
        pick.manaCost +
        " ne comporte que des symboles colorés. Le mana incolore de Mana Vault ne peut en payer aucun. Vérifie que tu peux réunir toutes les couleurs avant de retenir cette carte.",
    });
  if (pick.name === "Martial Coup")
    facts.push({
      rule: "soldiers",
      types: ["Soldier"],
      condition:
        "Martial Coup crée X jetons blancs 1/1 de type Soldat uniquement. Ils ne sont pas Humains par défaut. À partir de X = 5, le sort détruit aussi toutes les autres créatures.",
    });
  if (pick.name === "Inscription of Ruin")
    facts.push({
      rule: "kicker",
      value: 3,
      total: 7,
      condition:
        "Inscription of Ruin coûte trois manas pour un mode, ou sept au total avec le kick pour choisir plusieurs modes. Sa valeur de mana reste 3." +
        (has("Up the Beanstalk") ? " Elle ne déclenche donc pas Up the Beanstalk." : ""),
    });
  if (pick.name === "Ephemerate" && has("Ophiomancer"))
    facts.push({
      rule: "blink",
      partner: "Ophiomancer",
      entryTrigger: false,
      condition:
        "Ephemerate peut protéger Ophiomancer, mais son retour ne crée aucun Serpent. La capacité se déclenche au début de chaque entretien si tu ne contrôles aucun Serpent." +
        (has("Thraben Inspector")
          ? " Cible plutôt Thraben Inspector pour obtenir un nouvel Indice."
          : ""),
    });
  const company = "Collected Company";
  const beans = "Up the Beanstalk";
  if (pick.name === "Spellseeker") {
    const partners = pool
      .filter(
        (c) =>
          knownValue(c) &&
          c.cmc <= 2 &&
          /\b(?:Instant|Sorcery)\b/.test(c.typeLine?.split(" // ")[0] ?? ""),
      )
      .map((c) => c.name);
    facts.push({
      rule: "entry",
      partners: partners.slice(0, 5),
      viaCompany: has(company),
      condition:
        "À son arrivée en jeu, Spellseeker peut chercher une carte d’éphémère ou de rituel de valeur de mana au plus 2. La recherche fonctionne même si Spellseeker n’a pas été lancée.",
    });
  }
  if (pick.name === company || (has(company) && creature(pick) && knownValue(pick))) {
    const candidates = pick.name === company ? pool : [pick];
    const eligible = candidates.filter((c) => creature(c) && knownValue(c) && c.cmc <= 3);
    facts.push({
      rule: "company",
      candidate: pick.name !== company,
      eligible: eligible.length,
      partners: eligible.slice(0, 4).map((c) => c.name),
      condition:
        pick.name === company
          ? "Nombre de créatures éligibles connues dans le pool. Parmi les six premières cartes, mettre en jeu jusqu’à deux créatures de valeur de mana ≤ 3 sans les lancer. Aucun résultat garanti."
          : eligible.length
            ? "Cette créature peut être mise en jeu par Collected Company sans être lancée."
            : "Cette créature est trop chère pour Collected Company (valeur de mana supérieure à 3).",
    });
  }
  if (
    has(beans) &&
    pick.name !== beans &&
    !pick.isLand &&
    knownValue(pick) &&
    !pick.manaCost?.includes("//")
  ) {
    const xs = pick.manaCost?.match(/X/g)?.length ?? 0;
    const threshold = xs > 0 ? Math.max(0, Math.ceil((5 - pick.cmc) / xs)) : undefined;
    facts.push({
      rule: "cast",
      partner: beans,
      triggers: pick.cmc >= 5,
      ...(threshold === undefined ? {} : { minX: threshold }),
      condition:
        threshold === undefined
          ? "Pioche au lancement uniquement si triggers vaut true (valeur de mana ≥ 5)."
          : "Pour déclencher la pioche au lancement, X doit atteindre minX. triggers correspond à X = 0.",
    });
  }
  if (pick.name === "Jadar, Ghoulcaller of Nephalia")
    facts.push({
      rule: "token",
      step: "your-end-step",
      unless: "decayed",
      max: 1,
      condition:
        "Précise « au début de ton étape de fin » (jamais celle de l’adversaire), uniquement si tu ne contrôles aucune créature avec la décomposition. Le Zombie 2/2 ne bloque pas et se sacrifie en fin de combat s’il attaque. Jadar ne sacrifie pas tes autres créatures.",
    });
  if (pick.name === "Ophiomancer")
    facts.push({
      rule: "token",
      step: "each-upkeep",
      unless: "Snake",
      max: 1,
      condition:
        "Au début de chaque entretien uniquement si tu ne contrôles aucun Serpent. Seul le jeton 1/1 a le contact mortel.",
    });
  if (pick.name === "Primal Might") {
    const deathtouch = pool.flatMap((c) => {
      if (c.name === "Ophiomancer") return ["Serpent d’Ophiomancer"];
      return creature(c) && /^(?:Flying, )?deathtouch\b/i.test(c.oracleText ?? "") ? [c.name] : [];
    });
    facts.push({
      rule: "fight",
      maxOpponents: 1,
      deathtouch,
      condition:
        "Rituel. +X/+X à une de tes créatures, puis combat facultatif contre au plus une créature adverse. Les blessures sont réciproques. Le contact mortel ne garantit pas la survie. Aucun effet de masse.",
    });
  }
  if (pick.name === "Phyrexian Metamorph")
    facts.push({
      rule: "copy",
      partners: pool
        .filter((c) => creature(c) || /\bArtifact\b/.test(c.typeLine?.split(" // ")[0] ?? ""))
        .map((c) => c.name)
        .slice(0, 5),
      condition:
        "Exemples dans ton pool à copier seulement si déjà en jeu. Uniquement artefact ou créature, même adverse. Attention à la règle des légendes.",
    });
  const exiles = new Set([
    "Vanishing Verse",
    "Baleful Mastery",
    "Duplicant",
    "Swords to Plowshares",
    "Path to Exile",
  ]);
  const needsDeath = new Set([
    "Tragic Slip",
    "Dimir Doppelganger",
    "Chevill, Bane of Monsters",
    "Heirloom Blade",
  ]);
  for (const c of pool) {
    if (
      (exiles.has(pick.name) && needsDeath.has(c.name)) ||
      (needsDeath.has(pick.name) && exiles.has(c.name))
    )
      facts.push({
        rule: "zone",
        partner: c.name,
        compatible: false,
        condition: "L’exil d’une créature ne déclenche pas sa mort et ne la met pas au cimetière.",
      });
  }
  if (pick.isLand) {
    const entry = landEntry(pick);
    if (entry) facts.push(entry);
    const { sources } = getDraftManaSources([...pool, pick]);
    const source = sources.find((s) => s.land === pick);
    if (source && !source.fetched.length && source.available.length && !source.restricted) {
      facts.push({
        rule: "mana",
        land: pick.name,
        produces: source.available,
        condition:
          "Couleurs possibles séparément. Respecter les restrictions et le coût d’activation du terrain.",
      });
    }
    for (const { land, targets, basicOnly, fetched } of sources) {
      if (!fetched.length) continue;
      for (const target of sources) {
        if (
          target.land === land ||
          target.fetched.length ||
          !(land === pick || target.land === pick)
        )
          continue;
        if (!target.land.typeLine) continue;
        const tapped = targets.includes(target.land) && landEntry(target.land)?.mode === "tapped";
        facts.push({
          rule: "fetch",
          land: target.land.name,
          fetch: land.name,
          compatible: targets.includes(target.land),
          ...(tapped ? { targetEntersTapped: true as const } : {}),
          condition: tapped
            ? "La cible arrive engagée même via ce fetch."
            : basicOnly
              ? "Terrain de base uniquement."
              : "Vérifier les types de terrain imprimés, pas les couleurs produites.",
        });
      }
    }
  }
  const market = "Black Market Connections";
  if (pick.name === "Crux of Fate") {
    for (const c of pool) {
      if (c.name === market) {
        facts.push({
          rule: "dragon",
          partner: c.name,
          dragon: true,
          condition: "Le jeton changelin est un Dragon. Le mode non-Dragons l’épargne.",
        });
      } else if (creature(c) && c.typeLine && c.oracleText !== undefined) {
        const dragon =
          /\bDragon\b/.test(c.typeLine.split(" // ")[0] ?? "") ||
          /^Changeling\b/im.test(c.oracleText);
        facts.push({
          rule: "dragon",
          partner: c.name,
          dragon,
          condition: dragon
            ? "Le mode Dragons détruit cette créature."
            : "Le mode non-Dragons détruit cette créature sous sa forme imprimée.",
        });
      }
    }
  }
  if (
    pick.name === market ||
    (has(market) &&
      !pick.isLand &&
      pick.cmc !== undefined &&
      pick.cmc >= 3 &&
      pick.cmc <= 5 &&
      !pick.manaCost?.includes("X"))
  )
    facts.push({
      rule: "timing",
      ...(pick.name === market ? {} : { partner: market }),
      firstTurn: 4,
      condition:
        "Si Black Market Connections est posé au T3, son premier Trésor n’est possible qu’au début de ta première phase principale du T4, pour 1 PV.",
    });
  const effect = basicFetchTiming(pick.name) ?? scope.get(pick.name);
  if (effect)
    facts.push({
      rule: "scope",
      card: pick.name,
      effect,
      condition: "Respecter cette restriction dans le conseil.",
    });
  return facts;
}

const scope = new Map([
  [
    "Valorous Stance",
    "Valorous Stance donne l’indestructible à une créature jusqu’à la fin du tour ou détruit une créature d’endurance 4 ou plus.",
  ],
  [
    "Tragic Slip",
    "Tragic Slip donne −1/−1 jusqu’à la fin du tour, ou −13/−13 si une créature est morte ce tour-ci. Un simple blocage ne suffit pas.",
  ],
  [
    "Nighthawk Scavenger",
    "Avec le vol, le contact mortel et le lien de vie, cette créature peut bloquer dès son arrivée. Sans célérité, attends ton prochain tour pour attaquer.",
  ],
  [
    "Icon of Ancestry",
    "Choisis un type de créature à son arrivée. Tes créatures de ce type gagnent +1/+1. Pour {3} et en engageant l’artefact, regarde les trois premières cartes et tu peux révéler une créature de ce type pour la mettre en main.",
  ],
  [
    "Duplicant",
    "À son arrivée, Duplicant peut exiler une créature non-jeton ciblée. Il reprend sa force, son endurance et ses types de créature, sans copier ses capacités. Il reste aussi Métamorphe.",
  ],
  [
    "Consuming Vapors",
    "Le joueur ciblé choisit quelle créature sacrifier. Tu gagnes autant de points de vie que son endurance. Si le sort lancé depuis ta main se résout, le rebond permet de le relancer à ton prochain entretien.",
  ],
  [
    "Hostage Taker",
    "À son arrivée, Hostage Taker peut te donner accès à une autre créature ou à un artefact exilé jusqu’à son départ. Tu dois encore lancer la carte pendant son exil et payer son coût, avec du mana de n’importe quel type.",
  ],
  [
    "Rona, Herald of Invasion",
    "Sans célérité, Rona doit être sous ton contrôle depuis le début de ton tour pour payer le coût {T} de sa capacité. Mets-la en jeu en fin de tour adverse pour pouvoir piocher puis défausser à ton tour.",
  ],
  [
    "Tovolar, Dire Overlord",
    "Tovolar te fait piocher quand un Loup ou un Loup-garou que tu contrôles inflige des blessures de combat à un joueur. Les blessures à un bloqueur seul ne suffisent pas.",
  ],
  [
    "Chevill, Bane of Monsters",
    "Au début de ton entretien, si aucun permanent adverse ne porte de marqueur prime, Chevill en place un sur une créature ou un planeswalker adverse ciblé. Quand un permanent adverse portant un marqueur prime meurt, tu gagnes 3 PV et pioches une carte.",
  ],
  [
    "Kolaghan's Command",
    "Choisis deux modes différents. Tu peux reprendre en main une carte de créature de ton cimetière, faire défausser une carte à un joueur, détruire un artefact ou infliger 2 blessures à une cible.",
  ],
  [
    "Orvar, the All-Form",
    "Sur le champ de bataille, copie un seul autre permanent que tu contrôles quand tu lances un éphémère ou un rituel qui le cible. Une capacité ciblée ne suffit pas.",
  ],
  [
    "Baleful Mastery",
    "Exile une créature ou un planeswalker. Le coût alternatif de {1}{B} fait piocher un adversaire. Ce n’est pas la surcharge.",
  ],

  [
    "Crux of Fate",
    "Détruit les Dragons ou les non-Dragons des deux camps. Vérifier ce que tu perds.",
  ],
  [
    "Heirloom Blade",
    "Quand la créature équipée meurt, tu peux révéler jusqu’à trouver une carte de créature partageant un type et la mettre en main. Aucune pioche. Résultat non garanti si aucune carte éligible ne reste.",
  ],
  [
    "Mana Vault",
    "Mana Vault produit trois manas incolores et ne se dégage pas pendant ton étape de dégagement. Tu peux payer {4} à ton entretien pour la dégager. Si elle est engagée au début de ton étape de pioche, elle t’inflige 1 blessure.",
  ],
  [
    "Up the Beanstalk",
    "Pioche à l’arrivée puis au lancement de sorts de valeur de mana au moins cinq. Mettre une créature en jeu n’est pas lancer un sort.",
  ],
]);

function incorrectPayment(
  text: string,
  payments: Extract<Evidence, { rule: "payment" }>["payments"],
) {
  const amounts: Record<string, number> = { zéro: 0, deux: 2, quatre: 4 };
  for (const match of text.matchAll(
    /(\{1\}(?:\{B\}){0,2}|(?:un|1) mana)\s*(?:et|\+|,)\s*(\d+|zéro|deux|quatre) (?:pv|points? de vie)\b/gi,
  )) {
    if (/(?:pas|jamais) (?:pour )?$/i.test(text.slice(0, match.index))) continue;
    const mana = match[1]?.toUpperCase().replace(/^(?:UN|1) MANA$/, "{1}");
    const amount = match[2]?.toLowerCase() ?? "";
    const life = amounts[amount] ?? Number(amount);
    if (!payments.some((p) => p.mana === mana && p.life === life)) return true;
  }
  return false;
}

// Reuse the same evidence if a provider explicitly contradicts the supplied limits.
export function correctInteractionConflict(
  text: string,
  facts: readonly DraftInteraction[],
): string | undefined {
  const free = facts.filter((f) => f.rule === "freeX");
  const checked = free.length ? correctFreeCast(text, free) : undefined;
  text = checked ?? text;
  for (const fact of facts) {
    if (
      fact.rule === "fetch" &&
      !fact.compatible &&
      text.includes(fact.fetch) &&
      /comme (?:il|elle) arrive engagée?, (?:il|elle) ne peut pas être cherch/i.test(text)
    )
      return (
        fact.land +
        " ne peut pas être cherché avec " +
        fact.fetch +
        ". Vérifie les types de terrain imprimés et les restrictions de recherche. L’arrivée engagée ne détermine pas les cibles possibles."
      );
    if (fact.rule === "scope") {
      if (fact.card === "Mana Vault" && /à chaque pioche|chaque fois que tu pioches/i.test(text))
        return fact.effect;
      if (fact.card === "Valorous Stance" && /force (?:de )?(?:4|quatre)/i.test(text))
        return fact.effect;
      if (
        fact.card === "Tragic Slip" &&
        /morbid|13\/[-−]13/i.test(text) &&
        /blocage|sacrifice/i.test(text) &&
        !/mort|meurt|décès/i.test(text)
      )
        return fact.effect;
      if (
        fact.card === "Nighthawk Scavenger" &&
        /(?:tour 3|T3).{0,32}attaque\b/i.test(text) &&
        !/célérité|ne peut pas/i.test(text)
      )
        return fact.effect;
      if (fact.card === "Icon of Ancestry" && /pioche sélective|permet de piocher/i.test(text))
        return fact.effect;
      if (fact.card === "Duplicant" && /(?:devient|devenant|est) une copie/i.test(text))
        return fact.effect;
      if (fact.card === "Consuming Vapors" && /la plus grosse|choisis la créature/i.test(text))
        return fact.effect;
      if (
        fact.card === "Hostage Taker" &&
        /vole une créature/i.test(text) &&
        !/lancer la carte|payer son coût/i.test(text)
      )
        return fact.effect;
      if (
        fact.card === "Rona, Herald of Invasion" &&
        /mise en jeu.{0,80}puis activer/i.test(text) &&
        !/célérité|tour suivant/i.test(text)
      )
        return fact.effect;
      if (
        fact.card === "Tovolar, Dire Overlord" &&
        /pioch/i.test(text) &&
        /blessures de combat/i.test(text) &&
        !/joueur|adversaire/i.test(text)
      )
        return fact.effect;
      if (
        fact.card === "Chevill, Bane of Monsters" &&
        /pioch/i.test(text) &&
        /meurt|meurent|mort/i.test(text) &&
        !/marqueur|prime|bounty/i.test(text)
      )
        return fact.effect;
      if (
        fact.card === "Kolaghan's Command" &&
        /réanim/i.test(text) &&
        !/ne réanime pas|pas (?:une |de )?réanimation/i.test(text)
      )
        return fact.effect;
    }
    if (fact.rule === "landEntry" && landEntryConflict(text, fact)) return fact.condition;
    if (
      fact.rule === "access" &&
      fact.tappedOnTurnOne &&
      text
        .split(/[.!?\n]/)
        .some(
          (s) =>
            s.includes(fact.fetch) &&
            /(?:Fabled Passage|Terramorphic Expanse|Evolving Wilds|ces fetchs|ils) (?:arrivent|arrivant|arrive|entrent) engagés?(?=[ ,)]|$)|(?:Fabled Passage|Terramorphic Expanse|Evolving Wilds) (?:ne )?fournit [^()]{0,50}\(arrivant engagée?\)/i.test(
              s,
            ),
        )
    )
      return (
        "Le fetch arrive dégagé. C’est le terrain de base cherché qui arrive engagé." +
        (text.includes("Fabled Passage")
          ? " Avec Fabled Passage, dégage ensuite cette base si tu contrôles au moins quatre terrains."
          : "")
      );
    if (
      fact.rule === "channel" &&
      /hors de (?:tes|vos) couleurs(?: principales)? \((?:G\/[WUBR]|[WUBR]\/G)\)/i.test(text)
    )
      return fact.condition;
    if (
      fact.rule === "legendaryCost" &&
      fact.excluded.some((name) => {
        const short = name.split(",")[0];
        return (
          short &&
          text
            .split(/[.!?\n]/)
            .some(
              (s) =>
                s.includes(short) &&
                /créatures? légendaires? (?:\(|comme |telle)/i.test(s) &&
                !/\b(?:ni|pas|sauf)\b/i.test(s),
            )
        );
      })
    )
      return fact.condition;
    if (
      fact.rule === "coloredCost" &&
      /avec Mana Vault|grâce à Mana Vault|Mana Vault (?:permet|accélère)/i.test(text) &&
      !/ne peut pas|ne permet pas|ne se paie pas/i.test(text)
    )
      return fact.condition;
    if (
      fact.rule === "soldiers" &&
      /soldats? (?:1\/1 )?(?:\(des |qui sont (?:des )?|)humains?/i.test(text)
    )
      return fact.condition;
    if (
      fact.rule === "kicker" &&
      /kick(?:er)? (?:déclenche|à 5 mana)|avec le kick.{0,30}valeur de mana (?:de )?[57]/i.test(
        text,
      )
    )
      return fact.condition;
    if (
      fact.rule === "blink" &&
      /Ophiomancer (?:pour|donne|crée|génère) (?:un |un autre |un nouveau )(?:Snake|Serpent|jeton)/i.test(
        text,
      )
    )
      return fact.condition;
    if (fact.rule === "payment" && incorrectPayment(text, fact.payments)) return fact.condition;
    if (
      fact.rule === "graveyardCost" &&
      text
        .split(/[.!?\n]/)
        .some(
          (s) =>
            !/\b(?:pas|jamais|sans|aucun|ni)\b/i.test(s) &&
            /cimetière.{0,100}\b(?:avec|ou|grâce à) (?:tes |un |les |des )?jetons?|exil\w* (?:un |le |ton )jeton (?:de|dans)|jetons? .{0,50}(?:aliment|fourniss|rempliss).{0,40}cimetière/i.test(
              s,
            ),
        )
    )
      return fact.condition;
    if (
      fact.rule === "channel" &&
      text
        .split(/[.!?\n,;]|\b(?:et|mais)\b/i)
        .some(
          (s) =>
            !/\b(?:pas|jamais|sans|aucun|ni)\b/i.test(s) &&
            /se sacrifi|sacrifi\w* (?:Boseiju|ce terrain)|(?:channel|transfert) (?:est )?gratuit/i.test(
              s,
            ),
        )
    )
      return fact.condition;
    if (
      fact.rule === "channel" &&
      /\b(?:channel|transfert)\b/i.test(text) &&
      !/défauss/i.test(text)
    )
      return text + " Pour activer cette capacité, défausse Boseiju depuis ta main.";
    if (
      fact.rule === "tribe" &&
      !fact.changeling &&
      fact.types.includes("Shapeshifter") &&
      /(?:nature de |statut de |est (?:un )?|grâce (?:au|à son) |avec le mot-clé )changelin(?:g)?\b/i.test(
        text,
      )
    ) {
      return "Le type Métamorphe ne donne pas le changelin. Cette créature ne possède donc pas automatiquement tous les types de créature. Vérifie ses types après un éventuel effet de copie.";
    }
    if (
      fact.rule === "access" &&
      fact.tappedOnTurnOne &&
      text
        .split(/[.!?()\n]/)
        .some(
          (s) =>
            s.includes(fact.fetch) &&
            !/impossible|\b(?:pas|sans|ni|engagé|engagée)\b/i.test(s) &&
            /(?:lanc(?:er|ement)|jouer|poser) (?:au |dès le |dès )?(?:tour 1|T1)\b/i.test(s),
        )
    ) {
      return (
        "Pour jouer cette carte au premier tour, prévois une source dégagée de la bonne couleur. Avec " +
        fact.fetch +
        ", le terrain de base arrive engagé au premier tour."
      );
    }
    if (fact.rule === "tribe" && fact.unrelated.length && !fact.shared.length) {
      const conflict = text
        .split(/[.!?\n]/)
        .some(
          (s) =>
            /(?:compatible avec|synergie (?:tribale )?avec|renforce (?:ta |ton |votre )(?:base|axe|tribu))/i.test(
              s,
            ) &&
            !/\b(?:sans|pas|aucune|ni)\b/i.test(s) &&
            fact.unrelated.some((t) =>
              new RegExp(
                "\\b(?:" + t + "s?|" + (TRIBE_PLURAL_LABELS[t] ?? t).replace(/s$/, "") + "s?)\\b",
                "i",
              ).test(s),
            ),
        );
      const labels = (tribes: readonly string[]) =>
        tribes.map((t) => TRIBE_PLURAL_LABELS[t] ?? t).join(", ");
      if (conflict)
        return (
          "Cette créature a pour type " +
          fact.types.join(" ") +
          ". " +
          (fact.allied.length
            ? "Elle peut compléter le plan des " + labels(fact.allied) + " dans ce cube. "
            : "") +
          "Elle ne partage aucun type avec les " +
          labels(fact.unrelated) +
          ". Évalue son rôle et son coût avant de la retenir."
        );
    }
    if (fact.rule === "mana" && text.includes(fact.land)) {
      const denied = /ne produit (?:ni |pas (?:de )?)\{([WUBRG])\}(?: ni \{([WUBRG])\})?/i.exec(
        text,
      );
      if (denied && fact.produces.some((c) => denied.slice(1).includes(c)))
        return (
          fact.land +
          " peut produire " +
          fact.produces.map((c) => "{" + c + "}").join(" ou ") +
          ". Vérifie les conditions du terrain avant de compter sur ce mana."
        );
    }
    if (
      fact.rule === "entry" &&
      fact.viaCompany &&
      /Collected Company ne déclenche pas (?:son effet de recherche|sa recherche|le tutorat)/i.test(
        text,
      )
    )
      return "Spellseeker déclenche sa recherche à son arrivée, même via Collected Company. Elle peut trouver un éphémère ou un rituel de valeur de mana au plus 2.";
    if (
      fact.rule === "company" &&
      fact.candidate &&
      fact.eligible === 0 &&
      /(?:\best|\breste|sera) (?:aussi )?éligible (?:à|pour) Collected Company/i.test(text)
    )
      return "Collected Company ne peut mettre en jeu que des créatures de valeur de mana au plus 3. Prévois de lancer celle-ci avec tes propres sources de mana.";
    if (
      fact.rule === "fight" &&
      /tout en gardant la tienne|sans risque pour ta créature|nettoyer le (?:board|plateau)|tue n['’]importe quelle créature/i.test(
        text,
      )
    )
      return "Primal Might donne +X/+X et permet de combattre une seule créature adverse. Vérifie les deux forces et endurances avant le combat. Même le contact mortel ne garantit pas la survie de ta créature.";
  }
  return checked;
}
