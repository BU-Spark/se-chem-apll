import { getBezierPath, Position } from '@xyflow/react';
import { layoutRoadmap } from './roadmapLayout';

type Line = [source: string, target: string];
type Shape = 'straight' | 'curved';
type Size = { width: number; height: number };

const CIRCLE = { width: 64, height: 64 };

// Lays out a map and returns each node's box. Sizes default to the student map's circles.
function layout(ids: string[], lines: Line[], shape: Shape = 'straight', sizeOf: (id: string) => Size = () => CIRCLE) {
  const positions = layoutRoadmap(
    ids.map((id) => ({ id, ...sizeOf(id) })),
    lines.map(([source, target]) => ({
      edgeId: `${source}-${target}`,
      sourceInstanceId: source,
      targetInstanceId: target,
    })),
    shape
  );
  return Object.fromEntries(ids.map((id) => [id, { ...positions[id], ...sizeOf(id) }]));
}
type Boxes = ReturnType<typeof layout>;

// Points along a line as the map really draws it: curves come from React Flow itself.
function drawnPoints(boxes: Boxes, [source, target]: Line, shape: Shape) {
  const from = boxes[source];
  const to = boxes[target];
  const fromX = from.x + from.width / 2;
  const toX = to.x + to.width / 2;
  const steps = Array.from({ length: 501 }, (_, i) => i / 500);
  if (shape === 'straight') {
    const fromY = from.y + from.height / 2;
    const toY = to.y + to.height / 2;
    return steps.map((t) => ({ x: fromX + (toX - fromX) * t, y: fromY + (toY - fromY) * t }));
  }
  const [path] = getBezierPath({
    sourceX: fromX,
    sourceY: from.y + from.height,
    sourcePosition: Position.Bottom,
    targetX: toX,
    targetY: to.y,
    targetPosition: Position.Top,
  });
  const [x0, y0, x1, y1, x2, y2, x3, y3] = path.match(/-?[\d.]+/g)!.map(Number);
  const bezier = (t: number, a: number, b: number, c: number, d: number) =>
    (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;
  return steps.map((t) => ({ x: bezier(t, x0, x1, x2, x3), y: bezier(t, y0, y1, y2, y3) }));
}

// "node on source-target" for every line that runs through a node it doesn't connect.
const blockedLines = (boxes: Boxes, lines: Line[], shape: Shape) =>
  lines.flatMap((line) => {
    const points = drawnPoints(boxes, line, shape);
    return Object.entries(boxes)
      .filter(([id]) => !line.includes(id))
      .filter(([, box]) =>
        points.some(({ x, y }) => x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height)
      )
      .map(([id]) => `${id} on ${line.join('-')}`);
  });

const overlaps = (boxes: Boxes) =>
  Object.entries(boxes).flatMap(([id, a], index, all) =>
    all
      .slice(index + 1)
      .filter(([, b]) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height)
      .map(([other]) => `${id} and ${other}`)
  );

// The lesson from the bug report: "work" leads straight to "test", but "bond" was drawn on that line.
const REPORTED_IDS = ['mass', 'systems', 'heat', 'work', 'enthalpy', 'bond', 'test'];
const REPORTED_LINES: Line[] = [
  ['mass', 'systems'],
  ['systems', 'heat'],
  ['systems', 'work'],
  ['systems', 'enthalpy'],
  ['heat', 'test'],
  ['work', 'test'],
  ['enthalpy', 'bond'],
  ['bond', 'test'],
];

describe('layoutRoadmap', () => {
  it('keeps a simple lesson in one straight line', () => {
    const { a, b, c } = layout(
      ['a', 'b', 'c'],
      [
        ['a', 'b'],
        ['b', 'c'],
      ]
    );
    expect([a.x, b.x, c.x]).toEqual([0, 0, 0]);
    expect(a.y).toBeLessThan(b.y);
    expect(b.y).toBeLessThan(c.y);
  });

  describe.each<Shape>(['straight', 'curved'])('with %s lines', (shape) => {
    it('moves a node off a line it is not part of', () => {
      const boxes = layout(REPORTED_IDS, REPORTED_LINES, shape);
      expect(blockedLines(boxes, REPORTED_LINES, shape)).toEqual([]);
    });

    it('clears a line that skips several steps', () => {
      const lines: Line[] = [
        ['a', 'b'],
        ['b', 'c'],
        ['c', 'd'],
        ['a', 'd'],
      ];
      expect(blockedLines(layout(['a', 'b', 'c', 'd'], lines, shape), lines, shape)).toEqual([]);
    });

    it('handles nodes of different sizes without overlapping them', () => {
      const sizeOf = (id: string) => ({ width: 110 + (id.length % 4) * 16, height: 55 + (id.length % 3) * 20 });
      const boxes = layout(REPORTED_IDS, REPORTED_LINES, shape, sizeOf);
      expect(blockedLines(boxes, REPORTED_LINES, shape)).toEqual([]);
      expect(overlaps(boxes)).toEqual([]);
    });

    it('lays out a large lesson cleanly', () => {
      // 10 steps of 3 nodes, with extra lines that skip ahead.
      const ids = Array.from({ length: 30 }, (_, i) => `n${i}`);
      const lines: Line[] = [];
      for (let i = 3; i < 30; i++) lines.push([`n${i - 3}`, `n${i}`]);
      for (let i = 10; i < 30; i += 4) lines.push([`n${i - 10}`, `n${i}`]);
      const boxes = layout(ids, lines, shape);
      expect(blockedLines(boxes, lines, shape)).toEqual([]);
      expect(overlaps(boxes)).toEqual([]);
    });
  });

  it('puts separate parts of a lesson side by side, even after moving nodes', () => {
    const second = REPORTED_IDS.map((id) => `${id}2`);
    const secondLines = REPORTED_LINES.map(([a, b]): Line => [`${a}2`, `${b}2`]);
    const boxes = layout([...REPORTED_IDS, ...second], [...REPORTED_LINES, ...secondLines]);
    const firstRight = Math.max(...REPORTED_IDS.map((id) => boxes[id].x + boxes[id].width));
    const secondLeft = Math.min(...second.map((id) => boxes[id].x));
    expect(secondLeft).toBeGreaterThan(firstRight);
  });
});
