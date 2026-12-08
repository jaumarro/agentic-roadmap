import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkRoadmap } from './check.service.ts';
import { run } from './cli.ts';
import { initRoadmap, readRoadmap } from './roadmap.repository.ts';

const BLOCK = `name: Getting started
tasks:
  - id: GET.1
    title: One
    doneWhen: x
    lines: 10
    commit: 'abc1234'
  - id: GET.2
    title: Two
    doneWhen: x
    lines: 20
  - id: GET.3
    title: Three
    requires: [GET.2]
    doneWhen: x
    lines: 30
  - id: GET.4
    title: Four
    requires: [GET.2]
    doneWhen: x
    lines: 40
`;

function plan(): string {
  const root = mkdtempSync(join(tmpdir(), 'agentic-roadmap-'));
  initRoadmap(root);
  writeFileSync(join(root, 'roadmap', 'GET.yaml'), BLOCK);
  return root;
}

function capture(args: string[], cwd: string) {
  let text = '';
  const write = (written: string) => (text += written);
  const code = run(args, { cwd, env: {}, out: write, err: write });
  return { code, text };
}

function readFile(root: string, name: string): string {
  return readFileSync(join(root, name), 'utf8');
}

describe('drop', () => {
  it('removes a task nothing requires, and says what it did to the health', () => {
    const root = plan();

    const { code, text } = capture(['drop', 'GET.4'], root);

    expect(code).toBe(0);
    expect(text).toMatch(
      /^Dropped GET\.4 · Four from roadmap\/GET\.yaml\. Commit it as «docs: drop GET\.4»\.\nHealth: critical path 60 → 50/,
    );
    expect(readFile(root, 'roadmap/GET.yaml')).toBe(
      BLOCK.replace('  - id: GET.4\n    title: Four\n    requires: [GET.2]\n    doneWhen: x\n    lines: 40\n', ''),
    );
    expect(checkRoadmap(readRoadmap(root))).toEqual([]);
  });

  it('refuses a task the plan lacks, a done one, and one others require, naming them', () => {
    const root = plan();

    expect(capture(['drop', 'GET.9'], root)).toEqual({ code: 1, text: 'No task GET.9 in this roadmap.\n' });
    expect(capture(['drop', 'GET.1'], root)).toEqual({
      code: 1,
      text: 'GET.1 is done with abc1234: only a task left to do drops.\n',
    });
    expect(capture(['drop', 'GET.2'], root)).toEqual({
      code: 1,
      text: 'GET.2 is required by GET.3, GET.4: drop that requirement first, with requires <ID> --drop GET.2.\n',
    });
    expect(readFile(root, 'roadmap/GET.yaml')).toBe(BLOCK);
  });

  it('drops a task once nothing requires it any more', () => {
    const root = plan();
    capture(['requires', 'GET.3', '--drop', 'GET.2'], root);
    capture(['requires', 'GET.4', '--drop', 'GET.2'], root);

    expect(capture(['drop', 'GET.2'], root).code).toBe(0);
  });

  it('refuses a task the focus names until the focus lets go of it', () => {
    const root = plan();
    capture(['focus', 'GET.4'], root);

    expect(capture(['drop', 'GET.4'], root)).toEqual({
      code: 1,
      text: 'The focus names GET.4: set it again with focus, or focus --clear, then drop it.\n',
    });

    capture(['focus', '--clear'], root);
    expect(capture(['drop', 'GET.4'], root).code).toBe(0);
    expect(checkRoadmap(readRoadmap(root))).toEqual([]);
  });

  it('keeps the Markdown current when roadmap.yaml names one', () => {
    const root = plan();
    writeFileSync(join(root, 'roadmap', 'roadmap.yaml'), 'blocks: [GET]\nmarkdown: docs/roadmap.md\n');
    capture(['render'], root);
    expect(readFile(root, 'docs/roadmap.md')).toContain('Four');

    capture(['drop', 'GET.4'], root);

    expect(readFile(root, 'docs/roadmap.md')).not.toContain('Four');
  });

  it('asks which task, takes one at a time and no --json, and shows up in the help', () => {
    const root = plan();

    expect(capture(['drop'], root)).toEqual({ code: 1, text: 'Say which task: drop <ID>.\n' });
    expect(capture(['drop', 'GET.3', 'GET.4'], root)).toEqual({ code: 1, text: 'drop takes 1 argument.\n' });
    expect(capture(['drop', 'GET.4', '--json'], root).text).toBe(
      'drop takes no --json; `drop --help` lists its options.\n',
    );
    expect(capture(['help', 'drop'], root).text).toMatch(/^Usage: agentic-roadmap drop <ID>\n\n {2}remove a task/);
    expect(readFile(root, 'roadmap/GET.yaml')).toBe(BLOCK);
  });
});
