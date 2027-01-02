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

export const NODE_GAP = 70;
const LINE_MARGIN = 4; // px kept free between the middle of a line and a node
// How a node looks for a clear spot: in quarter-node steps, up to three node widths per node on the map.
const STEPS_PER_NODE = 4;
const SEARCH_WIDTH = 3;

/** Where a line is, left to right, at height y. */
function lineXAt(y: number, start: Point, end: Point, shape: LineShape) {
  const down = (y - start.y) / (end.y - start.y);
  if (shape === 'straight') return start.x + (end.x - start.x) * down;
  // React Flow's default curve, which leaves and arrives vertically. Its height is t³ - 1.5t² + 1.5t,
  // solved here for t; its sideways position is then 3t² - 2t³.
  const t = 0.5 + Math.sinh(Math.asinh(4 * down - 2) / 3);
  return start.x + (end.x - start.x) * t * t * (3 - 2 * t);
}

/**
 * Moves nodes sideways, within their own step, so lines don't run through nodes they don't connect.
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

  // The point on a node where its lines start or end: its center if straight, its bottom or top if curved.
  const anchor = (id: string, curvedSide: 'top' | 'bottom'): Point => {
    const { width, height } = byId.get(id)!;
    const { x, y } = positions[id];
    if (shape === 'straight') return { x: x + width / 2, y: y + height / 2 };
    return { x: x + width / 2, y: curvedSide === 'bottom' ? y + height : y };
  };

  const isOnLine = (node: LayoutNode, { sourceInstanceId, targetInstanceId }: LessonEdgeEntry) => {
    if (node.id === sourceInstanceId || node.id === targetInstanceId) return false;
    const start = anchor(sourceInstanceId, 'bottom');
    const end = anchor(targetInstanceId, 'top');
    const box = positions[node.id];
    const top = Math.max(box.y - LINE_MARGIN, start.y);
    const bottom = Math.min(box.y + node.height + LINE_MARGIN, end.y);
    if (top >= bottom) return false; // the line doesn't reach this node's height

    // A line only ever goes one way sideways, so where it passes the node's top and bottom is enough.
    const xs = [lineXAt(top, start, end, shape), lineXAt(bottom, start, end, shape)];
    return Math.max(...xs) > box.x - LINE_MARGIN && Math.min(...xs) < box.x + node.width + LINE_MARGIN;
  };

  // Problems this node is part of: lines running through it, and nodes its own lines run through.
  const countProblems = (node: LayoutNode) =>
    edges.reduce((count, edge) => {
      const isOwnLine = edge.sourceInstanceId === node.id || edge.targetInstanceId === node.id;
      return count + (isOwnLine ? nodes : [node]).filter((other) => isOnLine(other, edge)).length;
    }, 0);

  const overlapsNeighbor = (node: LayoutNode, x: number) =>
    nodes.some(
      (other) =>
        other.id !== node.id &&
        positions[other.id].y === positions[node.id].y &&
        x < positions[other.id].x + other.width + NODE_GAP &&
        x + node.width + NODE_GAP > positions[other.id].x
    );

  // Moves the node to the nearest free spot with the fewest problems; false if no spot is better.
  const moveToClearSpot = (node: LayoutNode) => {
    const current = { x: positions[node.id].x, problems: countProblems(node) };
    const stepSize = (node.width + NODE_GAP) / STEPS_PER_NODE;
    const maxSteps = STEPS_PER_NODE * SEARCH_WIDTH * nodes.length;
    let best = current;
    for (let step = 1; step <= maxSteps && best.problems > 0; step++) {
      for (const x of [current.x + step * stepSize, current.x - step * stepSize]) {
        if (overlapsNeighbor(node, x)) continue;
        positions[node.id].x = x;
        const problems = countProblems(node);
        if (problems < best.problems) best = { x, problems };
      }
    }
    positions[node.id].x = best.x;
    return best !== current;
  };

  // First move a node that's in the way; if none can move, a node at the end of a blocked line.
  // Every move leaves fewer problems, so this always ends.
  const isInTheWay = (node: LayoutNode) => edges.some((edge) => isOnLine(node, edge));
  let moved = true;
  while (moved) moved = nodes.filter(isInTheWay).some(moveToClearSpot) || nodes.some(moveToClearSpot);

  return positions;
}
