export function select(): { revision: number; api: typeof import("../src/mtgcoachdraft/index.ts") };
export function session(lines: AsyncIterator<string>): Promise<ReturnType<typeof select>>;
export function fingerprint(value: unknown): string;
