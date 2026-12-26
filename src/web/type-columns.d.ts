export interface TypeColumn {
  titles: string[];
  span: number;
}
export function typeColumns(
  types: readonly { title: string; count: number }[],
  tracks: number,
): TypeColumn[];
