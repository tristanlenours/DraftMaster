// Shares the width of the page between the card types of one colour.

const HEADING = 1; // A type heading takes about as much room as one card
const COMFORTABLE = 12; // Below this height, every type keeps a column of its own

const height = (column) => column.size / column.span;
const smallest = (columns) => [...columns].sort((a, b) => a.size - b.size);

/**
 * Lays types out over `tracks` tracks. A crowded type spreads over several tracks; when room is
 * short, the smallest types are stacked in the same column. Types keep their given order.
 */
export function typeColumns(types, tracks) {
  let columns = types.map(({ count }, order) => ({
    orders: [order],
    size: count + HEADING,
    span: 1,
  }));
  const stack = (a, b) => {
    const orders = [...a.orders, ...b.orders].sort((x, y) => x - y);
    const merged = { orders, size: a.size + b.size, span: 1 };
    columns = [...columns.filter((column) => column !== a && column !== b), merged];
  };

  while (columns.length > Math.max(1, tracks)) stack(...smallest(columns));

  for (;;) {
    const tallest = columns.reduce((a, b) => (height(b) > height(a) ? b : a), columns[0]);
    if (!tallest || tallest.orders.length > 1 || height(tallest) <= COMFORTABLE) break;
    const used = columns.reduce((sum, column) => sum + column.span, 0);
    if (used >= tracks) {
      const [a, b] = smallest(columns.filter((c) => c !== tallest && c.span === 1));
      if (!b || a.size + b.size > tallest.size / (tallest.span + 1)) break;
      stack(a, b);
    }
    tallest.span += 1;
  }

  return columns
    .sort((a, b) => a.orders[0] - b.orders[0])
    .map(({ orders, span }) => ({ titles: orders.map((order) => types[order].title), span }));
}
