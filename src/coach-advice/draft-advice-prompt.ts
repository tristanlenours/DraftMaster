import type { CompanionCard } from "../companion/card-resolver.ts";
import { getDraftManaSources } from "./draft-facts.ts";
import type { DraftInteraction } from "./draft-interactions.ts";
import {
  detectDraftedTribalContext,
  type TribalDraftContext,
} from "../domain/coaching/tribal-compatibility.ts";
import type { CardEvaluation, MidDraftReview } from "../domain/coaching/types.ts";
import type { CubeMetaDefinition } from "../cubes/cube-meta-types.ts";
import {
  formatMindsetPromptBlock,
  type DraftMindsetAnalysis,
} from "../domain/coaching/draft-mindset.ts";
import type { WheelSignalAnalysis } from "../domain/coaching/wheel-signals.ts";

export interface DraftAdvicePromptOptions {
  readonly interactions?: readonly {
    readonly card: string;
    readonly facts: readonly DraftInteraction[];
  }[];
  readonly remainingCards?: number;
  readonly cubeKey?: string | undefined;
  readonly cubeMeta?: Readonly<CubeMetaDefinition> | undefined;
  readonly tribalContext?: TribalDraftContext | undefined;
  readonly packReview?: MidDraftReview | undefined;
  readonly candidateEvidence?: readonly Readonly<CardEvaluation>[] | undefined;
  readonly wheelSignals?: WheelSignalAnalysis | undefined;
  readonly mindset?: DraftMindsetAnalysis | undefined;
}

export function buildDraftAdvicePrompt(
  packCards: readonly CompanionCard[],
  pool: readonly CompanionCard[],
  pack: number,
  pick: number,
  options?: DraftAdvicePromptOptions,
): { system: string; user: string } {
  const isMidDraftStart = pack >= 2 && pick === 1;
  const tribalCtx = options?.tribalContext ?? detectDraftedTribalContext(pool, options?.cubeKey);
  const cubeMeta = options?.cubeMeta;
  const criticalWindow = cubeMeta?.fundamentalTurn?.criticalWindow ?? "les tours déterminants";
  const pacingDesc = cubeMeta?.fundamentalTurn?.pacingDescription
    ? ` ${cubeMeta.fundamentalTurn.pacingDescription}`
    : "";
  const cubeDescription = cubeMeta
    ? `Cube \"${cubeMeta.name}\" (${cubeMeta.powerTier}, rythme ${cubeMeta.pacing}).${pacingDesc} ${cubeMeta.description ?? ""}`
    : "Contexte de cube non identifié : n'invente ni niveau de puissance, ni extension dominante, ni vitesse de format.";
  const archetypeGuidance =
    cubeMeta && cubeMeta.archetypes.length > 0
      ? `\n- Archétypes du cube : ${cubeMeta.archetypes
          .map((a) => `${a.name} (${a.primaryColors.join("/")})`)
          .join(", ")}`
      : "";

  const system = `Tu es un Coach de Draft Cube Magic de niveau Pro Tour.
Contexte autorisé : ${cubeDescription}
Règles strictes :
${options?.interactions ? "- INTERACTIONS VALIDÉES : seuls les candidats listés sont autorisés. Pour une interaction entre cartes, cite uniquement une relation validée pour ce candidat. Respecte ses conditions, y compris dans les alternatives. Si compatible=false, explique la limite. Sans relation validée, explique le rôle, la courbe ou le mana sans inventer de combinaison. Pour les jetons, précise le moment et la condition d’absence. Ne cite aucun champ technique." : ""}
- Ton et style : Varié, naturel, passionné, expert et tactique. Adapte ton accroche à la réalité du booster : sois sobre et pragmatique sur les picks utilitaires, mais ultra-enthousiaste dès qu'une opportunité en or ou une bombe se présente ! INTERDICTION des répétitions mécaniques d'un pack à l'autre.
- PROJECTION CONCRÈTE DANS LA FENÊTRE CRITIQUE (${criticalWindow}) :
  Appuie-toi uniquement sur les cartes du pool et la carte conseillée. Si une séquence est incertaine, explique simplement le rôle de la carte et sa limite.
  Ne confonds pas tribus compatibles et types réellement imprimés. Ne compte pas les terrains comme des sorts. Un terrain de base peut être ajouté au deck même sans avoir été drafté.
  Vérifie séparément chaque tribu et chaque terrain cité. Une alliance ne se transmet pas à une troisième tribu. Pour un splash, cite la cible du fetch qui donne la couleur ou précise la base à ajouter. Si le coût est exigeant, dis si la carte risque de rester en réserve.
  Montre précisément comment la carte fluidifie ${criticalWindow}, comble un creux dans la courbe ou protège le plan de jeu.
- Ne parle de retour de booster que si une ANALYSE DE LA ROUE le confirme. Une carte tardive est un indice à recouper, jamais une preuve qu'une couleur est libre.
- Vérifie le texte des cartes, le mana disponible (couleurs, activation, dégagement) et les conditions de déclenchement. Distingue lancer un sort et mettre une carte en jeu.
  Si un sort à X est lancé sans payer son coût de mana, précise que X vaut zéro sauf si le texte le définit. Distingue ce cas du miracle avec X payé et d’une réduction de coût. Ne recommande pas un lancement gratuit sans effet utile.
- Donne une séquence réalisable avec le pool. Si une pièce manque, précise ce qu'il faudrait drafter. Signale la principale limite du choix au lieu de garantir un résultat.
- Pour chaque terrain, vérifie les restrictions de recherche et de production de mana. Un terrain avec des types de terrain de base n'est pas forcément un terrain de base. Ne cite une interaction que si les textes fournis la justifient.
- Identifie la MEILLEURE carte selon le classement déterministe fourni, les synergies attestées, la courbe et les couleurs déjà engagées. Le choix principal doit appartenir au TOP 3 déterministe ; tu enrichis l'explication, tu ne remplaces pas le classement par une intuition non sourcée.${archetypeGuidance}
- Terrains-Sorts (MDFC) : Les cartes modales sort/terrain (ex: Spikefield Hazard) sont d'une immense valeur en Cube. Elles combinent interaction précoce (ping anti-1-drop, exil) et terrain sans pénaliser la curve.
- ALTERNATIVES VALIDES & RÈGLE DES COULEURS : Ne propose JAMAIS une carte multicolore qui exige une couleur hors des couleurs du joueur (ex: si le joueur est Blanc/Rouge sans vert, INTERDICTION de proposer une carte Verte/Rouge comme Immerwolf !). Ne propose JAMAIS de fixeur ou terrain hors des couleurs du joueur.${
    tribalCtx.isTribalCube
      ? `\n- RÈGLES STRICTES DE COMPATIBILITÉ TRIBALE (Cube Tribal "${options?.cubeKey ?? "titou_tribal"}") :
  * Si le joueur a commencé à drafter un axe tribal, il faut STRICTEMENT ÉVITER de lui recommander des cartes ou créatures d'une autre tribu non compatible.
  * Tribus COMPATIBLES autorisées sur ce cube :
    1. Gobelins & Dragons (les gobelins proactifs/sacrifices préparent le terrain pour les dragons en bombes et finisseurs).
    2. Humains & Anges (base humaine au sol + anges en menaces aériennes d'impact).
    3. Humains & Sorciers / Wizards (souvent les deux types cumulés, synergie créatures/sorts/tempo).
  * Tribus INCOMPATIBLES : Si le joueur est sur les Gobelins (ou Gobelins/Dragons), INTERDICTION FORMELLE de proposer des Loups/Loups-garous (comme Immerwolf), des Elfes, des Zombies, des Vampires ou des Humains !
  * Si le joueur est sur les Humains (ou Humains/Anges ou Humains/Wizards), INTERDICTION FORMELLE de proposer des Gobelins, des Elfes ou des Zombies !
  * Toute créature ou seigneur d'une tribu rivale incompatible est STRICTEMENT PROSCRITE (ni en Choix Principal, ni en Alternatives).
  * Seules options valides : cartes de la tribu active, cartes d'une tribu compatible autorisée, ou sorts/terrains neutres 'goodstuff' (removal, burn, pioche, fixeurs).`
      : `\n- Format standard (Cube non tribal) : Pas de restriction tribale stricte. Évalue les cartes sur leur qualité intrinsèque, leur curve et leur synergie de couleurs.`
  }
- ANTIDRAFT / HATEPICK (Booster sans carte jouable dans vos couleurs ou picks de fin de booster) :
  * Si aucune carte restante du booster n'entre dans les couleurs du joueur (ex: que des cartes Vertes pour un deck Boros), qualifie explicitement le choix d'ANTIDRAFT ou de HATEPICK !
  * Recommande la meilleure carte / bombe brute en expliquant qu'on la prend uniquement pour priver les adversaires d'une arme dangereuse (ex: "Choix d'antidraft : Tu ne joueras pas cette carte en Boros, mais Titania est une menace dévastatrice pour les joueurs Verts/Terrains à la table. On la coupe pour ne pas avoir à l'affronter en match !").
- Respecte la courbe et le plan de jeu : si le joueur a des 1-drops agressifs et du burn, privilégie le tempo et les bêtes rapides.
- ${formatMindsetPromptBlock()}
- Sois percutant, direct et tactique (1-2 phrases par carte).${
    isMidDraftStart
      ? `\n- BILAN STRATÉGIQUE DU DÉBUT DE TOUR (Pack ${String(pack)} Pick 1) :
  * Analyse le pool actuel : couleurs engagées, archétype initié.
  * Analyse de la courbe de mana : indique s'il faut impérativement baisser la courbe avec des drops 1 et 2 ou chercher des finisseurs.
  * Fixeurs de mana : indique si la proportion de fixeurs/bilands est solide ou s'il y a un déficit urgent à combler.
  * Recommande de chercher une carte clé de l'archétype, en ajoutant : 'si on choppe une carte recherchée, c'est bingo !'.
  * Lecture du draft : rappelle d'observer les signaux et couleurs ouvertes au 2e passage des cartes (picks 9+ / roue).`
      : ""
  }
- Réponds STRICTEMENT en format JSON valide respectant cette structure :
{
  "topPick": "Nom exact de la carte recommandée en choix 1",
  "reason": "Explication tactique du choix principal avec une séquence concrète dans la fenêtre critique du cube",
  "alternatives": [
    {
      "name": "Nom exact de la 2e option",
      "reason": "Pourquoi c'est une alternative valide cohérente avec les couleurs et la courbe"
    }
  ]${
    isMidDraftStart
      ? `,
  "packReview": {
    "summary": "Bilan synthétique du pool et archétype",
    "curveAdvice": "Conseil courbe (ex: baisser la courbe avec des drops 1 et 2 proactifs)",
    "fixingAdvice": "Conseil fixeurs (ex: proportion solide ou déficit urgent de bilands)",
    "priorities": ["Priorité 1", "Priorité 2", "Et si on choppe une carte recherchée, c'est bingo !"],
    "signalsTip": "Conseil lecture du draft au 2e passage (roue)"
  }`
      : ""
  }
}`;

  const colorCounts: Record<string, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  for (const c of pool.filter((card) => !card.isLand)) {
    for (const col of c.colors) {
      if (colorCounts[col] !== undefined) colorCounts[col]++;
    }
  }

  const { sources, counts } = getDraftManaSources(pool);
  const lands = sources.map(({ land: c, available, restricted }) => {
    const colors = restricted ? "usage restreint, hors total" : available.join("/") || "Terrain";
    const rules = c.oracleText ? ` : ${c.oracleText.replace(/\r?\n/g, " ")}` : "";
    return `${c.name} (${colors})${rules}`;
  });
  const poolSummary = pool
    .map((c) => {
      const rules = !c.isLand && c.oracleText ? ` : ${c.oracleText.replace(/\r?\n/g, " ")}` : "";
      const value =
        c.isLand || !Number.isFinite(c.cmc)
          ? ""
          : ", valeur de mana " +
            String(c.cmc) +
            ((c.manaCost || "").includes("X") ? " pour X=0" : "");
      return `${c.name} (${c.manaCost || (c.isLand ? "Land" : "?")}${value}) [${c.typeLine ?? "?"}]${rules}`;
    })
    .join("\n");

  // Highlight key enablers / bombs for early turn projection (T1-T3)
  const poolEnablers = pool
    .filter(
      (c) =>
        (c.powerScore ?? 0) >= 36 ||
        /lotus|mox|sol ring|fable|ragavan|swords to plowshares|bolt|solitude|grief/i.test(c.name),
    )
    .map((c) => c.name);

  // Curve counts in pool
  const spells = pool.filter((c) => !c.isLand);
  const oneDrops = spells.filter((c) => c.cmc <= 1).length;
  const twoDrops = spells.filter((c) => c.cmc === 2).length;
  const threeDrops = spells.filter((c) => c.cmc === 3).length;
  const fourPlusDrops = spells.filter((c) => c.cmc >= 4).length;

  // Sort pack cards by powerScore descending so the LLM evaluates the best candidates first
  const sortedPack = [...packCards].sort((a, b) => (b.powerScore ?? 0) - (a.powerScore ?? 0));
  const deterministicEvidence = new Map(
    (options?.candidateEvidence ?? []).map((candidate, index) => [
      candidate.name.toLocaleLowerCase("fr"),
      { candidate, rank: index + 1 },
    ]),
  );

  let wheelAlert = "";
  if (options?.wheelSignals) {
    const ws = options.wheelSignals;
    const takenNames = ws.cardsTakenByTable.map(
      (c) => `${c.name} (${c.colors.join("/") || "Incolore"})`,
    );
    const wheeledNames = ws.cardsWheeled.map(
      (c) => `${c.name} (${c.colors.join("/") || "Incolore"})`,
    );
    const initialPickDesc = ws.pickedCardAtInitialPass
      ? `Tu avais choisi ${ws.pickedCardAtInitialPass.name} (${ws.pickedCardAtInitialPass.colors.join("/") || "Incolore"}) au Pick ${String(ws.originalPickNumber)}. `
      : "";
    const openColorsStr = ws.openColors.length > 0 ? ws.openColors.join(", ") : "aucune";
    const contestedColorsStr =
      ws.contestedColors.length > 0 ? ws.contestedColors.join(", ") : "aucune";

    wheelAlert = `\n🔄 ANALYSE DE LA ROUE (Booster P${String(pack)}P${String(ws.originalPickNumber)} revenu au P${String(pack)}P${String(pick)}) :
- ${initialPickDesc}Ce booster a fait le tour complet de la table (7 joueurs sont passés dessus).
- Cartes prises par les 7 autres joueurs (${String(ws.cardsTakenByTable.length)}) : ${takenNames.slice(0, 8).join(", ")}
- Cartes revenues dans ce booster (${String(ws.cardsWheeled.length)}) : ${wheeledNames.join(", ")}
- Hypothèses à vérifier sur plusieurs boosters : Couleurs ouvertes = [${openColorsStr}] | Couleurs contestées = [${contestedColorsStr}]
Décris uniquement ce qui est revenu. Une carte tardive ne suffit pas pour conclure qu'une couleur est libre ou contestée.`;
  } else if (pick >= 7) {
    wheelAlert =
      "\nCarte tardive, retour non confirmé. Cherche un second indice avant de proposer un pivot.\n";
  }

  let midDraftReviewSection = "";
  if (isMidDraftStart && options?.packReview) {
    const pr = options.packReview;
    midDraftReviewSection = `\n📊 BILAN STRATÉGIQUE DÉBUT DE PACK ${String(pack)} :
- Archétype profilé : ${pr.archetypeLabel}
- Résumé du pool : ${pr.poolSummary}
- Diagnostic courbe : ${pr.curveAnalysis} (${String(pr.curveStats.oneDrops)} drops 1, ${String(pr.curveStats.twoDrops)} drops 2, ${String(pr.curveStats.threeDrops)} drops 3, ${String(pr.curveStats.fourPlusDrops)} CMC 4+, CMC moyen: ${String(pr.curveStats.avgCmc)})
- Diagnostic fixeurs : ${pr.fixingAnalysis} (${String(pr.fixingStats.fixersCount)} fixeur(s), cible: ${pr.fixingStats.targetRecommendation})
- Priorités à combler :
${pr.priorities.map((p) => `  * ${p}`).join("\n")}
- Conseil lecture de table : ${pr.signalTip}\n`;
  }

  const packCardsDetails = sortedPack
    .map((c, idx) => {
      const details: string[] = [];
      const evidence = deterministicEvidence.get(c.name.toLocaleLowerCase("fr"));
      if (evidence) {
        details.push(`Rang déterministe: ${String(evidence.rank)}`);
        details.push(`Score dynamique: ${String(evidence.candidate.dynamicScore)}`);
      } else if (c.powerScore !== undefined) {
        details.push(`Score: ${String(c.powerScore)}`);
      }
      if (c.tier) details.push(`Tier: ${c.tier}`);
      const tag = details.length > 0 ? ` [${details.join(", ")}]` : "";
      const analysis =
        evidence && idx < 6 ? ` Analyse locale: ${evidence.candidate.explanation}` : "";

      // Only include full Oracle text for top 3 cards to keep prompt compact and fast
      const abilities =
        (evidence ? evidence.rank <= 3 : idx < 3) && c.oracleText
          ? ` : ${c.oracleText.replace(/\r?\n/g, " ")}`
          : "";
      return `- ${c.name} (${c.manaCost || "Terrain"}, CMC: ${String(c.cmc)}) [${c.typeLine?.length ? c.typeLine : c.isLand ? "Terrain" : "Sort"}]${tag}${abilities}${analysis}`;
    })
    .join("\n");

  const user = `Pack ${String(pack)}, Pick ${String(pick)}.
Deck actuel (${String(pool.length)} cartes) : ${poolSummary || "Aucune (P1P1)"}
${
  pool.some((c) => c.name === "Up the Beanstalk")
    ? "Up the Beanstalk vaut 2 et fait piocher à son arrivée. Sa seconde capacité exige de lancer un sort de valeur de mana 5 ou plus. Exemples déjà pris hors sorts à X : " +
      (spells
        .filter((c) => c.cmc >= 5 && !/X|\/\//.test(c.manaCost || ""))
        .map((c) => c.name)
        .join(", ") || "aucun") +
      "."
    : ""
}
Sorts par couleur (pas des sources de mana) : W:${String(colorCounts.W)}, U:${String(colorCounts.U)}, B:${String(colorCounts.B)}, R:${String(colorCounts.R)}, G:${String(colorCounts.G)}
Terrains disponibles par couleur (accès potentiel avant le pick, bases à ajouter pour les fetchs, hors mana à usage restreint) : W:${String(counts.W)}, U:${String(counts.U)}, B:${String(counts.B)}, R:${String(counts.R)}, G:${String(counts.G)}
Ces chiffres ne garantissent pas un lancement à temps. Ne les additionne pas. Vérifie les conditions et le moment exact de chaque capacité avant de citer une synergie. Une créature exilée ne meurt pas. Un jeton et sa source sont deux objets distincts.
Courbe actuelle : ${String(oneDrops)} drops 1, ${String(twoDrops)} drops 2, ${String(threeDrops)} drops 3, ${String(fourPlusDrops)} CMC 4+
${poolEnablers.length > 0 ? `Cartes clés / accélérations dans le deck : ${poolEnablers.join(", ")}\n` : ""}${lands.length > 0 ? `Terrains/Fixeurs en pool : ${lands.join(", ")}\n` : ""}${
    options?.mindset && options.mindset.signals.length > 0
      ? `\nRÉFLEXES CUBE DÉTECTÉS SUR CE BOOSTER :\n${options.mindset.signals
          .slice(0, 2)
          .map((signal) => `- ${signal.title} : ${signal.message}`)
          .join("\n")}\n`
      : ""
  }${wheelAlert}${midDraftReviewSection}${
    tribalCtx.isTribalCube && tribalCtx.isTribalEngaged ? `\n${tribalCtx.promptGuideline}\n` : ""
  }
${options?.remainingCards && options.remainingCards > packCards.length ? `Booster réel de ${String(options.remainingCards)} cartes avant filtrage. Seules les options compatibles sont affichées. Le choix reste libre.` : ""}
Booster proposé (${String(packCards.length)} cartes) :
${packCardsDetails}
${options?.interactions ? "INTERACTIONS VALIDÉES " + JSON.stringify(options.interactions) : ""}

Donne ta recommandation principale parmi le top 3 déterministe, puis les choix secondaires valides. Une ou deux phrases par carte. Privilégie une interaction vérifiable dans ${criticalWindow}. Même avec un seul candidat éligible, ne dis pas que le choix est imposé si plusieurs cartes restent. Pour un fetch, nomme séparément le fetch et le terrain cherché quand tu précises lequel arrive engagé.`;

  return { system, user };
}
