import { describe, expect, it } from 'vitest';
import { measureEstimates } from './health.estimates.service.ts';
import type { Roadmap, Task } from './roadmap.model.ts';

function task(id: string, lines: Task['lines'], commit?: string): Task {
  return { id, title: id, requires: [], doneWhen: 'it works', lines, ...(commit === undefined ? {} : { commit }) };
}

const ROADMAP: Roadmap = {
  blocks: [
    {
      code: 'COR',
      name: 'Core',
      tasks: [task('COR.1', 20, 'aaa1111'), task('COR.2', 30, 'bbb2222'), task('COR.3', 40)],
    },
    { code: 'DOC', name: 'Docs', tasks: [task('DOC.1', 'doc', 'ccc3333'), task('DOC.2', 10, 'ddd4444')] },
    { code: 'NEW', name: 'Not begun', tasks: [task('NEW.1', 50)] },
  ],
};

const ADDED = new Map([
  ['aaa1111', 30],
  ['bbb2222', 45],
  ['ccc3333', 200],
  ['ddd4444', 5],
]);

describe('estimates against the work', () => {
  it('compares every closed task sized in lines, over the plan', () => {
    const { tasks, estimated, added, ratio } = measureEstimates(ROADMAP, ADDED);

    expect({ tasks, estimated, added, ratio }).toEqual({ tasks: 3, estimated: 60, added: 80, ratio: 1.33 });
  });

  it('gives each block its own figures, and leaves out a block with nothing to tell by', () => {
    expect(measureEstimates(ROADMAP, ADDED).blocks).toEqual([
      { block: 'COR', tasks: 2, estimated: 50, added: 75, ratio: 1.5 },
      { block: 'DOC', tasks: 1, estimated: 10, added: 5, ratio: 0.5 },
    ]);
  });

  it('leaves out a task whose commit the repo does not have', () => {
    const known = new Map([['aaa1111', 30]]);

    expect(measureEstimates(ROADMAP, known)).toEqual({
      tasks: 1,
      estimated: 20,
      added: 30,
      ratio: 1.5,
      blocks: [{ block: 'COR', tasks: 1, estimated: 20, added: 30, ratio: 1.5 }],
    });
  });

  it('has no ratio with no task to tell by', () => {
    expect(measureEstimates(ROADMAP, new Map())).toEqual({ tasks: 0, estimated: 0, added: 0, ratio: null, blocks: [] });
  });
});
