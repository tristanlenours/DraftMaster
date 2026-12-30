import type { CoachLanguageModel } from "../../src/coach-advice/coach-language-model.ts";

/** JEV stand-in: `choose` receives the names on offer; nothing or an unknown name is a failure. */
export function createFakeJev(
  choose: (names: readonly string[]) => string | undefined,
  { hasKey = true, delayMs = 0 }: { hasKey?: boolean; delayMs?: number } = {},
) {
  const states: string[] = [];
  const model: CoachLanguageModel = {
    hasConfiguredKeys: () => false,
    hasJevKey: () => hasKey,
    generateJson: () => Promise.resolve({ success: false, content: null, provider: "None" }),
    async callJevDecision(state, questions) {
      states.push(state);
      if (delayMs > 0) await new Promise((done) => setTimeout(done, delayMs));
      const question = questions.bot_pick;
      const names = question?.type === "choice" ? Object.keys(question.criteria) : [];
      const choice = choose(names);
      if (choice === undefined) return { success: false, content: null, provider: "Jev" };
      return {
        success: true,
        provider: "Jev",
        content: {
          id: "fake",
          provider: "Jev",
          model: "jev",
          usage: { input_tokens: 0, output_tokens: 0, cost: 0 },
          answers: {
            bot_pick: { type: "choice", choice, confidence: 1, probabilities: { [choice]: 1 } },
          },
        },
      };
    },
  };
  return { model, states };
}
