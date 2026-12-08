import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { run } from './cli.ts';
import { initRoadmap } from './roadmap.repository.ts';

function plan(): string {
  const root = mkdtempSync(join(tmpdir(), 'agentic-roadmap-'));
  execFileSync('git', ['init', '-q'], { cwd: root });
  initRoadmap(root);
  writeFileSync(join(root, 'roadmap', 'roadmap.yaml'), 'blocks: [GET]\n');
  writeFileSync(
    join(root, 'roadmap', 'GET.yaml'),
    "name: Getting started\ntasks:\n  - id: GET.1\n    title: First\n    doneWhen: x\n    lines: 1\n    commit: 'abc1234'\n  - id: GET.2\n    title: Second\n    requires: [GET.1]\n    doneWhen: x\n    lines: 1\n",
  );
  return root;
}

/** The package compiled as `pnpm build` does, inside the repo so the output finds its dependency. */
function build(): string {
  const repo = fileURLToPath(new URL('..', import.meta.url));
  const out = join(repo, 'node_modules', '.cache', 'view-built');
  rmSync(out, { recursive: true, force: true });
  const tsc = join(repo, 'node_modules', '.bin', 'tsc');
  execFileSync(tsc, ['-p', 'tsconfig.build.json', '--outDir', out, '--declaration', 'false'], { cwd: repo });
  return out;
}

function capture(args: string[], cwd: string) {
  let text = '';
  const write = (written: string) => (text += written);
  const code = run(args, { cwd, env: {}, out: write, err: write });
  return { code, text };
}

describe('view', () => {
  it('prints the whole viewer as one page with --html, not following the plan', () => {
    const { code, text } = capture(['view', '--html'], plan());

    expect(code).toBe(0);
    expect(text.startsWith('<!doctype html>')).toBe(true);
    expect(text).toContain('data-live="false"');
    expect(text).toContain('<template id="panel:GET.2">');
  });

  it.each([['--open'], ['--port', '4747']])('refuses %s with --html, which serves nothing to open', (...flags) => {
    expect(capture(['view', '--html', ...flags], plan())).toEqual({
      code: 1,
      text: 'view --html prints the page and serves nothing, so it takes neither --open nor --port.\n',
    });
  });

  it('prints a page whose script parses, built as the package ships it', () => {
    const built = build();

    const html = execFileSync('node', [join(built, 'cli.js'), 'view', '--html'], { cwd: plan(), encoding: 'utf8' });
    const script = /<script nonce="[^"]*">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';

    expect(script).not.toBe('');
    expect(() => new Script(script)).not.toThrow();
  }, 60_000);

  it('refuses a port that is not one', () => {
    expect(capture(['view', '--port', 'http'], plan())).toEqual({
      code: 1,
      text: '--port is a whole number from 1 to 65535.\n',
    });
  });
});
