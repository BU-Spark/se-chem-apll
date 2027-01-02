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
const LINE_MARGIN = 8; // px kept free between a line and a node
const LINE_SAMPLES = 60;
// How a node looks for a clear spot: in quarter-node steps, up to three node widths per node on the map.
const STEPS_PER_NODE = 4;
const SEARCH_WIDTH = 3;

/** Points along the line between two nodes, as the map draws it. */
function linePoints(source: LayoutNode, from: Point, target: LayoutNode, to: Point, shape: LineShape): Point[] {
  const isStraight = shape === 'straight';
  const start = { x: from.x + source.width / 2, y: from.y + (isStraight ? source.height / 2 : source.height) };
  const end = { x: to.x + target.width / 2, y: to.y + (isStraight ? target.height / 2 : 0) };
  return Array.from({ length: LINE_SAMPLES + 1 }, (_, i) => {
    const t = i / LINE_SAMPLES;
    // The curve is React Flow's default one: it leaves and arrives vertically.
    const alongX = isStraight ? t : t * t * (3 - 2 * t);
    const alongY = isStraight ? t : 1.5 * t * (1 - t) + t * t * t;
    return { x: start.x + (end.x - start.x) * alongX, y: start.y + (end.y - start.y) * alongY };
  });
}

/**
 * Moves nodes sideways, within their own step, so lines don't run through nodes they don't connect.
 * Very large, tangled maps can still have a few that do.
 */
export function clearRoadmapLines(
  nodes: LayoutNode[],
  edges: LessonEdgeEntry[],
  start: Positions,
  shape: LineShape
): Positions {
  const positions: Positions = Object.fromEntries(Object.entries(start).map(([id, spot]) => [id, { ...spot }]));
  const byId = new Map(nodes.map((node) => [node.id, node]));

  const isOnLine = (node: LayoutNode, { sourceInstanceId, targetInstanceId }: LessonEdgeEntry) => {
    if (node.id === sourceInstanceId || node.id === targetInstanceId) return false;
    const box = positions[node.id];
    const from = positions[sourceInstanceId];
    const to = positions[targetInstanceId];
    if (box.y < from.y || box.y > to.y) return false; // the line doesn't reach this step
    return linePoints(byId.get(sourceInstanceId)!, from, byId.get(targetInstanceId)!, to, shape).some(
      ({ x, y }) =>
        x > box.x - LINE_MARGIN &&
        x < box.x + node.width + LINE_MARGIN &&
        y > box.y - LINE_MARGIN &&
        y < box.y + node.height + LINE_MARGIN
    );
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
