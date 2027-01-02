export interface ArenaPower {
  name: string;
  /** Base power from 0 to 10, without any deck. */
  note: number;
  basis: "measured" | "catalog" | "text";
  /** What each measured source says alone, on the same scale. */
  parts?: { results?: number; untapped?: number };
  recent?: [winrate: number, games: number];
  untapped?: number;
  catalog?: number;
}

export function powerKey(name: string): string;

export function arenaPower(sources: {
  names: string[];
  premier: Record<string, [wins: number, games: number]>;
  limitedGrades: { name: string; winrate: number; gameCount: number }[];
  untapped: Record<string, number>;
  catalog: { name: string; powerScore: { score: number } }[];
  estimates: Record<string, number>;
}): { notes: Record<string, ArenaPower>; problems: string[] };
