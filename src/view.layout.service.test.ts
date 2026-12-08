import { describe, expect, it } from 'vitest';
import type { Roadmap, Task } from './roadmap.model.ts';
import { CARD_HEIGHT_PX, CARD_WIDTH_PX, COLUMN_PX, placeBlocks, placeTasks, ROW_PX } from './view.layout.service.ts';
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
