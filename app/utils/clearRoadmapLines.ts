import type { LessonEdgeEntry } from '@/app/types';

interface Point {
  x: number;
  y: number;
}
export interface LayoutNode {
  id: string;
  width: number;
  height: number;
}
export type Positions = Record<string, Point>;
// How the map draws its lines: straight between the nodes' centers, or curved from bottom to top.
export type LineShape = 'straight' | 'curved';
interface Line {
  start: Point;
  end: Point;
}
interface Move {
  id: string;
  x: number;
  cleared: number; // problems it solves
  cost: number; // distance in steps, plus CROSSING_COST for every crossing it adds
}

export const NODE_GAP = 70;
const LINE_MARGIN = 4; // px kept free between the middle of a line and a node
// How a node looks for a clear spot: in quarter-node steps, up to 30 node widths away.
const STEPS_PER_NODE = 4;
const MAX_STEPS = 30 * STEPS_PER_NODE;
const CROSSING_COST = STEPS_PER_NODE; // avoiding a crossing is worth moving one node width

/** Where a line is, left to right, at height y. */
function lineXAt(y: number, { start, end }: Line, shape: LineShape) {
  const down = (y - start.y) / (end.y - start.y);
  if (shape === 'straight') return start.x + (end.x - start.x) * down;
  // React Flow's default curve, which leaves and arrives vertically. Its height is t³ - 1.5t² + 1.5t,
  // solved here for t; its sideways position is then 3t² - 2t³.
  const t = 0.5 + Math.sinh(Math.asinh(4 * down - 2) / 3);
  return start.x + (end.x - start.x) * t * t * (3 - 2 * t);
}

const isBetter = (a: Move, b: Move) => a.cleared > b.cleared || (a.cleared === b.cleared && a.cost < b.cost);

/**
 * Moves nodes sideways, within their own step, so lines don't run through nodes they don't connect.
 * Of the moves that help, it prefers short ones that don't make lines cross.
 * Each move must leave fewer problems, so very large, tangled maps can get stuck with a few left.
 */
export function clearRoadmapLines(
  nodes: LayoutNode[],
  edges: LessonEdgeEntry[],
  initial: Positions,
  shape: LineShape
): Positions {
  const positions: Positions = Object.fromEntries(Object.entries(initial).map(([id, spot]) => [id, { ...spot }]));
  const byId = new Map(nodes.map((node) => [node.id, node]));

  // Straight lines join the nodes' centers; curved ones go from the bottom of one to the top of the other.
  const lineOf = ({ sourceInstanceId, targetInstanceId }: LessonEdgeEntry): Line => {
    const source = byId.get(sourceInstanceId)!;
    const target = byId.get(targetInstanceId)!;
    const from = positions[sourceInstanceId];
    const to = positions[targetInstanceId];
    const isStraight = shape === 'straight';
    return {
      start: { x: from.x + source.width / 2, y: from.y + (isStraight ? source.height / 2 : source.height) },
      end: { x: to.x + target.width / 2, y: to.y + (isStraight ? target.height / 2 : 0) },
    };
  };

  const isOwnLine = (node: LayoutNode, edge: LessonEdgeEntry) =>
    edge.sourceInstanceId === node.id || edge.targetInstanceId === node.id;

  const isOnLine = (node: LayoutNode, edge: LessonEdgeEntry) => {
    if (isOwnLine(node, edge)) return false;
    const box = positions[node.id];
    const isBetweenEnds = box.y >= positions[edge.sourceInstanceId].y && box.y <= positions[edge.targetInstanceId].y;
    if (!isBetweenEnds) return false;

    const line = lineOf(edge);
    const top = Math.max(box.y - LINE_MARGIN, line.start.y);
    const bottom = Math.min(box.y + node.height + LINE_MARGIN, line.end.y);
    if (top >= bottom) return false;

    // A line only ever goes one way sideways, so where it passes the node's top and bottom is enough.
    const xs = [lineXAt(top, line, shape), lineXAt(bottom, line, shape)];
    return Math.max(...xs) > box.x - LINE_MARGIN && Math.min(...xs) < box.x + node.width + LINE_MARGIN;
  };

  // Two lines cross if they swap sides between the heights they share.
  const doCross = (a: LessonEdgeEntry, b: LessonEdgeEntry) => {
    if (a.sourceInstanceId === b.sourceInstanceId || a.targetInstanceId === b.targetInstanceId) return false;
    const lineA = lineOf(a);
    const lineB = lineOf(b);
    const top = Math.max(lineA.start.y, lineB.start.y);
    const bottom = Math.min(lineA.end.y, lineB.end.y);
    if (top >= bottom) return false;
    const gapAt = (y: number) => lineXAt(y, lineA, shape) - lineXAt(y, lineB, shape);
    return gapAt(top) * gapAt(bottom) < 0;
  };

  // Problems this node is part of: lines running through it, and nodes its own lines run through.
  const countProblems = (node: LayoutNode) =>
    edges.reduce((count, edge) => {
      const inTheWay = (isOwnLine(node, edge) ? nodes : [node]).filter((other) => isOnLine(other, edge));
      return count + inTheWay.length;
    }, 0);

  const countCrossings = (node: LayoutNode) =>
    edges
      .filter((edge) => isOwnLine(node, edge))
      .reduce((count, own) => count + edges.filter((edge) => doCross(own, edge)).length, 0);

  const overlapsNeighbor = (node: LayoutNode, x: number) =>
    nodes.some(
      (other) =>
        other.id !== node.id &&
        positions[other.id].y === positions[node.id].y &&
        x < positions[other.id].x + other.width + NODE_GAP &&
        x + node.width + NODE_GAP > positions[other.id].x
    );

  const findBestMove = (node: LayoutNode): Move | null => {
    const spot = positions[node.id];
    const startX = spot.x;
    const problems = countProblems(node);
    if (problems === 0) return null;
    const crossings = countCrossings(node);
    const stepSize = (node.width + NODE_GAP) / STEPS_PER_NODE;
    let best: Move | null = null;
    for (let step = 1; step <= MAX_STEPS; step++) {
      // Stop once even removing every crossing wouldn't make up for the distance.
      if (best?.cleared === problems && step - crossings * CROSSING_COST >= best.cost) break;
      for (const x of [startX + step * stepSize, startX - step * stepSize]) {
        if (overlapsNeighbor(node, x)) continue;
        spot.x = x;
        const cleared: number = problems - countProblems(node);
        if (cleared < (best?.cleared ?? 1)) continue;
        const move: Move = { id: node.id, x, cleared, cost: step + (countCrossings(node) - crossings) * CROSSING_COST };
        if (!best || isBetter(move, best)) best = move;
      }
    }
    spot.x = startX;
    return best;
  };

  // Make the best move on the whole map until none helps. Every move leaves fewer problems, so this always ends.
  while (true) {
    const moves = nodes.map(findBestMove).filter((move) => move !== null);
    if (moves.length === 0) return positions;
    const best = moves.reduce((a, b) => (isBetter(b, a) ? b : a));
    positions[best.id].x = best.x;
  }
}
