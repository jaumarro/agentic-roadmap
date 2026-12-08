import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkRoadmap } from './check.service.ts';
import { initRoadmap, readRoadmap } from './roadmap.repository.ts';
import { dropTask } from './task.drop.writer.ts';

const BLOCK = `name: Getting started
# what the block is for
tasks:
  - id: GET.1
    title: One # the base
    doneWhen: >-
      a line folded
      over two
    lines: 10
  # needs the base
  - id: GET.2
    title: Two
    requires: [GET.1]
    doneWhen: x
    lines: 20
  # stands alone
  - id: GET.3
    title: Three
    doneWhen: x
    lines: 30
    commit: 'abc1234'
`;

const WITHOUT_TWO = BLOCK.replace(
  '  # needs the base\n  - id: GET.2\n    title: Two\n    requires: [GET.1]\n    doneWhen: x\n    lines: 20\n',
  '',
);

function plan(text = BLOCK): string {
  const root = mkdtempSync(join(tmpdir(), 'agentic-roadmap-'));
  initRoadmap(root);
  writeFileSync(join(root, 'roadmap', 'GET.yaml'), text);
  return root;
}

function readBlock(root: string): string {
  return readFileSync(join(root, 'roadmap', 'GET.yaml'), 'utf8');
}

describe('dropTask', () => {
  it('removes the task and its comment, and keeps the rest of the file as written', () => {
    const root = plan();

    const dropped = dropTask(root, readRoadmap(root), 'GET.2');

    expect(dropped).toMatchObject({ block: 'GET', task: { id: 'GET.2', title: 'Two' } });
    expect(readBlock(root)).toBe(WITHOUT_TWO);
    expect(checkRoadmap(readRoadmap(root))).toEqual([]);
  });

  it('keeps Windows line endings', () => {
    const root = plan(BLOCK.replaceAll('\n', '\r\n'));

    dropTask(root, readRoadmap(root), 'GET.2');

    expect(readBlock(root)).toBe(WITHOUT_TWO.replaceAll('\n', '\r\n'));
  });

  it('leaves a block with no tasks when it drops the last one', () => {
    const root = plan('name: Getting started\ntasks:\n  - id: GET.1\n    title: One\n    doneWhen: x\n    lines: 10\n');

    dropTask(root, readRoadmap(root), 'GET.1');

    expect(readBlock(root)).toBe('name: Getting started\ntasks: []\n');
    expect(readRoadmap(root).blocks.find((block) => block.code === 'GET')?.tasks).toEqual([]);
  });

  it('writes nothing for a task it refuses', () => {
    const root = plan();
    const roadmap = readRoadmap(root);

    expect(() => dropTask(root, roadmap, 'GET.1')).toThrow('GET.1 is required by GET.2');
    expect(() => dropTask(root, roadmap, 'GET.3')).toThrow('GET.3 is done with abc1234');
    expect(() => dropTask(root, roadmap, 'GET.9')).toThrow('No task GET.9 in this roadmap.');
    expect(readBlock(root)).toBe(BLOCK);
  });
});
