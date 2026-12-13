export function rankPrints<
  T extends { native: number; detail: number; shared?: boolean; french?: boolean },
>(items: readonly T[]): T[];
