import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readCommonDir, readRepoPaths } from './git.adapter.ts';

function git(root: string, ...args: string[]): string {
  return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function startRepo(): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'agentic-roadmap-')));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'commit', '-q', '--allow-empty', '-m', 'chore: start');
  return root;
}

describe('the paths git answers with', () => {
  it('are absolute from the top of the repo', () => {
    const root = startRepo();

    expect(readCommonDir(root)).toBe(join(root, '.git'));
    expect(readRepoPaths(root)?.hooks).toBe(join(root, '.git', 'hooks'));
  });

  it('are the same from a subfolder', () => {
    const root = startRepo();
    const inner = join(root, 'packages', 'app');
    mkdirSync(inner, { recursive: true });

    expect(readCommonDir(inner)).toBe(join(root, '.git'));
    expect(readRepoPaths(inner)).toEqual({ prefix: 'packages/app/', hooks: join(root, '.git', 'hooks'), top: root });
  });

  it('name the shared folder from a linked worktree', () => {
    const root = startRepo();
    const tree = `${root}-tree`;
    git(root, 'worktree', 'add', '-q', tree, '-b', 'other');

    expect(readCommonDir(tree)).toBe(join(root, '.git'));
    expect(isAbsolute(readRepoPaths(tree)?.hooks ?? '')).toBe(true);
  });

  it('follow core.hooksPath', () => {
    const root = startRepo();
    git(root, 'config', 'core.hooksPath', '.githooks');

    expect(readRepoPaths(root)?.hooks).toBe(join(root, '.githooks'));
  });

  it('are null outside a repo', () => {
    const outside = mkdtempSync(join(tmpdir(), 'agentic-roadmap-'));

    expect(readCommonDir(outside)).toBeNull();
    expect(readRepoPaths(outside)).toBeNull();
  });

  it('are asked without --path-format, which git before 2.31 lacks', () => {
    const source = readFileSync(fileURLToPath(new URL('./git.adapter.ts', import.meta.url)), 'utf8');

    expect(source).not.toContain("'--path-format");
  });
});
