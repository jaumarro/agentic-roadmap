import { describe, expect, it } from 'vitest';
import type { Roadmap } from './roadmap.model.ts';
import { readNextId } from './task.id.policy.ts';

const TASK = { title: 'A task', requires: [], doneWhen: 'it works', lines: 10 };
const ROADMAP: Roadmap = {
  blocks: [
    {
      code: 'COR',
      name: 'Core',
      tasks: [
        { id: 'COR.1', ...TASK },
        { id: 'COR.2', ...TASK },
      ],
    },
    { code: 'CLI', name: 'The command line', tasks: [{ id: 'CLI.7', ...TASK }] },
  ],
};

describe('the next id of a block', () => {
  it('is one past the highest the plan holds', () => {
    expect(readNextId(ROADMAP, 'COR', [])).toBe('COR.3');
  });

  it('goes past an id the block has on another branch', () => {
    const elsewhere = 'name: Core\ntasks:\n  - id: COR.1\n    title: A task\n  - {id: COR.6, title: Another}\n';

    expect(readNextId(ROADMAP, 'COR', [elsewhere])).toBe('COR.7');
  });

  it('goes past an id on a line the block once had, quoted or not', () => {
    const history = '  - id: COR.4\n    title: Gone since\n  - id: \'COR.9\'\n    id: "COR.5"';

    expect(readNextId(ROADMAP, 'COR', [history])).toBe('COR.10');
  });

  it('takes no number from another block, nor from text that is no id', () => {
    const history = '  - id: CLI.40\n    title: mentions id: COR.50 in passing\n    requires: [COR.60]';

    expect(readNextId(ROADMAP, 'COR', [history])).toBe('COR.3');
  });
});
