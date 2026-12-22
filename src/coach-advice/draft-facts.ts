import { basicFetchTiming } from "./land-entry.ts";
import { ALL_COLORS, extractFetchedColors } from "../domain/coaching/color-profile.ts";
import type { CardEvaluationInput, MtGColor } from "../domain/coaching/types.ts";
import type { CompanionCard } from "../companion/card-resolver.ts";

type Card = CardEvaluationInput | CompanionCard;
const basics: Record<MtGColor, string> = {
  W: "Plains",
  U: "Island",
  B: "Swamp",
  R: "Mountain",
  G: "Forest",
};
const colors: Record<MtGColor, string> = {
  W: "blanc",
  U: "bleu",
  B: "noir",
  R: "rouge",
  G: "vert",
};

function typedColors(c: Card) {
  const types = c.typeLine?.split(/\s+/) ?? [];
  return ALL_COLORS.filter((k) => types.includes(basics[k]));
}

// Potential land access only. Fetches assume appropriate basics can be added.
// A nonbasic expands access only when its printed types satisfy the fetch.
export function getDraftManaSources(pool: readonly Card[]) {
  const lands = pool.filter((c) => c.isLand);
  const counts: Record<MtGColor, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const sources = lands.map((land) => {
    const fetched = extractFetchedColors(land.oracleText);
    const basicOnly = fetched.length === 5;
    const targets = lands.filter(
      (other) =>
        other !== land &&
        (basicOnly
          ? /\bBasic\b/.test(other.typeLine ?? "")
          : typedColors(other).some((k) => fetched.includes(k))),
    );
    const direct = (c: Card): readonly string[] =>
      c.name === "Multiversal Passage"
        ? ALL_COLORS
        : [...typedColors(c), ...(c.producesColors ?? [])];
    const access = new Set([...direct(land), ...fetched, ...targets.flatMap(direct)]);
    const available = ALL_COLORS.filter((k) => access.has(k));
    const restricted = /Spend this mana only/i.test(land.oracleText ?? "");
    if (!restricted) for (const k of available) counts[k]++;
    return { land, available, fetched, basicOnly, targets, restricted };
  });
  return { counts, sources };
}

function mentions(text: string, card: Card) {
  return text.toLowerCase().includes(card.name.toLowerCase());
}

function manaCorrection(sentence: string, cards: readonly Card[], pool: readonly Card[]) {
  const total =
    /(\d+) terrains? dans (?:le|ton|votre) pool/i.exec(sentence) ??
    new RegExp(
      "\\bavec " + String(pool.length) + " cartes? dont (?:seulement )?(\\d+) terrains?\\b",
      "i",
    ).exec(sentence);
  const source =
    /(?:déjà |seulement |avec |et )(\d+) sources? (blanches?|bleues?|noires?|rouges?|vertes?|de \{[WUBRG]\})/i.exec(
      sentence,
    ) ??
    /(\d+) sources? (blanches?|bleues?|noires?|rouges?|vertes?) dans (?:le|ton|votre) pool/i.exec(
      sentence,
    );
  if (total || source) {
    const { counts, sources } = getDraftManaSources(pool);
    const label = source?.[2] ?? "";
    const color = ALL_COLORS.find(
      (k) => label.toLowerCase().startsWith(colors[k]) || label.includes("{" + k + "}"),
    );
    const count = color ? counts[color] : sources.length;
    if (count !== Number((source ?? total)?.[1])) {
      return (
        "Avant ce choix, ton pool contient " +
        String(count) +
        " terrain" +
        (count === 1 ? "" : "s") +
        (color ? " donnant potentiellement accès au " + colors[color] : "") +
        ". Compte séparément les bases à ajouter, les accélérateurs et les terrains à usage restreint."
      );
    }
  }
  for (const c of cards) {
    if (c.isLand || !c.manaCost || !/^(?:\{[0-9WUBRG]+\}|o[0-9WUBRG])+$/.test(c.manaCost)) continue;
    const pos = sentence.toLowerCase().indexOf(c.name.toLowerCase());
    if (pos < 0) continue;
    const stated = /^\s*\(([0-9WUBRG{}]*[WUBRG][0-9WUBRG{}]*)\)/.exec(
      sentence.slice(pos + c.name.length),
    )?.[1];
    if (
      stated &&
      /[0-9{]/.test(stated) &&
      stated.replace(/[{}]/g, "") !== c.manaCost.replace(/[{}o]/g, "")
    )
      return (
        "Le coût imprimé de " +
        c.name +
        " est " +
        c.manaCost +
        ". Prévois les sources de couleur correspondantes avant de la jouer."
      );
  }
  return undefined;
}

function checkLandAccess(
  sentence: string,
  pick: Card,
  { sources }: ReturnType<typeof getDraftManaSources>,
) {
  const exclusive = /\ble ([WUBRG]) n['’]est accessible que via /i
    .exec(sentence)?.[1]
    ?.toUpperCase();
  if (exclusive) {
    const other = sources.find(
      (s) =>
        !s.restricted &&
        !s.fetched.length &&
        s.available.some((k) => k === exclusive) &&
        !mentions(sentence, s.land),
    );
    if (other)
      return (
        "Pour ce coût, pense aussi à " +
        other.land.name +
        " qui donne accès à {" +
        exclusive +
        "}. Vérifie quand ce terrain arrive dégagé."
      );
  }
  if (pick.isLand) {
    const land = sources.find((s) => s.land === pick);
    const timing = basicFetchTiming(pick.name);
    if (
      timing &&
      /(?:\bil|\belle|le fetch|Terramorphic Expanse|Evolving Wilds|Fabled Passage) (?:entre|arrive|arrivera) engagée?(?=\s|$|[,;)])|(?:poser|gagner|ajouter) (?:une base|un terrain) supplémentaire/i.test(
        sentence,
      )
    )
      return timing;
    const pair = /\bfixe (?:parfaitement )?(?:ta|votre|la) base ([WUBRG])\/([WUBRG])\b/.exec(
      sentence,
    );
    if (
      pair &&
      land &&
      !land.restricted &&
      !land.fetched.length &&
      land.available.length &&
      pair.slice(1).some((symbol) => !land.available.some((k) => k === symbol))
    )
      return (
        pick.name +
        " peut produire " +
        land.available.map((k) => "{" + k + "}").join(" ou ") +
        ". Il faudra une autre source pour la couleur manquante."
      );
  }
  // Only infer a required color for an unambiguous single-color cost.
  const cost = pick.manaCost?.split(" // ")[0] ?? "";
  const required = ALL_COLORS.filter((k) => cost.includes("{" + k + "}") || cost.includes("o" + k));
  const color = required.length === 1 ? required[0] : undefined;
  if (!color || !/\(cible |chercher .+ pour (?:le|la) lancer/i.test(sentence)) return;
  for (const fetch of sources) {
    if (!fetch.fetched.length || !mentions(sentence, fetch.land)) continue;
    const named = fetch.targets.filter((t) => mentions(sentence, t));
    const valid = named.filter((t) =>
      sources.some((s) => s.land === t && !s.restricted && s.available.includes(color)),
    );
    const invalid = named.find((t) => !valid.includes(t));
    if (invalid && valid[0])
      return (
        "Pour lancer " +
        pick.name +
        ", cherche " +
        valid[0].name +
        " avec " +
        fetch.land.name +
        ". " +
        invalid.name +
        " est aussi une cible légale, mais ne fournit pas {" +
        color +
        "}."
      );
  }
}

function fixedValue(c: Card): c is Card & { cmc: number } {
  return (
    !c.isLand &&
    c.cmc !== undefined &&
    Number.isFinite(c.cmc) &&
    c.cmc >= 0 &&
    !/X|\/\//.test(c.manaCost ?? "")
  );
}

function checkValueExamples(text: string, cards: readonly Card[]) {
  const known = cards.filter(fixedValue);
  const result = text.replace(
    /(sorts? (?:à|de|de valeur de mana) (\d+)\+(?: manas?)?)\s*\(([^()]+)\)/gi,
    (original: string, label: string, threshold: string, list: string) => {
      // Protect commas within full names before splitting the examples.
      const names = known.filter((c) => c.name.includes(","));
      const examples = names
        .reduce((s, c) => s.replaceAll(c.name, c.name.replaceAll(",", "\u0000")), list)
        .split(/, | ou | et /)
        .map((s) => s.replaceAll("\u0000", ","));
      const invalid: Card[] = [];
      const keep = examples.filter((name) => {
        const c = known.find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
        if (!c || c.cmc >= Number(threshold)) return true;
        invalid.push(c);
        return false;
      });
      if (!invalid.length) return original;
      const note = keep.length
        ? keep.join(", ")
        : invalid
            .map((c) => c.name + " vaut " + String(c.cmc) + " et ne compte pas ici")
            .join(", ");
      return label + " (" + note + ")";
    },
  );
  return result.replace(
    /([^.!?\n()]+)\((CMC|valeur de mana)\s*[:=]?\s*(\d+)\)/gi,
    (original: string, prefix: string, label: string, value: string) => {
      // A parenthesis after the name of the trigger may describe the spell cast.
      const named = known.find((c) => prefix.trim().toLowerCase() === c.name.toLowerCase());
      return named && named.cmc !== Number(value)
        ? prefix + "(" + label + " " + String(named.cmc) + ")"
        : original;
    },
  );
}

export function checkDraftClaim(
  reason: string,
  pick: Card,
  pool: readonly Card[],
): string | undefined {
  const cards = [...pool, pick];
  const original = reason;
  reason = checkValueExamples(reason, cards);
  const statedHumans = /\b(?:ton|votre) noyau de (\d+) Humains?\b/i.exec(reason);
  if (statedHumans && pool.every((c) => c.typeLine)) {
    const humans = pool.filter((c) => {
      const front = c.typeLine?.split(" // ")[0] ?? "";
      return (
        /\bCreature\b/.test(front) &&
        (/\bHuman\b/.test(front) || /^Changeling\b/im.test(c.oracleText ?? ""))
      );
    }).length;
    if (humans !== Number(statedHumans[1]))
      return reason.replace(
        statedHumans[0],
        statedHumans[0].replace(
          /\d+ Humains?/,
          String(humans) +
            (humans === 1 ? " Humain" : " Humains") +
            " (changelins inclus, hors jetons)",
        ),
      );
  }
  const mana = getDraftManaSources(cards);
  for (const sentence of reason.split(/[.!?\n]+/)) {
    if (
      /Fabled Passage/i.test(sentence) &&
      cards.some((c) => c.name === "Fabled Passage") &&
      /(?:arrive(?:ra)? engagée? (?:sauf|avant)|engagée avant).{0,48}(?:quatre|4) terrains/i.test(
        sentence,
      )
    ) {
      const other = /Evolving Wilds|Terramorphic Expanse/i.exec(sentence)?.[0];
      if (other) {
        const detail =
          "les deux fetchs arrivent dégagés et la base arrive engagée, puis seul Fabled Passage dégage cette base si tu contrôles au moins quatre terrains";
        const clarified = sentence.replace(
          /\([^()]*engagée? (?:sauf|avant)[^()]*(?:quatre|4) terrains[^()]*\)/i,
          "(" + detail + ")",
        );
        return clarified !== sentence
          ? reason.replace(sentence, clarified)
          : "Avec Fabled Passage et " + other + ", " + detail + ".";
      }
      if (/engagée? sauf/i.test(sentence)) return basicFetchTiming("Fabled Passage");
    }
    if (
      /Fabled Passage (?:arrive|arrivera|entre) engagé(?=\s|$|[,;])|(?:^|[(:]\s*|car |mais |puisque )Fabled Passage (?:arrive|arrivera|entre) engagée(?=\s|$|[,;])/i.test(
        sentence,
      ) &&
      cards.some((c) => c.name === "Fabled Passage")
    )
      return basicFetchTiming("Fabled Passage");
    const interaction = interactionCorrection(sentence, pick, cards);
    if (interaction) return interaction;
    const negated = /\b(?:ne |n’|n')[^.]{0,40}\b(?:pas|jamais|aucun)\b/i.exec(sentence);
    const access = checkLandAccess(
      negated ? sentence.slice(0, negated.index) : sentence,
      pick,
      mana,
    );
    if (access) return access;
    if (negated) continue;
    const cost = sequenceCorrection(sentence, pick, pool) ?? manaCorrection(sentence, cards, pool);
    if (cost) return cost;
    const splash =
      /\bsplash (?:en )?(bleu|vert|blanc|noir|rouge|[WUBRG])\b(?: déjà)?(?: soutenu| facilité| assuré| permis)? (?:via|par|avec|grâce à) (?:tes |les |des )?(?:fetchs?|fetchlands?)?\s*(?:\(([^)]+)\)|([^,;]+))/i.exec(
        sentence,
      );
    // Bind each search to its clause, keeping coordinated targets together.
    const searches = sentence.split(
      /[,;]\s*(?:et|mais) |\) (?:ou|et) | et (?=[^,;()]{1,45} (?:produit|fournit|donne) )/i,
    );
    for (const { land, available, fetched, basicOnly, targets } of mana.sources) {
      if (!fetched.length || !mentions(sentence, land)) continue;
      if (
        ["contrairement à ", "mais pas par "].some((prefix) =>
          sentence.toLowerCase().includes(prefix + land.name.toLowerCase()),
        )
      )
        continue;
      for (const clause of searches) {
        const search = clause.split(/contrairement à |mais pas /i)[0] ?? "";
        if (!mentions(search, land) || !/cherch|fetch(?:able|er|e\b)|tutoris|récupér/i.test(search))
          continue;
        const invalid = cards.find(
          (c) =>
            c.isLand &&
            c !== land &&
            (mentions(search, c) ||
              (c === pick &&
                /(?:il|elle) est (?:directement )?(?:fetchable|tutorisable) par/i.test(search))) &&
            !targets.includes(c) &&
            !extractFetchedColors(c.oracleText).length,
        );
        if (invalid)
          return (
            land.name +
            " ne peut pas chercher " +
            invalid.name +
            ". Il faut " +
            (basicOnly
              ? "un terrain de base."
              : "un terrain de type " + fetched.map((k) => basics[k]).join(" ou ") + ".")
          );
      }
      for (const k of ALL_COLORS) {
        const namedForSplash =
          splash &&
          [colors[k], k.toLowerCase()].includes(splash[1]?.toLowerCase() ?? "") &&
          mentions(splash[2] ?? splash[3] ?? "", land);
        const afterLand = sentence.slice(
          sentence.toLowerCase().indexOf(land.name.toLowerCase()) + land.name.length,
        );
        if (
          !available.includes(k) &&
          !/(?:encore |reste )?à (?:sécuriser|trouver|drafter|fixer)|manque de sources/i.test(
            afterLand,
          ) &&
          (namedForSplash ||
            new RegExp(
              "(?:splash|fixer|sécuriser|assure|source de|chercher|accès au|accéder au|produit) (?:le |du |en )?" +
                colors[k] +
                "\\b",
              "i",
            ).test(afterLand))
        ) {
          const other = mana.sources.find(
            (source) => !source.restricted && source.available.includes(k),
          );
          return (
            land.name +
            " donne accès à " +
            available.join("/") +
            " avec les terrains disponibles et les bases. Pour le " +
            colors[k] +
            ", " +
            (other
              ? "utilise plutôt " + other.land.name + " avec une cible adaptée."
              : "prévois une autre source ou un terrain compatible à chercher.")
          );
        }
      }
    }
    for (const k of ALL_COLORS) {
      const double = new RegExp("double(?:s)? (?:coûts? )?" + colors[k] + "s?\\b", "i").exec(
        sentence,
      );
      if (!double) continue;
      const clause = sentence.slice(double.index);
      const context = /^[^(;]*\(([^)]+)\)/.exec(clause)?.[1] ?? clause.split(/[;,]/)[0] ?? "";
      const wrong = cards.find(
        (c) =>
          !c.isLand &&
          c.manaCost &&
          mentions(context, c) &&
          !/[X/]/.test(c.manaCost) &&
          (c.manaCost.match(new RegExp("\\{" + k + "\\}|o" + k, "g")) ?? []).length === 1,
      );
      if (wrong?.manaCost)
        return (
          wrong.name + " coûte " + wrong.manaCost + " et ne demande qu’un mana " + colors[k] + "."
        );
    }
  }
  return reason === original ? undefined : reason;
}

// Curated rules for recurring coaching mistakes. Match a claim about a
// known card, not merely the presence of two cards in a draft.
function interactionCorrection(s: string, pick: Card, cards: readonly Card[]) {
  const active = (name: string) =>
    cards.some((c) => c.name === name && (c === pick || mentions(s, c)));
  const snake =
    "Ophiomancer crée un Serpent 1/1 avec le contact mortel à chaque entretien seulement si tu ne contrôles aucun Serpent.";
  if (active("Ophiomancer")) {
    if (
      (pick.name === "Ophiomancer" || /serpent|snake|bloqueur|jeton|token/i.test(s)) &&
      /chaque (?:entretien|upkeep|tour)|tous les tours/i.test(s) &&
      !/si |sans |tant que|aucun|à condition/i.test(s)
    )
      return snake;
    if (/contact mortel|deathtouch/i.test(s) && !/serpent|snake|jeton|bloqueur|token/i.test(s))
      return "C’est le Serpent qui a le contact mortel, pas Ophiomancer. " + snake;
  }
  if (
    (pick.name === "Jadar, Ghoulcaller of Nephalia" ||
      (/\bJadar\b[^)]{0,55}(?:génère|crée|zombie|jeton)/i.test(s) &&
        cards.some((c) => c.name.startsWith("Jadar,")))) &&
    /chaque tour|tous les tours|chaque (?:fin|étape)/i.test(s) &&
    (!/si |sans |tant que|à condition/i.test(s) || /à chaque (?:étape de fin|fin de tour)/i.test(s))
  )
    return "Jadar crée un Zombie 2/2 à ton étape de fin seulement si tu ne contrôles aucune créature avec la décomposition.";
  if (/\b(?:ne |n’|n')[^.]{0,40}\b(?:pas|jamais|aucun|ni)\b/i.test(s)) return undefined;
  if (
    pick.name === "Fabled Passage" &&
    !/(?:le fetch|Fabled Passage) (?:arrive|entre) dégagé/i.test(s) &&
    !/terrain de base.{0,45}(?:engagé,? puis dégagé|se dégage)/i.test(s) &&
    /(?:entr(?:e|ant|era)|arriv(?:e|ant|era)) dégagé|terrain supplémentaire/i.test(s)
  )
    return basicFetchTiming(pick.name);
  if (pick.name === "Phyrexian Metamorph" && /copier|doubler|copie de/i.test(s)) {
    const targets = s
      .split(/copier|doubler|copie de/i)
      .slice(1)
      .join(" ");
    const invalid = cards.find(
      (c) => c.typeLine && !/Artifact|Creature/.test(c.typeLine) && mentions(targets, c),
    );
    if (invalid)
      return (
        "Phyrexian Metamorph peut copier un artefact ou une créature sur le champ de bataille. " +
        invalid.name +
        " n’est pas une cible valable sous sa forme imprimée."
      );
  }
  if (
    cards.some((c) => c.name.startsWith("Jadar,")) &&
    /sacrifi.{0,50}(?:si tu as|avec|grâce à|via).{0,30}Jadar/i.test(s)
  )
    return "Jadar ne permet pas de sacrifier une autre créature. Son Zombie avec la décomposition se sacrifie à la fin du combat s’il a attaqué.";
  if (pick.name === "Heirloom Blade" && /piocher (?:une|la|un) /i.test(s))
    return "Quand la créature équipée meurt, Heirloom Blade peut mettre en main la première carte de créature révélée qui partage un de ses types. Ce n’est pas une pioche.";
  const exile = cards.find(
    (c) =>
      (c === pick || mentions(s, c)) &&
      /^Exile target (?:monocolored permanent|creature|nonland permanent)/im.test(
        c.oracleText ?? "",
      ),
  );
  if (
    exile &&
    (/morbid|morbide|morbidité/i.test(s) ||
      (/cimeti[eè]re|copier|copie /i.test(s) && active("Dimir Doppelganger")))
  )
    return (
      exile.name +
      " exile sa cible. Une créature ainsi exilée ne meurt pas et ne rejoint pas le cimetière. " +
      (active("Dimir Doppelganger")
        ? "Pour la copier, il faudrait plutôt la détruire."
        : "Pour activer la morbidité, attends la mort d’une créature, par exemple lors d’un échange au combat.")
    );
  if (
    active("Black Market Connections") &&
    /alimente Black Market Connections.{0,40}sacrifi|sacrifi.{0,40}(?:pour|à|via) Black Market Connections/i.test(
      s,
    )
  )
    return "Black Market Connections demande des points de vie, pas de sacrifier une créature. Garde tes jetons pour le combat.";
  if (
    active("Black Market Connections") &&
    /(?:trésor|treasure) (?:de |fourni par |créé par )Black Market Connections|Black Market Connections.{0,40}(?:crée|génère|fournit|donne).{0,14}(?:trésor|treasure)/i.test(
      s,
    ) &&
    /\b(?:T3|tour 3)\b/i.test(s) &&
    (!/T4|tour 4|suivant|accélér|T2|tour 2|3(?:-| ou )4/i.test(s) ||
      /(?:T3|tour 3) (?:avec un|grâce au|via un) Trésor de Black Market Connections/i.test(s))
  )
    return "Sans accélération, Black Market Connections lancé au T3 ne fournit son premier Trésor qu’au début de ta première phase principale du T4, en échange de 1 point de vie.";
  if (
    pick.name === "Crux of Fate" &&
    /asymétrique|uniquement le (?:board|champ de bataille) adverse/i.test(s)
  )
    return "Crux of Fate détruit tous les Dragons ou toutes les créatures non-Dragon, des deux côtés. Choisis le mode qui préserve le plus de tes créatures.";
  if (
    active("Icon of Ancestry") &&
    active("Deathpact Angel") &&
    !/choisi|nomm|si |type ange/i.test(s)
  )
    return "Deathpact Angel est un Ange. Icon of Ancestry doit nommer Ange pour le renforcer. Si tu as choisi Humain, le bonus ne s’applique pas.";
  const trigger =
    /(?:déclenche(?:ra)? (?:la pioche d['’])?|fait piocher (?:avec|via) |pioche via )Up the Beanstalk/i.exec(
      s,
    );
  const subject = trigger ? s.slice(0, trigger.index).trimEnd().toLowerCase() : "";
  const cast =
    cards.find((c) => subject.endsWith(c.name.toLowerCase())) ??
    (/(?:^|\s)(?:il|elle|ce sort|cette carte)$/.test(subject) ? pick : undefined);
  if (
    trigger &&
    cast &&
    active("Up the Beanstalk") &&
    cast.name !== "Up the Beanstalk" &&
    fixedValue(cast) &&
    cast.cmc < 5 &&
    !/\b(?:ne|jamais|sans)\s*$/.test(subject)
  )
    return (
      "Up the Beanstalk fait piocher quand tu lances un sort de valeur de mana au moins cinq. " +
      cast.name +
      " ne suffit pas à ce seuil. Mettre une créature en jeu ne revient pas à la lancer."
    );
  return undefined;
}

// Lower bound for paying printed costs, assuming life is available for Phyrexian mana.
// Skip unknown syntax, variable costs and lines that mention an alternative payment.
function minimumMana(card: Card): number | undefined {
  if (card.isLand || !card.manaCost) return undefined;
  const cost = card.manaCost.replace(
    /o\(([^)]+)\)|o(\d+|[WUBRGC])/g,
    (_match, group: string | undefined, symbol: string) => "{" + (group ?? symbol) + "}",
  );
  if (!/^(?:\{(?:\d+|[WUBRGC]|[2WUBRG]\/[WUBRGP]|[WUBRG]\/[WUBRG]\/P)\})+$/.test(cost))
    return undefined;
  return cost
    .slice(1, -1)
    .split("}{")
    .reduce((n, pip) => n + (pip.endsWith("/P") ? 0 : /^\d+$/.test(pip) ? Number(pip) : 1), 0);
}

function sequenceCorrection(sentence: string, pick: Card, pool: readonly Card[]) {
  const turns = [...sentence.matchAll(/\b(?:T|tour\s+)([1-9])\b/gi)];
  const turn = Number(turns[0]?.[1]);
  if (
    turns.length !== 1 ||
    !turn ||
    /\bT\d[-–]|accélér|trésor|mana vault|sol ring|rituel noir|réduction|gratuit|sans payer|via |grâce à|au tour suivant/i.test(
      sentence,
    )
  )
    return undefined;
  const join =
    /\s\+\s|tout en (?:développant|jouant|lançant|posant)|dans le même tour|le même tour/i.exec(
      sentence,
    );
  if (!join) return undefined;
  const before = sentence.slice(0, join.index);
  const after = sentence.slice(join.index + join[0].length);
  if (!mentions(before, pick) && !mentions(after, pick) && !/^tout en/i.test(join[0]))
    return undefined;
  const otherSide = mentions(after, pick) ? before : after;
  const first = minimumMana(pick);
  if (first === undefined) return undefined;
  for (const other of pool) {
    if (other.name === pick.name || !mentions(otherSide, other)) continue;
    const second = minimumMana(other);
    if (second === undefined || first + second <= turn) continue;
    return (
      "Pour lancer " +
      pick.name +
      " et " +
      other.name +
      " le même tour, prévois au moins " +
      String(first + second) +
      " manas aux coûts imprimés" +
      (((pick.manaCost ?? "") + (other.manaCost ?? "")).includes("/P")
        ? ", même en payant les symboles phyrexians en points de vie"
        : "") +
      ". Sans accélération, répartis ces sorts sur deux tours ou attends le tour " +
      String(first + second) +
      "."
    );
  }
  return undefined;
}

// Keep useful tactical text even when the model overstates a table signal.
export function qualifyDraftContext(text: string, remaining: number): string {
  const qualified = text
    .replace(/\s*\(eligible\s*=\s*\d+\)/gi, "")
    .replace(
      /confirme l['’]ouverture (du|de la|des) /gi,
      "donne un indice à vérifier sur la disponibilité $1 ",
    )
    .replace(
      /(confirme(?:nt)?|prouve(?:nt)?|montre(?:nt)?)(?: le signal)? que ([^.!?]{1,85}?) (est|sont|reste|restent) (?:grand(?:e)?s? |largement |totalement |très )?(ouvert\w*|contesté\w*)/gi,
      (_match, claim: string, subject: string, verb: string, state: string) =>
        (claim.endsWith("nt") ? "suggèrent que " : "suggère que ") +
        subject +
        " " +
        (/^(sont|restent)$/i.test(verb) ? "pourraient être" : "pourrait être") +
        " " +
        state,
    )
    .replace(
      /\b(est|sont|reste|restent) (?:grand(?:e)?s? |largement |totalement |clairement |très )(ouvert\w*|contesté\w*|disputé\w*)/gi,
      (_match, verb: string, state: string) =>
        (/^(sont|restent)$/i.test(verb) ? "semblent " : "semble ") + state,
    );
  if (remaining <= 1) return qualified;
  return qualified
    .replace(
      /(?:la seule|l['’]unique|la dernière) carte (?:restante |disponible )?(?:du|dans (?:ce|le)) (?:booster|pack)/gi,
      "une option parmi les " + String(remaining) + " cartes du booster",
    )
    .replace(
      /(?:le seul choix (?:disponible|possible)|(?:le |un )?choix imposé|dernier pick imposé)/gi,
      "une option parmi les " + String(remaining) + " cartes du booster",
    );
}
