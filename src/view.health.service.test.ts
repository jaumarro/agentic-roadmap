import { describe, expect, it } from 'vitest';
import type { Roadmap, Task } from './roadmap.model.ts';
import { readViewHealth } from './view.health.service.ts';

function task(id: string, requires: string[] = [], lines = 10): Task {
  return { id, title: id, requires, doneWhen: 'x', lines };
}

const PLAN: Roadmap = {
  blocks: [
    { code: 'GET', name: 'Get', tasks: [task('GET.1'), task('GET.2', ['GET.1'], 400)] },
    { code: 'SID', name: 'Side', tasks: [task('SID.1')] },
  ],
  focus: ['OLD'],
  warnings: { blockSize: [2, 25] },
};

describe('readViewHealth', () => {
  const health = readViewHealth(PLAN);

  it('gives the shape of the plan in the figures health prints', () => {
    expect(health).toMatchObject({
      tasksLeft: 3,
      workLeft: 420,
      criticalPath: { lines: 410, tasks: ['GET.1', 'GET.2'] },
      width: 2,
      readyNow: 2,
    });
  });

  it('says each of health’s problems in its words, about the task it names and that task’s block', () => {
    const oversized = health.notices.find((notice) => notice.text.includes('over the cap'));

    expect(oversized).toEqual({
      kind: 'problem',
      text: 'GET.2 is ~400 lines, over the cap of 150 (warnings.taskSize): split it into slices',
      task: 'GET.2',
      block: 'GET',
    });
  });

  it('says each of check’s warnings about the block or the task it names, after the problems', () => {
    const kinds = health.notices.map((notice) => notice.kind);
    const small = health.notices.find((notice) => notice.text.startsWith('SID has'));

    expect(kinds.toSorted()).toEqual(kinds);
    expect(small).toMatchObject({ kind: 'warning', task: null, block: 'SID' });
  });

  it('has no notice for a plan with nothing to say of', () => {
    const blocks = [{ code: 'GET', name: 'Get', tasks: [task('GET.1'), task('GET.2')] }];

    expect(readViewHealth({ blocks, warnings: { blockSize: [1, 25] } }).notices).toEqual([]);
  });

  it('measures the estimates of the closed tasks by the lines their commits added, and none without them', () => {
    const closed = [{ ...task('GET.1', [], 40), commit: 'abc1234' }, task('GET.2')];
    const roadmap = { blocks: [{ code: 'GET', name: 'Get', tasks: closed }] };
    const figures = { tasks: 1, estimated: 40, added: 60, ratio: 1.5 };

    expect(readViewHealth(roadmap, new Map([['abc1234', 60]])).estimates).toEqual({
      ...figures,
      blocks: [{ block: 'GET', ...figures }],
    });
    expect(readViewHealth(roadmap).estimates).toMatchObject({ tasks: 0, ratio: null, blocks: [] });
  });
});
