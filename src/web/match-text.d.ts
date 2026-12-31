export const RESULTS: Readonly<Record<"V" | "D" | "N", string>>;
export function isVeillee(event: string): boolean;
export function eventLabel(event: string): string;
export function coloursLabel(colours: string): string;
export function percent(rate: number | null): string;
export function tallyLabel(tally: { wins: number; losses: number; draws: number }): string;
export function streakLabel(streak: number): string;
export function ownTurns(turns: number): number;
export function readSignInFragment(hash: string): { accessToken: string } | { failed: true } | null;
