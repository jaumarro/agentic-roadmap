import { describe, expect, it } from 'vitest';
import type { Roadmap, Task } from './roadmap.model.ts';
import { decideDrop, describeDropRefusal } from './task.drop.policy.ts';

function task(id: string, more: Partial<Task> = {}): Task {
  return { id, title: `Task ${id}`, requires: [], doneWhen: 'x', lines: 10, ...more };
}

function plan(focus: string[] = []): Roadmap {
  return {
    focus,
    blocks: [
      { code: 'GET', name: 'Getting started', tasks: [task('GET.1', { commit: 'abc1234' }), task('GET.2')] },
      {
        code: 'LOG',
        name: 'Login',
        tasks: [task('LOG.1', { requires: ['GET.2'] }), task('LOG.2', { requires: ['GET.2', 'LOG.1'] }), task('LOG.3')],
      },
    ],
  };
}

describe('decideDrop', () => {
  it('drops a task left to do that nothing requires, with its block', () => {
    expect(decideDrop(plan(), 'LOG.3')).toEqual({ drop: true, task: task('LOG.3'), block: 'LOG' });
  });

  it('refuses an id no task has', () => {
    expect(decideDrop(plan(), 'LOG.9')).toEqual({ drop: false, why: { kind: 'unknown', id: 'LOG.9' } });
  });

  it('refuses a done task, with its commit', () => {
    expect(decideDrop(plan(), 'GET.1')).toEqual({
      drop: false,
      why: { kind: 'done', id: 'GET.1', commit: 'abc1234' },
    });
  });

  it('refuses a task others require, naming each of them, in any block', () => {
    expect(decideDrop(plan(), 'GET.2')).toEqual({
      drop: false,
      why: { kind: 'required', id: 'GET.2', by: ['LOG.1', 'LOG.2'] },
    });
  });

  it('refuses a task the focus names, and not one whose block it names', () => {
    expect(decideDrop(plan(['LOG.3']), 'LOG.3')).toEqual({ drop: false, why: { kind: 'focused', id: 'LOG.3' } });
    expect(decideDrop(plan(['LOG']), 'LOG.3').drop).toBe(true);
  });

  it('gives the requirement before the focus, as the focus is the last thing to undo', () => {
    expect(decideDrop(plan(['GET.2']), 'GET.2')).toMatchObject({ why: { kind: 'required' } });
  });
});

describe('describeDropRefusal', () => {
  it('says each refusal in words a person can act on', () => {
    expect(describeDropRefusal({ kind: 'unknown', id: 'LOG.9' })).toBe('No task LOG.9 in this roadmap.');
    expect(describeDropRefusal({ kind: 'done', id: 'GET.1', commit: 'abc1234' })).toBe(
      'GET.1 is done with abc1234: only a task left to do drops.',
    );
    expect(describeDropRefusal({ kind: 'required', id: 'GET.2', by: ['LOG.1', 'LOG.2'] })).toBe(
      'GET.2 is required by LOG.1, LOG.2: drop that requirement first, with requires <ID> --drop GET.2.',
    );
    expect(describeDropRefusal({ kind: 'focused', id: 'LOG.3' })).toBe(
      'The focus names LOG.3: set it again with focus, or focus --clear, then drop it.',
    );
  });
});
