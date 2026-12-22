/**
 * Pure print-sheet geometry for the proxy studio (millimetres, DOM-free).
 *
 * A sheet holds a grid of cards. Each cell is the 63x88 mm trim box grown by
 * the bleed on every side; cut marks sit in the page margins, on the trim lines,
 * so a guillotine or rotary cutter can follow them straight across the sheet.
 */

export const CARD_TRIM_WIDTH_MM = 63;
export const CARD_TRIM_HEIGHT_MM = 88;

export const PAGE_FORMATS = Object.freeze({
  a3: Object.freeze({ id: "a3", label: "A3", widthMm: 297, heightMm: 420, cssSize: "A3" }),
  a5: Object.freeze({ id: "a5", label: "A5", widthMm: 148, heightMm: 210, cssSize: "A5" }),
  photo: Object.freeze({
    id: "photo",
    label: "10 × 15 cm",
    widthMm: 100,
    heightMm: 150,
    cssSize: "100mm 150mm",
  }),
  a4: Object.freeze({ id: "a4", label: "A4", widthMm: 210, heightMm: 297, cssSize: "A4" }),
  letter: Object.freeze({
    id: "letter",
    label: "Letter",
    widthMm: 215.9,
    heightMm: 279.4,
    cssSize: "letter",
  }),
});

export const BLEED_OPTIONS_MM = Object.freeze([0, 1, 2]);
export const GAP_OPTIONS_MM = Object.freeze([0, 2]);
/** Home printers cannot print closer than ~3 mm to the paper edge. */
export const MIN_PRINTABLE_MARGIN_MM = 3;
export const CUT_MARK_LENGTH_MM = 4;

function round(value) {
  return Math.round(value * 1000) / 1000;
}

/**
 * Computes the grid geometry of one sheet.
 *
 * @returns {{
 *   page: object, columns: number, rows: number, perPage: number,
 *   cellWidthMm: number, cellHeightMm: number, gapMm: number, bleedMm: number,
 *   originXMm: number, originYMm: number, gridWidthMm: number, gridHeightMm: number,
 *   cells: Array<{ index: number, column: number, row: number, xMm: number, yMm: number }>,
 *   trimLinesXMm: number[], trimLinesYMm: number[], marginXMm: number, marginYMm: number,
 *   fits: boolean,
 * }}
 */
export function computeSheetLayout({
  pageFormat = "a4",
  gapMm = 0,
  bleedMm = 0,
  paperWidthMm = 210,
  paperHeightMm = 297,
  marginMm = MIN_PRINTABLE_MARGIN_MM,
  autoFit = false,
  columns = 3,
  rows = 3,
} = {}) {
  if (!Number.isFinite(marginMm) || marginMm < 0 || marginMm > 40)
    throw new RangeError("Marge hors limites.");
  const custom = pageFormat === "custom";
  if (
    custom &&
    (!Number.isInteger(paperWidthMm) ||
      !Number.isInteger(paperHeightMm) ||
      paperWidthMm < 80 ||
      paperWidthMm > 600 ||
      paperHeightMm < 100 ||
      paperHeightMm > 900)
  )
    throw new RangeError("Format papier hors limites.");
  const page = custom
    ? {
        id: "custom",
        label: `${paperWidthMm} × ${paperHeightMm} mm`,
        widthMm: paperWidthMm,
        heightMm: paperHeightMm,
        cssSize: `${paperWidthMm}mm ${paperHeightMm}mm`,
      }
    : (PAGE_FORMATS[pageFormat] ?? PAGE_FORMATS.a4);
  const bleed = Math.max(0, Number(bleedMm) || 0);
  const gap = Math.max(0, Number(gapMm) || 0);
  const cellWidthMm = CARD_TRIM_WIDTH_MM + bleed * 2;
  const cellHeightMm = CARD_TRIM_HEIGHT_MM + bleed * 2;
  if (autoFit) {
    const capacity = (size, cell) =>
      Math.max(1, Math.floor((size - 2 * marginMm + gap) / (cell + gap)));
    columns = capacity(page.widthMm, cellWidthMm);
    rows = capacity(page.heightMm, cellHeightMm);
  }
  const gridWidthMm = columns * cellWidthMm + (columns - 1) * gap;
  const gridHeightMm = rows * cellHeightMm + (rows - 1) * gap;
  const marginXMm = (page.widthMm - gridWidthMm) / 2;
  const marginYMm = (page.heightMm - gridHeightMm) / 2;

  const cells = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      cells.push({
        index: row * columns + column,
        column,
        row,
        xMm: round(marginXMm + column * (cellWidthMm + gap)),
        yMm: round(marginYMm + row * (cellHeightMm + gap)),
      });
    }
  }

  const trimLinesXMm = uniqueSorted(
    Array.from({ length: columns }, (_, column) => {
      const left = marginXMm + column * (cellWidthMm + gap) + bleed;
      return [left, left + CARD_TRIM_WIDTH_MM];
    }).flat(),
  );
  const trimLinesYMm = uniqueSorted(
    Array.from({ length: rows }, (_, row) => {
      const top = marginYMm + row * (cellHeightMm + gap) + bleed;
      return [top, top + CARD_TRIM_HEIGHT_MM];
    }).flat(),
  );

  return {
    page,
    columns,
    rows,
    perPage: columns * rows,
    cellWidthMm: round(cellWidthMm),
    cellHeightMm: round(cellHeightMm),
    gapMm: gap,
    bleedMm: bleed,
    originXMm: round(marginXMm),
    originYMm: round(marginYMm),
    gridWidthMm: round(gridWidthMm),
    gridHeightMm: round(gridHeightMm),
    marginXMm: round(marginXMm),
    marginYMm: round(marginYMm),
    cells,
    trimLinesXMm,
    trimLinesYMm,
    fits: marginXMm >= marginMm && marginYMm >= marginMm,
  };
}

function uniqueSorted(values) {
  const rounded = values.map(round).sort((a, b) => a - b);
  return rounded.filter((value, index) => index === 0 || value - rounded[index - 1] > 0.001);
}

/**
 * Cut marks: short strokes in the page margins, prolonging every trim line.
 * Returns segments in millimetres: `{ x1, y1, x2, y2 }`.
 */
export function computeCutMarks(layout, lengthMm = CUT_MARK_LENGTH_MM) {
  const marks = [];
  const top = layout.originYMm;
  const bottom = layout.originYMm + layout.gridHeightMm;
  const left = layout.originXMm;
  const right = layout.originXMm + layout.gridWidthMm;
  const offset = 1; // keep 1 mm clear of the grid so marks never print on a card
  const vertical = Math.max(0, Math.min(lengthMm, layout.marginYMm - offset - 0.5));
  const horizontal = Math.max(0, Math.min(lengthMm, layout.marginXMm - offset - 0.5));
  if (vertical > 0) {
    for (const x of layout.trimLinesXMm) {
      marks.push({ x1: x, y1: round(top - offset - vertical), x2: x, y2: round(top - offset) });
      marks.push({
        x1: x,
        y1: round(bottom + offset),
        x2: x,
        y2: round(bottom + offset + vertical),
      });
    }
  }
  if (horizontal > 0) {
    for (const y of layout.trimLinesYMm) {
      marks.push({ x1: round(left - offset - horizontal), y1: y, x2: round(left - offset), y2: y });
      marks.push({
        x1: round(right + offset),
        y1: y,
        x2: round(right + offset + horizontal),
        y2: y,
      });
    }
  }
  return marks;
}

const GUIDE_CORNER_LENGTH_MM = 5;
/** Radius of a printed Magic card corner. */
const CARD_CORNER_RADIUS_MM = 3;

/**
 * Cutting guide drawn on a card, in millimetres from its cell's top-left corner:
 * `corners` marks the four trim corners, `outline` follows the rounded trim box.
 * Segments are `["M"|"L", x, y]`, `["C", x1, y1, x2, y2, x, y]` or `["Z"]`.
 */
export function computeCardGuide(layout, style) {
  const left = layout.bleedMm;
  const top = layout.bleedMm;
  const right = left + CARD_TRIM_WIDTH_MM;
  const bottom = top + CARD_TRIM_HEIGHT_MM;
  if (style === "corners") {
    const length = GUIDE_CORNER_LENGTH_MM;
    return [
      [left, 1],
      [right, -1],
    ].flatMap(([x, dx]) =>
      [
        [top, 1],
        [bottom, -1],
      ].flatMap(([y, dy]) => [
        ["M", x + dx * length, y],
        ["L", x, y],
        ["L", x, y + dy * length],
      ]),
    );
  }
  if (style === "outline") {
    const r = CARD_CORNER_RADIUS_MM;
    const k = r * (1 - 0.5522847); // cubic Bézier approximation of a quarter circle
    return [
      ["M", left + r, top],
      ["L", right - r, top],
      ["C", right - k, top, right, top + k, right, top + r],
      ["L", right, bottom - r],
      ["C", right, bottom - k, right - k, bottom, right - r, bottom],
      ["L", left + r, bottom],
      ["C", left + k, bottom, left, bottom - k, left, bottom - r],
      ["L", left, top + r],
      ["C", left, top + k, left + k, top, left + r, top],
      ["Z"],
    ];
  }
  return [];
}

/** SVG path data of a card guide. */
export function cardGuidePath(segments) {
  return segments.map(([op, ...points]) => op + points.map(round).join(" ")).join("");
}

/**
 * Splits print slots into sheets.
 *
 * Without duplex, front and back faces simply follow each other. With duplex,
 * every page of fronts is followed by a page of backs whose columns are
 * mirrored, so after a long-edge flip each back lands behind its front; cards
 * without a back face get `defaultBack(front)`, or an empty back cell without it.
 *
 * @param {Array<{ face: "front"|"back" }>} slots ordered slots, a back always right after its front
 * @returns {Array<{ side: "front"|"back"|"mixed", cells: Array<object|null> }>}
 */
export function paginatePrintSlots(
  slots,
  { perPage = 9, columns = 3, duplex = false, defaultBack } = {},
) {
  const pages = [];
  if (!duplex) {
    for (let start = 0; start < slots.length; start += perPage) {
      pages.push({ side: "mixed", cells: slots.slice(start, start + perPage) });
    }
    return pages;
  }

  const pairs = [];
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (slot.face === "back") continue;
    const next = slots[i + 1];
    pairs.push({ front: slot, back: next?.face === "back" ? next : (defaultBack?.(slot) ?? null) });
  }

  const hasBacks = pairs.some((pair) => pair.back);
  for (let start = 0; start < pairs.length; start += perPage) {
    const chunk = pairs.slice(start, start + perPage);
    pages.push({ side: "front", cells: chunk.map((pair) => pair.front) });
    if ((hasBacks && start + perPage < pairs.length) || chunk.some((pair) => pair.back)) {
      const backs = new Array(Math.min(perPage, Math.ceil(chunk.length / columns) * columns)).fill(
        null,
      );
      chunk.forEach((pair, index) => {
        const row = Math.floor(index / columns);
        const column = index % columns;
        backs[row * columns + (columns - 1 - column)] = pair.back;
      });
      pages.push({ side: "back", cells: backs });
    }
  }
  return pages;
}
