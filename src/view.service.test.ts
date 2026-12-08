import { describe, expect, it } from 'vitest';
import type { Roadmap, Task } from './roadmap.model.ts';
import { readView } from './view.service.ts';

function task(id: string, requires: string[] = [], commit?: string): Task {
  return { id, title: `Do ${id}`, requires, doneWhen: 'x', lines: 10, ...(commit ? { commit } : {}) };
}

const PLAN: Roadmap = {
  blocks: [
    {
      code: 'GET',
      name: 'Get',
      tasks: [task('GET.1', [], 'abc1234'), task('GET.2', ['GET.1']), task('GET.3', ['GET.2'])],
    },
    { code: 'SID', name: 'Side', tasks: [task('SID.1', ['GET.1']), task('SID.2', ['GET.3'])] },
  ],
  chapters: [{ name: 'Main', blocks: ['GET'] }],
  focus: ['SID.1', 'GET'],
};

describe('readView', () => {
  const view = readView(PLAN, ['get-3/x']);
  const byId = new Map(view.tasks.map((each) => [each.id, each]));

  it('gives each task its state, branches, requirements and what it unblocks', () => {
    expect(byId.get('GET.1')).toMatchObject({ state: 'done', commit: 'abc1234', unblocks: ['GET.2', 'SID.1'] });
    expect(byId.get('GET.3')).toMatchObject({ state: 'started', branches: ['get-3/x'], requires: ['GET.2'] });
    expect(byId.get('SID.2')).toMatchObject({ state: 'waiting', track: true });
    expect(view.counts).toEqual({ done: 1, started: 1, ready: 2, waiting: 1 });
  });

  it('marks the task next hands out, and ranks only what the focus names exactly', () => {
    expect(view.free).toEqual(['SID.1', 'GET.2']);
    expect(view.tasks.filter((each) => each.next).map((each) => each.id)).toEqual(['SID.1']);
    expect(byId.get('SID.1')?.focus).toBe(1);
    expect(byId.get('GET.2')?.focus).toBeNull();
    expect(view.blocks.map((block) => block.focus)).toEqual([2, null]);
  });

  it('marks an edge critical only when both ends sit on the critical path', () => {
    expect(view.edges).toEqual([
      { from: 'GET.1', to: 'GET.2', critical: false },
      { from: 'GET.2', to: 'GET.3', critical: true },
      { from: 'GET.1', to: 'SID.1', critical: false },
      { from: 'GET.3', to: 'SID.2', critical: true },
    ]);
  });

  it('gives each block its chapter or track, counts, first free task and the blocks it waits on', () => {
    expect(view.blocks).toMatchObject([
      { code: 'GET', chapter: 'Main', track: false, next: 'GET.2', waitsOn: [] },
      { code: 'SID', chapter: null, track: true, next: 'SID.1', waitsOn: ['GET'] },
    ]);
    expect(view.blocks[1]?.counts).toEqual({ done: 0, started: 0, ready: 1, waiting: 1 });
  });

  it('says a block waits on another only while a task it has left needs one not done there', () => {
    const blocks = [
      { code: 'GET', name: 'Get', tasks: [task('GET.1', [], 'abc1234'), task('GET.2')] },
      { code: 'SID', name: 'Side', tasks: [task('SID.1', ['GET.1'])] },
      { code: 'OPS', name: 'Ops', tasks: [task('OPS.1', ['GET.2'], 'abc1234'), task('OPS.2', ['GET.1'])] },
      { code: 'ACC', name: 'Account', tasks: [task('ACC.1', ['GET.2', 'GET.1'])] },
    ];
    const waits = readView({ blocks }, []).blocks.map((block) => [block.code, block.waitsOn]);

    expect(waits).toEqual([
      ['GET', []],
      ['SID', []],
      ['OPS', []],
      ['ACC', ['GET']],
    ]);
  });

  it('still names a ready task on an unfocused track, which free leaves out', () => {
    const unfocused = readView({ ...PLAN, focus: [] }, []);

    expect(unfocused.free).not.toContain('SID.1');
    expect(unfocused.blocks[1]?.next).toBe('SID.1');
  });

  it('leaves an edge off the critical path when its end has float, or starts later than its start ends', () => {
    const tasks = [
      task('ONE.1'),
      task('ONE.2', ['ONE.1']),
      task('ONE.3', ['ONE.2', 'ONE.1']),
      task('ONE.4', ['ONE.1']),
    ];
    const { edges } = readView({ blocks: [{ code: 'ONE', name: 'One', tasks }] }, []);

    expect(edges.filter((edge) => edge.critical).map((edge) => `${edge.from}>${edge.to}`)).toEqual([
      'ONE.1>ONE.2',
      'ONE.2>ONE.3',
    ]);
  });

  describe('on a plan with no chapters', () => {
    const plain = readView(
      {
        blocks: [
          {
            code: 'ONE',
            name: 'One',
            tasks: [task('ONE.1'), task('ONE.2'), task('ONE.3', ['ONE.2']), task('ONE.4', ['ONE.3'])],
          },
          { code: 'TWO', name: 'Two', tasks: [task('TWO.1')] },
          { code: 'SIX', name: 'Six', tasks: [task('SIX.1', ['TWO.1', 'ONE.1'])] },
        ],
      },
      [],
    );

    it('calls no block a parallel track', () => {
      expect(plain.blocks.map((block) => block.track)).toEqual([false, false, false]);
    });

    it('gives each task, done or not, its step along the longest chain of requirements up to it', () => {
      const depths = Object.fromEntries(view.tasks.map((each) => [each.id, each.depth]));

      expect(depths).toEqual({ 'GET.1': 1, 'GET.2': 2, 'GET.3': 3, 'SID.1': 2, 'SID.2': 4 });
      expect(plain.tasks.find((each) => each.id === 'SIX.1')?.depth).toBe(2);
    });

    it('names the task free hands out first in a block, not the first in the plan', () => {
      expect(plain.blocks[0]?.next).toBe('ONE.2');
    });

    it('lists the blocks a block waits on in plan order, whatever order its tasks require them in', () => {
      expect(plain.blocks[2]?.waitsOn).toEqual(['ONE', 'TWO']);
    });
  });
});
