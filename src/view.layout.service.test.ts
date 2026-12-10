import { describe, expect, it } from 'vitest';
import type { Roadmap, Task } from './roadmap.model.ts';
import {
  CARD_HEIGHT_PX,
  CARD_WIDTH_PX,
  COLUMN_PX,
  placeBlocks,
  placeTasks,
  routeLinks,
  ROW_PX,
  type Link,
  type Point,
} from './view.layout.service.ts';
import { readView } from './view.service.ts';

function task(id: string, requires: string[] = [], commit?: string): Task {
  return { id, title: id, requires, doneWhen: 'x', lines: 10, ...(commit ? { commit } : {}) };
}

// BBB and CCC wait on each other both ways through different tasks, which no cycle of tasks needs.
const PLAN: Roadmap = {
  blocks: [
    {
      code: 'AAA',
      name: 'A',
      tasks: [task('AAA.1', [], 'abc1234'), task('AAA.2'), task('AAA.3'), task('AAA.4', ['AAA.2'])],
    },
    { code: 'BBB', name: 'B', tasks: [task('BBB.1', ['AAA.4']), task('BBB.2', ['CCC.1'])] },
    { code: 'CCC', name: 'C', tasks: [task('CCC.1', ['BBB.1'])] },
    { code: 'DDD', name: 'D', tasks: [task('DDD.1')] },
  ],
};

const view = readView(PLAN, []);
const tasksOf = (code: string) => view.tasks.filter((each) => each.block === code && each.state !== 'done');

describe('placeTasks', () => {
  it('puts a pile column first, then a column per wave, stacking the tasks of one wave', () => {
    const layout = placeTasks([{ key: 'AAA', label: 'A', tasks: tasksOf('AAA'), done: 1 }]);
    const [pile, first, second] = layout.columns;

    expect(layout.columns.map((column) => column.label)).toEqual(['done', 'wave 1', 'wave 2']);
    expect(layout.tasks.get('AAA.2')).toEqual({ x: first?.x, y: layout.lanes[0]?.pile?.y });
    expect(layout.tasks.get('AAA.3')?.y).toBe((layout.tasks.get('AAA.2')?.y ?? 0) + ROW_PX);
    expect(layout.tasks.get('AAA.4')?.x).toBe(second?.x);
    expect(layout.lanes[0]).toMatchObject({ height: ROW_PX * 2, pile: { x: pile?.x }, done: 1 });
  });

  it('leaves the pile column out when no lane has done tasks', () => {
    const layout = placeTasks([{ key: 'BBB', label: 'B', tasks: tasksOf('BBB'), done: 0 }]);

    expect(layout.columns.map((column) => column.label)).not.toContain('done');
    expect(layout.lanes[0]?.pile).toBeNull();
    expect(layout.width).toBeGreaterThan(COLUMN_PX * layout.columns.length);
  });

  it('orders the columns by wave whatever lane comes first, and stacks each lane under the one before', () => {
    const layout = placeTasks([
      { key: 'BBB', label: 'B', tasks: tasksOf('BBB'), done: 0 },
      { key: 'AAA', label: 'A', tasks: tasksOf('AAA'), done: 0 },
    ]);
    const [late, early] = layout.lanes;

    expect(layout.columns.map((column) => column.label)).toEqual(['wave 1', 'wave 2', 'wave 3', 'wave 5']);
    expect(early?.top).toBe((late?.top ?? 0) + (late?.height ?? 0));
    expect(layout.height).toBeGreaterThan((early?.top ?? 0) + (early?.height ?? 0));
  });

  it('gives a lane with no task, done or left, a row of its own and a place to say so, under the first wave', () => {
    const layout = placeTasks([
      { key: 'AAA', label: 'A', tasks: tasksOf('AAA'), done: 1 },
      { key: 'NEW', label: 'New', tasks: [], done: 0 },
    ]);
    const [full, bare] = layout.lanes;

    expect(full?.bare).toBeNull();
    expect(bare).toMatchObject({ top: (full?.top ?? 0) + (full?.height ?? 0), height: ROW_PX, pile: null });
    expect(bare?.bare).toEqual({ x: layout.columns[1]?.x, y: (bare?.top ?? 0) + ROW_PX / 2 });
  });

  it('is a column wide when every lane is bare, so there is room to say so', () => {
    const layout = placeTasks([{ key: 'NEW', label: 'New', tasks: [], done: 0 }]);

    expect(layout.columns).toEqual([]);
    expect(layout.width).toBeGreaterThan(COLUMN_PX);
    expect(layout.lanes[0]?.bare?.x).toBeLessThan(layout.width);
  });
});

describe('placeTasks, ordering a stack', () => {
  const crossed = readView(
    {
      blocks: [
        {
          code: 'ONE',
          name: 'One',
          tasks: [task('ONE.1'), task('ONE.2'), task('ONE.3', ['ONE.2']), task('ONE.4', ['ONE.1'])],
        },
      ],
    },
    [],
  );

  it.each(['wave', 'step'] as const)('puts each task level with what it requires, by %s', (spread) => {
    const layout = placeTasks([{ key: 'ONE', label: 'One', tasks: crossed.tasks, done: 0 }], spread);
    const readY = (id: string): number | undefined => layout.tasks.get(id)?.y;

    expect(readY('ONE.4')).toBe(readY('ONE.1'));
    expect(readY('ONE.3')).toBe(readY('ONE.2'));
    expect(readY('ONE.1')).toBeLessThan(readY('ONE.2') ?? 0);
  });
});

/** A dot's centre, by the column and the row it sits in. */
function at(column: number, row: number): Point {
  return { x: COLUMN_PX * column, y: ROW_PX * row };
}

function link(from: [number, number], to: [number, number], trunk = 'a'): Link {
  return { from: at(...from), to: at(...to), reach: 15, trunk };
}

function isSquare(route: Point[]): boolean {
  return route.every((corner, index) => {
    const next = route[index + 1];
    return next === undefined || corner.x === next.x || corner.y === next.y;
  });
}

describe('routeLinks', () => {
  it('draws a line to a dot on its own row straight, when no dot stands between', () => {
    const [route] = routeLinks([link([1, 1], [3, 1])], [at(1, 1), at(3, 1)]);

    expect(route).toEqual([
      { x: COLUMN_PX + 15, y: ROW_PX },
      { x: COLUMN_PX * 3 - 18, y: ROW_PX },
    ]);
  });

  it('turns only at right angles, down the gap between the two columns', () => {
    const [route = []] = routeLinks([link([1, 1], [2, 3])], [at(1, 1), at(2, 3)]);

    expect(route).toHaveLength(4);
    expect(isSquare(route)).toBe(true);
    expect(route[1]?.x).toBe(COLUMN_PX * 1.5);
  });

  it('carries a line over other columns between two rows, not through the dots in its way', () => {
    const dots = [at(1, 1), at(2, 1), at(3, 1)];
    const [route = []] = routeLinks([link([1, 1], [3, 1])], dots);
    const [, , down, along] = route;

    expect(route).toHaveLength(6);
    expect(isSquare(route)).toBe(true);
    expect(down?.y).toBe(ROW_PX * 1.5);
    expect(along?.y).toBe(ROW_PX * 1.5);
  });

  it('runs the lines out of one task down one trunk, and apart from another task’s in the same gap', () => {
    const dots = [at(1, 1), at(1, 2), at(2, 3), at(2, 4)];
    const [first = [], second = [], other = []] = routeLinks(
      [link([1, 1], [2, 3]), link([1, 1], [2, 4]), link([1, 2], [2, 4], 'b')],
      dots,
    );

    expect(second[1]).toEqual(first[1]);
    expect(other[1]?.x).not.toBe(first[1]?.x);
  });
});

describe('placeBlocks', () => {
  const layout = placeBlocks(view.blocks);
  const [a, b, c, d] = ['AAA', 'BBB', 'CCC', 'DDD'].map((code) => layout.blocks.get(code));

  it('moves a block a column right of the earlier blocks it waits on, ignoring waits on later ones', () => {
    expect(b?.x).toBeGreaterThan(a?.x ?? 0);
    expect(c?.x).toBeGreaterThan(b?.x ?? 0);
    expect(new Set([a?.y, b?.y, c?.y]).size).toBe(1);
  });

  it('puts a block under the earlier one that shares its column, clear of its card', () => {
    expect(d?.x).toBe(a?.x);
    expect(d?.y).toBeGreaterThanOrEqual((a?.y ?? 0) + CARD_HEIGHT_PX);
  });

  it('is as wide and as tall as its furthest cards', () => {
    expect(layout.width).toBeGreaterThanOrEqual((c?.x ?? 0) + CARD_WIDTH_PX);
    expect(layout.height).toBeGreaterThanOrEqual((d?.y ?? 0) + CARD_HEIGHT_PX);
  });
});
