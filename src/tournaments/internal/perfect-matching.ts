/**
 * Minimum-weight perfect matching on a general graph, in O(n^3): Edmonds' blossom
 * algorithm with dual variables. Vertices are 0..size-1; `weightOf` returns a
 * non-negative safe integer, or null when the two vertices may not be paired.
 *
 * Returns the total weight, or null when no perfect matching exists.
 */
export function minimumPerfectMatchingWeight(
  size: number,
  weightOf: (left: number, right: number) => number | null,
): number | null {
  if (size === 0) return 0;
  if (size % 2 !== 0) return null;

  // Vertices are 1-based below; ids above `size` are contracted odd cycles (blossoms).
  const stride = size * 2 + 2;
  const weights = new Float64Array(stride * stride);
  let largest = 0;
  for (let left = 0; left < size; left++) {
    for (let right = left + 1; right < size; right++) {
      largest = Math.max(largest, weightOf(left, right) ?? 0);
    }
  }
  // Maximizing (bonus - weight) maximizes the number of pairs first, then minimizes weight.
  const bonus = largest * (size / 2) + 1;

  const at = (values: Float64Array | Int32Array, index: number): number => {
    const value = values[index];
    if (value === undefined) throw new RangeError("Matching index out of range.");
    return value;
  };
  const cell = (row: number, column: number): number => row * stride + column;

  const edgeFrom = new Int32Array(stride * stride);
  const edgeTo = new Int32Array(stride * stride);
  const flowerFrom = new Int32Array(stride * stride);
  const label = new Float64Array(stride);
  const match = new Int32Array(stride);
  const slack = new Int32Array(stride);
  const root = new Int32Array(stride);
  const parent = new Int32Array(stride);
  const side = new Int32Array(stride);
  const visited = new Int32Array(stride);
  const flowers: number[][] = Array.from({ length: stride }, () => []);
  let nodeCount = size;
  let visitStamp = 0;
  let queue: number[] = [];

  const flowerOf = (node: number): number[] => flowers[node] ?? [];
  const petal = (node: number, index: number): number => {
    const value = flowerOf(node)[index];
    if (value === undefined) throw new RangeError("Blossom index out of range.");
    return value;
  };

  for (let left = 1; left <= size; left++) {
    root[left] = left;
    flowerFrom[cell(left, left)] = left;
    for (let right = 1; right <= size; right++) {
      edgeFrom[cell(left, right)] = left;
      edgeTo[cell(left, right)] = right;
      if (left === right) continue;
      const weight = weightOf(Math.min(left, right) - 1, Math.max(left, right) - 1);
      weights[cell(left, right)] = weight === null ? 0 : bonus - weight;
    }
    label[left] = bonus;
  }

  const slackOf = (row: number, column: number): number => {
    const from = at(edgeFrom, cell(row, column));
    const to = at(edgeTo, cell(row, column));
    return at(label, from) + at(label, to) - at(weights, cell(from, to)) * 2;
  };
  const updateSlack = (from: number, node: number): void => {
    const current = at(slack, node);
    if (current === 0 || slackOf(from, node) < slackOf(current, node)) slack[node] = from;
  };
  const resetSlack = (node: number): void => {
    slack[node] = 0;
    for (let from = 1; from <= size; from++) {
      if (
        at(weights, cell(from, node)) > 0 &&
        at(root, from) !== node &&
        at(side, at(root, from)) === 0
      ) {
        updateSlack(from, node);
      }
    }
  };
  const enqueue = (node: number): void => {
    if (node <= size) queue.push(node);
    else flowerOf(node).forEach(enqueue);
  };
  const setRoot = (node: number, value: number): void => {
    root[node] = value;
    if (node > size) {
      for (const inner of flowerOf(node)) setRoot(inner, value);
    }
  };
  /** Even position of `inner` in the blossom, walking it in the direction that makes it even. */
  const evenPosition = (blossom: number, inner: number): number => {
    const cycle = flowerOf(blossom);
    const position = cycle.indexOf(inner);
    if (position % 2 === 0) return position;
    flowers[blossom] = [petal(blossom, 0), ...cycle.slice(1).reverse()];
    return cycle.length - position;
  };
  const setMatch = (left: number, right: number): void => {
    match[left] = at(edgeTo, cell(left, right));
    if (left <= size) return;
    const inner = at(flowerFrom, cell(left, at(edgeFrom, cell(left, right))));
    const position = evenPosition(left, inner);
    for (let index = 0; index < position; index++) {
      setMatch(petal(left, index), petal(left, index ^ 1));
    }
    setMatch(inner, right);
    const cycle = flowerOf(left);
    flowers[left] = [...cycle.slice(position), ...cycle.slice(0, position)];
  };
  const augment = (start: number, end: number): void => {
    let left = start;
    let right = end;
    for (;;) {
      const next = at(root, at(match, left));
      setMatch(left, right);
      if (next === 0) return;
      const ancestor = at(root, at(parent, next));
      setMatch(next, ancestor);
      left = ancestor;
      right = next;
    }
  };
  const commonAncestor = (start: number, end: number): number => {
    visitStamp++;
    let left = start;
    let right = end;
    while (left !== 0 || right !== 0) {
      if (left !== 0) {
        if (at(visited, left) === visitStamp) return left;
        visited[left] = visitStamp;
        left = at(root, at(match, left));
        if (left !== 0) left = at(root, at(parent, left));
      }
      [left, right] = [right, left];
    }
    return 0;
  };
  const addBlossom = (left: number, ancestor: number, right: number): void => {
    let blossom = size + 1;
    while (blossom <= nodeCount && at(root, blossom) !== 0) blossom++;
    if (blossom > nodeCount) nodeCount++;
    label[blossom] = 0;
    side[blossom] = 0;
    match[blossom] = at(match, ancestor);
    const climb = (from: number): number[] => {
      const path: number[] = [];
      let node = from;
      while (node !== ancestor) {
        const mate = at(root, at(match, node));
        path.push(node, mate);
        enqueue(mate);
        node = at(root, at(parent, mate));
      }
      return path;
    };
    const cycle = [ancestor, ...climb(left).reverse(), ...climb(right)];
    flowers[blossom] = cycle;
    setRoot(blossom, blossom);
    for (let node = 1; node <= nodeCount; node++) {
      weights[cell(blossom, node)] = 0;
      weights[cell(node, blossom)] = 0;
    }
    for (let node = 1; node <= size; node++) flowerFrom[cell(blossom, node)] = 0;
    for (const inner of cycle) {
      for (let node = 1; node <= nodeCount; node++) {
        if (
          at(weights, cell(blossom, node)) === 0 ||
          slackOf(inner, node) < slackOf(blossom, node)
        ) {
          for (const [target, source] of [
            [cell(blossom, node), cell(inner, node)],
            [cell(node, blossom), cell(node, inner)],
          ] as const) {
            edgeFrom[target] = at(edgeFrom, source);
            edgeTo[target] = at(edgeTo, source);
            weights[target] = at(weights, source);
          }
        }
      }
      for (let node = 1; node <= size; node++) {
        if (at(flowerFrom, cell(inner, node)) !== 0) flowerFrom[cell(blossom, node)] = inner;
      }
    }
    resetSlack(blossom);
  };
  const expandBlossom = (blossom: number): void => {
    for (const inner of flowerOf(blossom)) setRoot(inner, inner);
    const entry = at(flowerFrom, cell(blossom, at(edgeFrom, cell(blossom, at(parent, blossom)))));
    const position = evenPosition(blossom, entry);
    for (let index = 0; index < position; index += 2) {
      const outer = petal(blossom, index);
      const next = petal(blossom, index + 1);
      parent[outer] = at(edgeFrom, cell(next, outer));
      side[outer] = 1;
      side[next] = 0;
      slack[outer] = 0;
      resetSlack(next);
      enqueue(next);
    }
    side[entry] = 1;
    parent[entry] = at(parent, blossom);
    for (const inner of flowerOf(blossom).slice(position + 1)) {
      side[inner] = -1;
      resetSlack(inner);
    }
    root[blossom] = 0;
  };
  /** Follows a tight edge; true when it completed an augmenting path. */
  const followEdge = (row: number, column: number): boolean => {
    const from = at(edgeFrom, cell(row, column));
    const left = at(root, from);
    const right = at(root, at(edgeTo, cell(row, column)));
    if (at(side, right) === -1) {
      parent[right] = from;
      side[right] = 1;
      const mate = at(root, at(match, right));
      slack[right] = 0;
      slack[mate] = 0;
      side[mate] = 0;
      enqueue(mate);
    } else if (at(side, right) === 0) {
      const ancestor = commonAncestor(left, right);
      if (ancestor === 0) {
        augment(left, right);
        augment(right, left);
        return true;
      }
      addBlossom(left, ancestor, right);
    }
    return false;
  };
  const scanQueue = (): boolean => {
    for (let from = queue.shift(); from !== undefined; from = queue.shift()) {
      if (at(side, at(root, from)) === 1) continue;
      for (let to = 1; to <= size; to++) {
        if (at(weights, cell(from, to)) === 0 || at(root, from) === at(root, to)) continue;
        if (slackOf(from, to) === 0) {
          if (followEdge(from, to)) return true;
        } else {
          updateSlack(from, at(root, to));
        }
      }
    }
    return false;
  };
  /** Moves the dual variables to the next tight edge; false when no pair can be added. */
  const adjustLabels = (): boolean => {
    let delta = Number.POSITIVE_INFINITY;
    for (let node = 1; node <= nodeCount; node++) {
      if (at(root, node) !== node) continue;
      const nodeSide = at(side, node);
      if (node > size && nodeSide === 1) delta = Math.min(delta, at(label, node) / 2);
      const nearest = at(slack, node);
      if (nearest === 0 || nodeSide === 1) continue;
      delta = Math.min(delta, slackOf(nearest, node) / (nodeSide === 0 ? 2 : 1));
    }
    for (let node = 1; node <= size; node++) {
      const nodeSide = at(side, at(root, node));
      if (nodeSide === 0) {
        if (at(label, node) <= delta) return false;
        label[node] = at(label, node) - delta;
      } else if (nodeSide === 1) {
        label[node] = at(label, node) + delta;
      }
    }
    for (let blossom = size + 1; blossom <= nodeCount; blossom++) {
      if (at(root, blossom) !== blossom) continue;
      if (at(side, blossom) === 0) label[blossom] = at(label, blossom) + delta * 2;
      else if (at(side, blossom) === 1) label[blossom] = at(label, blossom) - delta * 2;
    }
    return true;
  };
  const addPair = (): boolean => {
    side.fill(-1);
    side[0] = 0;
    slack.fill(0);
    queue = [];
    for (let node = 1; node <= nodeCount; node++) {
      if (at(root, node) === node && at(match, node) === 0) {
        parent[node] = 0;
        side[node] = 0;
        enqueue(node);
      }
    }
    if (queue.length === 0) return false;
    for (;;) {
      if (scanQueue()) return true;
      if (!adjustLabels()) return false;
      queue = [];
      for (let node = 1; node <= nodeCount; node++) {
        const nearest = at(slack, node);
        if (
          at(root, node) === node &&
          nearest !== 0 &&
          at(root, nearest) !== node &&
          slackOf(nearest, node) === 0 &&
          followEdge(nearest, node)
        ) {
          return true;
        }
      }
      for (let blossom = size + 1; blossom <= nodeCount; blossom++) {
        if (at(root, blossom) === blossom && at(side, blossom) === 1 && at(label, blossom) === 0) {
          expandBlossom(blossom);
        }
      }
    }
  };

  let pairs = 0;
  while (addPair()) pairs++;
  if (pairs * 2 !== size) return null;

  let total = 0;
  for (let node = 1; node <= size; node++) {
    const mate = at(match, node);
    if (mate > node) total += bonus - at(weights, cell(node, mate));
  }
  return total;
}
