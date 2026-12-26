import type { ProVoice } from "./pro-voices.js";

export interface QuizCard {
  readonly name: string;
  readonly oracleId: string;
  readonly manaCost: string;
  readonly cmc: number;
  readonly colors: readonly string[];
  readonly typeLine: string;
  readonly oracleText: string;
  readonly presentInCubes?: readonly string[];
  readonly image?: { readonly artCropUrl?: string };
  readonly frenchName?: string;
  readonly frenchText?: string;
}
export interface QuizQuestion {
  readonly id: string;
  readonly kind: "art" | "effect" | "cost" | "pros";
  readonly card: QuizCard;
  readonly options: readonly string[];
  readonly answer: number;
  readonly voice?: ProVoice;
  readonly returning?: boolean;
}
export interface QuizProgress {
  readonly best: Readonly<Record<string, number>>;
  readonly review: readonly string[];
}
export const ROUND_SIZE: number;
export function effectText(card: QuizCard, language: string): string | null;
export function manaSymbols(cost: string): readonly string[];
export function buildRound(
  cards: readonly QuizCard[],
  cubeKey: string,
  options?: { readonly review?: readonly string[]; readonly random?: () => number },
): readonly QuizQuestion[];
export function replaceQuestion(
  questions: readonly QuizQuestion[],
  index: number,
  cards: readonly QuizCard[],
  cubeKey: string,
  random?: () => number,
): readonly QuizQuestion[];
export function readProgress(stored: string | null): QuizProgress;
export function recordAnswer(progress: QuizProgress, id: string, right: boolean): QuizProgress;
export function recordScore(progress: QuizProgress, cubeKey: string, score: number): QuizProgress;
export function toReview(
  progress: QuizProgress,
  cards: readonly QuizCard[],
  cubeKey: string,
): number;
