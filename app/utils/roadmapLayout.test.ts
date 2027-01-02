import { layoutRoadmap } from './roadmapLayout';

const SIZE = 64;

const layout = (ids: string[], lines: [string, string][], shape: 'straight' | 'curved' = 'straight') =>
  layoutRoadmap(
    ids.map((id) => ({ id, width: SIZE, height: SIZE })),
    lines.map(([source, target]) => ({
      edgeId: `${source}-${target}`,
      sourceInstanceId: source,
      targetInstanceId: target,
    })),
    shape
  );

// How far a node's center is from the straight line between two other nodes' centers, at the node's height.
function distanceToLine(positions: ReturnType<typeof layout>, node: string, [source, target]: [string, string]) {
  const from = positions[source];
  const to = positions[target];
  const progress = (positions[node].y - from.y) / (to.y - from.y);
  return Math.abs(positions[node].x - (from.x + (to.x - from.x) * progress));
}

describe('layoutRoadmap', () => {
  it('keeps a simple lesson in one straight line', () => {
    const positions = layout(
      ['a', 'b', 'c'],
      [
        ['a', 'b'],
        ['b', 'c'],
      ]
    );
    expect([positions.a.x, positions.b.x, positions.c.x]).toEqual([0, 0, 0]);
    expect(positions.a.y).toBeLessThan(positions.b.y);
    expect(positions.b.y).toBeLessThan(positions.c.y);
  });

  // The lesson from the bug report: "work" leads straight to "test", but "bond" was drawn on that line.
  it.each(['straight', 'curved'] as const)('moves a node off a %s line it is not part of', (shape) => {
    const positions = layout(
      ['mass', 'systems', 'heat', 'work', 'enthalpy', 'bond', 'test'],
      [
        ['mass', 'systems'],
        ['systems', 'heat'],
        ['systems', 'work'],
        ['systems', 'enthalpy'],
        ['heat', 'test'],
        ['work', 'test'],
        ['enthalpy', 'bond'],
        ['bond', 'test'],
      ],
      shape
    );
    expect(distanceToLine(positions, 'bond', ['work', 'test'])).toBeGreaterThan(SIZE / 2);
    expect(distanceToLine(positions, 'bond', ['heat', 'test'])).toBeGreaterThan(SIZE / 2);
  });

  it('clears a line that skips several steps', () => {
    const positions = layout(
      ['a', 'b', 'c', 'd'],
      [
        ['a', 'b'],
        ['b', 'c'],
        ['c', 'd'],
        ['a', 'd'],
      ]
    );
    expect(distanceToLine(positions, 'b', ['a', 'd'])).toBeGreaterThan(SIZE / 2);
    expect(distanceToLine(positions, 'c', ['a', 'd'])).toBeGreaterThan(SIZE / 2);
  });
});
